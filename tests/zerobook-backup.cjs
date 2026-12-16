const fs=require("node:fs"),assert=require("node:assert/strict"),zlib=require("node:zlib");
const s=fs.readFileSync(__dirname+"/../zerobook.user.js","utf8");
const part=s.slice(s.indexOf("  async function archiveCodec("),s.indexOf("  function sharedBranchSource("));
const api=new Function("CompressionStream","DecompressionStream",part+"return {archiveBackupBlob,archiveBackupText}");
function strict(Codec){
  return class{
    constructor(format){
      const native=new Codec(format);
      const check=new TransformStream({transform(bytes,c){
        if(!(bytes instanceof ArrayBuffer))throw TypeError("Invalid type should be ArrayBuffer");
        c.enqueue(bytes);
      }});
      this.readable=check.readable.pipeThrough(native);
      this.writable=check.writable;
    }
  };
}
(async()=>{
  const Strict=strict(CompressionStream);
  await assert.rejects(new Response(new Blob(["old"]).stream().pipeThrough(new Strict("gzip"))).blob(),/ArrayBuffer/);
  const data={format:"zeta-memory-backup-v2",state:{rooms:Object.fromEntries(Array.from({length:37},(_,i)=>[i,{story:"🌿기억과 대화".repeat(1200)}]))}};
  const json=JSON.stringify(data),codec=api(Strict,strict(DecompressionStream));
  const out=await codec.archiveBackupBlob(data);
  assert.equal(out.suffix,".json.gz");
  assert.equal(zlib.gunzipSync(Buffer.from(await out.blob.arrayBuffer())).toString(),json);
  assert.equal(await codec.archiveBackupText(out.blob),json);
  assert.equal(await codec.archiveBackupText(new Blob([zlib.gzipSync(json)])),json);
  for(const broken of [undefined,class{constructor(){throw TypeError("unavailable")}},class extends TransformStream{constructor(){super({transform(){throw TypeError("stream failed")}})}}]){
    const plain=await api(broken,DecompressionStream).archiveBackupBlob(data);
    assert.equal(plain.suffix,".json");assert.equal(await codec.archiveBackupText(plain.blob),json);
  }
  await assert.rejects(codec.archiveBackupText(out.blob.slice(0,-6)));
  console.log("backup checks passed");
})().catch(e=>{console.error(e);process.exitCode=1});
