"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const betaSrc = fs.readFileSync(path.join(root, "zerobook-beta.user.js"), "utf8").replace(/\r\n/g, "\n");
const block = betaSrc.match(/\/\/ ZEROBOOK_ADDON_ENGINE_BEGIN[\s\S]*?\/\/ ZEROBOOK_ADDON_ENGINE_END/);
assert.ok(block, "ZEROBOOK_ADDON_ENGINE block not found in zerobook-beta.user.js");

const tarotDir = path.join(root, "addons", "resources", "tarot");
const deck = JSON.parse(fs.readFileSync(path.join(root, "addons", "resources", "tarot-78.json"), "utf8"));
const preset = JSON.parse(fs.readFileSync(path.join(root, "addons", "couple-tarot", "preset.json"), "utf8"));
const catalog = JSON.parse(fs.readFileSync(path.join(root, "addons", "catalog.json"), "utf8"));

const gmStore = new Map();
const fetchLog = [];
let failNextUrl = null;

const ctx = vm.createContext({
  console, TextEncoder, TextDecoder,
  btoa: s => Buffer.from(s, "binary").toString("base64"),
  crypto: crypto.webcrypto,
  EDITION: { id: "beta", catalogBranch: "beta" },
  ADDON_ENGINE_VERSION: 1,
  CARD_TYPES: { character: "인물 카드", relation: "인물 관계", ooc: "OOC 보관함" },
  inChatFrame: true, panelSheets: [],
  encoder: new TextEncoder(), now: () => 1700000000000,
  clone: v => JSON.parse(JSON.stringify(v)),
  equalData: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  stripFence: t => String(t).trim(), clean: s => String(s || "").trim(), isOoc: () => false,
  archiveTurns: r => r || [], emptyRoom: id => ({ roomId: id, turns: [], cards: [] }),
  normalizeNarrative: n => n || { text: "" }, visibleCards: r => r?.cards || [],
  memoryAvailability: v => v || "active", knowledgePeople: () => [], knowledgeRows: () => [],
  storageBackend: async () => "gm",
  get: async (k, fb) => (gmStore.has(k) ? JSON.parse(JSON.stringify(gmStore.get(k))) : fb),
  set: async (k, v) => { gmStore.set(k, JSON.parse(JSON.stringify(v))); },
  deleteValue: async k => { gmStore.delete(k); },
  vaultRead: async () => null, vaultWrite: async () => {}, vaultDelete: async () => {},
  serializedMutation: async (_d, fn) => fn(), runtimeDiag: () => {}, diagReason: () => "other",
  confirm: () => true,
  request: async ({ url }) => {
    fetchLog.push(url);
    if (failNextUrl && url.includes(failNextUrl)) return { status: 500, responseText: "" };
    const m = url.match(/\/[a-f0-9]{40}\/(.+)$/);
    if (!m) return { status: 404, responseText: "" };
    const fp = path.join(root, m[1]);
    if (!fs.existsSync(fp)) return { status: 404, responseText: "" };
    return { status: 200, responseText: fs.readFileSync(fp, "utf8") };
  }
});
vm.runInContext(block[0], ctx);

// 1. Verify 78 cards + 79 static SVGs + 1:1 mapping + LICENSE.md
assert.equal(deck.length, 78, "tarot-78.json must have 78 cards");
assert.equal(new Set(deck.map(c => c.id)).size, 78, "card IDs must be unique");
assert.equal(new Set(deck.map(c => c.up)).size, 78, "upright meanings must be unique");
assert.equal(new Set(deck.map(c => c.rev)).size, 78, "reversed meanings must be unique");
assert.ok(fs.existsSync(path.join(tarotDir, "LICENSE.md")), "LICENSE.md must exist in addons/resources/tarot/");

const svgFiles = fs.readdirSync(tarotDir).filter(f => f.endsWith(".svg")).sort();
assert.equal(svgFiles.length, 79, "addons/resources/tarot/ must contain exactly 79 SVGs (78 cards + back.svg)");

const emojiRe = /\p{Extended_Pictographic}/u;
for (const f of svgFiles) {
  const raw = fs.readFileSync(path.join(tarotDir, f), "utf8");
  const err = ctx.validateAddonSvg(raw);
  assert.equal(err, null, `${f} failed SVG security validation: ${err}`);
  assert.equal(emojiRe.test(raw), false, `${f} must not use emoji characters`);
}

for (const c of deck) {
  const rk = "card_" + c.id;
  assert.equal(c.art, rk, `${c.id} must map to art=${rk}`);
  assert.ok(fs.existsSync(path.join(tarotDir, `${c.id}.svg`)), `missing SVG for ${c.id}`);
  assert.equal(preset.resources[rk]?.lazy, true, `${rk} must be marked lazy:true in couple-tarot preset`);
  assert.equal(preset.resources[rk]?.src, `addons/resources/tarot/${c.id}.svg`);
}

// 2. Validate preset & action distinction (draw vs regenerate)
const v = ctx.validateAddonPreset(preset, true);
assert.equal(v.ok, true, "couple-tarot preset must validate: " + v.errors.join(", "));
assert.ok(preset.actions.some(a => a.type === "draw"), "must have draw action");
assert.ok(preset.actions.some(a => a.type === "regenerate"), "must have regenerate action");

// 3. Test installOfficialPreset does NOT eagerly download 78 lazy card SVGs
(async () => {
  const catEntry = catalog.presets.find(p => p.id === "official.couple-tarot");
  assert.ok(catEntry, "official.couple-tarot must exist in catalog.json");
  const ok = await ctx.installOfficialPreset(catalog, catEntry);
  assert.equal(ok, true, "installOfficialPreset must succeed");
  assert.equal(fetchLog.length, 4, `install must only fetch preset + tarot-78.json + back.svg + tarot.svg (got ${fetchLog.length})`);

  // 4. Test lazy loading only fetches drawn cards and caches them
  const installed = await ctx.addonRawRead("preset.official.couple-tarot");
  const drawn = [
    { ...deck[0], reversed: false, orientation: "정방향" },
    { ...deck[6], reversed: true, orientation: "역방향" },
    { ...deck[22], reversed: false, orientation: "정방향" }
  ];
  const lazyKeys = ctx.collectReferencedLazyResources(installed, [{ draw: drawn }]);
  assert.equal(lazyKeys.length, 3, "only 3 drawn cards must be collected for lazy load");

  fetchLog.length = 0;
  const resData = Object.create(null);
  resData.back = ctx.addonSvgDataUri(fs.readFileSync(path.join(tarotDir, "back.svg"), "utf8"));
  for (const rk of lazyKeys) {
    const loaded = await ctx.loadLazyAddonResource(installed.resources[rk]);
    assert.ok(loaded && loaded.type === "svg", `lazy load must succeed for ${rk}`);
    resData[rk] = ctx.addonSvgDataUri(loaded.value);
  }
  assert.equal(fetchLog.length, 3, "first render must fetch exactly 3 card SVGs");

  // Second load must hit cache (0 network requests)
  fetchLog.length = 0;
  for (const rk of lazyKeys) {
    const cached = await ctx.loadLazyAddonResource(installed.resources[rk]);
    assert.ok(cached, `cache hit expected for ${rk}`);
  }
  assert.equal(fetchLog.length, 0, "second load must use cache with 0 network requests");

  // 5. Test download failure fallback (no crash, renders t-art-fb)
  failNextUrl = "M17.svg";
  const failed = await ctx.loadLazyAddonResource(installed.resources.card_M17);
  assert.equal(failed, null, "failed lazy resource must return null gracefully");
  failNextUrl = null;

  const html = ctx.renderAddonTemplate(preset.template.main, {
    state: { topic: "상대방의 속마음", revealed: 3 },
    draw: { draw: [drawn[0], drawn[1], { ...deck[17], reversed: false, orientation: "정방향" }] },
    resources: resData,
    output: null
  }, {});
  assert.ok(html.includes("t-art-box rotated"), "reversed card must rotate artwork box 180deg");
  assert.ok(html.includes("역방향") && html.includes("정방향"), "must render text labels for both orientations");
  assert.ok(html.includes("t-art-fb"), "missing/failed card SVG must render graceful fallback emblem");

  console.log("PASS tarot 79 static SVGs, lazy loading, cache, fallback, and orientation tests");
})().catch(e => {
  console.error(e);
  process.exit(1);
});
