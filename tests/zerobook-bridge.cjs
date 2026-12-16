/* node tests/zerobook-bridge.cjs [path/to/old.user.js path/to/old-loader.user.js] */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(file,'utf8');
const core=read(__dirname+'/../zerobook.user.js'),loader=read(__dirname+'/../zerobook-ios-loader.user.js');
const cores=[core],loaders=[loader];
if(process.argv[2]){cores.push(read(process.argv[2]));loaders.push(read(process.argv[3]))}
function fixture(adapter,relay=true){
  const piece=(a,b)=>{const i=adapter.indexOf(a),j=adapter.indexOf(b,i);assert(i>=0&&j>i);return adapter.slice(i,j)};
  const ctx={crypto,URL,URLSearchParams,TextEncoder,TextDecoder,console,Event,document:{dispatchEvent:()=>true},
    __ZLM_TEST__:true,location:{origin:'https://zeta-ai.io',pathname:'/ko/rooms/a'},window:{},navigator:{},setTimeout,clearTimeout,
    MAX_SOURCE:2097152,SOURCE:'cached.user.js',isolatedRelay:relay,info:{},modern:{},calls:0,
    nativeGet:async(k,d)=>d,nativeSet:async()=>{},nativeDelete:async()=>{},requestCompat(){},styleCompat(){},menuCompat(){}};
  const src='https://frame.pingpong.ai/v1/index.html';
  const frame={src,__reactFiber$test:{memoizedProps:{roomId:'a',src,request:()=>42}}};
  ctx.page={document:{querySelectorAll:()=>[frame]}};
  if(relay)ctx.page.__zerobookIOSSceneRequest=()=>++ctx.calls;
  vm.runInNewContext(piece('  function sourceVersion(','  function requestCompat(')+
    piece('  function execute(','  async function main('),ctx);
  return ctx;
}
for(const adapter of loaders)for(const src of cores){
  const candidate=src.replace('globalThis.__ZLM_TEST_API__ = {','globalThis.__ZLM_TEST_API__ = { findSceneRequest,');
  for(const relay of [true,false]){
    const ctx=fixture(adapter,relay);
    assert(ctx.sourceVersion(candidate));assert.equal(ctx.execute(candidate),true);
    const reader=ctx.__ZLM_TEST_API__.findSceneRequest('a');
    if(relay){assert.equal(reader(),1);assert.equal(ctx.calls,1)}
    else assert.equal(reader(),42);
    assert.equal(ctx.execute(candidate),false);assert(!ctx.page.GM);assert(!ctx.window.GM_getValue);
  }
  const claimed=fixture(adapter);claimed.document.dispatchEvent=()=>false;assert.equal(claimed.execute(candidate),false);
}
const api=fixture(loader);
assert(!api.sourceVersion(core.slice(0,-50)));
assert(!api.sourceVersion(core.replace('zerobook-ios-bridge-v1','zerobook-ios-bridge-v2')));
const renamed=core.replaceAll('installFetchHook','testInstallHook').replaceAll('findSceneRequest','testSceneReader')
 .replace('globalThis.__ZLM_TEST_API__ = {','globalThis.__ZLM_TEST_API__ = { testSceneReader,');
assert(api.execute(renamed));assert.equal(api.__ZLM_TEST_API__.testSceneReader('a')(),1);
console.log('iOS bridge, cached source and duplicate guards passed for '+cores.length*loaders.length+' version pairs');
