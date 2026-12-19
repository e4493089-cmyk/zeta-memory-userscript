#!/usr/bin/env node
// Builds tests/ui/out/zerolab.html: the real Zero Lab engine block and shared error toast
// from zerobook-beta.user.js, the repo's catalog/presets/resources served through a mock
// `request` (so install runs the real SHA-256 checks), and fictional AI answers.
// Open the page in a browser to render the engine at any width. No network, no Zeta.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..", "..");
const src = fs.readFileSync(path.join(root, "zerobook-beta.user.js"), "utf8").replace(/\r\n/g, "\n");
const pick = (re, what) => { const m = src.match(re); if (!m) throw Error("missing " + what); return m[0]; };
function extract(start) {
  const i = src.indexOf(start);
  if (i < 0) throw Error("missing " + start);
  let depth = 0, j = src.indexOf("{", src.indexOf(")", i));
  for (; j < src.length; j++) { if (src[j] === "{") depth++; else if (src[j] === "}" && --depth === 0) break; }
  return src.slice(i, j + 1);
}
const engine = pick(/\/\/ ZEROBOOK_ADDON_ENGINE_BEGIN[\s\S]*?\/\/ ZEROBOOK_ADDON_ENGINE_END/, "engine block");
const notifyCss = src.split("\n").filter(l => (/#zlm-notify|@keyframes zbn-in/.test(l) || /^\s*\.zlm-(field|check)\b/.test(l)) && !/selector|excluded/i.test(l) && !l.includes("STUDIO_UI_SELECTOR")).join("\n");
const notifyJs = ["function diagReason(", "function zbNoticeFeature(", "function zbRedact(", "function zbNotify("].map(extract).join("\n");

// Serve every file the catalog points at, keyed by repo-relative path.
const files = {};
const cat = JSON.parse(fs.readFileSync(path.join(root, "addons/catalog.json"), "utf8"));
const add = rel => { const p = path.join(root, rel); if (fs.existsSync(p)) files[rel] = fs.readFileSync(p, "utf8"); };
add("addons/catalog.json");
for (const e of cat.presets) { add(e.file); for (const r of Object.values(e.resources || {})) add(r.file); }
for (const ic of Object.values(cat.icons || {})) add(ic.file || ic);

// Fictional AI answers per preset (shape of each output schema).
const answers = {
  "official.community-reaction": { board: "가상 웹소설 독자 게시판", posts: [
    { cat: "화제", title: "오늘 화 바닷가 장면 미쳤다", nick: "새벽독자", time: "3분 전", views: 1234, likes: "1.2k", body: "둘이 물병 건네는 장면에서 숨 멈춤. 다음 화 언제 와요?", comments: [{ nick: "정주행중", text: "작가님 감정선 진짜 잘 쓰신다", best: true }, { nick: "익명", text: "집업 준 거 복선이죠?" }] },
    { cat: "추리", title: "집업 떡밥 정리해 봄", nick: "떡밥수집가", time: "12분 전", views: "880", likes: 96, body: "1화부터 집업이 세 번 나왔는데 전부 위로하는 장면이었음.", comments: [] }] },
  "official.couple-tarot": { headline: "서로를 비추는 거울 같은 흐름", readings: [
    { position: "과거", card: "컵 2", orientation: "정방향", meaning: "가볍게 시작한 대화가 서로의 마음을 열었어요." },
    { position: "현재", card: "달", orientation: "역방향", meaning: "숨겨 둔 불안이 조금씩 풀리는 시기예요." },
    { position: "미래", card: "별", orientation: "정방향", meaning: "솔직함이 관계를 더 밝게 만들어요." }], advice: "작은 말 한마디를 미루지 마세요." },
  "official.relationship-recap": { rangeLabel: "최근 30턴", headline: "바닷가의 밤, 조금 가까워진 거리", tags: ["설렘", "망설임"], summary: "가상 인물 두 사람이 바닷가에서 서로의 마음을 확인해 가는 흐름이에요.",
    timeline: [{ point: "초반", title: "산책 시작", desc: "어색한 침묵 속에서 함께 걸었다." }, { point: "중반", title: "물병", desc: "목마른 기색을 먼저 알아챘다." }],
    quotes: [{ who: "가상 A", text: "물 마셔.", note: "걱정을 숨긴 한마디" }], views: [{ who: "가상 A", tone: "조심스러움", body: "더 다가가고 싶지만 아직 망설인다." }], promises: ["다음엔 노을 보러 오기"] },
  "official.secret-diary": { date: "6월 20일 토요일", weather: "바람 많음", page: "<p>오늘은 바닷가를 걸었다. <span class=\"crossed\">아무 일도</span> 별일 아닌 척했지만 마음이 계속 시끄러웠다.</p><p class=\"small-hand\">물병을 건넬 때 손이 떨린 걸 들켰을까.</p>", memo: "   " },
  "official.sumone": { dayLabel: "DAY 12", question: "요즘 가장 고마웠던 순간은?", userName: "나", userAnswer: "물병 건네줬을 때", charName: "가상 A", charAnswer: "같이 걸어 준 것 자체가 고마웠어.", memoryCandidates: ["둘은 바닷가 산책을 좋아한다."] },
  "official.unsent-letter": { to: "가상 B", from: "가상 A", date: "6월 20일 밤", hint: "바닷가에서 끝내 건네지 못한 말", ps: "P.S. 다음엔 우산 하나만 챙겨 와.", page: "<p>보내지 못한 편지를 쓴다. 오늘 바닷가에서 하지 못한 말이 많았다. <span class=\"crossed\">별일 아니라고</span> 사실은 계속 신경 쓰였다.</p><p class=\"small-hand\">다음에는 먼저 말할게.</p>" }
};

const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Zero Lab harness</title><style>html,body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",system-ui,sans-serif;background:#E9EEF2;min-height:100vh}
#zlm-addon-engine{max-width:560px;margin:16px auto;padding:14px;background:#fff;border-radius:12px}</style></head><body>
<div id="zlm-overlay" hidden></div><div id="zlm-addon-engine"></div>
<script>
"use strict";
// Preview pages are not a secure context, so crypto.subtle may be missing. A plain
// SHA-256 keeps the real install-time hash checks running in the harness.
if(!globalThis.crypto?.subtle){
  const K=[1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298];
  const sha=bytes=>{let h=[1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225];const l=bytes.length,n=((l+9+63)>>6)<<6,m=new Uint8Array(n);m.set(bytes);m[l]=128;const dv=new DataView(m.buffer);dv.setUint32(n-4,l*8);dv.setUint32(n-8,Math.floor(l/536870912));const w=new Uint32Array(64);
    for(let o=0;o<n;o+=64){for(let i=0;i<16;i++)w[i]=dv.getUint32(o+i*4);for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(((a>>>7|a<<25)^(a>>>18|a<<14)^(a>>>3))+w[i-7]+((b>>>17|b<<15)^(b>>>19|b<<13)^(b>>>10))+w[i-16])>>>0;}
      let [A,B,C,D,E,F,G,Hh]=h;for(let i=0;i<64;i++){const t1=(Hh+((E>>>6|E<<26)^(E>>>11|E<<21)^(E>>>25|E<<7))+((E&F)^(~E&G))+K[i]+w[i])>>>0,t2=((((A>>>2|A<<30)^(A>>>13|A<<19)^(A>>>22|A<<10))+((A&B)^(A&C)^(B&C)))>>>0);Hh=G;G=F;F=E;E=(D+t1)>>>0;D=C;C=B;B=A;A=(t1+t2)>>>0;}
      h=h.map((x,i)=>(x+[A,B,C,D,E,F,G,Hh][i])>>>0);}
    const out=new Uint8Array(32);const ov=new DataView(out.buffer);h.forEach((x,i)=>ov.setUint32(i*4,x));return out.buffer;};
  const base=globalThis.crypto||{};
  Object.defineProperty(globalThis,"crypto",{value:{getRandomValues:base.getRandomValues?.bind(base),randomUUID:base.randomUUID?.bind(base),subtle:{digest:async(_alg,data)=>sha(new Uint8Array(data.buffer?data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength):data))}},configurable:true});
}
const FILES=${JSON.stringify(files)};
const ANSWERS=${JSON.stringify(answers)};
const store=new Map();
const panelSheets=[];
let currentRoom="room-A",askDelay=0;
const H={log:[],reads:0,writes:0,requests:0};
const EDITION={id:"beta",catalogBranch:"beta"},ADDON_ENGINE_VERSION=1,ZEROBOOK_VERSION="1.9.17-beta.7 harness";
const CARD_TYPES={fixed:"고정 설정",milestone:"이정표",spine:"핵심 서사",episode:"날짜별 에피소드",knowledge:"인지·비밀",place:"장소·조직",world:"세계관",event:"사건 로그",character:"인물 카드",relation:"인물 관계",item:"중요 물품",lore:"세계관 자료",keyword:"키워드북",thread:"미해결 떡밥",quote:"중요 대사",speech:"호칭·말투",state:"현재 상태",ooc:"OOC 보관함"};
const DIAG_ENUMS={reason:["response-format","storage-unavailable","api-auth-or-key","timeout","network","other"]};
const inChatFrame=false,encoder=new TextEncoder();
const now=()=>Date.now(),clone=v=>JSON.parse(JSON.stringify(v)),equalData=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const stripFence=t=>String(t).replace(/^\`\`\`(?:markdown|json)?\\s*|\\s*\`\`\`$/g,"").trim(),clean=s=>String(s||"").trim(),isOoc=s=>String(s||"").startsWith("[OOC]");
const archiveTurns=r=>r||[],emptyRoom=id=>({roomId:id,turns:[],cards:[],narrative:{text:"",stale:false}}),normalizeNarrative=n=>n||{text:"",stale:false};
const visibleCards=r=>r?.cards||[],memoryAvailability=v=>v||"active",knowledgeRows=()=>[];
const knowledgePeople=r=>[...new Set((r?.cards||[]).flatMap(c=>c.people||[]))];
const hostRoomId=()=>currentRoom;let archiveTab="addons";
const ensurePanel=()=>{},clearLauncherAlert=()=>{},refreshPanel=async()=>{},refreshInjectionWidget=async()=>{};
const getState=async()=>({rooms:{"room-A":{roomId:"room-A",roomName:"가상 테스트방",turns:[{user:"바닷가를 걷자",ai:"@가상 A: 좋아."}],cards:[{type:"character",title:"가상 A",people:["가상 A"],text:"조용한 성격"},{type:"character",title:"가상 B",people:["가상 B"],text:"밝은 성격"}],narrative:{text:"가상 인물들이 바닷가를 걷는다.",stale:false}}}});
const showToast=(m,e)=>{H.log.push((e?"ERR ":"")+m);};
const storageBackend=async()=>"gm";
const get=async(k,fb)=>{H.reads++;return store.has(k)?clone(store.get(k)):fb;};
const set=async(k,v)=>{H.writes++;store.set(k,clone(v));};
const deleteValue=async k=>{store.delete(k);};
const vaultRead=async()=>null,vaultWrite=async()=>{},vaultDelete=async()=>{};
const serializedMutation=async(_d,fn)=>fn();
const runtimeDiag=(ev,d)=>H.log.push("diag "+ev+" "+JSON.stringify(d||{}));
const request=async o=>{H.requests++;const rel=Object.keys(FILES).find(f=>o.url.endsWith("/"+f));await new Promise(r=>setTimeout(r,30));return rel?{status:200,responseText:FILES[rel]}:{status:404,responseText:""};};
const askAI=async(user,json,model,opts)=>{
  const p=Object.keys(ANSWERS).find(id=>(opts.systemPrompt||"").includes(id))||H.nextPreset;
  await new Promise((res,rej)=>{const t=setTimeout(res,askDelay);opts.signal?.addEventListener("abort",()=>{clearTimeout(t);rej(Object.assign(Error("cancelled"),{name:"AbortError"}));});});
  return JSON.stringify(ANSWERS[H.nextPreset||p]||{});
};
${notifyJs}
const zbNoticeState={items:new Map(),recent:[]};
${engine}
window.H=H;
window.H.store=store;
window.H.setRoom=r=>{currentRoom=r;addonEngineInst?.onRoomChange();};
window.H.setDelay=ms=>{askDelay=ms;};
window.H.boot=async()=>{
  for(const css of panelSheets){const st=document.createElement("style");st.textContent=css;document.head.append(st);}
  const ns=document.createElement("style");ns.textContent=${JSON.stringify(notifyCss)};document.head.append(ns);
  await initAddonEngine(document.getElementById("zlm-addon-engine"));
};
window.H.installAll=async()=>{
  const cat=await fetchAddonCatalog(true);
  for(const e of cat.presets)await installOfficialPreset(cat,e);
  await mutateAddon(null,async tx=>{const zl=ensureZeroLabState(tx.manifest);zl.enabled=true;zl.enabledIds=cat.presets.map(p=>p.id);});
  await addonEngineInst.refresh();
};
window.H.open=async id=>{H.nextPreset=id;const p=await addonRawRead("preset."+id);await addonEngineInst.openViewer(p);};
window.H.inst=()=>addonEngineInst;
window.H.gen=async id=>{
  const w=ms=>new Promise(r=>setTimeout(r,ms));await H.open(id);await w(300);
  const v=document.querySelector(".zae-viewer");[...v.querySelectorAll(".zae-vdock .zae-btn")].find(b=>b.classList.contains("primary")).click();await w(300);
  const run=[...document.querySelectorAll(".zae-sheet .zae-vdock .zae-btn")].find(b=>b.textContent==="생성"||b.textContent==="다시 생성");
  if(run&&!document.querySelector(".zae-sheet-bg").hidden)run.click();await w(500);
  return document.querySelectorAll(".zae-viewer .zae-recbar option").length;
};
window.H.notify=zbNotify;
</script></body></html>`;

const outDir = path.join(__dirname, "out");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "zerolab.html"), html);
console.log("wrote", path.join(outDir, "zerolab.html"), Math.round(html.length / 1024) + " KiB,", Object.keys(files).length, "files");
