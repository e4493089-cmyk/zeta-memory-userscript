async function check(src){
  const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);if(i<0||j<i)throw Error(a);return src.slice(i,j)};
  const ok=(v,m)=>{if(!v)throw Error(m)};
  const reject=async p=>{let failed=false;try{await p}catch{failed=true}ok(failed,"expected rejection")};
  const events=[];
  const locks={async request(name,opts,cb){
    events.push("lock");const result=await cb({name});events.push("release");
    ok(result==="","no sandbox data crosses lock boundary");return result;
  }};
  const api=Function("navigator","const mutationQueues=new Map();"+cut("  function serializedMutation(","  function patchSettings(")+"return {serializedMutation,requestBookLock}")({userAgent:"Firefox/162",locks});
  const work=()=>api.serializedMutation("archive-state",async()=>{await new Promise(r=>setTimeout(r,2));events.push("write");return 7});
  const values=await Promise.all([work(),work()]);
  ok(values.join()==="7,7"&&events.join()==="lock,write,release,lock,write,release","lock lifetime");
  // v1.9.22: Android Firefox refuses the sandbox Promise the lock callback returns
  // ("Permission denied to access property then"). The work must still run exactly once,
  // its result must reach the caller, and later calls skip the unusable lock.
  {
    const denied=()=>Error('Permission denied to access property "then"');
    let lockCalls=0,writes=0;
    const ffAfter={async request(name,opts,cb){lockCalls++;const r=cb({name});void r;await Promise.resolve();throw denied();}};
    const a=Function("navigator","const mutationQueues=new Map();"+cut("  function serializedMutation(","  function patchSettings(")+"return {serializedMutation,requestBookLock}")({userAgent:"Firefox/162",locks:ffAfter});
    const save=()=>a.serializedMutation("archive-state",async()=>{writes++;return "saved"});
    ok(await save()==="saved"&&writes===1,"work that already ran returns its own result");
    ok(await save()==="saved"&&writes===2&&lockCalls===1,"later calls skip the refused lock");
    let beforeCalls=0,beforeWrites=0;
    const ffBefore={async request(){beforeCalls++;throw denied();}};
    const b=Function("navigator","const mutationQueues=new Map();"+cut("  function serializedMutation(","  function patchSettings(")+"return {serializedMutation,requestBookLock}")({userAgent:"Firefox/162",locks:ffBefore});
    const carrier=await b.requestBookLock(ffBefore,"zeta-memory-carrier:r",{mode:"exclusive",ifAvailable:true},lock=>{beforeWrites++;return lock?"ran":"busy"});
    ok(carrier==="ran"&&beforeWrites===1,"refused before the callback: run once with a fallback lock");
    const other={async request(){throw Error("AbortError")}};
    const c=Function("navigator","const mutationQueues=new Map();"+cut("  function serializedMutation(","  function patchSettings(")+"return {serializedMutation,requestBookLock}")({userAgent:"Firefox/162",locks:other});
    await reject(c.requestBookLock(other,"x",{},()=>"never"));
  }
  let runs=0;
  await reject(api.serializedMutation("settings",async()=>{runs++;throw Error("failed")}));
  ok(runs===1&&await work()===7,"single execution and recovery");
  let block="verification-failed",latest,clock=1000;
  const deps={get:async()=>block,set:async(k,v)=>{block=v},safeCarrierId:Boolean,CARRIER_START:"[START]",CARRIER_END:"[END]",
    carrierFetch:async()=>"",parseRoomResponse:()=>({messages:[]}),carrierHistoryPlan:()=>({target:latest}),memoryDiag(){},carrierStep(){},carrierDifference:()=>"",now:()=>clock};
  // Pull each helper by name so moved code does not change the slice.
  const fn=name=>{const a="function "+name+"(",i=src.indexOf(a);if(i<0)throw Error(a);let d=0,j=src.indexOf("{",src.indexOf(")",i));for(;j<src.length;j++){if(src[j]==="{")d++;else if(src[j]==="}"&&--d===0)break;}return (src.slice(i-6,i)==="async "?"async ":"")+src.slice(i,j+1)+"\n";};
  const names=["multiCarrier","carrierWire","sameSpeaker","sameBubbleText","sameMultiCarrier","sameCarrierPart","multiRecovery","confirmMultiTarget","verifyCarrierPart",
    "sameSnapshot","pluginData","pluginPayload","carrierAttachment","pluginResult","hasCarrierMetadata","snapshotTextTarget","keptChoices","choiceTextTarget",
    "keptAsset","keptInfoBox","keptExtra","infoBoxesIn","trailingInfoBoxes","trailingAssets","assetTextTarget","editableTarget","journalTextTarget","carrierTextDiff"];
  const m=Function(...Object.keys(deps),names.map(fn).join("")+"return {multiCarrier,multiRecovery,confirmMultiTarget,verifyCarrierPart}")(...Object.values(deps));
  const reply=(id,candidateId)=>({roomId:"r",id,candidateId,contents:[{type:"TEXT",position:"NARRATOR",text:"scene"},{type:"TEXT",position:"LEFT",speakerName:"A",text:"hello"}]});
  const old=reply("one","a"),fresh=reply("two","b"),run=(target,f=true)=>m.multiRecovery("r",target,f);
  ok(await run(old)==="blocked"&&await run(old)==="blocked","legacy and same reply");
  ok(await run(reply("one","b"))==="blocked"&&await run(reply("two","a"))==="blocked","same id or candidate");
  ok(await run(fresh,false)==="blocked"&&await run({...fresh,plugins:[1]})==="blocked","reroll and plugin");
  ok(await run(fresh)==="probe","new reply");
  const j={...m.multiCarrier(fresh),roomId:"r",messageId:"two",candidateId:"b",multiProbe:true,layout:6};
  latest=old;await reject(m.confirmMultiTarget({},j,()=>{}));
  latest=reply("two","b");latest.contents[1].speakerName="B";await reject(m.confirmMultiTarget({},j,()=>{}));
  latest=fresh;await m.confirmMultiTarget({},j,()=>{});
  await reject(m.verifyCarrierPart({...old,contents:[]},j,j.original,{},"verify-read"));
  // v1.9.1: a failed probe pauses the same reply for 60 s; a new reply may be probed again.
  ok(block.retryAfter===clock+60000&&block.messageId==="two","probe failure pause recorded");
  ok(await run(fresh)==="paused"&&await run(reply("two","x"))==="paused"&&await run(reply("x","b"))==="paused","same reply paused");
  ok(await run(reply("three","c"),false)==="paused","reroll paused");
  ok(await run(reply("three","c"))==="probe","new reply probed again");
  clock+=60001;
  ok(await run(fresh)==="blocked"&&await run(reply("three","c"))==="probe","pause expiry");
  return "lock and recovery tests passed";
}
check(require("node:fs").readFileSync(__dirname+"/../zerobook.user.js","utf8")).then(console.log,e=>{console.error(e);process.exitCode=1});
