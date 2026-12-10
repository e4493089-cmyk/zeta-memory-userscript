// ==UserScript==
// @name         제로북 · iOS 로더
// @namespace    https://zeta-ai.io/zerobook-ios-loader
// @version      1.0.0
// @description  제로북 iOS 호환 로더 (페이지 접근을 지원하는 관리자 필요).
// @match        https://zeta-ai.io/*
// @match        https://frame.pingpong.ai/v*/index.html
// @run-at       document-start
// @inject-into  content
// @sandbox      JavaScript
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_info
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM.xmlHttpRequest
// @grant        GM.addStyle
// @grant        GM.registerMenuCommand
// @connect      raw.githubusercontent.com
// @connect      openrouter.ai
// @connect      generativelanguage.googleapis.com
// @connect      aiplatform.googleapis.com
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @connect      *.workers.dev
// @updateURL    https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/main/zerobook-ios-loader.user.js
// @downloadURL  https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/main/zerobook-ios-loader.user.js
// ==/UserScript==

(() => {
  "use strict";
  const SOURCE="https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/main/zerobook.user.js";
  const CACHE="zerobook.ios.loader.runtime.v1", MAX_SOURCE=2*1024*1024, UPDATE_INTERVAL=6*60*60*1000;
  const frame=location.origin==="https://frame.pingpong.ai";
  if(frame){
    if(window===top||!/^\/v\d+\/index\.html$/.test(location.pathname)||new URLSearchParams(location.hash.slice(1)).get("host")!=="https://zeta-ai.io")return;
  }else if(location.origin!=="https://zeta-ai.io"||window!==top)return;
  if(globalThis.__zerobookIOSLoaderStarted)return;
  globalThis.__zerobookIOSLoaderStarted=true;

  const modern=typeof GM!=="undefined"?GM:null;
  const nativeGet=typeof GM_getValue==="function"?GM_getValue:modern?.getValue?.bind(modern);
  const nativeSet=typeof GM_setValue==="function"?GM_setValue:modern?.setValue?.bind(modern);
  const nativeDelete=typeof GM_deleteValue==="function"?GM_deleteValue:modern?.deleteValue?.bind(modern);
  const nativeRequest=typeof GM_xmlhttpRequest==="function"?GM_xmlhttpRequest:modern?.xmlHttpRequest?.bind(modern);
  const nativeStyle=typeof GM_addStyle==="function"?GM_addStyle:modern?.addStyle?.bind(modern);
  const nativeMenu=typeof GM_registerMenuCommand==="function"?GM_registerMenuCommand:modern?.registerMenuCommand?.bind(modern);
  const info=typeof GM_info!=="undefined"?GM_info:modern?.info||{};
  const page=typeof unsafeWindow!=="undefined"?unsafeWindow:null;

  function notice(message){
    console.warn("[제로북 iOS 로더]",message);
    if(frame)return;
    const show=()=>{
      if(!document.body)return;
      let node=document.getElementById("zerobook-ios-loader-notice");
      if(!node){
        node=document.createElement("div");node.id="zerobook-ios-loader-notice";
        node.setAttribute("role","alert");
        node.style.cssText="position:fixed;bottom:calc(76px + env(safe-area-inset-bottom));left:12px;right:12px;max-width:480px;z-index:2147483647;margin:auto;background:#fff;border:1px solid #dfe5e8;border-radius:10px;padding:12px;color:#374151;font:13px/1.55 system-ui;box-shadow:0 4px 16px #0002;display:flex;gap:12px;align-items:center";
        const msg=document.createElement("span");msg.style.flex="1";node.append(msg);
        const close=document.createElement("button");close.type="button";close.textContent="닫기";close.style.cssText="border:0;border-radius:6px;background:#f1f3f5;padding:8px;color:#333;font:inherit";close.onclick=()=>node.remove();node.append(close);
        document.body.append(node);
      }
      node.firstElementChild.textContent="제로북 iOS · "+message;
    };
    if(document.body)show();else document.addEventListener("DOMContentLoaded",show,{once:true});
  }

  // Never expose privileged GM functions or credentials via DOM events/postMessage.
  // A content-only manager without real page access cannot safely run the current core.
  function capability(){
    if(!nativeGet||!nativeSet||!nativeDelete||!nativeRequest)return "GM 저장소 또는 외부 요청 권한을 지원하지 않는 관리자입니다.";
    if(!page)return "실제 페이지 접근(unsafeWindow)이 지원되지 않아 실행을 중단했습니다. 페이지 접근을 지원하는 관리자(예: Stay)에서 사용해 주세요.";
    try{if(typeof page.fetch!=="function"||!page.document||page.location.origin!==location.origin)return "실제 페이지에 접근할 수 없습니다.";}catch(_){return "실제 페이지 접근이 제한되었습니다.";}
    return "";
  }
  function sourceVersion(code){
    if(typeof code!=="string"||code.length>MAX_SOURCE||!code.startsWith("// ==UserScript=="))return "";
    const meta=code.slice(0,code.indexOf("// ==/UserScript==")+20);
    if(!/^\/\/ @name\s+제로북\s*$/m.test(meta)||!/^\/\/ @namespace\s+https:\/\/zeta-ai\.io\/\s*$/m.test(meta)||!code.includes("function installFetchHook()")||!code.includes("__zetaLongMemoryV2Installed"))return "";
    return meta.match(/^\/\/ @version\s+(\d+\.\d+\.\d+)\s*$/m)?.[1]||"";
  }
  function compareVersions(a,b){
    const aa=a.split(".").map(Number),bb=b.split(".").map(Number);
    for(let i=0;i<3;i++){if(aa[i]!==bb[i])return aa[i]-bb[i];}return 0;
  }
  function requestCompat(details){
    let done=false,handle;
    const finish=(kind,value)=>{if(done)return;done=true;try{details[kind]?.(value);}catch(e){console.error("[제로북 iOS] 요청 콜백 오류",e);}};
    const opts={...details,onload:r=>finish("onload",r),onerror:r=>finish("onerror",r),ontimeout:r=>finish("ontimeout",r),onabort:r=>finish("onabort",r)};
    try{
      handle=nativeRequest(opts);
      if(handle&&typeof handle.then==="function")handle.then(r=>{if(r&&typeof r.status!=="undefined")finish("onload",r);},e=>finish("onerror",e));
    }catch(e){finish("onerror",e);}
    return {abort(){try{handle?.abort?.();}finally{finish("onabort",{});}}};
  }
  function loadRemote(){
    return new Promise((resolve,reject)=>{
      let done=false,handle;
      const finish=(err,value)=>{if(done)return;done=true;clearTimeout(timer);err?reject(err):resolve(value);};
      const timer=setTimeout(()=>{finish(Error("원본 다운로드 시간 초과"));handle?.abort?.();},22000);
      handle=requestCompat({method:"GET",url:SOURCE+"?loader="+Date.now(),anonymous:true,responseType:"text",timeout:20000,
        onload:r=>{
          const code=typeof r?.responseText==="string"?r.responseText:r?.response;
          if(Number(r?.status)<200||Number(r?.status)>=300||!sourceVersion(code))finish(Error("원본 코드 확인 실패"));
          else finish(null,code);
        },
        onerror:()=>finish(Error("원본 다운로드 실패")),ontimeout:()=>finish(Error("원본 다운로드 시간 초과")),onabort:()=>finish(Error("원본 다운로드 중단"))
      });
    });
  }
  function styleCompat(css){
    const fallback=()=>{
      const el=document.createElement("style");el.textContent=String(css);
      const attach=()=>{(document.head||document.documentElement)?.append(el);};
      if(document.head||document.documentElement)attach();else document.addEventListener("DOMContentLoaded",attach,{once:true});
      return el;
    };
    if(!nativeStyle)return fallback();
    try{const result=nativeStyle(css);if(result&&typeof result.then==="function")result.catch(()=>fallback());return result;}catch(_){return fallback();}
  }
  function menuCompat(label,fn){
    if(!nativeMenu)return;
    try{const result=nativeMenu(label,fn);if(result&&typeof result.then==="function")result.catch(()=>{});return result;}catch(_){}
  }
  async function refreshCache(old){
    const code=await loadRemote(),version=sourceVersion(code);
    if(old&&compareVersions(version,sourceVersion(old.code))<0)throw Error("낮은 원본 버전으로 자동 전환하지 않습니다.");
    // Compile before replacing the cache; never run unrecognized or truncated source.
    new Function(code);
    const entry={code,version,checkedAt:Date.now()};
    await nativeSet(CACHE,entry);
    return entry;
  }
  function execute(code){
    if(!sourceVersion(code))throw Error("원본 코드 형식 불일치");
    if(page.__zetaLongMemoryFetchHook||globalThis.__zetaLongMemoryV2Installed){notice("제로북이 이미 실행 중입니다. 원본과 로더 중 하나만 켜 주세요.");return;}
    // Keep aliases lexical; do not assign GM capabilities to the webpage or globalThis.
    const run=new Function("GM_getValue","GM_setValue","GM_deleteValue","GM_xmlhttpRequest","GM_addStyle","GM_registerMenuCommand","GM_info","unsafeWindow","GM",code+"\n//# sourceURL="+SOURCE);
    run(nativeGet,nativeSet,nativeDelete,requestCompat,styleCompat,menuCompat,info,page,modern);
  }
  async function main(){
    const unsupported=capability();if(unsupported){notice(unsupported);return;}
    let cached=null;
    try{const row=await nativeGet(CACHE,null);if(row&&sourceVersion(row.code))cached=row;}catch(_){}
    if(cached){
      try{execute(cached.code);}catch(e){notice("저장된 원본 실행 실패 · "+(e?.message||"실행 환경 확인"));return;}
      // Cached runtime starts first. Updates apply on the next page load, never mid-chat.
      if(!frame&&Date.now()-Number(cached.checkedAt||0)>=UPDATE_INTERVAL)void refreshCache(cached).catch(()=>{});
    }else{
      let entry;try{entry=await refreshCache(null);}catch(e){notice(e?.message||"첫 실행에 실패했습니다.");return;}
      try{execute(entry.code);}catch(e){notice("원본 실행 실패 · "+(e?.message||"실행 환경 확인"));return;}
    }
    if(!frame)menuCompat("제로북 iOS · 원본 업데이트 확인",()=>{void refreshCache(cached).then(e=>notice("v"+e.version+" 확인 완료. 다음 새로고침부터 적용됩니다.")).catch(e=>notice(e?.message||"업데이트 실패"));});
    if(!frame&&!navigator.locks?.request)notice("브라우저 잠금 API 미지원 · 답변 자동 주입은 생략됩니다.");
  }
  void main().catch(e=>notice(e?.message||"초기화 실패"));
})();
