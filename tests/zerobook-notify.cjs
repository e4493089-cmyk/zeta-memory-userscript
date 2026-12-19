// Shared error toast (zbNotify): dedupe, rate limit, redaction, critical vs auto-close,
// and no toast for cancellations or protective injection skips. Fictional data only.
"use strict";
const assert = require("node:assert/strict");
const vm = require("node:vm");
const src = require("node:fs").readFileSync(__dirname + "/../zerobook.user.js", "utf8").replace(/\r\n/g, "\n");

function extract(start) {
  const i = src.indexOf(start);
  assert.ok(i >= 0, "missing: " + start);
  let depth = 0, j = src.indexOf("{", src.indexOf(")", i));
  for (; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}" && --depth === 0) break;
  }
  return src.slice(i, j + 1);
}

class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attrs = {}; this.className = ""; this.id = ""; this.textContent = ""; this.isConnected = false; this.parent = null; this.listeners = {}; }
  set innerHTML(html) {
    this.children = [];
    for (const [tag, cls] of [["span", "zbn-ico"], ["div", "zbn-text"], ["span", "zbn-count"], ["button", "zbn-x"], ["div", "zbn-acts"]]) {
      if (!html.includes(cls)) continue;
      const c = new El(tag); c.className = cls; this.append(c);
      if (cls === "zbn-text") { const st = new El("strong"); const msg = new El("span"); msg.className = "zbn-msg"; c.append(st, msg); }
    }
  }
  append(...nodes) { for (const n of nodes) { if (typeof n === "string") continue; n.parent = this; n.isConnected = this.isConnected || this.tagName === "BODY"; this.children.push(n); } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.isConnected = false; }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(k, fn) { this.listeners[k] = fn; }
  all() { return this.children.flatMap(c => [c, ...c.all()]); }
  querySelector(sel) {
    return this.all().find(c => sel.startsWith(".") ? c.className === sel.slice(1) : c.tagName === sel.toUpperCase()) || null;
  }
}
const body = new El("body"); body.isConnected = true;
const doc = { body, createElement: t => new El(t), getElementById: id => body.all().find(c => c.id === id) || null };
let clock = 1000, timers = [];
const ctx = {
  document: doc, inChatFrame: false, ZEROBOOK_VERSION: "test",
  now: () => clock, setTimeout: (fn, ms) => { timers.push({ fn, at: clock + ms }); return timers.length; }, clearTimeout: id => { if (timers[id - 1]) timers[id - 1].fn = () => {}; },
  navigator: { clipboard: { writeText: async t => { ctx.copied = t; } } },
  DIAG_ENUMS: { reason: ["response-format", "storage-unavailable", "api-auth-or-key", "timeout", "other"] }
};
vm.createContext(ctx);
vm.runInContext("const zbNoticeState={items:new Map(),recent:[]};" + extract("function diagReason(") + extract("function zbNoticeFeature(") + extract("function zbRedact(") + extract("function zbNotify("), ctx);
const toasts = () => (doc.getElementById("zlm-notify")?.children || []);
const tick = ms => { clock += ms; for (const t of timers.splice(0)) { if (t.at <= clock) t.fn(); else timers.push(t); } };

ctx.zbNotify({ message: "AI 응답 형식이 맞지 않아 저장하지 않았어요.", feature: "제로랩" });
assert.equal(toasts().length, 1, "one toast");
assert.equal(toasts()[0].querySelector("strong").textContent, "제로랩");
ctx.zbNotify({ message: "AI 응답 형식이 맞지 않아 저장하지 않았어요.", feature: "제로랩" });
assert.equal(toasts().length, 1, "same error is merged, not repeated");
assert.equal(toasts()[0].querySelector(".zbn-count").textContent, "×2");

ctx.zbNotify({ message: "생성 취소", cause: Object.assign(Error("cancelled"), { name: "AbortError" }) });
assert.equal(toasts().length, 1, "a user cancellation is never shown as an error");

ctx.zbNotify({ message: "요청 실패 key=sk-abcdefghijklmnop", feature: "API·인증" });
const leaked = toasts().map(t => t.querySelector(".zbn-msg").textContent).join(" ");
assert.ok(!leaked.includes("sk-abcdefghijklmnop"), "keys are redacted");

// Auto-close after 9 s for ordinary errors; critical ones stay.
ctx.zbNotify({ message: "저장소를 열지 못했어요.", cause: Object.assign(Error("x"), { zlmReason: "storage-unavailable" }) });
assert.equal(toasts().length, 3, "at most three on screen");
tick(9500);
const left = toasts().map(t => t.querySelector(".zbn-msg").textContent);
assert.deepEqual(left, ["저장소를 열지 못했어요."], "only the critical storage error stays");

// Feature inference from existing call sites.
assert.equal(ctx.zbNoticeFeature("이번 턴 기억 주입 실패", "기억 주입·대화 처리"), "기억 주입");
assert.equal(ctx.zbNoticeFeature("15턴 요약 실패", ""), "요약");
assert.equal(ctx.zbNoticeFeature("응답 교정을 하지 못했어요", ""), "응답 교정");

// Rate limit: at most 6 new notices a minute.
for (let i = 0; i < 10; i++) ctx.zbNotify({ message: "오류 " + i, feature: "테스트" });
assert.ok(vm.runInContext("zbNoticeState.recent.length", ctx) <= 6, "rate limited");

// Protective injection skips do not raise the shared toast (they stay in the footer/history).
const notice = extract("function noticeInjectionFailure(");
assert.ok(/\["shape","blocked","infoBox","infoBoxPaused"\]\.includes\(outcome\)/.test(notice) && notice.includes(",!skip)"), "skips pass notify=false");
assert.ok(extract("function showToast(").includes("if(error&&notify)zbNotify("), "error notices reach the shared toast");
console.log("shared error toast passed");
