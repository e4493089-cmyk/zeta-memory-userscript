"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const betaSrc = fs.readFileSync(path.join(root, "zerobook-beta.user.js"), "utf8").replace(/\r\n/g, "\n");

// 1. Static wiring checks on the actual built zerobook-beta.user.js
assert.ok(betaSrc.includes('id="zlm-addon-engine"'), "zerobook-beta.user.js must contain #zlm-addon-engine mount container");
assert.ok(betaSrc.includes('initAddonEngine(overlay.querySelector("#zlm-addon-engine"))'), "selectArchiveTab must call initAddonEngine");
assert.ok(betaSrc.includes('initAddonEngine(ov.querySelector("#zlm-addon-engine"))'), "openPanel must call initAddonEngine when archiveTab === addons");
assert.ok(betaSrc.includes("addonEngineInst?.onRoomChange?.()"), "onRoomChange must notify addonEngineInst");
assert.ok(/ADDON_MEMORY_INJECTION_ENABLED\s*=\s*false\b/.test(betaSrc), "ADDON_MEMORY_INJECTION_ENABLED must stay false until live Zeta verification");

const engineBlock = betaSrc.match(/\/\/ ZEROBOOK_ADDON_ENGINE_BEGIN[\s\S]*?\/\/ ZEROBOOK_ADDON_ENGINE_END/);
assert.ok(engineBlock, "ZEROBOOK_ADDON_ENGINE_BEGIN/END block not found in zerobook-beta.user.js");

const selectTabMatch = betaSrc.match(/  function selectArchiveTab\(tab,overlay=document\.getElementById\("zlm-overlay"\)\)\{[\s\S]*?\n  \}/);
assert.ok(selectTabMatch, "selectArchiveTab function not found in zerobook-beta.user.js");

const openPanelMatch = betaSrc.match(/  async function openPanel\(\) \{[^\n]+\}/);
assert.ok(openPanelMatch, "openPanel function not found in zerobook-beta.user.js");

// Minimal DOM implementation sufficient to exercise real panel mount, tab switching, hub, viewer, and sheets
class FakeClassList {
  constructor(el) { this.el = el; }
  _set() { return new Set(String(this.el.className || "").split(/\s+/).filter(Boolean)); }
  _save(s) { this.el.className = [...s].join(" "); }
  add(...cs) { const s = this._set(); cs.forEach(c => s.add(c)); this._save(s); }
  remove(...cs) { const s = this._set(); cs.forEach(c => s.delete(c)); this._save(s); }
  contains(c) { return this._set().has(c); }
  toggle(c, f) { const s = this._set(); const on = f === undefined ? !s.has(c) : !!f; if (on) s.add(c); else s.delete(c); this._save(s); return on; }
}

class FakeEl {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.id = "";
    this.className = "";
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = { setProperty(k, v) { this[k] = v; } };
    this.hidden = false;
    this.disabled = false;
    this.value = "";
    this.textContent = "";
    this._innerHTML = "";
    this.listeners = {};
    this.parentNode = null;
    this.scrollTop = 0;
    this.classList = new FakeClassList(this);
    if (this.tagName === "IFRAME") this.srcdoc = "";
  }
  getBoundingClientRect() { return { left: 10, top: 10, width: 42, height: 120 }; }
  focus() {}
  get innerHTML() { return this._innerHTML; }
  set innerHTML(v) {
    this._innerHTML = String(v);
    this.children = [];
    // Support tile.querySelector(".zae-tile-top > div") and card.querySelector(".zae-row > div")
    if (this._innerHTML.includes("zae-tile-top")) {
      const top = new FakeEl("div"); top.className = "zae-tile-top";
      const inner = new FakeEl("div"); top.append(inner);
      this.append(top);
    }
    if (this._innerHTML.includes("zae-row")) {
      const row = new FakeEl("div"); row.className = "zae-row";
      const inner = new FakeEl("div"); row.append(inner);
      this.append(row);
    }
  }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === "string") {
        const sp = new FakeEl("span"); sp.textContent = n; sp.parentNode = this; this.children.push(sp);
      } else if (n) {
        n.parentNode = this; this.children.push(n);
      }
    }
  }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === "id") this.id = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  click() { if (typeof this.onclick === "function") return this.onclick({ stopPropagation() {}, target: this }); }
  matches(sel) {
    if (sel.startsWith("#")) return this.id === sel.slice(1);
    if (sel.startsWith(".")) return this.classList.contains(sel.slice(1));
    if (sel.startsWith("[")) {
      const m = sel.match(/^\[([^=\]]+)(?:=["']?([^"'\]]+)["']?)?\]$/);
      if (!m) return false;
      return m[2] === undefined ? (m[1] in this.attributes) : this.attributes[m[1]] === m[2];
    }
    return this.tagName.toLowerCase() === sel.toLowerCase();
  }
  querySelectorAll(sel) {
    const out = [];
    if (sel.includes(" > ")) {
      const [pSel, cSel] = sel.split(" > ").map(s => s.trim());
      for (const p of this.querySelectorAll(pSel)) {
        for (const c of p.children) if (c.matches(cSel)) out.push(c);
      }
      return out;
    }
    const walk = el => {
      for (const c of el.children) {
        if (c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

const gmStore = new Map();
const diagLog = [];
const toasts = [];
const notices = [];
let askAIImpl = async () => "{}";
let askAICalls = 0;
let currentRoom = "room-A";
let refreshAddonsCalls = 0;
let refreshPanelCalls = 0;
let requestCalls = 0;
let mockRequest = async () => { requestCalls++; throw Error("simulated-network-offline"); };

const overlay = new FakeEl("div"); overlay.id = "zlm-overlay"; overlay.hidden = true;
const tabContent = new FakeEl("div"); tabContent.className = "zlm-tab-content";
const addonsSec = new FakeEl("section"); addonsSec.setAttribute("data-archive-page", "addons"); addonsSec.dataset.archivePage = "addons";
const addonMgr = new FakeEl("div"); addonMgr.id = "zlm-addon-manager";
addonMgr.refreshAddons = () => { refreshAddonsCalls++; };
const addonEngineRoot = new FakeEl("div"); addonEngineRoot.id = "zlm-addon-engine";
addonsSec.append(addonMgr, addonEngineRoot);
const overviewSec = new FakeEl("section"); overviewSec.setAttribute("data-archive-page", "overview"); overviewSec.dataset.archivePage = "overview";
tabContent.append(overviewSec, addonsSec);
overlay.append(tabContent);

const fakeDocument = {
  body: overlay,
  createElement: tag => new FakeEl(tag),
  getElementById: id => (id === "zlm-overlay" ? overlay : overlay.querySelector("#" + id)),
  querySelector: sel => overlay.querySelector(sel),
  addEventListener: () => {}
};

const ctx = vm.createContext({
  console,
  setTimeout,
  clearTimeout,
  TextEncoder,
  TextDecoder,
  AbortController,
  // Real Option is a constructor; return a fake element from a plain function so `new` works.
  Option: function (text, val, _def, selected) { const o = new FakeEl("option"); o.textContent = text; o.value = val; o.selected = !!selected; return o; },
  btoa: s => Buffer.from(s, "binary").toString("base64"),
  crypto: crypto.webcrypto,
  document: fakeDocument,
  window: { innerWidth: 960, innerHeight: 700, addEventListener: () => {}, visualViewport: { height: 700, addEventListener: () => {} } },
  request: opts => mockRequest(opts),
  navigator: { clipboard: { writeText: async () => {} } },
  confirm: () => true,
  EDITION: { id: "beta", catalogBranch: "beta" },
  ADDON_ENGINE_VERSION: 1,
  CARD_TYPES: {
    fixed: "고정 설정", milestone: "이정표", spine: "핵심 서사", episode: "날짜별 에피소드",
    knowledge: "인지·비밀", place: "장소·조직", world: "세계관", event: "사건 로그",
    character: "인물 카드", relation: "인물 관계", item: "중요 물품", lore: "세계관 자료",
    keyword: "키워드북", thread: "미해결 떡밥", quote: "중요 대사", speech: "호칭·말투",
    state: "현재 상태", ooc: "OOC 보관함"
  },
  inChatFrame: false,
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
  knowledgeRows: () => [],
  hostRoomId: () => currentRoom,
  archiveTab: "overview",
  archiveTabs: [["overview", "개요"], ["addons", "애드온"]],
  archiveLibraryRoom: null,
  syncLegacyOocBackButton: () => {},
  ensurePanel: () => {},
  clearLauncherAlert: () => {},
  refreshPanel: async () => { refreshPanelCalls++; },
  refreshInjectionWidget: async () => {},
  getState: async () => ({
    rooms: {
      "room-A": { roomId: "room-A", roomName: "가상 테스트방", turns: [{ role: "user", text: "아메리카노 한 잔 주세요." }], cards: [{ type: "character", title: "민수", people: ["민수"], text: "친절한 바리스타" }], narrative: { text: "카페에서의 대화" } },
      "room-B": { roomId: "room-B", roomName: "두 번째 방", turns: [], cards: [], narrative: { text: "" } }
    }
  }),
  showToast: (msg, isErr) => toasts.push({ msg, isErr: !!isErr }),
  zbNotify: n => notices.push(n),
  askAI: (...args) => { askAICalls++; return askAIImpl(...args); },
  storageBackend: async () => "gm",
  get: async (k, fb) => (gmStore.has(k) ? JSON.parse(JSON.stringify(gmStore.get(k))) : fb),
  set: async (k, v) => { gmStore.set(k, JSON.parse(JSON.stringify(v))); },
  deleteValue: async k => { gmStore.delete(k); },
  vaultRead: async () => null,
  vaultWrite: async () => {},
  vaultDelete: async () => {},
  serializedMutation: async (_domain, fn) => fn(),
  runtimeDiag: (ev, data) => diagLog.push({ ev, data }),
  diagReason: e => e?.zlmReason || (e?.name === "AbortError" ? "timeout" : "other")
});

vm.runInContext(
  engineBlock[0] + "\n" + selectTabMatch[0] + "\n" + openPanelMatch[0] +
  "\nfunction __getAddonInst(){return addonEngineInst;}\nfunction __getArchiveTab(){return archiveTab;}\n",
  ctx
);

const flush = () => new Promise(r => setTimeout(r, 20));

(async () => {
  // Test A: Initial entry via selectArchiveTab("addons") mounts unified Zero Lab settings row (NOT inline hub)
  overlay.hidden = false;
  ctx.selectArchiveTab("addons", overlay);
  await flush();
  assert.equal(refreshAddonsCalls, 1, "existing 응답 교정 manager must still refresh");
  assert.ok(addonEngineRoot.querySelector(".zae-gear"), "#zlm-addon-engine must render Zero Lab gear button");
  assert.ok(addonEngineRoot.querySelector(".zae-switch"), "#zlm-addon-engine must render Zero Lab ON/OFF switch");
  assert.equal(addonEngineRoot.querySelector(".zlb-desc")?.textContent, "대화를 기반으로 다양한 콘텐츠를 만들고 즐겨 보세요.");
  assert.equal(ctx.__getAddonInst().isModalOpen(), false, "Zero Lab management modal must be closed initially");
  assert.equal(ctx.__getAddonInst().floatBar.hidden, true, "floating toolbar must be hidden while Zero Lab is OFF");
  assert.equal(diagLog.filter(d => d.ev === "addon-init").length, 1, "addon-init must run once");

  // Test B: Concurrent duplicate-init prevention & tab re-entry
  await Promise.all([ctx.initAddonEngine(addonEngineRoot), ctx.initAddonEngine(addonEngineRoot)]);
  ctx.selectArchiveTab("overview", overlay);
  ctx.selectArchiveTab("addons", overlay);
  await flush();
  assert.equal(addonEngineRoot.querySelectorAll(".zae-switch").length, 1, "must never mount duplicate Zero Lab row");
  assert.equal(diagLog.filter(d => d.ev === "addon-init").length, 1, "addon-init must not re-run on tab re-entry");

  // Test C: Panel close & reopen on addons tab
  overlay.hidden = true;
  await ctx.openPanel();
  await flush();
  assert.equal(overlay.hidden, false, "openPanel must show overlay");
  assert.equal(refreshPanelCalls, 1, "openPanel must call refreshPanel");
  assert.equal(refreshAddonsCalls, 3, "openPanel on addons tab must refresh 응답 교정 manager too");

  // Test D: Zero Lab ON -> floating toolbar + dedicated modal + user-created preset + per-content switch + collapse/OFF independence
  const zlSwitch = addonEngineRoot.querySelector(".zae-switch");
  await zlSwitch.click();
  await flush();
  assert.equal(ctx.__getAddonInst().floatBar.hidden, false, "turning Zero Lab ON must show floating toolbar");

  const userCafePreset = {
    specVersion: 1,
    id: "user.cafe-receipt",
    version: "1.0.0",
    minEngine: 1,
    name: "카페 영수증",
    icon: "☕",
    description: "대화를 바탕으로 가상 카페 주문 영수증을 만들어 주는 사용자 제작 콘텐츠",
    genres: ["common", "modern"],
    author: "tester",
    license: "CC-BY-4.0",
    forkedFrom: null,
    targets: { modes: ["one"], default: "one" },
    references: [{ id: "recent", source: "turns.recent", count: 8, maxChars: 2500 }],
    state: {
      memo: { type: "text", default: "얼음 적게", input: true, label: "주문 메모" },
      showTip: { type: "bool", default: false }
    },
    actions: [
      { id: "gen", type: "generate", label: "영수증 발급" },
      { id: "tog", type: "toggle", var: "showTip", label: "바리스타 메모" }
    ],
    prompt: {
      system: "가상 카페 영수증 JSON 생성기",
      user: "대상: {{char}}\n메모: {{input.memo}}\n대화:\n{{ref.recent}}",
      language: "ko",
      temperature: 0.7
    },
    output: {
      mode: "json",
      schema: {
        shop: { type: "text", max: 40 },
        items: { type: "list", max: 5, item: { type: "text", max: 60 } },
        note: { type: "text", max: 120 }
      }
    },
    template: {
      main: "<article class=\"rcp\"><h3>{{output.shop}}</h3><ul>{{#each output.items}}<li>{{@number}}. {{this}}</li>{{/each}}</ul>{{#if state.showTip}}<p class=\"tip\">{{output.note}}</p>{{/if}}</article>",
      empty: "<p class=\"rcp\">아직 발급된 영수증이 없어요.</p>"
    },
    styles: { css: ".rcp{padding:14px;background:#fff;border:1px dashed #ccc}.tip{color:#666;font-size:12px}" },
    resources: {},
    memory: { allowed: false },
    limits: { promptChars: 8000 }
  };
  const v = ctx.validateAddonPreset(userCafePreset, false);
  assert.equal(v.ok, true, "user-created preset must validate: " + v.errors.join(", "));
  await ctx.installUserPreset(userCafePreset, "로컬 테스트");

  // Open Zero Lab modal via gear button
  await addonEngineRoot.querySelector(".zae-gear").click();
  await flush();
  assert.equal(ctx.__getAddonInst().isModalOpen(), true, "clicking gear must open Zero Lab management modal");
  const modalHost = ctx.__getAddonInst().host;
  const items = modalHost.querySelectorAll(".zae-item");
  assert.equal(items.length, 1, "installed user preset must appear in 내 콘텐츠");

  // Installed preset starts inactive on toolbar; toggling its switch adds icon to floating toolbar
  const bar = ctx.__getAddonInst().floatBar;
  assert.equal(bar.querySelectorAll(".zlb-strip").length, 0, "inactive preset must not appear on toolbar");
  await items[0].querySelector(".zae-switch").click();
  await flush();
  // The toolbar stays hidden while the management modal is open, then returns with the new icon.
  assert.equal(bar.hidden, true, "toolbar must stay hidden while the management modal is open");
  const mgrClose = modalHost.querySelectorAll(".zae-vico").find(b => b.getAttribute("aria-label") === "닫기");
  assert.ok(mgrClose, "management modal must have a close button");
  await mgrClose.click();
  await flush();
  assert.equal(ctx.__getAddonInst().isModalOpen(), false, "close button must close the management modal");
  assert.equal(bar.hidden, false, "closing the modal must restore the floating toolbar");
  assert.equal(bar.querySelectorAll(".zlb-strip").length, 1, "enabling preset switch must add icon to floating toolbar");

  // Collapse toolbar via Zero Lab representative icon (independent of Zero Lab ON/OFF)
  await bar.querySelector(".zlb-main").click();
  await flush();
  assert.equal(bar.classList.contains("zlb-collapsed"), true, "clicking Zero Lab icon must collapse toolbar");
  assert.equal(bar.hidden, false, "collapsed toolbar must stay visible");

  // Turning Zero Lab OFF hides toolbar without deleting installed preset or enabledIds
  await addonEngineRoot.querySelector(".zae-switch").click();
  await flush();
  assert.equal(bar.hidden, true, "turning Zero Lab OFF must hide floating toolbar");
  assert.ok(await ctx.addonRawRead("preset.user.cafe-receipt"), "turning Zero Lab OFF must preserve installed presets");
  const mAfterOff = await ctx.readAddonManifest();
  assert.ok(mAfterOff.zerolab.enabledIds.includes("user.cafe-receipt"), "turning Zero Lab OFF must preserve enabledIds");

  // Open viewer & verify sandbox iframe + room switch cleanup
  const openBtn = modalHost.querySelectorAll(".zae-btn").find(b => b.textContent === "열기");
  await openBtn.click();
  await flush();
  assert.equal(ctx.__getAddonInst().isViewerOpen(), true, "clicking 열기 must open viewer");
  const iframe = modalHost.querySelector(".zae-iframe");
  assert.ok(iframe && iframe.getAttribute("sandbox") === "", "viewer iframe must enforce sandbox=''");
  assert.ok(iframe.srcdoc.includes("default-src 'none'"), "viewer srcdoc must enforce strict CSP");

  // Room switch must close viewer and refresh cleanly
  currentRoom = "room-B";
  ctx.__getAddonInst().onRoomChange();
  await flush();
  assert.equal(ctx.__getAddonInst().isViewerOpen(), false, "onRoomChange must close open viewer");

  // Test E: Export excludes private data
  const exported = JSON.parse(await ctx.exportPresetJson("user.cafe-receipt"));
  assert.equal(exported._meta, undefined, "exported JSON must strip internal _meta");
  assert.equal(exported.id, "user.cafe-receipt");

  // Test F: mutateAddon rollback safety (must restore overwritten key, NOT delete it!)
  const beforePreset = await ctx.addonRawRead("preset.user.cafe-receipt");
  const beforeManifest = await ctx.readAddonManifest();
  let threw = false;
  try {
    await ctx.mutateAddon(beforeManifest.revision, async tx => {
      await tx.stageWrite("preset.user.cafe-receipt", { ...beforePreset, name: "손상된 이름" });
      await tx.stageWrite("preset.user.brand-new-temp", { id: "user.brand-new-temp" });
      throw Error("simulated-mid-tx-crash");
    });
  } catch (e) {
    threw = /simulated-mid-tx-crash/.test(e.message);
  }
  assert.equal(threw, true, "mutateAddon must rethrow transaction error");
  const afterPreset = await ctx.addonRawRead("preset.user.cafe-receipt");
  assert.equal(afterPreset?.name, "카페 영수증", "rollback must restore previous value of overwritten key instead of deleting it");
  const afterTemp = await ctx.addonRawRead("preset.user.brand-new-temp");
  assert.equal(afterTemp, null, "rollback must delete newly created staged keys");
  const afterManifest = await ctx.readAddonManifest();
  assert.equal(afterManifest.revision, beforeManifest.revision, "rollback must preserve manifest revision");
  assert.equal(afterManifest.pendingOp, null, "rollback must clear pendingOp");

  // Test G: Approved addon memories stay inactive while ADDON_MEMORY_INJECTION_ENABLED === false
  await ctx.addonRawWrite("memory.room-A", {
    items: [{ id: "am_1", presetId: "official.sumone", presetName: "썸원", kind: "shared", status: "approved", paused: false, approvedAt: 1, text: "둘이 비 오는 날 우산을 나눠 썼다." }]
  });
  const activeMem = await ctx.getApprovedAddonMemories("room-A");
  assert.equal(Array.isArray(activeMem) || activeMem.length === 0, true);
  assert.equal(activeMem.length, 0, "getApprovedAddonMemories must return [] while ADDON_MEMORY_INJECTION_ENABLED is false");

  // Test H (beta.5): Compact 내 콘텐츠 (no genre filter, has utilbar) & scrollTop preserved on switch/favorite toggle
  const mgrBodyBefore = modalHost.querySelector(".zae-mgr-body");
  assert.ok(mgrBodyBefore, "persistent .zae-mgr-body must exist");
  assert.equal(modalHost.querySelectorAll(".zae-chip").length, 0, "내 콘텐츠 must NOT render genre filter buttons");
  assert.ok(modalHost.querySelector(".zae-utilbar"), "내 콘텐츠 must render dedicated .zae-utilbar");
  mgrBodyBefore.scrollTop = 180;
  const firstRow = modalHost.querySelector(".zae-item");
  const firstRowSwitch = firstRow?.querySelector(".zae-switch");
  const firstRowFav = firstRow?.querySelector(".zae-fav");
  assert.ok(firstRowSwitch && firstRowFav, "compact list row must have switch and favorite button");
  await firstRowSwitch.click();
  await flush();
  assert.equal(modalHost.querySelector(".zae-mgr-body"), mgrBodyBefore, "toggling switch must NOT recreate .zae-mgr-body");
  assert.equal(mgrBodyBefore.scrollTop, 180, "toggling switch must preserve scrollTop");
  await firstRowFav.click();
  await flush();
  assert.equal(modalHost.querySelector(".zae-mgr-body"), mgrBodyBefore, "toggling favorite must NOT recreate .zae-mgr-body");
  assert.equal(mgrBodyBefore.scrollTop, 180, "toggling favorite must preserve scrollTop");

  // Test I (beta.5): Immediate 둘러보기 official catalog display even when network fails/delays
  mockRequest = async () => { requestCalls++; await new Promise(r => setTimeout(r, 80)); throw Error("simulated-timeout"); };
  const exploreTabBtn = modalHost.querySelectorAll('[role="tab"]').find(b => b.textContent === "둘러보기");
  assert.ok(exploreTabBtn, "둘러보기 tab button must exist");
  const t0 = Date.now();
  await exploreTabBtn.click();
  await flush();
  assert.ok(Date.now() - t0 < 200, "switching to 둘러보기 must not block on slow/failing network");
  assert.ok(modalHost.querySelectorAll(".zae-chip").length >= 5, "둘러보기 must render genre filter buttons");
  assert.equal(modalHost.querySelectorAll(".zae-item").length, 6, "둘러보기 must immediately render all 6 official presets from built-in summary");
  // Wait for background request to settle and ensure no crash / modal stays interactive
  await new Promise(r => setTimeout(r, 100));
  const myTabBtn = modalHost.querySelectorAll('[role="tab"]').find(b => b.textContent === "내 콘텐츠");
  await myTabBtn.click();
  await flush();
  assert.equal(modalHost.querySelectorAll(".zae-item").length, 1, "switching back to 내 콘텐츠 after failed catalog sync must remain responsive");

  // Test J (beta.5): Legacy installed official preset (without iconSvg or _meta.iconKey) resolves real pastel iconKey
  const legacyCommunity = { id: "official.community-reaction", version: "1.0.0", name: "커뮤니티 반응", resources: {} };
  assert.equal(ctx.resolveZeroLabIconKey(legacyCommunity), "community", "legacy official.community-reaction must map to 'community' iconKey, not 'custom'");
  assert.equal(ctx.resolveZeroLabIconKey("official.couple-tarot"), "tarot", "official.couple-tarot must map to 'tarot'");

  // Test K (beta.5): Vertical floating toolbar edge-aware upward/downward expansion (.zlb-bottom)
  await ctx.mutateAddon(null, async tx => {
    const zl = ctx.ensureZeroLabState(tx.manifest);
    zl.enabled = true;
    zl.toolbar.yPct = 0.85;
  });
  await ctx.__getAddonInst().refresh();
  assert.equal(bar.classList.contains("zlb-bottom"), true, "vertical toolbar in bottom half (yPct=0.85) must expand upward (.zlb-bottom)");
  await ctx.mutateAddon(null, async tx => {
    ctx.ensureZeroLabState(tx.manifest).toolbar.yPct = 0.2;
  });
  await ctx.__getAddonInst().refresh();
  assert.equal(bar.classList.contains("zlb-bottom"), false, "vertical toolbar in top half (yPct=0.2) must expand downward");


  // ---- beta.6 ----
  // Test L: AI output validation accepts plain conversions, tags format errors as
  // response-format (never an injection mismatch) and names the failing field.
  const commSchema = { output: { mode: "json", schema: {
    posts: { type: "list", max: 3, item: { cat: { type: "enum", values: ["화제", "추리"] }, views: { type: "text", max: 12 }, likes: { type: "number" }, best: { type: "boolean", optional: true } } }
  } } };
  const okOut = ctx.parseAndValidateAddonOutput('```json\n{"posts":[{"cat":" 화제 ","views":1234,"likes":"1.2k","best":"true"}]}\n```', commSchema).data;
  assert.equal(okOut.posts[0].views, "1234", "numeric text field must become a string");
  assert.equal(okOut.posts[0].likes, 1200, "'1.2k' must parse as 1200");
  assert.equal(okOut.posts[0].cat, "화제", "enum value must be trimmed");
  assert.equal(okOut.posts[0].best, true);
  for (const bad of ['{"posts":[{"cat":"잡담","views":"1","likes":1}]}', '{"posts":[{"cat":"화제","views":{"n":1},"likes":1}]}', '{"posts":"x"}', 'not json']) {
    let err = null;
    try { ctx.parseAndValidateAddonOutput(bad, commSchema); } catch (e) { err = e; }
    assert.ok(err, "invalid output must fail: " + bad);
    assert.equal(err.zlmReason, "response-format", "format failures must be tagged response-format: " + err.message);
    assert.ok(!/불일치/.test(err.message), "message must not use mismatch wording that maps to injection errors");
  }
  let pathErr = null;
  try { ctx.parseAndValidateAddonOutput('{"posts":[{"cat":"화제","views":[1],"likes":1}]}', commSchema); } catch (e) { pathErr = e; }
  assert.ok(/posts\[0\]\.views/.test(pathErr.message), "error must name the field path");
  const htmlPreset = { output: { mode: "html", field: "page", classes: [] } };
  assert.equal(ctx.parseAndValidateAddonOutput('{"page":"<p>a</p>","memo":"   "}', htmlPreset).data.memo, undefined, "blank extra fields must be dropped");
  assert.equal(ctx.renderAddonTemplate("{{#if output.memo}}M{{else}}E{{/if}}", { output: { memo: "  " } }, {}), "E", "whitespace-only text must be falsy in templates");

  // Dynamic classes use only values the preset declares; conditional classes stay intact.
  const dyn = [...ctx.extractTemplateClasses('<article class="page paper-{{state.paper}}"><i class="t front{{#if r}} is-rev{{/if}}"></i></article>', { state: { paper: { values: ["modern", "classic", "a b", "\"><x"] } } })];
  for (const c of ["page", "paper-modern", "paper-classic", "front", "is-rev", "t"]) assert.ok(dyn.includes(c), "allowed class " + c);
  assert.ok(!dyn.some(c => /\s|"|</.test(c)) && !dyn.includes("paper-"), "unsafe or empty dynamic classes are dropped");

  // Test M: generation without choices skips the preview sheet; category records stay apart
  const inst = ctx.__getAddonInst();
  const tarotLike = {
    ...userCafePreset, id: "user.topic-test", name: "주제 테스트", targets: { modes: ["none"], default: "none" },
    state: { topic: { type: "enum", values: ["가", "나"], default: "가" }, paper: { type: "enum", values: ["흰", "검"], default: "흰" } },
    actions: [{ id: "t", type: "choose", var: "topic", options: ["가", "나"] }, { id: "p", type: "choose", var: "paper", options: ["흰", "검"] }, { id: "gen", type: "generate", label: "생성" }, { id: "cp", type: "copy", label: "복사" }],
    prompt: { system: "테스트", user: "주제: {{state.topic}}\n{{ref.recent}}", language: "ko" },
    output: { mode: "json", schema: { line: { type: "text", max: 40 } } },
    template: { main: "<p class=\"rcp\">{{output.line}}</p>", empty: "<p class=\"rcp\">없음</p>" }
  };
  assert.equal(ctx.validateAddonPreset(tarotLike, false).ok, true, "topic test preset must validate");
  const topicPreset = await ctx.installUserPreset(tarotLike, "로컬 테스트");
  currentRoom = "room-A";
  await inst.openViewer(topicPreset);
  await flush();
  const viewerEl = inst.host.querySelector(".zae-viewer");
  const dockBtn = label => viewerEl.querySelector(".zae-vdock").querySelectorAll(".zae-btn").find(b => b.textContent === label);
  const chip = label => viewerEl.querySelector(".zae-vsub").querySelectorAll(".zae-chip").find(b => b.textContent === label);
  assert.equal(inst.floatBar.hidden, true, "toolbar must hide while a content viewer is open");
  assert.equal(viewerEl.querySelector(".zae-vdock").querySelectorAll(".zae-btn").length, 1, "dock must show only the generate button (copy moves to the menu)");
  assert.ok(viewerEl.querySelector('[aria-label="더보기"]'), "viewer header must have a more menu");
  assert.ok(viewerEl.querySelector('[aria-label="콘텐츠 관리"]'), "manage must be a small settings icon");
  askAIImpl = async () => '{"line":"가 결과"}';
  const sheetsBefore = inst.host.querySelector(".zae-sheet-bg").hidden;
  await dockBtn("생성").click();
  await flush();
  assert.equal(sheetsBefore, true);
  assert.equal(inst.host.querySelector(".zae-sheet-bg").hidden, true, "no preview sheet when nothing must be chosen");
  assert.equal(askAICalls, 1, "generate must call the AI once");
  const rCfgA = await ctx.addonRawRead("room.room-A");
  assert.equal(rCfgA.records.filter(r => r.presetId === "user.topic-test").length, 1, "result must be saved to the current room");
  assert.equal(viewerEl.querySelector(".zae-recbar").querySelector("select").children.filter(o => o.value).length, 1);
  // Switch to topic 나: no API call, no record shown, the 가 record is not listed.
  await chip("나").click();
  await flush();
  assert.equal(askAICalls, 1, "switching category must not call the AI");
  assert.equal(viewerEl.querySelector(".zae-recbar").hidden, true, "category without records must show the initial screen");
  // Display-only choice (paper) keeps the same record.
  await chip("가").click();
  await flush();
  assert.equal(viewerEl.querySelector(".zae-recbar").querySelector("select").children.filter(o => o.value).length, 1, "returning to 가 must show its record");
  await chip("검").click();
  await flush();
  assert.equal(viewerEl.querySelector(".zae-recbar").querySelector("select").children.filter(o => o.value).length, 1, "display-only paper switch must keep the same record");
  // A legacy record without topic is kept and listed separately, never filed under a topic.
  await ctx.mutateAddon(null, async tx => {
    const r = await ctx.addonRawRead("room.room-A");
    r.records.push({ id: "rec_legacy", presetId: "user.topic-test", createdAt: 1, bytes: 10 });
    await tx.stageWrite("room.room-A", r);
    await tx.stageWrite("record.room-A.user.topic-test.rec_legacy", { id: "rec_legacy", presetId: "user.topic-test", createdAt: 1, state: {}, draw: {}, output: { line: "옛 기록" } });
  });
  await inst.openViewer(topicPreset);
  await flush();
  const v2 = inst.host.querySelector(".zae-viewer");
  const groups = v2.querySelectorAll("optgroup");
  assert.equal(groups.length, 1, "legacy record must appear in a separate group");
  assert.equal(groups[0].children.length, 1);

  // Test N: cancel and room switch never save a late answer
  let release;
  askAIImpl = () => new Promise(r => { release = r; });
  const countRecs = async room => ((await ctx.addonRawRead("room." + room))?.records || []).filter(r => r.presetId === "user.topic-test").length;
  const before = await countRecs("room-A");
  void v2.querySelector(".zae-vdock").querySelectorAll(".zae-btn").find(b => b.textContent === "생성").click();
  await flush();
  assert.equal(v2.querySelector(".zae-loading").hidden, false, "loading status must show while generating");
  assert.equal(v2.querySelector(".zae-vhead") !== null, true, "header stays while generating");
  v2.querySelector(".zae-loading").querySelector(".zae-link").click();
  release('{"line":"늦은 결과"}');
  await flush();
  assert.equal(await countRecs("room-A"), before, "a cancelled request must not save");
  await inst.openViewer(topicPreset);
  await flush();
  const v3 = inst.host.querySelector(".zae-viewer");
  void v3.querySelector(".zae-vdock").querySelectorAll(".zae-btn").find(b => b.textContent === "생성").click();
  await flush();
  currentRoom = "room-B";
  inst.onRoomChange();
  release('{"line":"다른 방"}');
  await flush();
  assert.equal(await countRecs("room-A"), before, "room switch must stop the save");
  assert.equal(await countRecs("room-B"), 0, "result must never land in another room");
  currentRoom = "room-A";

  // Test O: format failure raises the shared toast with retry; save failure retries without the AI
  askAIImpl = async () => '{"line":{"bad":1}}';
  notices.length = 0;
  await inst.openViewer(topicPreset);
  await flush();
  const v4 = inst.host.querySelector(".zae-viewer");
  await v4.querySelector(".zae-vdock").querySelectorAll(".zae-btn").find(b => b.textContent === "생성").click();
  await flush();
  assert.equal(notices.length, 1, "format failure must raise one shared error notice");
  assert.equal(notices[0].feature, "제로랩");
  assert.ok(/형식/.test(notices[0].message) && !/원문|불일치/.test(notices[0].message), "notice must explain a format problem, not an injection mismatch");
  assert.equal(typeof notices[0].retry, "function", "format failure must offer retry");
  askAIImpl = async () => '{"line":"재시도 결과"}';
  const callsBeforeRetry = askAICalls;
  notices[0].retry();
  await flush();
  assert.equal(askAICalls, callsBeforeRetry + 1, "retry must generate again");
  const afterRetry = await countRecs("room-A");
  // Save failure: the answer is kept and only the save is retried.
  const realStage = ctx.mutateAddon;
  let failOnce = true;
  ctx.mutateAddon = async (rev, fn) => { if (failOnce) { failOnce = false; throw Object.assign(Error("저장 실패 시뮬레이션"), { zlmReason: "storage-unavailable" }); } return realStage(rev, fn); };
  notices.length = 0;
  const v5 = inst.host.querySelector(".zae-viewer");
  await v5.querySelector(".zae-vdock").querySelectorAll(".zae-btn").find(b => b.textContent === "생성").click();
  await flush();
  ctx.mutateAddon = realStage;
  assert.equal(notices.length, 1);
  assert.equal(notices[0].critical, true, "save failure after a successful answer must stay until closed");
  const callsBeforeSaveRetry = askAICalls;
  notices[0].retry();
  await flush();
  assert.equal(askAICalls, callsBeforeSaveRetry, "save retry must not call the AI again");
  assert.equal(await countRecs("room-A"), afterRetry + 1, "save retry must store the kept result");

  // Test P: toolbar settings button below a rule, hidden with the viewer, restored after
  inst.host.querySelector(".zae-viewer").querySelector('[aria-label="뒤로"]').click();
  await flush();
  assert.equal(inst.floatBar.hidden, false, "closing the viewer must restore the toolbar");
  assert.ok(inst.floatBar.querySelector(".zlb-gear-sep"), "settings button must sit below a thin separator");
  await inst.floatBar.querySelector(".zlb-gear").click();
  await flush();
  assert.equal(inst.isModalOpen(), true, "toolbar settings button must open the Zero Lab manager directly");
  assert.equal(inst.floatBar.hidden, true);
  // beta.8: HTML presets ask for plain fields too; the engine hint must not say "only page".
  const htmlHint = betaSrc.slice(betaSrc.indexOf("function buildAddonPrompt("), betaSrc.indexOf("async function requestGeneration("));
  assert.ok(!/형식만 출력하라/.test(htmlHint.split("preset.output?.mode===\"html\"")[1]?.split(":`")[0] || ""), "HTML-mode hint must not restrict output to the page field");
  assert.ok(htmlHint.includes("다른 글자 필드"), "HTML-mode hint keeps the other requested fields");
  // beta.8: a new room in the URL is handled without waiting for the page to stop rendering.
  assert.ok(/roomChangeTimer=setTimeout\(\(\)=>\{roomChangeTimer=0;void onRoomChange\(\);\},120\)/.test(betaSrc), "room change runs within 120 ms");
  // beta.8: dark viewers style their chips.
  assert.ok(betaSrc.includes(".zae-viewer.dark .zae-chip{"), "dark viewer chips are styled");
  // beta.10: the 기억 관리 tab threw on a missing ADDON_LIMITS.memoryMaxChars and never opened.
  {
    const errsBefore = [];
    const onRej = e => errsBefore.push(e);
    process.on("unhandledRejection", onRej);
    await inst.openModal();
    await flush();
    const memTab = inst.host.querySelectorAll('[role="tab"]').find(b => b.dataset.tab === "memory");
    assert.ok(memTab, "memory tab exists");
    await memTab.click();
    await flush();
    await flush();
    process.off("unhandledRejection", onRej);
    assert.equal(errsBefore.length, 0, "opening the memory tab must not throw: " + errsBefore.map(String).join(" | "));
    assert.ok(inst.host.querySelectorAll(".zae-card").length > 0, "memory tab renders its cards");
    assert.equal(vm.runInContext("ADDON_LIMITS.memoryMaxChars", ctx), 1000);
  }
  console.log("PASS addon panel mount, rollback safety, user preset, beta.5 lifecycle and beta.6 viewer tests");
})().catch(e => {
  console.error(e);
  process.exit(1);
});
