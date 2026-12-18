const assert=require('node:assert/strict'),src=require('node:fs').readFileSync(__dirname+'/../zerobook.user.js','utf8');
const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)};
(async()=>{
 let room='a',reads=0,calls=0;
 const node={src:'https://frame.pingpong.ai/v2/index.html',__reactFiber$test:{memoizedProps:{roomId:'a',src:'https://frame.pingpong.ai/v2/index.html',request:async d=>{reads++;assert.equal(d.method,'GET');return {ok:true}}}}};
 const page={document:{querySelectorAll:()=>[node]}};
 const deps={firefoxRelay:{installed:false,page:{__zerobookIOSSceneRequest:()=>42}},firefoxPage:page,isVersionedSceneUrl:()=>true,hostRoomId:()=>room,inChatFrame:false,location:{origin:'https://zeta-ai.io'},HOST_ORIGIN:'https://zeta-ai.io',cloneInto:v=>structuredClone(v),getState:async()=>({rooms:{[room]:{archiveLedger:{}}}}),generateVerifiedSummary:async()=>{calls++;throw Error("http-408")},diagReason:e=>e.message};
 const api=Function(...Object.keys(deps),[
 cut('  function findSceneRequest(', '  async function requestRoomApi('),
 cut('  function annotateProviderError(', '  async function askAI('),
 cut('  const summaryBackoff=', '  async function generateVerifiedSummary('),
 // Node exposes navigator.locks, so the summary lock path runs as in browsers.
 cut('  async function requestBookLock(', '  function patchSettings('),
 'return {findSceneRequest,annotateProviderError,apiRetryDelay,maybeGenerateArchiveDraft}'
 ].join('\n'))(...Object.values(deps));
 const read=api.findSceneRequest('a'),d={method:'GET',path:'/v1/rooms/a/messages?limit=50'};
 assert((await read(d)).ok);
 await read({...d,path:'/v1/rooms/a/bookmarks?limit=50&cursor=abc'});
 await assert.rejects(read({...d,method:'POST'}));
 await assert.rejects(read({...d,path:'/v1/rooms/b/messages?limit=50'}));
 await assert.rejects(read(d,{signal:{aborted:true}}));
 assert.equal(reads,2);
 deps.firefoxRelay.installed=true;
 assert.equal(api.findSceneRequest('a')(),42);
 const error=api.annotateProviderError(Error(),{status:408,responseText:''});
 assert(api.apiRetryDelay(error,0)>=4000);assert.equal(api.apiRetryDelay(error,1),0);
 assert.equal(api.apiRetryDelay(api.annotateProviderError(Error(),{status:401}),0),0);
 const run=force=>api.maybeGenerateArchiveDraft(room,{},force);
 await assert.rejects(run(false),/408/);
 assert.equal((await run(false)).kind,'paused');
 await assert.rejects(run(true),/408/);
 room='b';await assert.rejects(run(false),/408/);
 assert.equal(calls,3);
 console.log('Firefox fallback and summary backoff passed');
})().catch(e=>{console.error(e);process.exitCode=1});
