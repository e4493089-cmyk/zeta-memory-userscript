async function check(s,i){
  function assert(ok,label){if(!ok)throw Error(label);}
  function cut(a,b,src=s){const x=src.indexOf(a),y=src.indexOf(b,x+1);assert(x>=0&&y>x,a);return src.slice(x,y);}
  new Function(s);new Function(i);
  let listener;
  const doc={dispatchEvent(e){listener?.(e);return !e.stopped},addEventListener(k,fn){listener=fn}};
  const claim=new Function("globalThis","document","Event",cut("  // The loader and standalone","  let frameRoomId"));
  const first={},second={};
  for(const world of [first,second])claim(world,doc,class{preventDefault(){this.stopped=true}});
  assert(first.__zetaLongMemoryV2Installed&&!second.__zetaLongMemoryV2Installed,"isolated duplicates");
  let calls=0;
  const base=async x=>{calls++;return x}, W={fetch:base};
  const api=new Function("W","setTimeout","clearTimeout",`
    const document={hidden:false},location={href:""},lifecycleRoute=()=>null,runtimeDiag=()=>{},diagnosticErrorName=()=>""; 
    class URL{} class Response{constructor(body,opts){this.status=opts.status}}
    ${cut("  let diagStage=","  let reportOpen=")}
    ${cut("  function installFetchHook()","  async function deriveKey(")}
    return {installFetchHook,fetchHookPresent,check(){hookRecoveryAt=0;return ensureFetchHook()}}
  `)(W,setTimeout,clearTimeout);
  api.installFetchHook();
  const inner=W.fetch,outer=async (...args)=>inner(...args);
  W.fetch=outer;await api.check();await api.check();
  assert(W.fetch===outer&&api.fetchHookPresent()&&calls===0,"nested wrapper preserved");
  assert(await W.fetch("ordinary")==="ordinary"&&calls===1,"single forwarding");
  W.fetch=base;await api.check();
  assert(W.fetch!==base&&api.fetchHookPresent(),"detached hook recovered");
  const before=calls;assert(await W.fetch("normal")==="normal"&&calls===before+1,"recovered forwarding");
  const version=new Function("code","const MAX_SOURCE=2097152;"+cut("  function sourceVersion(","  function requestCompat(",i)+"return sourceVersion(code)")(s);
  assert(version&&i.includes('MIN_COMPAT_CORE="1.8.101"'),"loader accepts core");
  const appended=[];
  const document={createElement:()=>({sheet:{}}),querySelector:()=>null,head:{append(node){node.isConnected=true;appended.push(node)}}};
  const style=new Function("document","const inChatFrame=false;"+cut("  const panelSheets=[]","  const archiveFontFaces")+"panelSheets.push('a','b');return ensurePanelStyle")(document);
  assert(!appended.length,"deferred styles");style();style();
  assert(appended.length===1&&appended[0].textContent==="a\nb","combined styles");
  const refresh=new Function("code","const MAX_SOURCE=2097152,MIN_COMPAT_CORE='1.8.101',loadRemote=async()=>code,nativeSet=async()=>{},CACHE='test';"+cut("  function sourceVersion(","  function requestCompat(",i)+cut("  async function refreshCache(","  function execute(",i)+"return refreshCache(null)");
  assert((await refresh(s)).version===version,"fresh cache");
  assert(await refresh(s.replace(version,"1.8.100")).then(()=>false,()=>true),"stale remote rejected");
  return "coexistence passed";
}
check(require("fs").readFileSync(__dirname+"/../zerobook.user.js","utf8"),require("fs").readFileSync(__dirname+"/../zerobook-ios-loader.user.js","utf8")).then(console.log).catch(e=>{console.error(e);process.exitCode=1});
