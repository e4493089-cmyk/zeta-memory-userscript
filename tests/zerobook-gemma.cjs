const assert=require("node:assert/strict"),src=require("node:fs").readFileSync(__dirname+"/../zerobook.user.js","utf8");
const code=src.slice(src.indexOf("  async function askGemini("),src.indexOf("  const apiUsageKey="));
const calls=[];
const ask=Function("request","logApiResponseMeta","recordApiUsage","memoryApiProfile",code+";return askGemini")(async o=>{
  calls.push(o);
  return {status:200,responseText:JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{thought:true,text:"skip"},{text:"OK"}]}}]})};
},()=>{},async()=>{},()=>({thinking:null}));
const keys={geminiKey:"mock",vertexKey:"mock"};
(async()=>{
  for(const id of ["gemma-4-26b-a4b-it","gemma-4-31b-it"]){
    assert(src.includes('"'+id+'"'));
    for(const json of [false,true]){
      assert.equal(await ask("Test",json,id,{memoryTask:json},keys),"OK");
      const req=calls.at(-1),body=JSON.parse(req.data);
      assert.equal(req.url,"https://generativelanguage.googleapis.com/v1beta/models/"+id+":generateContent");
      assert.equal(body.generationConfig.responseMimeType,undefined);
      assert.equal(body.contents[0].parts[0].text.includes("valid JSON"),json);
    }
    await assert.rejects(ask("Test",false,id,{},keys,true),{zlmReason:"invalid-model-id"});
  }
  for(const id of ["gemma-","gemma-4/foo","gemma-4?key=x","models/gemma-4","unknown"])await assert.rejects(ask("Test",false,id,{},keys),{zlmReason:"invalid-model-id"});
  assert.equal(calls.length,4);
  await ask("Test",true,"gemini-3.5-flash-lite",{},keys);
  assert.equal(JSON.parse(calls.at(-1).data).generationConfig.responseMimeType,"application/json");
  console.log("Gemma requests passed");
})().catch(e=>{console.error(e);process.exitCode=1});
