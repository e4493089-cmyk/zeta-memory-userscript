const assert = require("node:assert/strict");
const src = require("node:fs").readFileSync(require("node:path").join(__dirname,"../zerobook.user.js"),"utf8");
const fragment = src.slice(src.indexOf("  async function writeCarrierPacket("),src.indexOf("  async function previousMatchingCarrier("));
const original = "한".repeat(534);
async function run(status,changed=false,failAgain=false){
  const writes=[];
  const noop=()=>{};
  const deps={
    set:noop,carrierKey:x=>x,carrierStep:noop,recordSelection:noop,
    encoder:new TextEncoder(),carrierWire:(_,text)=>"@: "+text,
    hostRoomId:()=>"demo",readCarrier:()=>changed?"edit":original,
    sameCarrierPart:(text,j,expected)=>text===expected,carrierDifference:()=>"changed",
    deleteValue:()=>assert.ok(!changed),
    putCarrier:async (_,j,text)=>{
      writes.push(text);
      if(writes.length===1||failAgain)throw Object.assign(Error("rejected"),{carrierMethod:"PUT",carrierStatus:status});
    }
  };
  const write=Function(...Object.keys(deps),fragment+";return writeCarrierPacket")(...Object.values(deps));
  const build=n=>{const text="기".repeat(n-original.length);return {body:original+text,selection:{text,picked:[]}}};
  const task=write({}, {roomId:"demo",original},build(4000),"demo","q",4000,build,{},noop);
  if(changed)await assert.rejects(task,/원문 변경/);
  else if(failAgain||status===503)await assert.rejects(task);
  else await task;
  assert.equal(writes.length,changed||status===503?1:2);
  for(const text of writes)assert.ok(text.startsWith(original));
  if(writes[1])assert.ok(Buffer.byteLength(writes[1])<4800);
}
(async()=>{
  await run(400);await run(413);await run(400,true);await run(400,false,true);await run(503);
  console.log("carrier retry passed");
})().catch(e=>{console.error(e);process.exitCode=1});
