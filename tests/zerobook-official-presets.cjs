"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const src = fs.readFileSync(path.join(root, "zerobook.user.js"), "utf8").replace(/\r\n/g, "\n");
const block = src.match(/\/\/ ZEROBOOK_ADDON_ENGINE_BEGIN[\s\S]*?\/\/ ZEROBOOK_ADDON_ENGINE_END/);
assert.ok(block, "engine block not found");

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
  inChatFrame: true,
  panelSheets: [],
  encoder: new TextEncoder(),
  now: () => 1700000000000,
  clone: v => JSON.parse(JSON.stringify(v)),
  stripFence: t => String(t).replace(/^```(?:markdown|json)?\s*|\s*```$/g, "").trim()
});
vm.runInContext(block[0], ctx);

const sha256 = str => crypto.createHash("sha256").update(str, "utf8").digest("hex");

// 1. Validate all 6 official presets and their resources
const expectedIds = [
  "official.community-reaction",
  "official.sumone",
  "official.secret-diary",
  "official.unsent-letter",
  "official.relationship-recap",
  "official.couple-tarot"
];

const dirs = ["community-reaction", "sumone", "secret-diary", "unsent-letter", "relationship-recap", "couple-tarot"];
const presets = new Map();

for (const dir of dirs) {
  const file = path.join(root, "addons", dir, "preset.json");
  const raw = fs.readFileSync(file, "utf8");
  const p = JSON.parse(raw);
  const v = ctx.validateAddonPreset(p, true);
  assert.equal(v.ok, true, `${dir} preset failed validation: ${v.errors.join("; ")}`);
  presets.set(p.id, { p, raw });

  for (const [rk, rv] of Object.entries(p.resources || {})) {
    assert.ok(rv.src, `${dir} official resource ${rk} must use src`);
    const rPath = path.join(root, rv.src);
    assert.ok(fs.existsSync(rPath), `missing resource ${rv.src}`);
    const rRaw = fs.readFileSync(rPath, "utf8");
    if (rv.type === "svg") {
      assert.equal(ctx.validateAddonSvg(rRaw), null, `invalid svg ${rv.src}`);
    } else if (rv.type === "data") {
      JSON.parse(rRaw);
    }
  }
}

for (const id of expectedIds) assert.ok(presets.has(id), `missing official preset ${id}`);

// Memory reflection policy (§7): ONLY sumone proposes memory candidates in v1
assert.equal(presets.get("official.sumone").p.memory.allowed, true);
for (const id of expectedIds.filter(x => x !== "official.sumone")) {
  assert.equal(presets.get(id).p.memory.allowed, false, `${id} must have memory.allowed=false`);
}

// 2. Verify 78-card Tarot deck (22 Major + 56 Minor) and unique draw
const deck = JSON.parse(fs.readFileSync(path.join(root, "addons/resources/tarot-78.json"), "utf8"));
assert.equal(deck.length, 78, "tarot deck must have 78 cards");
assert.equal(deck.filter(c => c.arcana === "major").length, 22, "22 major arcana");
assert.equal(deck.filter(c => c.arcana === "minor").length, 56, "56 minor arcana");
const drawn3 = ctx.addonCryptoDraw(deck, 3, true, true);
assert.equal(drawn3.length, 3);
assert.equal(new Set(drawn3.map(c => c.id)).size, 3);

// 3. Render every official preset template through the generic template engine
{
  const commHtml = ctx.renderAddonTemplate(presets.get("official.community-reaction").p.template.main, {
    state: { tab: "전체" },
    output: { board: "가상 게시판", posts: [{ cat: "화제", title: "제목", nick: "독자", time: "방금", views: "100", likes: 12, body: "본문", comments: [{ nick: "댓글러", text: "좋아요", best: true }] }] }
  });
  assert.ok(commHtml.includes("가상 게시판") && commHtml.includes("BEST"));

  const tarotHtml = ctx.renderAddonTemplate(presets.get("official.couple-tarot").p.template.main, {
    state: { topic: "상대방의 속마음", revealed: 1 },
    draw: { draw: drawn3 },
    resources: { back: "data:image/svg+xml;base64,AA==" },
    output: null
  });
  assert.ok(tarotHtml.includes(drawn3[0].ko) && tarotHtml.includes("타로 카드 뒷면"), "tarot sequential reveal must show 1 front and 2 backs");

  const tarotEmpty = presets.get("official.couple-tarot").p.template.empty;
  assert.ok(tarotEmpty.includes("'카드 뽑기'") && !tarotEmpty.includes("'새 카드 뽑기'"), "tarot empty hint must match first button '카드 뽑기'");

  const letterPreset = presets.get("official.unsent-letter").p;
  const letterAllowed = ctx.extractTemplateClasses(letterPreset.template.main, letterPreset);
  for (const paper of ["vintage", "modern", "eastern", "royal"]) {
    assert.ok(letterAllowed.has("paper-" + paper), `unsent-letter must allow declared paper-${paper}`);
  }
  assert.equal(letterAllowed.has("paper-arbitrary"), false, "unsent-letter must not allow undeclared paper class");

  const letterClosed = ctx.renderAddonTemplate(letterPreset.template.main, {
    state: { opened: false, paper: "eastern" },
    resources: { seal: "data:image/svg+xml;base64,AA==", stamp: "data:image/svg+xml;base64,BB==" },
    output: { to: "하은", from: "서도윤", date: "10월 14일", hint: "봉인됨", page: "<p>안녕</p>" }
  });
  assert.ok(letterClosed.includes("왁스 봉인") && letterClosed.includes("paper-eastern") && !letterClosed.includes("From."));

  const letterOpened = ctx.renderAddonTemplate(letterPreset.template.main, {
    state: { opened: true, paper: "royal" },
    resources: { seal: "data:image/svg+xml;base64,AA==", stamp: "data:image/svg+xml;base64,BB==" },
    output: { to: "하은", from: "서도윤", date: "10월 14일", ps: "추신", page: "<p>안녕</p>" }
  }, { htmlField: "page", allowedClasses: ["crossed", "small-hand"] });
  assert.ok(letterOpened.includes("From. 서도윤") && letterOpened.includes("추신") && letterOpened.includes("paper-royal"));

  // Validate & render remaining 4 official presets end-to-end
  const sampleOutputs = {
    "official.relationship-recap": { rangeLabel: "최근 30턴", headline: "가까워진 거리", tags: ["설렘"], summary: "요약", timeline: [{ point: "초반", title: "만남", desc: "인사" }], quotes: [{ who: "가상 A", text: "안녕", note: "첫마디" }], views: [{ who: "가상 A", tone: "차분", body: "기억" }], promises: ["다시 만나기"] },
    "official.secret-diary": { date: "6월 20일", weather: "맑음", page: "<p>일기 본문</p>", memo: "짧은 메모" },
    "official.sumone": { dayLabel: "DAY 1", question: "오늘 기분은?", userName: "나", userAnswer: "좋아", charName: "가상 A", charAnswer: "나도 좋아", memoryCandidates: ["오늘 기분이 좋았다."] },
    "official.unsent-letter": { to: "가상 B", from: "가상 A", date: "6월 20일", hint: "봉투 힌트", ps: "추신", page: "<p>편지 본문</p>" }
  };
  for (const [id, sample] of Object.entries(sampleOutputs)) {
    const p = presets.get(id).p;
    const parsed = ctx.parseAndValidateAddonOutput(JSON.stringify(sample), p);
    assert.ok(parsed && parsed.data, `${id} must validate sample output`);
    const st = {};
    for (const [k, v] of Object.entries(p.state || {})) st[k] = v.default;
    const rendered = ctx.renderAddonTemplate(p.template.main, { state: st, output: parsed.data, resources: {} }, p.output.mode === "html" ? { htmlField: p.output.field, allowedClasses: p.output.classes || [] } : {});
    assert.ok(rendered.length > 20, `${id} must render non-empty HTML`);
  }
}

// 4. Verify addons/catalog.json if present
const catalogPath = path.join(root, "addons/catalog.json");
if (fs.existsSync(catalogPath)) {
  const cat = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  assert.equal(cat.catalogVersion, 1);
  assert.ok(Number.isInteger(cat.deploy) && cat.deploy >= 1);
  assert.match(cat.commit, /^[a-f0-9]{40}$/i);
  assert.equal(cat.presets.length, 6);
  for (const entry of cat.presets) {
    const raw = fs.readFileSync(path.join(root, entry.file), "utf8");
    assert.equal(sha256(raw), entry.sha256, `catalog sha256 mismatch for ${entry.id}`);
    for (const [rk, rv] of Object.entries(entry.resources || {})) {
      const rRaw = fs.readFileSync(path.join(root, rv.file), "utf8");
      assert.equal(sha256(rRaw), rv.sha256, `catalog resource sha256 mismatch for ${entry.id}.${rk}`);
    }
  }
}

console.log("zerobook-official-presets OK");
