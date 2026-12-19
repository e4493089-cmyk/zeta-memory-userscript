// ==UserScript==
// @name         제로북 Beta · iOS 로더
// @namespace    https://zeta-ai.io/zerobook-ios-loader-beta
// @version      1.1.6-beta.1
// @description  제로북 iOS 호환 로더 (Userscripts 격리 영역 릴레이 / Stay 직접 접근).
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
// @updateURL    https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/beta/zerobook-ios-loader-beta.user.js
// @downloadURL  https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/beta/zerobook-ios-loader-beta.user.js
// ==/UserScript==

(() => {
  "use strict";
  const SOURCE="https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/beta/zerobook-beta.user.js";
  const MIN_COMPAT_CORE="1.8.101";
  const CACHE="zerobook.ios.loader.beta.runtime.v1", MAX_SOURCE=2*1024*1024, UPDATE_INTERVAL=6*60*60*1000;
  const frame=location.origin==="https://frame.pingpong.ai";
  if(frame){
    if(window===top||!/^\/v\d+\/index\.html$/.test(location.pathname)||new URLSearchParams(location.hash.slice(1)).get("host")!=="https://zeta-ai.io")return;
  }else if(location.origin!=="https://zeta-ai.io"||window!==top)return;
  if(globalThis.__zerobookIOSLoaderStarted||globalThis.__zetaLongMemoryV2Installed||
     !document.dispatchEvent(new Event("zerobook:claim-runtime:v2",{cancelable:true})))return;
  globalThis.__zerobookIOSLoaderStarted=true;

  const modern=typeof GM!=="undefined"?GM:null;
  const nativeGet=typeof GM_getValue==="function"?GM_getValue:modern?.getValue?.bind(modern);
  const nativeSet=typeof GM_setValue==="function"?GM_setValue:modern?.setValue?.bind(modern);
  const nativeDelete=typeof GM_deleteValue==="function"?GM_deleteValue:modern?.deleteValue?.bind(modern);
  const nativeRequest=typeof GM_xmlhttpRequest==="function"?GM_xmlhttpRequest:modern?.xmlHttpRequest?.bind(modern);
  const nativeStyle=typeof GM_addStyle==="function"?GM_addStyle:modern?.addStyle?.bind(modern);
  const nativeMenu=typeof GM_registerMenuCommand==="function"?GM_registerMenuCommand:modern?.registerMenuCommand?.bind(modern);
  const info=typeof GM_info!=="undefined"?GM_info:modern?.info||{};
  let page=typeof unsafeWindow!=="undefined"?unsafeWindow:null;
  let isolatedRelay=null,manualOnly=false;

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


  // The page receives no GM functions, stored data, API keys or privileged request API.
  // Only the site's own narrowly scoped chat fetches cross the isolated-world boundary.
  function relayRoute(raw,method){
    try{
      const u=new URL(raw,location.href),p=u.pathname.split("/").filter(Boolean);
      const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
      if(!["https://api.zeta-ai.io","https://frame.pingpong.ai"].includes(u.origin)||p[0]!=="v1"||p[1]!=="rooms"||!id(p[2]))return false;
      if(location.origin==="https://zeta-ai.io"&&location.pathname.match(/\/rooms\/([^/?#]+)/)?.[1]!==p[2])return false;
      if(method==="POST"&&p[3]==="messages"&&p[4]==="stream"&&p.length===5)return true;
      if(method==="POST"&&p[3]==="messages"&&id(p[4])&&p[5]==="candidates"&&p[6]==="stream"&&p.length===7)return true;
      if(method==="DELETE"&&p[3]==="room-messages"&&p.length===4)return true;
      return p[3]==="messages"&&["PUT","PATCH","DELETE"].includes(method)&&p.length>=4&&p.length<=8;
    }catch(_){return false;}
  }
  function pageRelayBootstrap(token,route){
    "use strict";
    const protocol="zerobook-ios-relay-v1", origin=location.origin;
    if(typeof window.fetch!=="function"||window.__zetaLongMemoryFetchHook||window.__zerobookIOSPageRelay)return;
    const native=window.fetch.bind(window);
    let ready=false,probeSequence=0;
    const probeRequests=new Map();
    async function verifyHook(){
      // A later script may wrap fetch without removing this hook. Test the real call chain.
      const marker="data:text/plain,zerobook-ios-probe-"+token+"-"+(++probeSequence);
      let reached=false;
      probeRequests.set(marker,()=>{reached=true;});
      try{
        await Promise.race([Promise.resolve().then(()=>window.fetch(marker)).then(r=>{try{void r.body?.cancel().catch(()=>{});}catch(_){}}).catch(()=>{}),new Promise(r=>setTimeout(r,700))]);
      }finally{probeRequests.delete(marker);}
      tell("health",{ok:reached});
    }
    function sceneRequest(roomId){
      for(const el of document.querySelectorAll("iframe")){
        let u;try{u=new URL(el.src,location.href);}catch(_){continue;}
        if(u.origin!=="https://frame.pingpong.ai"||!/^\/v\d+\/index\.html$/.test(u.pathname))continue;
        for(let node=el;node;node=node.parentElement){
          const key=Object.keys(node).find(k=>k.startsWith("__reactFiber$"));
          for(let f=key&&node[key],depth=0;f&&depth<80;f=f.return,depth++){
            const p=f.memoizedProps;
            if(p?.roomId===roomId&&typeof p.request==="function"&&typeof p.src==="string"&&p.src.startsWith("https://frame.pingpong.ai/"))return p.request;
          }
        }
      }
      return null;
    }
    async function readScene(m,port){
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
      port.onmessage=e=>{if(e.data?.type==="cancel")controller.abort();};
      const reply=v=>{try{port.postMessage(v);}catch(_){}};
      try{
        const u=new URL(String(m.path||""),origin),p=u.pathname.match(/^\/v1\/rooms\/([A-Za-z0-9_-]{1,100})\/(messages|bookmarks)$/);
        if(origin!=="https://zeta-ai.io"||u.origin!==origin||!p||location.pathname.match(/\/rooms\/([^/?#]+)/)?.[1]!==p[1]||[...u.searchParams.keys()].some(k=>!["limit","cursor"].includes(k))||u.searchParams.get("limit")!=="50"||(u.searchParams.get("cursor")||"").length>2000)throw Error("invalid-route");
        const request=sceneRequest(p[1]);
        if(!request){reply({ok:false,reason:"scene-not-found"});return;}
        const response=await request({path:u.pathname+u.search,method:"GET",headers:{Accept:"application/json"}},{signal:controller.signal,redirect:"error"});
        if(location.pathname.match(/\/rooms\/([^/?#]+)/)?.[1]!==p[1])throw Error("room-changed");
        const reader=response.body?.getReader();let text="",bytes=0;
        if(reader){
          const dec=new TextDecoder();
          try{for(;;){const x=await reader.read();if(x.done)break;bytes+=x.value.byteLength;if(bytes>16*1024*1024){void reader.cancel().catch(()=>{});throw Error("response-too-large");}text+=dec.decode(x.value,{stream:true});}text+=dec.decode();}
          finally{try{reader.releaseLock();}catch(_){}}
        }else{text=await response.text();if(text.length>16*1024*1024)throw Error("response-too-large");}
        reply({ok:true,status:response.status,text});
      }catch(e){reply({ok:false,reason:e?.name==="AbortError"?"timeout":"request-failed"});}
      finally{clearTimeout(timer);port.close();}
    }
    const tell=(type,extra={})=>window.postMessage({protocol,token,type,...extra},origin);
    window.addEventListener("message",e=>{
      const m=e.data;
      if(e.source!==window||e.origin!==origin||m?.protocol!==protocol||m.token!==token)return;
      if(m.type==="ready"){ready=true;void verifyHook();}
      if(m.type==="probe")void verifyHook();
      if(m.type==="scene-read"&&e.ports?.[0])void readScene(m,e.ports[0]);
      if(m.type==="disable")ready=false;
    });
    async function hook(input,init){
      const probe=typeof input==="string"&&probeRequests.get(input);
      if(probe){probe();return new Response("",{status:200});}
      if(!ready)return native(input,init);
      let url,method,body,headers,credentials,mode;
      try{
        url=new URL(typeof input==="string"?input:input?.url||String(input),location.href).href;
        method=String(init?.method||input?.method||"GET").toUpperCase();
        if(!route(url,method))return native(input,init);
        if(typeof init?.body==="string")body=init.body;
        else if(init?.body!=null)return native(input,init);
        else if(typeof input?.clone==="function"&&input.body!=null)body=await input.clone().text();
        if(typeof body==="string"&&body.length>262144)return native(input,init);
        headers=Array.from(new Headers(init?.headers||input?.headers||{}));
        if(headers.length>80||headers.some(([k,v])=>k.length>256||v.length>16384))return native(input,init);
        credentials=init?.credentials||input?.credentials||"same-origin";
        mode=init?.mode||input?.mode||"cors";
        if(typeof MessageChannel!=="function")return native(input,init);
      }catch(_){return native(input,init);}
      return new Promise((resolve,reject)=>{
        const channel=new MessageChannel(),port=channel.port1;
        let started=false,reader=null,stopped=false;
        const close=()=>{try{port.close();}catch(_){}};
        const send=(m)=>{try{port.postMessage(m);return true;}catch(_){return false;}};
        async function forward(nextBody,relay){
          if(started)return;started=true;clearTimeout(timer);
          let next=init;
          if(relay&&typeof nextBody==="string"&&nextBody!==body&&nextBody.length<=262144&&method==="POST")next={...init,body:nextBody};
          try{
            const response=await native(input,next);
            if(!relay){close();resolve(response);return;}
            let copy=null;try{copy=response.clone();}catch(_){}
            send({type:"response",status:response.status,statusText:response.statusText,hasBody:!!copy?.body});
            resolve(response);
            if(!copy?.body){send({type:"end"});close();return;}
            reader=copy.body.getReader();let bytes=0;
            try{
              while(!stopped){
                const part=await reader.read();if(part.done){send({type:"end"});break;}
                bytes+=part.value.byteLength;
                if(bytes>32*1024*1024){send({type:"stream-error"});void reader.cancel().catch(()=>{});break;}
                if(!send({type:"chunk",value:part.value})){void reader.cancel().catch(()=>{});break;}
              }
            }catch(_){send({type:"stream-error"});}
            finally{try{reader.releaseLock();}catch(_){}close();}
          }catch(e){send({type:"error",name:e?.name==="AbortError"?"AbortError":"Error"});close();reject(e);}
        }
        const timer=setTimeout(()=>{if(!started){send({type:"error",name:"TimeoutError"});void forward(undefined,false);}},60000);
        port.onmessage=e=>{
          const m=e.data;
          if(m?.type==="go")void forward(m.body,true);
          else if(m?.type==="bypass")void forward(undefined,false);
          else if(m?.type==="stop"){stopped=true;try{void reader?.cancel().catch(()=>{});}catch(_){}}
        };
        try{window.postMessage({protocol,token,type:"request",url,method,body,headers,credentials,mode},origin,[channel.port2]);}
        catch(_){void forward(undefined,false);}
      });
    }
    try{
      window.fetch=hook;
      if(window.fetch!==hook)return;
      // Non-privileged marker only; the isolated runtime has its own installation flag.
      window.__zerobookIOSPageRelay=true;
      tell("installed",{ok:true});
    }catch(_){}
  }
  function installIsolatedRelay(){
    const protocol="zerobook-ios-relay-v1",origin=location.origin;
    const token=Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16)).join("-");
    const pending=new WeakMap(),nativeFetch=window.fetch.bind(window);
    function requestScene(details,options={}){
      return new Promise((resolve,reject)=>{
        if(!installed){reject(Error("제타 API 연결을 찾지 못했어요. 페이지 릴레이 미설치"));return;}
        const channel=new MessageChannel(),port=channel.port1,signal=options.signal;
        let done=false;
        const finish=(e,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener("abort",cancel);port.close();e?reject(e):resolve(value);};
        const cancel=()=>{try{port.postMessage({type:"cancel"});}catch(_){}finish(Error("제타 대화 조회 시간 초과"));};
        const timer=setTimeout(cancel,19000);
        if(signal?.aborted){cancel();return;}
        signal?.addEventListener("abort",cancel,{once:true});
        port.onmessage=e=>{
          const m=e.data;
          if(m?.ok!==true){finish(Error(m?.reason==="scene-not-found"?"제타 API 연결을 찾지 못했어요. 페이지 내부 조회 연결 미발견":"제타 대화 조회 연결 실패 · "+(m?.reason==="timeout"?"시간 초과":"페이지 조회 실패")));return;}
          try{if(!Number.isInteger(m.status)||m.status<200||m.status>599||typeof m.text!=="string"||m.text.length>16*1024*1024)throw Error("제타 조회 응답 형식 오류");finish(null,new Response([204,205,304].includes(m.status)?null:m.text,{status:m.status}));}catch(e){finish(e);}
        };
        try{window.postMessage({protocol,token,type:"scene-read",path:details?.path},origin,[channel.port2]);}catch(e){finish(e);}
      });
    }
    const relayPage={document,location,__zerobookIOSSceneRequest:requestScene,fetch(input,init){
      const remote=input&&typeof input==="object"?pending.get(input):null;
      if(remote)return remote(init);
      // Auxiliary carrier requests use ordinary browser fetch, not privileged GM requests.
      return nativeFetch(input,init);
    }};
    let installed=false,active=false,resolveReady,healthFailed=false,healthTimer;
    const ready=new Promise(r=>{resolveReady=r;});
    const post=type=>window.postMessage({protocol,token,type},origin);
    const announce=ok=>{
      if(ok||healthFailed)return;
      healthFailed=true;active=false;clearTimeout(healthTimer);
      try{post("disable");}catch(_){}
      // Never report an isolated-world hook as a working page hook.
      relayPage.__zetaLongMemoryFetchHook=false;
      relayPage.fetch=undefined;
      notice("실제 페이지 후킹 경로가 확인되지 않았습니다. 자동 주입은 중단됩니다. 대화 조회 연결은 별도로 검사합니다.");
    };
    function handle(e){
      const m=e.data;
      if(e.source!==window||e.origin!==origin||m?.protocol!==protocol||m.token!==token)return;
      if(m.type==="installed"&&m.ok===true){installed=true;resolveReady(true);return;}
      if(m.type==="health"){clearTimeout(healthTimer);if(active)announce(m.ok===true);return;}
      if(m.type!=="request")return;
      const port=e.ports?.[0];if(!port)return;
      const failOpen=()=>{try{port.postMessage({type:"bypass"});port.close();}catch(_){}};
      if(!active||!relayRoute(m.url,m.method)||!Array.isArray(m.headers)||m.headers.length>80||
        !m.headers.every(x=>Array.isArray(x)&&x.length===2&&typeof x[0]==="string"&&x[0].length<=256&&typeof x[1]==="string"&&x[1].length<=16384)||
        (m.body!==undefined&&(typeof m.body!=="string"||m.body.length>262144))){failOpen();return;}
      let input,init;
      try{
        input={url:m.url,method:m.method,headers:new Headers(m.headers),credentials:["omit","same-origin","include"].includes(m.credentials)?m.credentials:"same-origin",mode:["cors","same-origin","no-cors"].includes(m.mode)?m.mode:"cors"};
        init={method:input.method,headers:input.headers,credentials:input.credentials,mode:input.mode,...(m.body===undefined?{}:{body:m.body})};
      }catch(_){failOpen();return;}
      let began=false,settled=false,controller=null,resolveResponse,rejectResponse,timeout,streamTimeout,bytes=0;
      const close=()=>{clearTimeout(timeout);clearTimeout(streamTimeout);try{port.close();}catch(_){}};
      const fail=()=>{
        const err=Error("페이지 대화 응답 전달 중단");
        if(!settled){settled=true;rejectResponse?.(err);}
        else if(controller){try{controller.error(err);}catch(_){}}
        close();
      };
      function armStream(){clearTimeout(streamTimeout);streamTimeout=setTimeout(()=>{try{port.postMessage({type:"stop"});}catch(_){}fail();},120000);}
      pending.set(input,next=>new Promise((resolve,reject)=>{
        if(began){reject(Error("중복 페이지 요청 차단"));return;}
        began=true;resolveResponse=resolve;rejectResponse=reject;
        timeout=setTimeout(fail,120000);
        port.onmessage=ev=>{
          const v=ev.data;
          if(v?.type==="response"&&!settled){
            clearTimeout(timeout);
            try{
              const status=Number(v.status);
              if(!Number.isInteger(status)||status<200||status>599)throw Error("응답 상태 확인 실패");
              const hasBody=v.hasBody===true&&![204,205,304].includes(status);
              const body=hasBody?new ReadableStream({start(c){controller=c;},cancel(){try{port.postMessage({type:"stop"});}catch(_){}close();}}):null;
              const response=new Response(body,{status,statusText:String(v.statusText||"").slice(0,120)});
              settled=true;resolve(response);
              if(hasBody)armStream();else close();
            }catch(_){fail();}
          }else if(v?.type==="chunk"&&controller){
            const part=v.value;
            if(!(part instanceof Uint8Array)){fail();return;}
            bytes+=part.byteLength;if(bytes>32*1024*1024){fail();return;}
            try{controller.enqueue(part);armStream();}catch(_){fail();}
          }else if(v?.type==="end"&&settled){try{controller?.close();}catch(_){}close();}
          else if(v?.type==="error"||v?.type==="stream-error")fail();
        };
        try{port.postMessage({type:"go",body:typeof next?.body==="string"?next.body:undefined});}catch(_){fail();}
      }));
      Promise.resolve().then(()=>relayPage.fetch(input,init)).catch(()=>{}).finally(()=>{
        pending.delete(input);
        if(!began)failOpen();
      });
    }
    window.addEventListener("message",handle);
    const inject=()=>{
      const root=document.head||document.documentElement;if(!root)return false;
      const script=document.createElement("script");
      const nonce=document.querySelector("script[nonce]")?.nonce;if(nonce)script.nonce=nonce;
      script.textContent="("+pageRelayBootstrap.toString()+")("+JSON.stringify(token)+",("+relayRoute.toString()+"));";
      try{root.appendChild(script);return true;}catch(_){return false;}finally{script.remove();}
    };
    if(!inject()){
      const observer=new MutationObserver(()=>{if(inject())observer.disconnect();});
      observer.observe(document,{childList:true,subtree:true});
      setTimeout(()=>observer.disconnect(),2500);
    }
    setTimeout(()=>resolveReady(installed),2500);
    return {page:relayPage,ready,activate(){
      if(!installed){relayPage.fetch=undefined;return false;}
      active=typeof relayPage.fetch==="function"&&relayPage.__zetaLongMemoryFetchHook===true;
      if(!active)return false;
      const check=type=>{
        if(!active)return;
        clearTimeout(healthTimer);healthTimer=setTimeout(()=>announce(false),3000);
        try{post(type);}catch(_){announce(false);}
      };
      check("ready");
      const probe=()=>check("probe");
      window.addEventListener("pageshow",probe);
      document.addEventListener("visibilitychange",()=>{if(!document.hidden)probe();});
      setTimeout(probe,1500);setTimeout(probe,5000);
      return true;
    },manual(){active=false;clearTimeout(healthTimer);relayPage.fetch=undefined;}};
  }

  // GM capabilities stay in the manager's isolated world.
  function capability(){
    if(!nativeGet||!nativeSet||!nativeDelete||!nativeRequest)return "GM 저장소 또는 외부 요청 권한을 지원하지 않는 관리자입니다.";
    if(page)try{if(typeof page.fetch!=="function"||!page.document||page.location.origin!==location.origin)page=null;}catch(_){page=null;}
    return "";
  }
  function sourceVersion(code){
    if(typeof code!=="string"||code.length>MAX_SOURCE||!code.startsWith("// ==UserScript=="))return "";
    const end=code.indexOf("// ==/UserScript==");
    if(end<0)return "";
    const meta=code.slice(0,end),contract=code.match(/^\/\/ zerobook-ios-bridge-v(\d+)\s*$/m);
    if(contract){
      if(contract[1]!=="1"||!code.trimEnd().endsWith("// zerobook-core-end-v1"))return "";
    }else if(!code.includes("function installFetchHook()"))return "";
    if(!/^\/\/ @name\s+제로북 Beta\s*$/m.test(meta)||!/^\/\/ @namespace\s+https:\/\/zeta-ai\.io\/zerobook-beta\s*$/m.test(meta)||!code.includes("__zetaLongMemoryV2Installed"))return "";
    return meta.match(/^\/\/ @version\s+(\d+\.\d+\.\d+(?:-beta\.\d+)?)\s*$/m)?.[1]||"";
  }
  function compareVersions(a,b){
    const aa=a.split("-")[0].split(".").map(Number),bb=b.split("-")[0].split(".").map(Number);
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
    // Userscripts GM.addStyle may resolve without attaching a stylesheet to the page.
    // Install DOM styles directly in isolated mode; GM is a fallback for CSP-blocked sheets.
    if(isolatedRelay){
      const el=fallback();const verify=()=>{if(el.sheet)return;try{const p=nativeStyle?.(css);if(p&&typeof p.catch==="function")p.catch(()=>{});}catch(_){}};
      if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",verify,{once:true});else verify();
      return el;
    }
    if(!nativeStyle)return fallback();
    try{const result=nativeStyle(css);if(result&&typeof result.then==="function")result.catch(()=>fallback());return result;}catch(_){return fallback();}
  }
  function menuCompat(label,fn){
    if(!nativeMenu)return;
    try{const result=nativeMenu(label,fn);if(result&&typeof result.then==="function")result.catch(()=>{});return result;}catch(_){}
  }
  async function refreshCache(old){
    const code=await loadRemote(),version=sourceVersion(code);
    if(compareVersions(version,MIN_COMPAT_CORE)<0)throw Error("배포 서버에 최신 원본이 아직 반영되지 않았습니다. 잠시 후 새로고침해 주세요.");
    if(old&&compareVersions(version,sourceVersion(old.code))<0)throw Error("낮은 원본 버전으로 자동 전환하지 않습니다.");
    // Compile before replacing the cache; never run unrecognized or truncated source.
    new Function(code);
    const entry={code,version,checkedAt:Date.now()};
    try{await nativeSet(CACHE,entry);}catch(_){notice("원본 캐시 저장 실패 · 이번 화면에는 내려받은 버전을 사용합니다.");entry.unsaved=true;}
    return entry;
  }
  function execute(code){
    if(!sourceVersion(code))throw Error("원본 코드 형식 불일치");
    if(page.__zetaLongMemoryFetchHook||globalThis.__zetaLongMemoryV2Installed||!document.dispatchEvent(new Event("zerobook:claim-runtime:v2",{cancelable:true})))return false;
    const readScene=isolatedRelay&&typeof page.__zerobookIOSSceneRequest==="function"?page.__zerobookIOSSceneRequest:null;
    // Legacy cached cores have no injection point other than the original declaration.
    if(readScene&&!/^\/\/ zerobook-ios-bridge-v1\s*$/m.test(code)){
      const signature="function findSceneRequest(roomId) {";
      if(code.includes(signature))code=code.replace(signature,signature+"\n    if(typeof W.__zerobookIOSSceneRequest==='function')return W.__zerobookIOSSceneRequest;");
      else if(!code.includes("__zerobookIOSSceneRequest"))console.warn("[제로북 iOS] 조회 연결 호환 지점 미발견");
    }
    // Keep aliases lexical; do not assign GM capabilities to the webpage or globalThis.
    const run=new Function("GM_getValue","GM_setValue","GM_deleteValue","GM_xmlhttpRequest","GM_addStyle","GM_registerMenuCommand","GM_info","unsafeWindow","GM","__zerobookSceneV1",code+"\n//# sourceURL="+SOURCE);
    run(nativeGet,nativeSet,nativeDelete,requestCompat,styleCompat,menuCompat,info,page,modern,readScene);
    return true;
  }
  async function main(){
    const unsupported=capability();if(unsupported){notice(unsupported);return;}
    if(!page){
      try{isolatedRelay=installIsolatedRelay();page=isolatedRelay.page;}catch(_){page={document,location};manualOnly=true;}
    }
    let cached=null;
    try{const row=await nativeGet(CACHE,null);if(row&&sourceVersion(row.code))cached=row;}catch(_){}
    if(isolatedRelay&&!(await isolatedRelay.ready)){isolatedRelay.manual();manualOnly=true;}
    // New loader installs must not silently start a pre-compatibility runtime for six hours.
    const outdated=cached&&compareVersions(sourceVersion(cached.code),MIN_COMPAT_CORE)<0;
    if(!cached||outdated){
      try{cached=await refreshCache(cached);}
      catch(e){
        if(!cached){notice(e?.message||"첫 실행에 실패했습니다.");return;}
        notice("최신 원본을 받지 못해 저장된 v"+sourceVersion(cached.code)+"로 시작합니다.");
      }
    }
    // Let sibling content scripts finish their synchronous bootstrap first.
    await new Promise(resolve=>setTimeout(resolve,0));
    try{if(!execute(cached.code))return;}catch(e){notice("원본 실행 실패 · "+(e?.message||"실행 환경 확인"));return;}
    if(!frame&&!outdated&&Date.now()-Number(cached.checkedAt||0)>=UPDATE_INTERVAL)void refreshCache(cached).catch(()=>{});
    if(isolatedRelay&&!manualOnly&&!isolatedRelay.activate())manualOnly=true;
    if(manualOnly)notice("페이지 후킹이 지원되지 않거나 차단되었습니다. 자동 주입은 중단됩니다. 대화 조회 오류는 상세 진단에서 확인해 주세요.");
    if(!frame)menuCompat("제로북 Beta iOS · 원본 업데이트 확인",()=>{void refreshCache(cached).then(e=>{if(!e.unsaved)notice("v"+e.version+" 확인 완료. 다음 새로고침부터 적용됩니다.");}).catch(e=>notice(e?.message||"업데이트 실패"));});
    if(!frame&&!manualOnly&&!navigator.locks?.request)notice("브라우저 잠금 API 미지원 · 답변 자동 주입은 생략됩니다.");
  }
  void main().catch(e=>notice(e?.message||"초기화 실패"));
})();
