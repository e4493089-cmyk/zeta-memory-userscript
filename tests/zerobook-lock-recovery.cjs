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
  let runs=0;
  await reject(api.serializedMutation("settings",async()=>{runs++;throw Error("failed")}));
  ok(runs===1&&await work()===7,"single execution and recovery");
  let block="verification-failed",latest;
  const deps={get:async()=>block,set:async(k,v)=>{block=v},safeCarrierId:Boolean,CARRIER_START:"[START]",CARRIER_END:"[END]",
    carrierFetch:async()=>"",parseRoomResponse:()=>({messages:[]}),carrierHistoryPlan:()=>({target:latest}),memoryDiag(){},carrierStep(){},carrierDifference:()=>""};
  const m=Function(...Object.keys(deps),cut("  function multiCarrier(","  function findCarrierCandidate(")+cut("  async function multiRecovery(","  function carrierReport(")+cut("  async function verifyCarrierPart(","  async function putCarrier(")+"return {multiCarrier,multiRecovery,confirmMultiTarget,verifyCarrierPart}")(...Object.values(deps));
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
  ok(await run(reply("three","c"))==="paused","stop on repeat failure");
  return "lock and recovery tests passed";
}
check(require("node:fs").readFileSync(__dirname+"/../zerobook.user.js","utf8")).then(console.log,e=>{console.error(e);process.exitCode=1});
