async function check(s){
  const slice=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<0)throw Error(a);return s.slice(i,j)};
  const code=slice("  function serializedMutation(","  function patchSettings(")+slice("  function mergeLastTurnInjection(","  async function observeComplete(")+slice("  async function observeComplete(","if(collectionError)throw collectionError;")+"if(collectionError)throw collectionError;}";
  function fixture(fault,gate){
    return new Function("fault","gate",`
      const navigator={},mutationQueues=new Map(),INJECTION_HISTORY_LIMIT=30,db={},done=[],errors=[];
      const now=()=>10,uid=()=>"uid",inChatFrame=false,hostRoomId=()=>"a",panelOpen=()=>true,archiveTab="injection";
      const lastTurnInjectionKey=id=>"L"+id,injectionHistoryKey=id=>"H"+id,get=async(k,d)=>db[k]??d;
      const run=async k=>{if(k===fault){if(gate)await gate;else throw Error(k)}done.push(k)};
      const set=async(k,v)=>{await run(k[0]);db[k]=v},refreshInjectionWidget=()=>run("W"),refreshInjectionHistory=()=>run("V");
      const queueMemoryDiag=(id,event,x)=>{if(event==="carrier-report-error")errors.push(x.reportStage);if(fault==="diag")throw Error("diagnostic")},diagReason=()=>"unknown";
      const pluginOnly=()=>false,messageTextParts=()=>{if(fault==="parse")throw Error("parse");return ["q"]},speakerAwareText=()=>"a",storeCompletedTurn=()=>run("C"),moveCarrier=()=>run("M");
      class TextDecoder{decode(x){return x||""}}
      const stream=()=>{let first=true;return {clone:()=>({body:{getReader:()=>({read:async()=>first?(first=false,{value:JSON.stringify({event:"CHAT_COMPLETE",requestMessage:{id:"q"},replyMessage:{id:"r"}})}):{done:true}})}})}};
      ${slice("  function memoryDiag(","  function queueMemoryDiag(")}
      ${code}
      const original=finishInjection;let pending;
      finishInjection=(...args)=>pending=original(...args);
      return {settled:()=>pending,db,done,errors,finish:finishInjection,clear:clearInjectionHistory,observe:u=>observeComplete(stream(),"a","",{},null,u)};
    `)(fault,gate)
  }
  const assert=(x,m)=>{if(!x)throw Error(m)},usage=(started=1)=>({attemptId:String(started),started,enabled:true,report:{a:1}});
  for(const [k,stage] of Object.entries({L:"latest-write",H:"history-write",W:"widget-view",V:"history-view"})){
    const f=fixture(k);await f.observe(usage());await f.settled();
    assert(f.done.sort().join("")==="CHLMVW".replace(k,"")&&f.errors.join()===stage,k);
  }
  for(const k of ["L","H"]){
    let release;const f=fixture(k,new Promise(r=>release=r)),u=usage();
    const p=f.observe(u);for(let i=0;i<40;i++)await Promise.resolve();
    assert(f.done.includes("C")&&f.done.includes("M")&&f.done.includes(k==="L"?"V":"W"),"slow "+k);
    release();await p;await f.finish("a",u);assert(u.recorded,"recorded");
  }
  const bad=fixture("parse");await bad.observe(usage()).catch(()=>{});await bad.settled();
  assert(bad.db.La?.replyId==="r"&&bad.db.Ha?.[0].replyId==="r"&&!bad.done.includes("M"),"confirmed id");
  const d=fixture("diag");await d.observe(usage());assert(d.done.includes("M"),"diagnostic isolation");
  const c=fixture("C");await c.observe(usage()).catch(()=>{});for(let i=0;i<40;i++)await Promise.resolve();
  assert(!c.done.includes("M")&&c.done.sort().join("")==="HLVW","collection guard");
  const f=fixture();await Promise.all([f.finish("a",usage(2)),f.finish("a",usage(1)),f.finish("a",usage(2))]);
  assert(f.db.La.started===2&&!f.db.La.report&&f.db.Ha.length===2&&f.db.Ha[0].report.a===1,"order");
  await Promise.all([f.finish("a",usage(3)),f.clear("a")]);assert(!f.db.Ha.length&&f.db.La.started===3,"clear");
  await f.finish("b",{...usage(),enabled:false});assert(!f.db.Hb&&f.db.Lb&&f.db.La.started===3,"disabled");
  return "ok";
}
check(require("node:fs").readFileSync("zerobook.user.js","utf8")).then(console.log,e=>{console.error(e);process.exitCode=1});
