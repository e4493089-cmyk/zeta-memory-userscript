async function check(src){
  const cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
  for(const mode of ["ok","cancel","moved","changed","manual","firefox","failed","invalid"]){
    const parts=[["a"],["b"]],job={id:"test",mode:mode==="manual"?"manual":"api",next:1,parts,updatedAt:1,narrative:"kept",memoryCards:[{id:"keep"}]};
    const room={initialBuild:job,archiveLedger:{rows:[{ref:"a"},{ref:mode==="invalid"?"x":"b"}]}};
    let writes=0,downloads=0,asked=0,output;
    const deps={reconcileArchive:async()=>{if(mode==="firefox")throw Error('Permission denied to access property "then"');return {room}},
      reconcileForSummary:async()=>({room}),normalizeNarrative:()=>({}),archiveTurns:x=>x,isOoc:()=>false,
      confirm:m=>{asked++;if(!m.includes("2구간부터"))throw Error("wrong part");return mode!=="cancel"},
      getState:async()=>{const a=JSON.parse(JSON.stringify(room));if(mode==="changed")a.initialBuild.next++;return {rooms:{a}}},
      getSettings:async()=>({}),initialNarrativeBase:j=>j.narrative,narrativeTarget:()=>5000,notePromptContext:()=>({}),combinedGuide:()=>"",
      narrativeManualManifest:(id,part,total,refs)=>({part,total,refs}),narrativeManualPacket:(m,base,t)=>{if(base!=="kept"||t[0].ref!=="b")throw Error("wrong input");return "packet"},
      hostRoomId:()=>mode==="moved"?"b":"a",now:()=>2,saveState:async st=>{if(mode==="failed")throw Error("storage");writes++;output=st.rooms.a.initialBuild},
      downloadManualJsonPacket:()=>downloads++,selectArchiveTab:()=>{},document:{getElementById:()=>({})},status:()=>{}};
    const run=Function(...Object.keys(deps),cut("  function checkInitialSource(","  function makeInitialJob(")+cut("  async function getInitialJob(","  function makeInitialCards(")+cut("  async function exportInitialPart(","  async function analyzeLorebook(")+"return exportTextBuild")(...Object.values(deps));
    let err;try{await run("a")}catch(e){err=e}
    if(["ok","manual"].includes(mode)){
      if(err)throw err;
      if(writes!==1||downloads!==1||output.mode!=="manual"||output.manualManifest.part!==2||output.memoryCards[0].id!=="keep"||asked!==Number(mode==="ok"))throw Error(mode);
    }else if(writes||downloads||Boolean(err)===(mode==="cancel")||mode==="firefox"&&!err.message.includes("브라우저 권한"))throw Error(mode);
  }
  return "TXT handoff checks passed";
}
check(require("node:fs").readFileSync(__dirname+"/../zerobook.user.js","utf8")).then(console.log,e=>{console.error(e);process.exitCode=1});
