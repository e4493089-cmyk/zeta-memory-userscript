async function check(s){
  const assert=(v,msg)=>{if(!v)throw Error(msg)};
  const cut=(a,b)=>{let i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i,a);return s.slice(i,j)};
  const env={};
  const fn=name=>{const a="function "+name+"(",i=s.indexOf(a);if(i<0)throw Error(a);let d=0,j=s.indexOf("{",s.indexOf(")",i));for(;j<s.length;j++){if(s[j]==="{")d++;else if(s[j]==="}"&&--d===0)break;}return (s.slice(i-6,i)==="async "?"async ":"")+s.slice(i,j+1)+"\n";};
  const api=new Function("env",[
    cut("  const CARRIER_START =","  const CARRIER_LIMITS"),
    cut("  const partialCarrierStart=","  function stripCarrierTail("),
    cut("  function sameMultiCarrier(","  function findCarrierCandidate("),
    ...["sameSpeaker","sameBubbleText","sameSnapshot","pluginData","pluginPayload","carrierAttachment","pluginResult","hasCarrierMetadata","snapshotTextTarget",
      "keptChoices","choiceTextTarget","keptAsset","keptInfoBox","keptExtra","infoBoxesIn","trailingInfoBoxes","trailingAssets","assetTextTarget","editableTarget","journalTextTarget"].map(fn),
    cut("  async function previousMatchingCarrier(","  async function prepareCarrier("),
    cut("  async function observeComplete(","  async function observeReroll("),
    'const get=async()=>env.old,parkedCarrierKey=()=>"",safeCarrierId=Boolean;',
    'const memoryDiag=()=>{},finishInjection=()=>{},pluginOnly=()=>false,messageTextParts=()=>[],speakerAwareText=()=>"",storeCompletedTurn=async()=>{env.stored=true};',
    'class TextDecoder{decode(v){return v||""}}',
    'function sample(){'+cut('    const lead="\\n\\n"+CARRIER_START','    const available=Math.min(limit-3')+'return lead+"비공개"+suffix}',
    'return {echoPause,previousMatchingCarrier,observeComplete,sample,hasPartialCarrier}'
  ].join("\n"))(env);
  const tail=api.sample();
  // The carrier header changed to the Korean reference notice; it must still be recognized.
  assert(tail.includes("현재 장면의 한국어 답변만 쓴다")&&api.hasPartialCarrier(tail)&&api.hasPartialCarrier(tail.slice(0,80)),"new prompt recognized");
  const prev={roomId:"r",id:"1",candidateId:"a",contents:[{type:"TEXT",text:"story"+tail}]},target={id:"3",candidateId:"b"};
  const rows=[prev,{sender:{type:"USER"}},target];
  env.old={phase:"verified",roomId:"r",messageId:"1",candidateId:"a",layout:5,original:"story",injected:"story"+tail};
  const match=()=>api.previousMatchingCarrier(rows,"r",target,tail);
  assert(await match(),"verified identical");
  assert(!await api.previousMatchingCarrier(rows,"r",target,tail.replace("비공개","변경")),"changed");
  env.old.phase="pending";assert(!await match(),"pending");env.old.phase="verified";
  prev.contents[0].text="edit"+tail;assert(!await match(),"edited");
  prev.contents[0].text="story"+tail;
  const pair=[{sender:{type:"USER"}},{roomId:"r",contents:[{text:"scene"}]}];
  const history=[prev,...pair,...pair,...pair,rows[1],target];
  assert(await api.previousMatchingCarrier(history,"r",target,tail),"four pairs");
  assert(!await api.previousMatchingCarrier([prev,...pair,...history.slice(1)],"r",target,tail),"expired");
  const echo={id:"1",candidateId:"a"};
  assert(api.echoPause([prev,...history],"r",echo,target),"pause in window");
  assert(!api.echoPause([prev,...history],"other",echo,target),"room scope");
  assert(!api.echoPause([prev,...history,...pair],"r",echo,target),"resume after window");
  assert(!api.echoPause([prev],"r",{...echo,candidateId:"b"},target),"candidate switch");
  assert(api.echoPause([],"r",null,prev),"already marked target");
  let reads=0,cancelled=false;
  const reader={read:async()=>{assert(!reads++,"waited for EOF");return {value:JSON.stringify({event:"CHAT_COMPLETE",requestMessage:{id:"u"},replyMessage:{id:"r"}})+"\n"}},cancel:async()=>{cancelled=true}};
  await api.observeComplete({clone:()=>({body:{getReader:()=>reader}})},"r","",null);
  assert(env.stored&&cancelled,"finish at complete");
  return "latency checks passed";
}
check(require("node:fs").readFileSync(__dirname+"/../zerobook.user.js","utf8")).then(console.log,e=>{console.error(e);process.exitCode=1});
