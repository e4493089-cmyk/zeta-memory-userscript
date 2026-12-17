async function verify(src){
  const cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
  const test=(v,label)=>{if(!v)throw Error(label)};
  const sort=Function(cut('  function apiMessageId(','  function readApiMessage(')+cut('  function sortExportRows(','  async function exportBookmarks(')+'return sortExportRows')();
  let calls=0;
  const rows=Array.from({length:5000},(_,i)=>({id:"MESSAGE-"+(9007199254740992n+BigInt((i*71)%5000))+"-x"}));
  const sorted=sort(rows,r=>{calls++;return r.id});
  test(calls===5000&&sorted.every((r,i)=>r.id==="MESSAGE-"+(9007199254745991n-BigInt(i))+"-x"),"sort");
  const room={initialBuild:{mode:"manual"},archiveLedger:{verifiedAt:8}};
  const env={room,stamp:700000};
  const api=Function("env",`
    const activeLedgerReads=new Map(),now=()=>env.stamp,hostRoomId=()=>"a",getState=async()=>({rooms:{a:env.room}});
    let archiveNeedsFull=false,ledgerWork=Promise.resolve();
    async function reconcileArchiveNow(id,full){return full}
    ${cut("  const SUMMARY_SOURCE_REUSE_MS","  function recoverArchivePrefix(")}
    return {read:()=>reconcileArchive("a","txt"),seed:()=>{fullReadReceipt={id:"a",verifiedAt:8,epoch:0,fullAt:600000}},invalidateSummarySource};
  `)(env);
  test(await api.read(),"first full");api.seed();test(!(await api.read()),"recent");
  env.stamp=1300000;test(await api.read(),"expired");env.stamp=700000;
  room.archiveLedger.verifiedAt++;test(await api.read(),"changed");room.archiveLedger.verifiedAt--;
  room.initialBuild=null;test(await api.read(),"normal");room.initialBuild={mode:"manual"};
  api.invalidateSummarySource();test(await api.read(),"invalidated");
  let count=0;
  const getJob=Function("reconcileForSummary","archiveTurns","checkInitialSource",
    cut("  async function getInitialJob(","  function initialPartTurns(")+"return getInitialJob")(
    async()=>{count++;return {room}},()=>[],()=>{});
  await getJob("a","manual","manual-json",room);test(!count,"duplicate archive read");
  await getJob("a","manual","manual-json");test(count===1,"unverified input");
  return "TXT source and sort checks passed";
}
verify(require("node:fs").readFileSync(__dirname+"/../zerobook.user.js","utf8")).then(console.log,e=>{console.error(e);process.exitCode=1});
