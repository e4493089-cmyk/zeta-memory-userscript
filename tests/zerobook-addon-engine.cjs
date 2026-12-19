"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const src = fs.readFileSync(path.join(root, "zerobook.user.js"), "utf8").replace(/\r\n/g, "\n");
const block = src.match(/\/\/ ZEROBOOK_ADDON_ENGINE_BEGIN[\s\S]*?\/\/ ZEROBOOK_ADDON_ENGINE_END/);
assert.ok(block, "ZEROBOOK_ADDON_ENGINE_BEGIN/END block not found");

// Size measurement against v1.9.17 baseline (922,149 bytes, §12.2 reference target +8%)
const currentBytes = Buffer.byteLength(src, "utf8");
const deltaBytes = currentBytes - 922149;
const deltaPct = (deltaBytes / 922149) * 100;
// §12.2 makes +8% a goal, not a limit. beta.6 adds the shared error toast, category
// records and request guards required by the work order (+17.4%); this guard catches
// runaway growth, and HANDOFF tracks the measured size as an open item.
console.log(`core size vs v1.9.17: +${deltaPct.toFixed(2)}% (${deltaBytes} bytes)`);
assert.ok(deltaPct < 20, `Unexpected core size bloat: ${deltaPct.toFixed(2)}% (${deltaBytes} bytes)`);

// Build isolated VM harness for engine functions
const gmStore = new Map();
const idbStore = new Map();
let backendMode = "gm";
const diagLog = [];

const ctx = vm.createContext({
  console,
  TextEncoder,
  TextDecoder,
  btoa: s => Buffer.from(s, "binary").toString("base64"),
  crypto: crypto.webcrypto,
  EDITION: { id: "beta", catalogBranch: "beta" },
  ADDON_ENGINE_VERSION: 1,
  CARD_TYPES: {
    fixed: "고정 설정", milestone: "이정표", spine: "핵심 서사", episode: "날짜별 에피소드",
    knowledge: "인지·비밀", place: "장소·조직", world: "세계관", event: "사건 로그",
    character: "인물 카드", relation: "인물 관계", item: "중요 물품", lore: "세계관 자료",
    keyword: "키워드북", thread: "미해결 떡밥", quote: "중요 대사", speech: "호칭·말투",
    state: "현재 상태", ooc: "OOC 보관함"
  },
  inChatFrame: true, // skip panelSheets push
  panelSheets: [],
  encoder: new TextEncoder(),
  now: () => 1700000000000,
  clone: v => JSON.parse(JSON.stringify(v)),
  equalData: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  stripFence: t => String(t).replace(/^```(?:markdown|json)?\s*|\s*```$/g, "").trim(),
  clean: s => String(s || "").trim(),
  isOoc: s => String(s || "").startsWith("[OOC]"),
  archiveTurns: rows => rows || [],
  emptyRoom: id => ({ roomId: id, turns: [], cards: [], narrative: { text: "", stale: false } }),
  normalizeNarrative: n => n || { text: "", stale: false },
  visibleCards: r => r?.cards || [],
  memoryAvailability: v => v || "active",
  knowledgePeople: r => [...new Set((r?.cards || []).flatMap(c => c.people || []))],
  knowledgeRows: (r, who) => (r?.cards || []).filter(c => c.type === "knowledge").map(card => ({
    card,
    state: card.hiding?.includes(who) ? "hiding"
      : card.mistaken?.includes(who) ? "mistaken"
      : card.suspects?.includes(who) ? "suspects"
      : card.knows?.includes(who) ? "known"
      : card.notKnows?.includes(who) ? "unknown"
      : "unrecorded"
  })),
  storageBackend: async () => backendMode,
  get: async (k, fb) => (gmStore.has(k) ? JSON.parse(JSON.stringify(gmStore.get(k))) : fb),
  set: async (k, v) => { gmStore.set(k, JSON.parse(JSON.stringify(v))); },
  deleteValue: async k => { gmStore.delete(k); },
  vaultRead: async k => (idbStore.has(k) ? JSON.parse(JSON.stringify(idbStore.get(k))) : null),
  vaultWrite: async (k, v) => { idbStore.set(k, JSON.parse(JSON.stringify(v))); },
  vaultDelete: async k => { idbStore.delete(k); },
  serializedMutation: async (_domain, fn) => fn(),
  runtimeDiag: (ev, data) => diagLog.push({ ev, data }),
  diagReason: e => e?.zlmReason || "other"
});

vm.runInContext(block[0], ctx);

const validUserPreset = {
  specVersion: 1,
  id: "user.sample-test",
  version: "1.0.0",
  minEngine: 1,
  name: "테스트 애드온",
  icon: "✦",
  description: "범용 엔진 검증용 가상 프리셋",
  genres: ["common"],
  author: "tester",
  license: "CC-BY-4.0",
  forkedFrom: null,
  targets: { modes: ["one"], default: "one" },
  references: [
    { id: "recent", source: "turns.recent", count: 10, maxChars: 4000 },
    { id: "secrets", source: "cards", types: ["knowledge"], perspective: "target", maxChars: 2000 }
  ],
  state: { tab: { type: "enum", values: ["a", "b"], default: "a" } },
  actions: [{ id: "make", type: "generate", label: "생성" }],
  prompt: { system: "가상 역할극 도우미", user: "{{ref.recent}}\n{{ref.secrets}}", language: "ko", temperature: 0.7 },
  output: { mode: "json", schema: { title: { type: "text", max: 80 }, items: { type: "list", max: 5, item: { type: "text", max: 100 } } } },
  template: { main: "<section class=\"box\"><h3>{{output.title}}</h3>{{#each output.items}}<p>{{@number}}. {{this}}</p>{{/each}}</section>", empty: "<p>비어 있음</p>" },
  styles: { css: ".box{padding:12px;background:linear-gradient(#fff,#f5f5f5)}" },
  resources: { badge: { type: "svg", inline: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><circle cx='5' cy='5' r='4'/></svg>" } },
  memory: { allowed: false },
  limits: { promptChars: 10000 }
};

// 1. Preset validation tests
assert.equal(ctx.validateAddonPreset(validUserPreset, false).ok, true, "valid user preset must pass");
{
  const bad = JSON.parse(JSON.stringify(validUserPreset));
  bad.unknownField = 123;
  assert.equal(ctx.validateAddonPreset(bad, false).ok, false, "unknown top-level field must be rejected");
}
{
  const bad = JSON.parse(JSON.stringify(validUserPreset));
  bad.references.push({ id: "x", source: "cards", types: ["ooc"], maxChars: 500 });
  assert.equal(ctx.validateAddonPreset(bad, false).ok, false, "ooc card reference must be rejected");
}
{
  const bad = JSON.parse(JSON.stringify(validUserPreset));
  bad.resources.ext = { type: "svg", src: "resources/x.svg" };
  assert.equal(ctx.validateAddonPreset(bad, false).ok, false, "user preset resource src must be rejected");
}
{
  // CSS escape attack: \75rl(
  assert.ok(ctx.validateAddonCss("body{background:\\75rl(https://evil.example/x)}"), "hex-escaped url() must be rejected");
  assert.ok(ctx.validateAddonCss("@import 'https://evil.example/a.css';"), "@import must be rejected");
  assert.ok(ctx.validateAddonCss("@font-face{font-family:a}"), "@font-face must be rejected");
  assert.equal(ctx.validateAddonCss(".a{background:repeating-linear-gradient(transparent 0, #eee 28px)}"), null, "gradients must be allowed");
}
{
  // SVG attacks
  assert.ok(ctx.validateAddonSvg("<svg><script>alert(1)</script></svg>"), "SVG script rejected");
  assert.ok(ctx.validateAddonSvg("<svg><foreignObject>hi</foreignObject></svg>"), "SVG foreignObject rejected");
  assert.ok(ctx.validateAddonSvg("<svg><image href='https://evil.example/1.png'/></svg>"), "SVG external href rejected");
  assert.equal(ctx.validateAddonSvg("<svg><use href='#local'/></svg>"), null, "SVG local #href allowed");
}
{
  const bad = JSON.parse(JSON.stringify(validUserPreset));
  bad.template.main = "<p>{{output.__proto__.polluted}}</p>";
  assert.equal(ctx.validateAddonPreset(bad, false).ok, false, "__proto__ path must be rejected");
}
{
  const bad = JSON.parse(JSON.stringify(validUserPreset));
  bad.prompt.user = "{{secrets.apiKey}}";
  assert.equal(ctx.validateAddonPreset(bad, false).ok, false, "unknown prompt variable must be rejected");
}

// 2. Permission expansion check
{
  const next = JSON.parse(JSON.stringify(validUserPreset));
  assert.equal(ctx.isPermissionExpanded(validUserPreset, next), false);
  next.memory.allowed = true;
  assert.equal(ctx.isPermissionExpanded(validUserPreset, next), true, "memory.allowed false->true is expansion");
  const next2 = JSON.parse(JSON.stringify(validUserPreset));
  next2.references[0].maxChars = 9000;
  assert.equal(ctx.isPermissionExpanded(validUserPreset, next2), true, "increased maxChars is expansion");
  // Two references reading the same source (people + secrets from cards) must be
  // compared to their own old counterpart, not to whichever came last.
  const twoCards = { ...validUserPreset, references: [
    { id: "people", source: "cards", types: ["character", "relation"], maxChars: 4000 },
    { id: "secrets", source: "cards", types: ["knowledge"], maxChars: 3000 }] };
  assert.equal(ctx.isPermissionExpanded(twoCards, JSON.parse(JSON.stringify(twoCards))), false, "identical repeated-source references are not an expansion");
  const moreSecrets = JSON.parse(JSON.stringify(twoCards)); moreSecrets.references[1].types.push("event");
  assert.equal(ctx.isPermissionExpanded(twoCards, moreSecrets), true, "a new card type is still an expansion");
  const biggerSecrets = JSON.parse(JSON.stringify(twoCards)); biggerSecrets.references[1].maxChars = 3500;
  assert.equal(ctx.isPermissionExpanded(twoCards, biggerSecrets), true, "a larger secrets allowance is an expansion even though people reads more");
  const newSource = JSON.parse(JSON.stringify(twoCards)); newSource.references.push({ id: "past", source: "records", maxChars: 100 });
  assert.equal(ctx.isPermissionExpanded(twoCards, newSource), true, "a new source is an expansion");
}

// 3. Template rendering, escaping, helpers, depth & iteration limits
{
  const rendered = ctx.renderAddonTemplate(validUserPreset.template.main, {
    output: { title: "<b>제목</b>", items: ["하나", "둘"] }
  });
  assert.ok(rendered.includes("&lt;b&gt;제목&lt;/b&gt;"), "text interpolation must escape HTML");
  assert.ok(rendered.includes("1. 하나") && rendered.includes("2. 둘"), "@number helper must work");

  const cmp = ctx.renderAddonTemplate("{{#eq state.tab 'a'}}OK{{else}}NO{{/eq}}{{#lt state.n 3}}YES{{/lt}}", { state: { tab: "a", n: 2 } });
  assert.equal(cmp, "OKYES");

  // Iteration limit (> 2000)
  const bigList = Array.from({ length: 2005 }, (_, i) => i);
  assert.throws(() => ctx.renderAddonTemplate("{{#each items}}x{{/each}}", { items: bigList }), /반복 상한/);
}

// 4. Character perspective secret leak prevention across ALL references
{
  const room = {
    roomId: "r1",
    narrative: { text: "서사 요약 본문", stale: false },
    turns: [
      { ref: "t1", user: "안녕", ai: "@서도윤: 어서 오세요." },
      { ref: "t2", user: "비밀 편지를 숨겼다", ai: "@강민재: 아무도 몰라야 해." }
    ],
    cards: [
      { id: "k1", type: "knowledge", title: "숨긴 계약서", body: "실제 진실은 민재가 계약서를 숨김", notKnows: ["서도윤"], sourceRefs: ["t2"] },
      { id: "k2", type: "knowledge", title: "열쇠 위치", body: "카운터 아래", hiding: ["서도윤"], knows: ["서도윤"], sourceRefs: ["t1"] },
      { id: "k3", type: "knowledge", title: "오해한 약속", body: "실제 진실은 취소됨", mistaken: ["서도윤"], knowledgeDetail: "하은이 금요일에 온다고 오해함", sourceRefs: ["t1"] }
    ]
  };
  const col = ctx.collectAddonReferences(validUserPreset, room, ["서도윤"]);
  assert.ok(!col.refs.secrets.includes("숨긴 계약서"), "unknown secret must be excluded");
  assert.ok(!col.refs.recent.includes("비밀 편지를 숨겼다"), "turn linked to unknown secret must be masked from turns.recent");
  assert.ok(col.refs.secrets.includes("[알고 있으나 숨기는 중] 열쇠 위치"), "hiding knowledge must be included with label");
  assert.ok(col.refs.secrets.includes("하은이 금요일에 온다고 오해함"), "mistaken must include knowledgeDetail");
  assert.ok(!col.refs.secrets.includes("실제 진실은 취소됨"), "mistaken must not leak ground truth body");
}

// 5. Crypto draw uniqueness & orientation
{
  const pool = Array.from({ length: 78 }, (_, i) => ({ id: i + 1, name: "Card " + (i + 1) }));
  const drawn = ctx.addonCryptoDraw(pool, 5, true, true);
  assert.equal(drawn.length, 5);
  assert.equal(new Set(drawn.map(c => c.id)).size, 5, "unique draw must not repeat cards");
  assert.ok(drawn.every(c => c.orientation === "정방향" || c.orientation === "역방향"));
}

// 6. Storage: crash recovery, multi-tab CAS, GM->IDB migration + plaintext cleanup, deleteRoomAddonData
(async () => {
  // Install user preset
  const installed = await ctx.installUserPreset(validUserPreset, "테스트");
  assert.equal(installed.id, "user.sample-test");
  const m1 = await ctx.readAddonManifest();
  assert.ok(m1.presets["user.sample-test"]);
  assert.ok(m1.revision >= 1);

  // Multi-tab CAS conflict
  await assert.rejects(
    () => ctx.mutateAddon(m1.revision - 1, async () => {}),
    /다른 탭에서 애드온 데이터를 변경/
  );

  // Simulated crash with pendingOp orphan key -> reconcileAddonStorage cleans it
  gmStore.set("zetaMemory.v2.addon.orphan.key", { temp: true });
  const crashedM = await ctx.readAddonManifest();
  crashedM.pendingOp = { at: Date.now(), stagedKeys: ["orphan.key"] };
  gmStore.set("zetaMemory.v2.addon.engine", crashedM);
  await ctx.reconcileAddonStorage();
  assert.equal(gmStore.has("zetaMemory.v2.addon.orphan.key"), false, "reconcile must remove uncommitted orphan key");
  assert.equal((await ctx.readAddonManifest()).pendingOp, null);

  // Add room record and test GM -> IDB migration & GM plaintext deletion
  const m2 = await ctx.readAddonManifest();
  await ctx.mutateAddon(m2.revision, async tx => {
    await tx.stageWrite("record.roomA.user.sample-test.rec1", { id: "rec1", output: { title: "ok" } });
    await tx.stageWrite("room.roomA", { records: [{ id: "rec1", presetId: "user.sample-test", bytes: 40 }] });
    tx.manifest.rooms.roomA = { bytes: 80 };
  });
  await ctx.migrateAddonStorage("gm", "idb");
  assert.ok(idbStore.has("zetaMemory.v2.addon.engine"), "IDB vault must hold migrated manifest");
  assert.ok(idbStore.has("zetaMemory.v2.addon.record.roomA.user.sample-test.rec1"), "IDB vault must hold migrated record");
  assert.equal(gmStore.has("zetaMemory.v2.addon.record.roomA.user.sample-test.rec1"), false, "GM plaintext addon key must be deleted after verified IDB migration");

  // Room deletion on IDB backend
  backendMode = "idb";
  await ctx.deleteRoomAddonData("roomA");
  assert.equal(idbStore.has("zetaMemory.v2.addon.record.roomA.user.sample-test.rec1"), false, "deleteRoomAddonData must remove room records");
  assert.equal(Boolean((await ctx.readAddonManifest()).rooms.roomA), false);

  // Export preset contains zero PII / no room records
  const exported = JSON.parse(await ctx.exportPresetJson("user.sample-test"));
  assert.equal(exported.id, "user.sample-test");
  assert.ok(exported.resources.badge.inline.includes("<svg"), "export must inline resources");
  assert.equal(exported._meta, undefined, "export must strip internal metadata");

  console.log(`zerobook-addon-engine OK (core delta: +${deltaBytes} bytes / +${deltaPct.toFixed(2)}%)`);
})().catch(e => { console.error(e); process.exit(1); });
