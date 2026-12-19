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
  vm.runInNewContext(extract("function sameBubbleText(") + extract("function carrierTextDiff(") + ";this.f=carrierTextDiff;", ctx);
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

// Restore of a deleted or edited carrier releases the stale backup instead of
// failing on every later send and restore.
{
  const store = new Map();
  const puts = [];
  let server = null;
  const ctx = {
    hostRoomId: () => "room1", now: () => 1,
    get: async (k, d) => store.has(k) ? store.get(k) : d,
    set: async (k, v) => { store.set(k, v); },
    deleteValue: k => { store.delete(k); },
    carrierKey: id => "zetaMemory.v2.carrier." + id,
    parkedCarrierKey: (r, c) => "zetaMemory.v2.carrierSaved." + r + "." + c,
    safeCarrierId: v => typeof v === "string" && v.length > 0,
    memoryDiag: () => {},
    readCarrier: async () => { if (!server) { const e = Error("missing"); e.zlmMissing = true; throw e; } return server; },
    sameCarrierPart: (v, j, text) => v.text === text,
    putCarrier: async (t, j, text) => { puts.push(text); server = { text }; },
  };
  vm.runInNewContext(
    block("const detachedCarrierKey=", "const CARRIER_DETACHED_TEXT=") + ";this.restore=restoreCarrier;this.dk=detachedCarrierKey;", ctx);
  const j = { roomId: "room1", messageId: "m1", candidateId: "c1", original: "가상 원문", injected: "가상 원문\n<!-- 기억 -->" };
  const reset = () => { store.clear(); store.set(ctx.carrierKey("room1"), j); store.set(ctx.parkedCarrierKey("room1", "c1"), j); };
  (async () => {
    reset(); server = { text: j.injected };
    assert.equal(await ctx.restore(null, j), "restored");
    assert.deepEqual(puts, [j.original]);
    assert.equal(store.has(ctx.carrierKey("room1")), false);

    reset(); server = { text: "사용자가 고친 가상 답변" };
    assert.equal(await ctx.restore(null, j), "detached");
    assert.equal(puts.length, 1, "edited reply is never overwritten");
    assert.equal(store.has(ctx.carrierKey("room1")), false);
    assert.equal(store.has(ctx.parkedCarrierKey("room1", "c1")), false);
    assert.equal(store.get(ctx.dk("room1")).original, j.original);
    assert.equal(store.get(ctx.dk("room1")).detachReason, "changed");

    reset(); server = null;
    assert.equal(await ctx.restore(null, j), "detached");
    assert.equal(store.get(ctx.dk("room1")).detachReason, "missing");

    reset(); server = { text: j.original };
    assert.equal(await ctx.restore(null, j), "clean");

    ctx.readCarrier = async () => { throw Error("network"); };
    reset();
    await assert.rejects(ctx.restore(null, j), /network/);
    assert.equal(store.has(ctx.carrierKey("room1")), true, "network errors keep the pending backup");
    console.log("carrier restore release passed");
  })().catch(e => { console.error(e); process.exit(1); });
}
assert.match(src, /==="detached"\)throw Error\(CARRIER_DETACHED_TEXT/);
assert.match(src, /==="detached"\)return "자동 주입 해제 · "\+CARRIER_DETACHED_TEXT/);
assert.match(src, /e\.zlmMissing=true;throw e;/);

// A dropped API connection is a network error, not an API key error.
{
  const ctx = {};
  vm.runInNewContext(extract("function apiTransportError(") + ";this.f=apiTransportError;", ctx);
  assert.equal(ctx.f("network", {}, "openrouter.ai", 145000).zlmReason, "network");
  assert.equal(ctx.f("timeout", {}, "openrouter.ai", 45000).zlmReason, "timeout");
  assert.equal(ctx.f("network", { error: "Refused to connect: not allowed by @connect" }, "x", 10).zlmReason, "api-auth-or-key");
  assert.equal(ctx.f("network", { status: 401 }, "x", 10).zlmReason, undefined, "HTTP status keeps its own reason");
  assert.equal(ctx.f("network", {}, "openrouter.ai", 145000).zlmRetry, true, "dropped connection retries once");
  assert.equal(ctx.f("timeout", {}, "x", 10).zlmRetry, undefined);
  assert.equal(ctx.f("network", { error: "not allowed by @connect" }, "x", 10).zlmRetry, undefined);
}

// The edit endpoint drops spaces at the start of a bubble; verification accepts
// exactly that and nothing else.
{
  const ctx = { pluginPayload: () => false, CARRIER_START: "<!-- ZETA_LOCAL_MEMORY_V1\n", CARRIER_END: "\nZETA_LOCAL_MEMORY_END -->" };
  vm.runInNewContext(
    extract("function sameSpeaker(") + extract("function sameBubbleText(") + extract("function sameMultiCarrier(") +
    extract("function carrierTextDiff(") + ";this.same=sameMultiCarrier;this.diff=carrierTextDiff;this.b=sameBubbleText;", ctx);
  const parts = [
    { type: "TEXT", position: "LEFT", speakerName: "가상 인물", text: " 가상 대사 하나 " },
    { type: "TEXT", position: "NARRATOR", speakerName: "내레이터", text: "가상 서술 " },
  ];
  const original = "@가상 인물:  가상 대사 하나 \n@: 가상 서술 ";
  const j = { layout: 6, parts, original };
  const memo = "\n\n<!-- ZETA_LOCAL_MEMORY_V1\n가상 기억\nZETA_LOCAL_MEMORY_END -->";
  const server = (first, last) => ({ contents: [{ ...parts[0], text: first }, { ...parts[1], text: last }] });
  assert.equal(ctx.same(server("가상 대사 하나 ", "가상 서술 " + memo), j, original + memo), true, "stripped leading space accepted");
  assert.equal(ctx.same(server(" 가상 대사 하나 ", "가상 서술 " + memo), j, original + memo), true, "kept leading space accepted");
  assert.equal(ctx.same(server("가상 대사 하나", "가상 서술 " + memo), j, original + memo), false, "trailing change still rejected");
  assert.equal(ctx.same(server("가상 대사 둘 ", "가상 서술 " + memo), j, original + memo), false, "text change still rejected");
  assert.equal(ctx.diff(server("가상 대사 하나 ", "가상 서술 " + memo), j, original + memo), null, "no diagnostic for accepted strip");
  assert.equal(ctx.b("\n가상", "가상"), false, "a leading newline is not treated as a stripped space");
}

{
  const lore = vm.runInNewContext(["loreRuleText","normalizeLoreRules","loreTerms","loreActivation"]
    .map(name => extract("function " + name + "(")).join("\n") + "\nloreActivation");
  const hit = (keywords, q, rules={}, context="", held=false) => lore({keywords,rules},q,context,held).ok;
  assert.ok(hit("노을정류장","노을 정류장에서"));
  assert.ok(hit("비밀 서고","비밀서고에"));
  assert.ok(hit("별관, 비밀서고","비밀  서고에서"));
  assert.ok(hit("비밀서고","열 쇠함",{required:"열쇠함",scan:3},"비밀 서고"));
  assert.ok(!hit("비밀서고","비밀 서고 폐쇄 구역",{excluded:"폐쇄구역"}));
  assert.ok(!hit("비밀서고","비밀 서고",{required:"열쇠함"}));
  assert.ok(!hit("비밀서고","비밀",{scan:3},"서고"));
  assert.ok(!hit("비밀서고","비밀\n서고"));
  assert.ok(!hit("비밀서고","비밀, 서고"));
  assert.ok(!hit("서고","도서 고르기"));
  assert.ok(!hit("redfox","red fox"));
  assert.ok(hit("서고","서고에"));
  assert.ok(!hit("별관,비밀서고","비밀 서고",{all:true}));
  assert.ok(hit("별관,비밀서고","별관 비밀 서고",{all:true}));
  assert.ok(!hit("비밀서고","비밀 서고",{},"",{holding:false,count:2,cooldownUntil:3}));
}

{
  const {refineBubble,showRefineNotice}=vm.runInNewContext(
    src.slice(src.indexOf("  function refineBubble("),src.indexOf("  function refineChanges("))+
    "\n({refineBubble,showRefineNotice})");
  const raw="[하늘]\n*웃는다.*\n\n그래.\n[서술]\n문이 열렸다.\n[하늘]\n어서 와.";
  const text="@하늘:\n\n*웃는다.*\n\n그래.\n\n*문이 열렸다.*\n\n어서 와.";
  assert.equal(refineBubble(raw,raw),text);
  assert.equal(refineBubble(text,raw),text);
  assert.equal(refineBubble("@하늘: 그래.\n@하늘: 정말?"),"@하늘:\n\n그래.\n\n정말?");
  assert.equal(refineBubble("[봄]\n네.\n[여름]\n응."),"@봄:\n\n네.\n\n@여름:\n\n응.");
  assert.equal(refineBubble("[서술]\n눈이 온다."),"*눈이 온다.*");
  assert.equal(refineBubble("[하늘]\n[문자]\n안녕."),"@하늘:\n\n[문자]\n\n안녕.");
  const fields={original:{value:raw},result:{value:text},unchanged:{}};
  assert.ok(showRefineNotice(k=>fields[k]));
  assert.match(fields.unchanged.textContent,/원문 그대로 반환/);
  fields.result.value=text.replace("그래.","아니.");
  assert.equal(showRefineNotice(k=>fields[k]),false);
  assert.equal(fields.unchanged.textContent,"");
}

{
  const fns=["sameSnapshot","pluginData","pluginPayload","pluginResult","carrierAttachment","snapshotTextTarget","plainNarrator","hasCarrierMetadata","carrierSkipDetail","carrierShape","multiCarrier","sameSpeaker","sameBubbleText","sameMultiCarrier","keptChoices","keptAsset","keptInfoBox","keptExtra","infoBoxesIn","trailingInfoBoxes","trailingAssets","assetTextTarget","choiceTextTarget","editableTarget","journalTextTarget","sameCarrierPart"];
  const api=vm.runInNewContext('const CARRIER_START="[[memo]]",CARRIER_END="[[end]]";'+
    fns.map(n=>extract("function "+n+"(")).join("\n")+"\n({"+fns.join(",")+"})");
  const image="sample-picture",line={type:"TEXT",position:"LEFT",speakerName:"가상",text:"안녕"};
  const mirror={type:"IMAGE",imageUrl:image};
  const raw={snapshotImage:image,cyoa:[],contents:[{...line,snapshotImage:image},mirror]};
  const edit=api.snapshotTextTarget(raw),multi=api.multiCarrier(edit);
  assert.equal(multi.original,"@가상: 안녕");
  assert.equal(raw.contents.length,2);
  assert.equal(raw.contents[0].snapshotImage,image);
  const j={...multi,layout:6,snapshotImage:image};
  assert.ok(api.sameCarrierPart(raw,j,j.original));
  const written={...raw,contents:[{...line,text:"안녕 메모"},mirror]};
  assert.ok(api.sameCarrierPart(written,j,j.original+" 메모"));
  assert.ok(!api.sameCarrierPart({...written,snapshotImage:"other"},j,j.original+" 메모"));
  assert.ok(!api.sameCarrierPart({...written,snapshotImage:null},j,j.original+" 메모"));
  const object={snapshotImage:{id:1},contents:[{...line,position:"NARRATOR",speakerName:null},{type:"SNAPSHOT",snapshotImage:{id:1}}]};
  assert.ok(api.plainNarrator(api.snapshotTextTarget(object)));
  for(const contents of [[mirror],[line,{...mirror,imageUrl:"other"}],[line,{...mirror,caption:"keep"}],[mirror,line],[{...line,snapshotImage:"other"}],[{...line,extra:1}]]){
    const input={snapshotImage:image,contents};
    assert.equal(api.snapshotTextTarget(input),input);
    assert.ok(!api.multiCarrier(input));
    assert.match(api.carrierSkipDetail(api.carrierShape(input)),/스냅샷/);
  }
  assert.ok(!api.multiCarrier(api.snapshotTextTarget({...raw,cyoa:["choice"]})));
  assert.ok(!api.multiCarrier(api.snapshotTextTarget({...raw,voice:"voice"})));
}

// Choices (cyoa) stay on the server after a text-only edit. A reply with choices
// is editable through its text, and every read-back must keep the same choices.
{
  const fns=["sameSnapshot","pluginData","pluginPayload","pluginResult","carrierAttachment","snapshotTextTarget","plainNarrator","hasCarrierMetadata","carrierSkipDetail","carrierShape","multiCarrier","sameSpeaker","sameBubbleText","sameMultiCarrier","keptChoices","keptAsset","keptInfoBox","keptExtra","infoBoxesIn","trailingInfoBoxes","trailingAssets","assetTextTarget","choiceTextTarget","editableTarget","journalTextTarget","sameCarrierPart","carrierDifference"];
  const api=vm.runInNewContext('const CARRIER_START="[[memo]]",CARRIER_END="[[end]]";'+
    fns.map(n=>extract("function "+n+"(")).join("\n")+"\n({"+fns.join(",")+"})");
  const cyoa={choices:[{title:null,text:"*가상 행동* 가상 대사"},{title:null,text:"두 번째 선택"},{title:"제목",text:"세 번째 선택"}]};
  const narrator={type:"TEXT",position:"NARRATOR",speakerName:"서술",text:"가상 서술"};
  const line={type:"TEXT",position:"LEFT",speakerName:"가상",text:"가상 대사"};
  const raw={snapshotImage:null,cyoa,contents:[narrator,line]};
  assert.ok(api.keptChoices(cyoa));
  for(const bad of [null,[],{},{choices:[]},{choices:[{text:1}]},{choices:[{text:"a",image:"x"}]},{choices:[{text:"a"}],extra:1},{choices:"a"}])
    assert.ok(!api.keptChoices(bad),JSON.stringify(bad));
  assert.ok(!api.multiCarrier(raw),"choices still block the raw reply");
  const multi=api.multiCarrier(api.editableTarget(raw));
  assert.ok(multi);
  assert.equal(raw.cyoa,cyoa,"projection never mutates the reply");
  const j={...multi,layout:6,cyoa};
  assert.ok(api.sameCarrierPart(raw,j,j.original));
  const written={...raw,contents:[narrator,{...line,text:"가상 대사 메모"}]};
  assert.ok(api.sameCarrierPart(written,j,j.original+" 메모"));
  assert.ok(api.sameCarrierPart({...written,cyoa:JSON.parse(JSON.stringify(cyoa))},j,j.original+" 메모"),"equal copy from a fresh read");
  assert.ok(!api.sameCarrierPart({...written,cyoa:null},j,j.original+" 메모"),"lost choices");
  assert.ok(!api.sameCarrierPart({...written,cyoa:{choices:cyoa.choices.slice(1)}},j,j.original+" 메모"),"changed choices");
  assert.equal(api.carrierDifference({...written,cyoa:null},j,j.original+" 메모"),"metadata");
  // A journal without choices still refuses a reply that gained them.
  const plain={...multi,layout:6};
  assert.ok(!api.sameCarrierPart(written,plain,plain.original+" 메모"));
  // Unknown choice shapes, voice or other attachments stay unsupported.
  assert.ok(!api.multiCarrier(api.editableTarget({...raw,cyoa:{choices:[{text:"a",image:"x"}]}})));
  assert.ok(!api.multiCarrier(api.editableTarget({...raw,voice:"voice"})));
  // Choices together with a mirrored snapshot.
  const image="sample-picture",mirror={type:"IMAGE",imageUrl:image};
  const both={snapshotImage:image,cyoa,contents:[narrator,line,mirror]};
  const m2=api.multiCarrier(api.editableTarget(both));
  assert.ok(m2);
  const j2={...m2,layout:6,cyoa,snapshotImage:image};
  assert.ok(api.sameCarrierPart({...both,contents:[narrator,{...line,text:"가상 대사 메모"},mirror]},j2,j2.original+" 메모"));
  assert.ok(!api.sameCarrierPart({...both,cyoa:null,contents:[narrator,{...line,text:"가상 대사 메모"},mirror]},j2,j2.original+" 메모"));
  // Plain single narrator reply with choices.
  assert.ok(api.plainNarrator(api.editableTarget({cyoa,contents:[{...narrator,speakerName:null}]})));
}

// A tapped choice is tracked as a send, and its text is never rewritten.
{
  const i=src.indexOf("const choice=kind===\"send\"&&payload?.type===\"CYOA\"");
  assert.ok(i>0,"choice send detection");
  const tail=src.slice(i,i+3000);
  assert.match(tail,/payload\?\.type==="TEXT"\|\|choice/);
  assert.match(tail,/operation==="send"&&!choice&&options\.enabled/);
}
console.log("choice carrier passed");

// Character asset cuts trail the text bubbles as PLUGIN items. A text edit keeps
// them; every read-back must still end with the same items.
{
  const fns=["sameSnapshot","pluginData","pluginPayload","pluginResult","carrierAttachment","snapshotTextTarget","plainNarrator","hasCarrierMetadata","carrierSkipDetail","carrierShape","multiCarrier","sameSpeaker","sameBubbleText","sameMultiCarrier","keptChoices","keptAsset","keptInfoBox","keptExtra","infoBoxesIn","trailingInfoBoxes","trailingAssets","assetTextTarget","choiceTextTarget","editableTarget","journalTextTarget","sameCarrierPart","carrierDifference"];
  const api=vm.runInNewContext('const CARRIER_START="[[memo]]",CARRIER_END="[[end]]";'+
    fns.map(n=>extract("function "+n+"(")).join("\n")+"\n({"+fns.join(",")+"})");
  const asset={type:"PLUGIN",pluginId:"plugin-01",data:{cutId:"cut-0001",name:"가상_장소, 상황",imageUrl:"https://example.invalid/cut.png"}};
  const narrator={type:"TEXT",position:"NARRATOR",speakerName:"서술",text:"가상 서술"};
  const line={type:"TEXT",position:"LEFT",speakerName:"가상",text:"가상 대사"};
  const raw={cyoa:null,snapshotImage:null,plugins:[],contents:[narrator,line,asset]};
  assert.ok(api.keptAsset(asset));
  for(const bad of [{...asset,extra:1},{...asset,data:{...asset.data,video:"x"}},{...asset,data:{name:"x"}},{...asset,pluginId:""},{...asset,type:"IMAGE"},{...asset,data:{...asset.data,cutId:3}}])
    assert.ok(!api.keptAsset(bad),JSON.stringify(bad));
  assert.ok(api.carrierAttachment(raw),"raw reply still counts as attachment");
  assert.ok(!api.carrierAttachment(api.assetTextTarget(raw)));
  assert.equal(api.trailingAssets({contents:[asset]}),null,"asset only");
  assert.equal(api.trailingAssets({contents:[asset,line]}),null,"asset before text");
  assert.equal(api.trailingAssets({contents:[asset,line,asset]}),null,"asset in the middle");
  const multi=api.multiCarrier(api.editableTarget(raw));
  assert.ok(multi);
  assert.equal(raw.contents.length,3,"projection never mutates");
  const j={...multi,layout:6,assets:api.trailingAssets(raw)};
  assert.ok(api.sameCarrierPart(raw,j,j.original));
  const written={...raw,contents:[narrator,{...line,text:"가상 대사 메모"},asset]};
  assert.ok(api.sameCarrierPart(written,j,j.original+" 메모"));
  assert.ok(api.sameCarrierPart(JSON.parse(JSON.stringify(written)),j,j.original+" 메모"),"equal copy from a fresh read");
  // Losing, changing or moving a cut never stops injection: only the text counts.
  assert.ok(api.sameCarrierPart({...written,contents:written.contents.slice(0,2)},j,j.original+" 메모"),"lost asset");
  assert.ok(api.sameCarrierPart({...written,contents:[...written.contents.slice(0,2),{...asset,data:{...asset.data,cutId:"cut-0002"}}]},j,j.original+" 메모"),"changed asset");
  assert.ok(api.sameCarrierPart({...written,contents:[asset,...written.contents.slice(0,2)]},j,j.original+" 메모"),"moved asset");
  // The memory stored as a separate narrator bubble after the cut.
  const tail="\n\n[[memo]] 기억 [[end]]";
  assert.ok(api.sameCarrierPart({...raw,contents:[narrator,line,asset,{type:"TEXT",position:"NARRATOR",speakerName:null,text:tail.trim()}]},j,j.original+tail),"carrier bubble after the cut");
  // The text itself must still match exactly.
  assert.ok(!api.sameCarrierPart({...written,contents:[narrator,{...line,text:"다른 대사"},asset]},j,j.original+" 메모"),"changed text");
  // A journal without assets accepts a reply that gained one.
  const plain={...multi,layout:6};
  assert.ok(api.sameCarrierPart(written,plain,plain.original+" 메모"));
  // Asset together with choices.
  const cyoa={choices:[{title:null,text:"선택"}]};
  const both={...raw,cyoa};
  const m2=api.multiCarrier(api.editableTarget(both));
  assert.ok(m2);
  const j2={...m2,layout:6,cyoa,assets:[asset]};
  assert.ok(api.sameCarrierPart({...written,cyoa},j2,j2.original+" 메모"));
  assert.ok(!api.sameCarrierPart({...written,cyoa:null},j2,j2.original+" 메모"),"choices are still strict");
  // Single narrator with an asset.
  assert.ok(api.plainNarrator(api.editableTarget({contents:[{...narrator,speakerName:null},asset]})));
}
console.log("asset carrier passed");

// v1.9.15: carrier-shape records the first non-text item's type, place and key names only.
{
  const ctx = { CARRIER_START: "<!-- Z\n", CARRIER_END: "END -->", hasCarrierMetadata: () => false };
  vm.runInNewContext(extract("function keptAsset(") + extract("function carrierShape(") + ";this.f=carrierShape;", ctx);
  const shape = ctx.f({ contents: [{ type: "PLUGIN", pluginId: "p", data: { status: "비밀 상태 문구", hp: 3 } }, { type: "TEXT", position: "NARRATOR", text: "본문" }] });
  assert.equal(shape.nonTextType, "PLUGIN"); assert.equal(shape.nonTextAt, "first");
  assert.equal(shape.nonTextDataKeys, "hp,status"); assert.equal(shape.nonTextAsset, false);
  const d = {};
  vm.runInNewContext(block("  const DIAG_EVENTS=", "function diagnosticRecord(") + ";this.f=diagnosticRecord;", d);
  const rec = d.f({ event: "carrier-shape", at: "2026-12-19T00:00:00.000Z", ...shape });
  assert.equal(rec.nonTextType, "PLUGIN"); assert.equal(rec.nonTextAt, "first"); assert.equal(rec.nonTextKeys, "data,pluginId,type");
  assert.equal(rec.nonTextDataKeys, "hp,status"); assert.equal(rec.nonTextPluginId, true);
  assert.ok(!JSON.stringify(rec).includes("비밀") && !JSON.stringify(rec).includes("본문"));
  assert.equal(d.f({ nonTextType: "lower case", nonTextKeys: "a b", nonTextAt: "top" }).nonTextType, undefined);
  assert.equal(JSON.stringify(d.f({ nonTextKeys: "a b", nonTextAt: "top" })), "{}");
  console.log("non-text diagnostics passed");
}

// v1.9.16: InfoBox status windows trail the text (checked live: always last, sometimes
// after an asset cut). Text is injected as usual; the box itself must stay exactly.
{
  const fns=["sameSnapshot","pluginData","pluginPayload","pluginResult","carrierAttachment","snapshotTextTarget","plainNarrator","hasCarrierMetadata","multiCarrier","sameSpeaker","sameBubbleText","sameMultiCarrier","keptChoices","keptAsset","keptInfoBox","keptExtra","infoBoxesIn","trailingInfoBoxes","trailingAssets","assetTextTarget","choiceTextTarget","editableTarget","journalTextTarget","sameCarrierPart","carrierDifference","carrierTextDiff","verifyCarrierPart"];
  const env={db:{},events:[]};
  const api=vm.runInNewContext('const CARRIER_START="[[memo]]",CARRIER_END="[[end]]";const set=async(k,v)=>{env.db[k]=v},carrierStep=()=>{},memoryDiag=(id,e,d)=>env.events.push(d);'+
    fns.map(n=>(n==="verifyCarrierPart"?"async ":"")+extract("function "+n+"(")).join("\n")+"\n({"+fns.join(",")+"})",{env});
  const box={type:"INFO_BOX",scenes:[{label:"장소",value:"가상 카페"},{label:"시간",value:"오후"}],characters:[{name:"가상",items:[{label:"기분",value:"평온"}]}]};
  const asset={type:"PLUGIN",pluginId:"plugin-01",data:{cutId:"cut-0001",name:"가상",imageUrl:"https://example.invalid/cut.png"}};
  const narrator={type:"TEXT",position:"NARRATOR",speakerName:"서술",text:"가상 서술"};
  const line={type:"TEXT",position:"LEFT",speakerName:"가상",text:"가상 대사"};
  const raw={cyoa:null,snapshotImage:null,plugins:[],contents:[narrator,line,box]};
  assert.ok(api.keptInfoBox(box)&&api.keptInfoBox({type:"INFO_BOX",scenes:[],characters:[]}));
  for(const bad of [{...box,extra:1},{...box,scenes:[{label:"a",value:3}]},{...box,scenes:"x"},{...box,characters:[{name:"a",items:[{label:"a",value:"b",html:"x"}]}]},{...box,characters:[{name:1}]},{...box,type:"INFO"}])
    assert.ok(!api.keptInfoBox(bad),JSON.stringify(bad));
  // Before v1.9.16 the box failed the text-only check ("글 이외의 말풍선 포함").
  assert.equal(api.multiCarrier(raw),null,"raw reply is not text-only");
  assert.ok(!api.carrierAttachment(api.assetTextTarget(raw)));
  assert.equal(api.trailingInfoBoxes({contents:[box,line]}),null,"box before text");
  assert.equal(api.trailingInfoBoxes({contents:[box]}),null,"box only");
  assert.equal(api.trailingAssets({contents:[line,asset,box]}).length,2,"asset then box");
  // One narrator bubble plus a box is a plain single injection.
  assert.ok(api.plainNarrator(api.editableTarget({contents:[{...narrator,speakerName:null},box]})));
  assert.ok(api.plainNarrator(api.editableTarget({contents:[{...narrator,speakerName:null},asset,box]})));
  const multi=api.multiCarrier(api.editableTarget(raw));
  assert.ok(multi);
  const j={...multi,layout:6,roomId:"r",infoBox:api.trailingInfoBoxes(raw)};
  const written={...raw,contents:[narrator,{...line,text:"가상 대사 메모"},box]};
  assert.ok(api.sameCarrierPart(written,j,j.original+" 메모"));
  assert.ok(api.sameCarrierPart(JSON.parse(JSON.stringify(written)),j,j.original+" 메모"),"fresh read copy");
  assert.ok(api.sameCarrierPart({...written,contents:[box,narrator,{...line,text:"가상 대사 메모"}]},j,j.original+" 메모"),"moved but unchanged box");
  const tail="\n\n[[memo]] 기억 [[end]]";
  assert.ok(api.sameCarrierPart({...raw,contents:[narrator,line,box,{type:"TEXT",position:"NARRATOR",speakerName:null,text:tail.trim()}]},j,j.original+tail),"carrier bubble after the box");
  // Strict: a lost or changed box, or changed text, is a mismatch.
  const lost={...written,contents:written.contents.slice(0,2)};
  const changed={...written,contents:[narrator,{...line,text:"가상 대사 메모"},{...box,scenes:[{label:"장소",value:"다른 곳"}]}]};
  assert.ok(!api.sameCarrierPart(lost,j,j.original+" 메모"),"lost box");
  assert.ok(!api.sameCarrierPart(changed,j,j.original+" 메모"),"changed box");
  assert.ok(!api.sameCarrierPart({...written,contents:[narrator,{...line,text:"다른 대사"},box]},j,j.original+" 메모"),"changed text");
  assert.equal(api.carrierDifference(lost,j,j.original+" 메모"),"metadata");
  // A lost box pauses this room's status-window injection.
  (async()=>{
    await assert.rejects(api.verifyCarrierPart(lost,j,j.original+" 메모",{},"verify-read"),/상태창 유지 확인 실패/);
    assert.equal(env.db["zetaMemory.v2.infoBoxBlockPaused.r"],true);
    assert.ok(env.events.some(d=>d.keptInfoBox===false));
    await api.verifyCarrierPart(written,j,j.original+" 메모",{},"verify-read");
    console.log("info box carrier passed");
  })().catch(e=>{console.error(e);process.exitCode=1});
}

// v1.9.18: Zeta's editor saves the status window as a trailing ```InfoBox block. ZeroBook
// rebuilds that block after the memory, so the box stays last; a paused room is skipped.
{
  const ctx = {};
  vm.runInNewContext(extract("function infoBoxMarkdown(") + ";this.f=infoBoxMarkdown;", ctx);
  const box = { type: "INFO_BOX", scenes: [{ label: "📅 날짜", value: "가상 날짜" }, { label: "⏰ 시간", value: "오후" }], characters: [{ name: "가상", items: [{ label: "🌊 기분", value: "평온" }, { label: "👔 착장", value: "가상 옷" }] }] };
  assert.equal(ctx.f([box]), "```InfoBox\n📅 날짜: 가상 날짜\n⏰ 시간: 오후\n[가상]\n🌊 기분: 평온\n👔 착장: 가상 옷\n```");
  assert.equal(ctx.f([{ type: "INFO_BOX", scenes: [], characters: [] }]), "```InfoBox\n```");
  // putCarrier has a {} default parameter, so slice it by range.
  const put = src.slice(src.indexOf("async function putCarrier("), src.indexOf("const detachedCarrierKey="));
  assert.ok(put.includes('carrierWire(j,text)+(j.infoBox?"\\n"+infoBoxMarkdown(j.infoBox):"")'), "block appended after the memory text");
  const prep = extract("function prepareCarrier(");
  assert.ok(prep.includes('if(targetBoxes&&await get("zetaMemory.v2.infoBoxBlockPaused."+roomId,false)){'), "paused room skipped");
  assert.ok(prep.includes("limit-box"), "space reserved for the block");
  console.log("info box markdown passed");
}

// v1.9.21: only boxes the ```InfoBox block reproduces exactly are edited (fictional data).
{
  const code = src.slice(src.indexOf("  function infoBoxWritable("), src.indexOf("  function trailingInfoBoxes("));
  const ctx = {};
  vm.runInNewContext(code + ";this.f=infoBoxWritable;", ctx);
  const item = (label, value) => ({ label, value });
  const box = (scenes, characters = []) => ({ type: "INFO_BOX", scenes, characters });
  const ok = box([item("📅 날짜", "가상 날짜"), item("⏰ 시간", "10:05 PM")], [{ name: "가상 A", items: [item("🌊 기분", "평온: 조금 긴장")] }, { name: "가상 B", items: [item("👔 착장", "셔츠")] }]);
  assert.equal(ctx.f([ok]), true, "plain box with several characters and a colon in a value is writable");
  assert.equal(ctx.f([ok, ok]), false, "several boxes in one reply are skipped");
  assert.equal(ctx.f([]), false);
  for (const bad of [
    box([item("날짜", "첫 줄\n둘째 줄")]),
    box([item("날짜", "```")]),
    box([item("시:분", "10:05")]),
    box([item("[가짜]", "값")]),
    box([item("날짜", " 앞 공백")]),
    box([item("날짜", "")]),
    box([item("날짜", null)]),
    box([], [{ name: "가상]A", items: [] }])
  ]) assert.equal(ctx.f([bad]), false, "unsafe box skipped: " + JSON.stringify(bad).slice(0, 60));
  const prep = extract("function prepareCarrier(");
  const gate = prep.indexOf("if(targetBoxes&&!infoBoxWritable(targetBoxes)){");
  assert.ok(gate > 0 && gate < prep.indexOf("j={roomId,messageId:target.id"), "unwritable box is skipped before a journal is made");
  console.log("info box writable passed");
}

// v1.9.22: a provider safety refusal is its own reason, not an "incomplete" response
// that the user is told to retry. Token limits keep their split behaviour.
{
  const code = src.slice(src.indexOf("  function responseLimitError("), src.indexOf("  function annotateProviderError("));
  const f = Function(code + ";return responseLimitError")();
  for (const r of ["PROHIBITED_CONTENT", "SAFETY", "BLOCKLIST", "content_filter"]) assert.equal(f("Gemini", r).zlmReason, "content-blocked", r);
  assert.equal(f("Gemini", "MAX_TOKENS").zlmReason, undefined);
  assert.equal(f("Gemini", "MAX_TOKENS").zlmSplit, true);
  assert.ok(src.includes('"content-blocked":["AI 안전 정책으로 응답 거부"'), "guidance for content-blocked");
  assert.ok(/"reason":\["content-blocked",/.test(src), "content-blocked is a recorded diagnostic reason");
  console.log("content blocked passed");
}
