// Covers fixes from the 30-turn live test: text-diff diagnostics, one-time
// injection and auto-summary notices, and the collection footer completion.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const src = require("node:fs").readFileSync(__dirname + "/../zerobook.user.js", "utf8");

// Extract a function (or const) declaration by its start text and brace depth.
function extract(start) {
  const i = src.indexOf(start);
  assert.ok(i >= 0, "missing: " + start);
  let depth = 0, j = src.indexOf("{", i);
  for (; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}" && --depth === 0) break;
  }
  return src.slice(i, j + 1);
}

// Extract from a leading const through the end of the function that follows it.
function block(constStart, fnStart) {
  const fn = extract(fnStart);
  return src.slice(src.indexOf(constStart), src.indexOf(fn) + fn.length);
}

// carrierTextDiff: locate the first difference without returning any text.
{
  const ctx = {};
  vm.runInNewContext(extract("function carrierTextDiff(") + ";this.f=carrierTextDiff;", ctx);
  const j = { layout: 6, original: "@A: one \n@: two ", parts: [{ type: "TEXT", text: "one " }, { type: "TEXT", text: "two " }] };
  const text = j.original + "\n\n<!-- memo -->";
  const value = c => ({ contents: c.map(t => ({ type: "TEXT", text: t })) });
  assert.equal(ctx.f(value(["one ", "two \n\n<!-- memo -->"]), j, text), null);
  const trail = ctx.f(value(["one", "two \n\n<!-- memo -->"]), j, text);
  assert.equal(trail.diffPart, 1);
  assert.equal(trail.firstDiff, 4);
  assert.equal(trail.diffKind, "trailing-space");
  assert.equal(trail.expectedLen, 4);
  assert.equal(trail.actualLen, 3);
  assert.equal(ctx.f(value(["one ", "two \n\n<!-- me"]), j, text).diffKind, "truncated");
  assert.equal(ctx.f(value(["one ", "two \n\n<!-- memo -->!"]), j, text).diffKind, "extended");
  assert.equal(ctx.f(value(["one ", "twx \n\n<!-- memo -->"]), j, text).diffKind, "other");
  assert.equal(ctx.f(value(["one "]), j, text), null, "part count mismatch is reported elsewhere");
  // Only numbers and the coarse kind are returned, never message text.
  for (const [k, v] of Object.entries(trail)) assert.ok(typeof v === "number" || k === "diffKind", k);
}

// noticeInjectionFailure: warn once per new failure kind, reset on success.
{
  const warnings = [];
  const ctx = { carrierWarning: m => warnings.push(m), injectionStatus: x => x.outcome };
  vm.runInNewContext(
    block("const INJECTION_FAILURE_OUTCOMES=", "function noticeInjectionFailure(") + ";this.f=noticeInjectionFailure;", ctx);
  ctx.f("r", { outcome: "verified" });
  ctx.f("r", { outcome: "failed" });
  ctx.f("r", { outcome: "failed" });
  ctx.f("r", { outcome: "blocked" });
  ctx.f("r", { outcome: "blocked" });
  ctx.f("r", { outcome: "recent" });
  ctx.f("r", { outcome: "blocked" });
  assert.equal(warnings.length, 3);
  assert.match(warnings[0], /기억 주입 실패/);
}

// noticeAutoSummaryBlocked: one toast per room and blocker, never for idle states.
{
  const toasts = [];
  const alerts = [];
  const ctx = { inChatFrame: false, hostRoomId: () => "r", showToast: m => toasts.push(m), setLauncherAlert: m => alerts.push(m) };
  vm.runInNewContext(
    block("const AUTO_SUMMARY_NOTICE_BLOCKERS=", "function noticeAutoSummaryBlocked(") + ";this.f=noticeAutoSummaryBlocked;", ctx);
  const blocked = { blocker: "initial-required", message: "홈에서 전체 기억 만들기" };
  ctx.f("r", { autoCards: true }, blocked);
  ctx.f("r", { autoCards: true }, blocked);
  ctx.f("r", { autoCards: true }, { blocker: "interval-not-reached", message: "대기" });
  ctx.f("r", { autoCards: false }, { blocker: "api-key-missing", message: "키" });
  ctx.f("other", { autoCards: true }, blocked);
  assert.equal(toasts.length, 1);
  assert.match(toasts[0], /자동 요약이 실행되지 않았어요/);
  assert.equal(alerts.length, 1);
  ctx.f("r", { autoCards: true }, { blocker: "draft-review", message: "검토 대기" });
  assert.equal(toasts.length, 2, "draft review also needs the user");
}

// Launcher alert dot: set while the panel is closed, cleared on open.
{
  let open = false;
  const button = { dataset: {}, title: "제로북", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const ctx = { inChatFrame: false, hostRoomId: () => "r", panelOpen: () => open, document: { getElementById: () => ({ shadowRoot: { querySelector: () => button } }) } };
  vm.runInNewContext(
    block("var launcherAlert=null;", "function clearLauncherAlert(") + ";this.set=setLauncherAlert;this.clear=clearLauncherAlert;", ctx);
  ctx.set("기억 주입 실패");
  assert.equal(button.dataset.alert, "1");
  assert.match(button.title, /기억 주입 실패/);
  ctx.clear();
  assert.equal(button.dataset.alert, undefined);
  assert.equal(button.title, "제로북");
  open = true;
  ctx.set("열려 있으면 표시 안 함");
  assert.equal(button.dataset.alert, undefined);
}
assert.match(src, /if\(error\)setLauncherAlert\(message\);/);
assert.match(src, /hidden = false; clearLauncherAlert\(\);/);
assert.match(src, /paintLauncherAlert\(button\);/);

// The collection footer must not stay on "수집 중" once paging ends.
assert.match(src, /if\(!onProgress\)status\(\(resource==="messages"\?"대화 메시지 ":"책갈피 "\)\+found\.size\+"개 수집 완료"\)/);
assert.match(src, /usage\.enabled\)noticeInjectionFailure\(id,next\)/);
assert.match(src, /else noticeAutoSummaryBlocked\(id,cfg,check\)/);
console.log("live test findings passed");
