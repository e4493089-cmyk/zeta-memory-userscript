async function check(s){
  const cut=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<i)throw Error(a);return s.slice(i,j)};
  const assert=(v,name)=>{if(!v)throw Error(name)};
  const env={db:{},writes:[],events:[],latest:null,enabled:true};
  // Pull helpers by name so moved code does not change the slice.
  const fn=name=>{const a="function "+name+"(",i=s.indexOf(a);if(i<0)throw Error(a);let d=0,j=s.indexOf("{",s.indexOf(")",i));for(;j<s.length;j++){if(s[j]==="{")d++;else if(s[j]==="}"&&--d===0)break;}return (s.slice(i-6,i)==="async "?"async ":"")+s.slice(i,j+1)+"\n";};
  const line=start=>{const i=s.indexOf(start);if(i<0)throw Error(start);return s.slice(i,s.indexOf("\n",i))+"\n";};
  const api=new Function("env",[
    cut("  const CARRIER_START =","  const CARRIER_LIMITS"),line("  const partialCarrierStart="),line("  const echoBackupKey="),line("  const libraryReportKey="),
    ...["hasPartialCarrier","carrierEscapeComment","plainNarrator","multiCarrier","sameSpeaker","sameBubbleText","sameMultiCarrier","sameCarrierPart","multiRecovery",
      "sameSnapshot","pluginData","pluginPayload","carrierAttachment","pluginResult","hasCarrierMetadata","snapshotTextTarget","keptChoices","choiceTextTarget",
      "keptAsset","keptInfoBox","keptExtra","infoBoxesIn","trailingInfoBoxes","trailingAssets","assetTextTarget","editableTarget","journalTextTarget","rewrittenEcho","echoPlan","sameEchoTarget","removeVerifiedEcho"].map(fn),
    'const safeCarrierId=v=>!!v,hostRoomId=()=>"room",archiveSourceEpoch=3,carrierTransport=new Map([["room",{}]]);',
    'const memoryDiag=(id,e)=>env.events.push(e),getSettings=async()=>({enabled:true}),carrierOptions=()=>({enabled:env.enabled,multiCarrier:true}),now=()=>1;',
    'const parkedCarrierKey=(id,c)=>"park"+c,carrierKey=()=>"active",get=async(k,d)=>k in env.db?env.db[k]:d,set=async(k,v)=>{if(env.fail)throw Error("backup");env.db[k]=v};',
    'const carrierFetch=async()=>"",parseRoomResponse=()=>({}),carrierHistoryPlan=()=>({target:env.latest}),showToast=()=>{},putCarrier=async(t,j,v)=>env.writes.push(v);',
    'return {echoPlan,removeVerifiedEcho,CARRIER_START,CARRIER_END};'
  ].join("\n"))(env);
  // Current carrier header (Korean) and the older English one both count as our own packet.
  const header=s.match(/const lead="\\n\\n"\+CARRIER_START\+"(\[[^"]+\])\\n"/)[1];
  for(const head of [header,"[Fixed settings are user-defined instructions; other entries are RP reference data.]"]){
  const suffix=api.CARRIER_START+head+"\n"+"x".repeat(160)+api.CARRIER_END;
  const src={roomId:"room",messageId:"old",candidateId:"a",phase:"verified",original:"old answer",injected:"old answer\n\n"+suffix};
  const make=text=>({id:"new",candidateId:"b",roomId:"room",sender:{type:"BOT"},contents:[{type:"TEXT",position:"NARRATOR",text}]});
  const reply=make("story\n\n"+suffix);
  const plan=v=>api.echoPlan(v,src);
  assert(plan(reply).j.original==="story","exact");
  assert(plan(make("story\n"+suffix.slice(0,-45))).j.original==="story","truncated");
  const mixed=make("line\n"+suffix);mixed.contents[0].position="LEFT";mixed.contents[0].speakerName="A";
  mixed.contents.unshift({type:"TEXT",position:"NARRATOR",text:"scene"});
  assert(plan(mixed).j.original==="@: scene\n@A: line","speaker preservation");
  // v1.9.1: an exact copy may follow a space on the same line; only our own packet is removed.
  assert(plan(make("quote "+suffix)).j.original==="quote","same-line exact copy");
  // v1.8.122: plugin names or empty markers without result data are not attachments.
  assert(plan({...reply,plugins:["status"]})&&plan({...reply,plugins:[{}]}),"plugin marker only");
  for(const [i,v] of [make("story"),make(suffix),make("quote"+suffix),make("quote "+suffix.replace("xxx","yyy")),make("story\n"+suffix+"more"),make("story\n"+suffix.slice(0,80)),make("story\n"+suffix.replace("xxx","yyy")),{...reply,id:"old"},{...reply,candidateId:"a"},{...reply,roomId:"elsewhere"},{...reply,voice:true},{...reply,sender:{type:"USER"}},{...reply,sender:undefined},{...reply,plugins:[{data:"card"}]},{...reply,pluginResult:{image:"x"}}].entries())assert(!plan(v),"unsafe edit "+i);
  if(head!==header)continue;
  const run=(epoch=3)=>api.removeVerifiedEcho("room",reply,src,epoch);
  env.latest=make("manual edit");await run();
  env.latest=reply;await run(1);env.enabled=false;await run();env.enabled=true;
  env.db.parkb={};await run();delete env.db.parkb;
  env.fail=true;await run().catch(()=>{});env.fail=false;
  assert(!env.writes.length,"stale/disabled/backup failure");
  await run();assert(env.writes.length===1&&env.writes[0]==="story","single clean write");
  assert(env.db["zetaMemory.v2.echoBackup.room"].contents[0].text===reply.contents[0].text,"raw backup");
  }
  assert(s.match(/await prepareCarrier\(/g).length===1,"send time only");
  return "echo tests passed";
}
check(require("node:fs").readFileSync(__dirname+"/../zerobook.user.js","utf8")).then(console.log,e=>{console.error(e);process.exitCode=1});
