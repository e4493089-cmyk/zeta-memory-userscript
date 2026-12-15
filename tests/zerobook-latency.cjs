async function check(s){
  const assert=(v,msg)=>{if(!v)throw Error(msg)};
  const cut=(a,b)=>{let i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i,a);return s.slice(i,j)};
  const env={};
  const api=new Function("env",[
    cut("  const CARRIER_START =","  const CARRIER_LIMITS"),
    cut("  const partialCarrierStart=","  function stripCarrierTail("),
    cut("  function sameMultiCarrier(","  function findCarrierCandidate("),
    cut("  async function previousMatchingCarrier(","  async function prepareCarrier("),
    cut("  async function observeComplete(","  async function observeReroll("),
    'const get=async()=>env.old,parkedCarrierKey=()=>"",safeCarrierId=Boolean;',
    'const memoryDiag=()=>{},finishInjection=()=>{},pluginOnly=()=>false,messageTextParts=()=>[],speakerAwareText=()=>"",storeCompletedTurn=async()=>{env.stored=true};',
    'class TextDecoder{decode(v){return v||""}}',
    'function sample(){'+cut('    const lead="\\n\\n"+CARRIER_START','    const available=Math.min(limit-3')+'return lead+"비공개"+suffix}',
    'return {previousMatchingCarrier,observeComplete,sample,hasPartialCarrier}'
  ].join("\n"))(env);
  const tail=api.sample();
  assert(tail.includes("즉시 답변을 끝낸다")&&api.hasPartialCarrier(tail),"new prompt recognized");
  const prev={roomId:"r",id:"1",candidateId:"a",contents:[{type:"TEXT",text:"story"+tail}]},target={id:"3",candidateId:"b"};
  const rows=[prev,{sender:{type:"USER"}},target];
  env.old={phase:"verified",roomId:"r",messageId:"1",candidateId:"a",layout:5,original:"story",injected:"story"+tail};
  const match=()=>api.previousMatchingCarrier(rows,"r",target,tail);
  assert(await match(),"verified identical");
  assert(!await api.previousMatchingCarrier(rows,"r",target,tail.replace("비공개","변경")),"changed");
  env.old.phase="pending";assert(!await match(),"pending");env.old.phase="verified";
  prev.contents[0].text="edit"+tail;assert(!await match(),"edited");
  let reads=0,cancelled=false;
  const reader={read:async()=>{assert(!reads++,"waited for EOF");return {value:JSON.stringify({event:"CHAT_COMPLETE",requestMessage:{id:"u"},replyMessage:{id:"r"}})+"\n"}},cancel:async()=>{cancelled=true}};
  await api.observeComplete({clone:()=>({body:{getReader:()=>reader}})},"r","",null);
  assert(env.stored&&cancelled,"finish at complete");
  return "latency checks passed";
}
check(require("node:fs").readFileSync(__dirname+"/../zerobook.user.js","utf8")).then(console.log,e=>{console.error(e);process.exitCode=1});
