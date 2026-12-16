const s=require('fs').readFileSync(__dirname+'/../zerobook.user.js','utf8'), assert=require('assert/strict');
function cut(a,b){let i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)}
(async()=>{
const echo=Function('hasPartialCarrier',cut('  function echoPause(','  async function prepareCarrier(')+';return echoPause')(()=>false);
const rows=[{roomId:'a',id:'one'},...Array(5).fill({roomId:'a'})];
const paused=(n,repeated)=>echo(rows.slice(0,n),'a',{id:'one',repeated},null);
assert(paused(4,false));assert(!paused(5,false));assert(paused(5,true));
const delay=Function(cut('  function apiRetryDelay(','  async function askAI(')+';return apiRetryDelay')();
assert.equal(delay({zlmRetry:true,zlmHttp:503},1),0);
let data=[],writes=0;
const vars={diagWrites:new Map(),pendingDiag:new Map(),REPORT_ROOM_LIMIT:600,diagnosticRecord:x=>x,diagnosticEntries:(x,n)=>x.slice(-n),memoryDiagKey:x=>x,safeCarrierId:()=>true,inChatFrame:false,get:async()=>data,set:async(k,v)=>{data=v;writes++}};
const log=Function(...Object.keys(vars),cut('  function queueMemoryDiag(','  function parseRoomResponse(')+';return queueMemoryDiag')(...Object.values(vars));
for(let i=0;i<50;i++)log('a','test',{i});
await vars.diagWrites.get('a');
assert.equal(data.length,50);assert.equal(data[49].i,49);assert.equal(writes,1);
console.log('echo, retry and log batching passed');
})().catch(e=>{console.error(e);process.exitCode=1});
