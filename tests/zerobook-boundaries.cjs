/* Run the actual userscript in an isolated realm. All I/O stays in this fixture. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const source=fs.readFileSync(process.argv[2]||__dirname+'/../zerobook.user.js','utf8');
const legacy=!!process.argv[2],tick=()=>new Promise(r=>setImmediate(r)),copy=x=>JSON.parse(JSON.stringify(x));
function boot(overrides='',props={}){
  const src=source.replace('globalThis.__ZLM_TEST_API__ = {',()=>overrides+'\n    globalThis.__ZLM_TEST_API__ = {');
  const context={crypto,URL,URLSearchParams,console,TextEncoder,TextDecoder,document:{},window:{},navigator:{locks:{request:async(k,opts,f)=>f({})}},
    __ZLM_TEST__:true,location:{origin:'https://zeta-ai.io',pathname:'/ko/rooms/a'},
    setTimeout,clearTimeout,GM_getValue:async(k,d)=>d,GM_setValue:async()=>{},GM_deleteValue:async()=>{},...props};
  vm.runInNewContext(src,context);
  return context;
}
function stream(event){
  let done=false;
  return {clone:()=>({body:{getReader:()=>({read:async()=>{
    if(done)return {done:true};done=true;
    return {value:new TextEncoder().encode('data: '+JSON.stringify(event)+'\n')};
  },cancel:async()=>{},releaseLock(){}})}})};
}
function completion(fault='',gate){
  const env={db:{},writes:[],stored:[],events:[],fault,gate,refreshes:0};
  const ctx=boot(
    'memoryDiag=(_,event)=>env.events.push(event);runtimeDiag=()=>{};panelOpen=()=>false;'+
    'env.keys=[ "zetaMemory.v2.lastEcho.a",lastTurnInjectionKey("a"),injectionHistoryKey("a"),"archive"];'+
    'const state=emptyState("test");state.rooms.a=normalizeRoom({seenTurnIds:env.fault==="seen"?["q"]:[]},"a");'+
    'getState=async()=>state;currentRoomIdentity=()=>({title:"a",names:[]});'+
    'saveState=async state=>{await env.save("archive",state.rooms.a.turns);};scheduleArchiveRefresh=()=>env.refreshes++;'+
    'carrierTransport.set("a",{});getSettings=async()=>({enabled:true,carrierRooms:{a:{enabled:true,multiCarrier:true}}});'+
    'carrierFetch=async()=>"";parseRoomResponse=()=>({});carrierHistoryPlan=()=>({target:env.reply});'+
    'showToast=()=>{};carrierWarning=()=>{};putCarrier=async(t,j,v)=>env.writes.push(v);'+
    'env.marker=CARRIER_START+"[Fixed settings are user-defined instructions; other entries are RP reference data.]\\n"+"x".repeat(160)+CARRIER_END;'+
    'env.api={observeComplete,changeEpoch:()=>archiveSourceEpoch++,echoBackupKey};'+
    (legacy?'':'env.pending=pendingEcho;'),{env,GM_getValue:async(k,d)=>env.db[k]??d,GM_setValue:(k,v)=>env.save(k,v)});
  env.save=async(k,v)=>{
    if(fault===k){if(gate)await gate.promise;else throw Error('storage');}
    env.db[k]=v;env.stored.push(k);
  };
  const source={roomId:'a',messageId:'old',candidateId:'old-c',phase:'verified',original:'first',injected:'first\n\n'+env.marker};
  const sent={messageId:'old',candidateId:'old-c',prior:source,epoch:0};
  const reply=env.reply={id:'new',candidateId:'new-c',roomId:'a',sender:{type:'BOT'},contents:[{type:'TEXT',position:'NARRATOR',text:'story\n\n'+env.marker}]};
  const event={event:'CHAT_COMPLETE',requestMessage:{id:'q',contents:[{type:'TEXT',text:'hello'}]},replyMessage:reply};
  const usage={started:1,attemptId:'1',enabled:true,report:{a:1}};
  return {...env,env,ctx,event,usage,run:()=>env.api.observeComplete(stream(event),'a','hello',sent,null,usage)};
}
async function completionChecks(){
  const names=Array.from(completion().keys),matrix=names.map(()=>[]);
  const positive=completion();await positive.run();await tick();
  assert.deepEqual(positive.writes,['story']);assert(positive.db[positive.api.echoBackupKey('a')]);
  assert.equal(positive.db.archive[0].user,'hello');assert(!positive.db.archive[0].ai.includes('ZETA_LOCAL'));
  for(const [i,key] of names.entries()){
    const g=Promise.withResolvers(),f=completion(key,g),work=f.run();await tick();
    names.forEach((k,j)=>matrix[j][i]=Number(!f.stored.includes(k)));
    if(key==='archive')assert.equal(f.writes.length,0);
    if(!legacy&&i===0)assert.equal(f.pending.get('a')?.id,'new');
    g.resolve();await work;await tick();assert.deepEqual(f.writes,['story']);
    assert.equal(f.db[names[1]].replyId,'new');assert.equal(f.db[names[2]][0].replyId,'new');
  }
  console.log('echo latest history archive',matrix.map(r=>r.join('')).join(' '));
  if(legacy)return;
  assert.deepEqual(matrix,names.map((_,i)=>names.map((_,j)=>Number(i===j))));
  for(const fault of ['archive','seen','epoch','room','regenerate','mismatch','malformed','missing','plugin']){
    const g=['epoch','room'].includes(fault)?Promise.withResolvers():null;
    const f=completion(g?'archive':fault,g);
    if(fault==='regenerate')delete f.event.requestMessage;
    if(fault==='malformed')f.event.replyMessage.contents={};
    if(fault==='mismatch')f.event.replyMessage.roomId='b';
    if(fault==='missing')f.event.event='DELTA';
    if(fault==='plugin')f.event.replyMessage.contents=[{type:'PLUGIN_RESULT',text:'test'}];
    const work=f.run();
    if(g){await tick();if(fault==='epoch')f.api.changeEpoch();else f.ctx.location.pathname='/rooms/b';g.resolve();}
    if(['archive','mismatch','malformed'].includes(fault))await assert.rejects(work);
    else await work;
    await tick();assert.deepEqual(f.writes,[],fault);
    if(['seen','regenerate','archive','malformed'].includes(fault))assert(f.env.refreshes>0,fault);
    if(['plugin','missing'].includes(fault))assert(!f.stored.includes('archive'),fault);
  }
  const bad=completion(names[0]);await bad.run();await tick();assert(bad.stored.includes('archive'));assert.equal(bad.pending.get('a').id,'new');
}
async function frameChecks(){
  for(const outcome of ['stored','denied','skipped','timeout','switched']){
    let resolve,closed=0,timer,posted=0;
    class Channel{
      constructor(){this.port1={close(){closed++}};this.port2={};resolve=data=>this.port1.onmessage({data})}
    }
    const f=boot('frameRoomId="a";runtimeDiag=()=>{};memoryDiag=()=>{};globalThis.store=storeCompletedTurn;',{
      MessageChannel:Channel,location:{origin:'https://frame.pingpong.ai',pathname:'/v1/index.html',hash:'#host=https%3A%2F%2Fzeta-ai.io'},
      window:{parent:{postMessage(){posted++}}},setTimeout:(action,ms)=>{assert.equal(ms,15000);timer=action;return 1},clearTimeout:()=>{}
    });
    const receipt=f.store(outcome==='switched'?'b':'a','hello','reply',{});
    if(outcome==='switched'){await assert.rejects(receipt);assert.equal(posted,0);continue}
    if(outcome==='timeout')timer();
    else resolve({ok:outcome!=='denied',stored:outcome==='stored'});
    if(outcome==='timeout'||outcome==='denied')await assert.rejects(receipt);
    else assert.equal(await receipt,outcome==='stored');
    assert.equal(closed,1);
  }
  console.log('frame receipt and timeout checks passed');
}
async function backupChecks(){
  const env={choice:'1',uploads:[],auto:true,settings:{carrierRooms:{a:{enabled:true},b:{userNote:'private-b'}},semanticRooms:{b:true},summaryGuide:'private-global',openRouterKey:'local-secret'}};
  const ctx=boot(
    'runtimeDiag=()=>{};memoryDiag=()=>{};writeArchiveState=async st=>{env.committed=st};saveSnapshot=async()=>{if(env.snapshot)await env.snapshot.promise};'+
    'getState=async()=>env.state;getCloudSettings=async()=>({provider:"r2",endpoint:"https://sample.test.workers.dev/",token:"x".repeat(40),password:"y".repeat(20),auto:env.auto});'+
    'cloudSlot=async id=>id;encryptCloudBackup=async data=>{if(env.encrypt)await env.encrypt.promise;return data};'+
    'cloudRequest=async (cfg,action,body)=>{env.uploads.push(body);return body};'+
    'env.api={emptyState,normalizeRoom,localBackupPayload,cloudRoomPayload,backupRestorePlan,restoredSettings,mergeRoomBackup,mergeStates,saveState,saveRoomCheckpoint,drain:()=>cloudQueue};',
    {env,prompt:()=>env.choice});
  const api=env.api,local=env.state=api.emptyState('device');
  local.rooms.a=api.normalizeRoom({turns:[{turnId:'a1',timestamp:1,user:'a',ai:'hello'}]},'a');
  local.rooms.b=api.normalizeRoom({turns:[{turnId:'b1',timestamp:1,user:'b',ai:'private-b'}]},'b');
  local.processedQueueIds=['private-queue'];local.tombstones=[{id:'private-deletion',timestamp:1}];
  const before=JSON.stringify(local),one=api.localBackupPayload(local,env.settings,'a'),cloud=api.cloudRoomPayload(local,'a');
  for(const packet of [one,cloud]){
    assert.deepEqual(Object.keys(packet.state.rooms),['a']);assert.equal(packet.scope,'room');
    assert(!/private-|local-secret/.test(JSON.stringify(packet)));assert.equal(api.backupRestorePlan(packet).id,'a');
  }
  assert(!cloud.settings);assert(one.settings.carrierRooms.a.enabled);
  const full=api.localBackupPayload(local,env.settings);
  assert.equal(api.backupRestorePlan(full).id,null);assert(full.settings.summaryGuide);assert(!full.settings.openRouterKey);
  assert.equal(api.backupRestorePlan(full.state).id,null);
  const contaminated=copy(one);
  contaminated.state.tombstones=[{id:'b1',timestamp:999999}];contaminated.state.processedQueueIds=['other'];
  contaminated.settings={summaryGuide:'replace',semanticRooms:{},carrierRooms:{a:{userNote:'new',enabled:true},b:{userNote:'replace'}}};
  const merged=api.mergeRoomBackup(local,contaminated.state,'a');
  assert.equal(merged.rooms.b,local.rooms.b);assert.equal(merged.tombstones,local.tombstones);assert.equal(merged.processedQueueIds,local.processedQueueIds);
  const settings=api.restoredSettings({...env.settings,carrierRooms:{b:env.settings.carrierRooms.b}},contaminated.settings,'a');
  assert.equal(settings.carrierRooms.a.enabled,false);assert.equal(settings.carrierRooms.a.userNote,'new');
  assert.equal(settings.carrierRooms.b.userNote,'private-b');assert(!('summaryGuide' in settings||'semanticRooms' in settings));
  assert.equal(JSON.stringify(local),before);
  assert.throws(()=>api.mergeRoomBackup(local,full.state,'a'));
  assert.throws(()=>api.backupRestorePlan({...one,roomId:'b'}));assert.throws(()=>api.backupRestorePlan({...one,scope:'typo'}));
  const old=copy(contaminated);delete old.scope;delete old.roomId;
  assert.equal(api.backupRestorePlan(old,'zeta-memory-room-2026.json.gz').id,'a');
  assert.equal(api.backupRestorePlan(old,'zeta-memory-backup-2026.json').id,'a');
  env.choice='2';assert.equal(api.backupRestorePlan(old,'renamed').id,null);
  env.choice=null;assert.equal(api.backupRestorePlan(old,'renamed'),null);
  const legacyData={memories:[{roomId:'c',title:'legacy',content:'imported'}],conversations:{c:{messages:Array.from({length:144},(_,i)=>'m'+i)}}};
  const restored=api.mergeStates(local,api.backupRestorePlan(legacyData).incoming);
  const twice=api.mergeStates(restored,api.backupRestorePlan(legacyData).incoming);
  assert(twice.rooms.c.longMemory.content.includes('imported'));assert.equal(twice.rooms.b.turns[0].ai,'private-b');
  const ids=[...twice.rooms.c.turns,...twice.rooms.c.pendingSummary.flatMap(x=>x.turns)].map(t=>t.turnId);
  assert.equal(ids.length,72);assert.equal(new Set(ids).size,72);
  const checkpoint=()=>api.saveRoomCheckpoint(local,'a','unrelated display text');
  env.snapshot=Promise.withResolvers();const work=checkpoint();await tick();ctx.location.pathname='/rooms/b';env.snapshot.resolve();
  await work;await api.drain();assert.equal(env.uploads.length,0);ctx.location.pathname='/rooms/a';
  for(const cause of ['room','auto']){
    env.encrypt=Promise.withResolvers();await checkpoint();await tick();
    if(cause==='room')ctx.location.pathname='/rooms/b';else env.auto=false;
    env.encrypt.resolve();await api.drain();assert.equal(env.uploads.length,0);
    ctx.location.pathname='/rooms/a';env.auto=true;
  }
  await api.saveState(local,'누적 서사 요약 저장');await api.drain();assert.equal(env.uploads.length,0);
  await checkpoint();await api.drain();assert.equal(env.uploads.length,1);assert.equal(env.uploads[0].slot,'a');
  assert.deepEqual(Object.keys(env.uploads[0].envelope.state.rooms),['a']);
  console.log('scoped, full, legacy and cloud backup checks passed');
}
(async()=>{await completionChecks();if(!legacy){await frameChecks();await backupChecks()}})().catch(e=>{console.error(e);process.exitCode=1});
