/* Fault injection at the refreshPanel boundary. Optional first argument is a historical core. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync(process.argv[2]||__dirname+'/../zerobook.user.js','utf8');
function cut(a,b){
  const i=src.indexOf(a),j=src.indexOf(b,i+1);
  assert(i>=0&&j>i,a);
  return src.slice(i,j);
}
function bind(code,deps){return Function(...Object.keys(deps),code)(...Object.values(deps))}
const parts=['cloud','semantic','storage','archive','story','people','library','identity','journal'];
const gate=()=>Promise.withResolvers(),tick=()=>new Promise(r=>setImmediate(r));
function fixture(fault,delays={}){
  const elements=new Map();
  const node=()=>({dataset:{},textContent:'',value:'',options:[],replaceChildren(...o){this.options=o},append(){},setAttribute(){},removeAttribute(){}});
  const el=id=>{if(!elements.has(id))elements.set(id,node());return elements.get(id)};
  const document={getElementById:el,querySelector:el,createElement:node};
  let id='a';
  const rooms=Object.fromEntries(['a','b'].map(roomId=>[roomId,{roomId,longMemory:{content:roomId},turns:[],pendingSummary:[]}]));
  function read(k,ok){
    if(fault===k)throw Error('private-value');
    const hold=delays[k];delete delays[k];
    return hold?hold.promise.then(()=>ok):ok;
  }
  function draw(k,target){el(target).textContent=read(k,k)}
  const noop=()=>{},done=async()=>{};
  const deps={
    document,roomIdFromUrl:()=>id,hostRoomId:()=>id,getState:async()=>({rooms}),
    getSettings:async()=>read('settings',{apiProvider:'none'}),getSecrets:async()=>read('keys',{}),
    refreshCloudForm:async()=>draw('cloud','zlm-cloud-status'),
    loadSaveForm:(k,i,f)=>f(),semanticEnabled:()=>true,validSemanticRows:(_,v)=>v,
    readSemanticIndex:async()=>read('semantic',[{}]),semanticDocuments:()=>[{}],
    storageBackend:async()=>'idb',encoder:{encode:v=>read('storage',new TextEncoder().encode(v))},
    Option:function(text,value){return {text,value}},roomDisplayName:r=>r.roomId,
    refreshArchiveEngine:async()=>draw('archive','zlm-engine-info'),
    renderStoryRecords:()=>draw('story','zlm-spine-list'),renderPeopleManagement:()=>draw('people','zlm-people-manager'),
    renderCardLibrary:()=>draw('library','zlm-card-list'),paintGuideForm:noop,
    exportRoom:null,libraryEditing:null,refreshInjectionWidget:done,refreshInjectionHistory:done,
    currentRoomIdentity:()=>({}),frameRoomIdentity:async r=>read('identity',{title:'room-'+r,names:[]}),
    requestPlotIdentity:async()=>null,roomHeaderIdentity:(_r,_id,_l,remote)=>remote,
    archiveTurns:()=>[],normalizeBlocks:()=>({}),visibleCards:()=>[],selectedApiKey:()=>null,renderNotice:noop,
    paintFooterNotice:noop,renderSummaryReviews:noop,renderApiUsage:done,pendingAuxBuild:noop,paintBuildControls:noop,
    clearManualCompare:noop,storyProposal:null,MAX_TURNS:50,apiFormCache:{},updateProviderFields:noop,
    carrierOptions:()=>({enabled:true,limit:15000}),carrierKey:r=>r,get:async k=>read('journal',{phase:'verified',injected:k==='a'?'aaa':'bbbb'}),
    updateCapacityWarning:noop,paintInjectionBudgetForm:noop,refreshUserNoteForm:noop,refreshStatusForm:noop,
    paintSummaryTask:noop,updateSaveButtons:noop,saveBaselines:new Map(),runtimeDiag:noop,diagReason:()=>'',memoryDiag:noop
  };
  const api=bind(cut('  async function refreshPanel()', '  let quickSettingsWork=')+
    cut('  async function updateQuickSettingUI(', '  let injectionBudgetFormRoom=')+
    ';return {refreshPanel,updateQuickSettingUI}',{...deps,userNoteForm:{},updateUserNoteCount:noop});
  function reads(r='a'){
    const t=k=>el('zlm-'+k).textContent;
    return [t('cloud-status')==='cloud',t('semantic-status').includes('1 / 1'),t('storage-info').includes('IndexedDB'),
      t('engine-info')==='archive',t('spine-list')==='story',t('people-manager')==='people',t('card-list')==='library',
      t('current-room-name')==='room-'+r,t('carrier-status').includes((r==='a'?3:4)+'자')];
  }
  return {el,reads,...api,switchTo:x=>{id=x}};
}
(async()=>{
  const ok=fixture();await ok.refreshPanel();assert(ok.reads().every(Boolean),'control');
  const matrix=parts.map(()=>[]);
  for(const [j,k] of parts.entries()){
    const f=fixture(k);
    try{await f.refreshPanel()}catch(e){if(!process.argv[2]||e.message!=='private-value')throw e}
    f.reads().forEach((success,i)=>matrix[i][j]=Number(!success));
    if(!process.argv[2]){
      assert.equal(f.el('zlm-memory').value,'a',k);
      assert.equal(f.el('zlm-carrier-limit').value,'15000',k);
      assert(!f.el('zlm-panel-warnings').textContent.includes('private-value'));
      assert(f.el('zlm-panel-warnings').textContent,k);
    }
  }
  console.log(parts.join(' '),matrix.map(row=>row.join('')).join(' '));
  if(process.argv[2])return;
  assert.deepEqual(matrix,parts.map((_,i)=>parts.map((_,j)=>Number(i===j))));
  const missing=fixture('keys');await missing.refreshPanel();assert(missing.reads().every(Boolean));
  for(const op of ['identity','semantic','journal']){
    const delayed=gate(),f=fixture(null,{[op]:delayed});
    const first=f.refreshPanel();await tick();
    assert(f.reads().every((pass,i)=>pass||op===parts[i]),'slow '+op);
    f.switchTo('b');await f.refreshPanel();delayed.resolve();await first;
    assert(f.reads('b').every(Boolean));assert.equal(f.el('zlm-memory').value,'b');
  }
  const credentials=gate(),unlocked=fixture(null,{keys:credentials}),drawing=unlocked.refreshPanel();await tick();
  assert(unlocked.reads().every(Boolean),'key lookup blocked unrelated panels');
  credentials.resolve();await drawing;
  const swap=gate(),older=fixture(null,{semantic:swap}),obsolete=older.refreshPanel();await tick();
  older.switchTo('b');await older.refreshPanel();older.switchTo('a');await older.refreshPanel();
  swap.reject(Error('old'));await obsolete;assert.equal(older.el('zlm-panel-warnings').textContent,'');
  const journal=gate(),fast=fixture(null,{journal}),wait=fast.refreshPanel();await tick();
  await fast.updateQuickSettingUI('a','limit');journal.resolve();await wait;
  assert.equal(fast.el('#zlm-overlay [data-action="copy-carrier-original"]').disabled,false);
  const slow=gate(),f=fixture(null,{settings:slow});
  const task=f.updateQuickSettingUI('a','limit');f.switchTo('b');f.el('zlm-carrier-limit').value='20000';
  slow.resolve();await task;assert.equal(f.el('zlm-carrier-limit').value,'20000');
  const same=gate(),g=fixture(null,{journal:same}),old=g.refreshPanel();await tick();await g.refreshPanel();
  g.el('zlm-carrier-status').textContent='new';same.resolve();await old;assert.equal(g.el('zlm-carrier-status').textContent,'new');
  for(const kind of ['note','status'])for(const scenario of ['ok','switch','reopen','type']){
    let id='a',saved=0;
    const editor={value:'submitted'},mode={value:'turn'},hold=gate();
    const fields={document:{getElementById:key=>key==='zlm-display-mode'?mode:editor},
      roomIdFromUrl:()=>id,patchCarrierRoom:()=>hold.promise,roomGeneration:0,
      validateUserNote:x=>x,statusSettingsPatch:()=>({topStatusTemplate:'formatted'}),
      userNoteForm:{roomId:id},statusForm:{roomId:id},updateSaveButtons:()=>{},updateUserNoteCount:()=>{},
      markSaveComplete:()=>saved++,rememberSaveForm:()=>{},isSaveDirty:()=>editor.value!=='submitted'};
    const form=bind(cut('  async function saveStatusSettings()', '  let userNoteForm=')+
      cut('  async function saveUserNote()', '  function updateCapacityWarning(')+
      ';return {saveStatusSettings,saveUserNote,reopen(){statusForm={roomId:"a"};userNoteForm={roomId:"a"}}}',fields);
    const saving=kind==='note'?form.saveUserNote():form.saveStatusSettings();
    if(scenario==='switch')id='b';
    if(scenario==='reopen')form.reopen();
    if(scenario==='type')editor.value='unsaved';
    hold.resolve();
    assert.equal(await saving,scenario==='ok');
    assert.equal(saved,['ok','type'].includes(scenario)?1:0);
    if(scenario==='type')assert.equal(editor.value,'unsaved');
  }
  console.log('panel separation and race checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
