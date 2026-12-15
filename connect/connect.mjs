import {createServer} from "node:http";
import {randomBytes,webcrypto} from "node:crypto";
import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {createInterface} from "node:readline/promises";

const ps=()=>join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
function protect(data,decode){
  const script="Add-Type -AssemblyName System.Security; $ErrorActionPreference='Stop'; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Console]::Write([Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::"+(decode?"Unprotect":"Protect")+"($b,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser)))";
  const result=spawnSync(ps(),["-NoProfile","-NonInteractive","-Command",script],{input:Buffer.from(data).toString("base64"),encoding:"utf8",windowsHide:true,timeout:15000});
  if(result.status!==0||!result.stdout)throw Error("Windows credential protection failed");
  return Buffer.from(result.stdout,"base64");
}
export const vault={id:"zerobook-dpapi-v1",isAvailable:()=>process.platform==="win32",encrypt:text=>protect(text,false),decrypt:bytes=>protect(bytes,true).toString("utf8")};

export async function bridge(client,port=47931){
  const secret=randomBytes(24),key=await webcrypto.subtle.importKey("raw",secret,"AES-GCM",false,["encrypt","decrypt"]);
  const seen=new Set(),models=new Set();
  let busy=false;
  async function run(msg,signal){
    if(msg.action==="models"){
      const list=await client.listModels({signal});
      models.clear();
      for(const m of list)models.add(m.slug);
      return {models:[...models]};
    }
    if(msg.action!=="review"||!models.has(msg.model)||typeof msg.prompt!=="string"||!msg.prompt.trim()||msg.prompt.length>32000)return {error:"모델이나 교정 요청을 확인해 주세요."};
    const result=await client.streamResponse({model:msg.model,input:msg.prompt,signal});
    if(!result.text?.trim())throw Error();
    return {text:result.text};
  }
  const server=createServer(async(req,res)=>{
    const deny=()=>{res.writeHead(403);res.end()};
    if(req.headers.host!=="127.0.0.1:"+server.address().port||req.url!=="/refine"||req.headers.origin!=="https://zeta-ai.io")return deny();
    res.setHeader("Access-Control-Allow-Origin","https://zeta-ai.io");
    res.setHeader("Cache-Control","no-store");
    if(req.method==="OPTIONS"){
      res.setHeader("Access-Control-Allow-Methods","POST");
      res.setHeader("Access-Control-Allow-Headers","content-type");
      res.setHeader("Access-Control-Allow-Private-Network","true");
      res.writeHead(204);return res.end();
    }
    if(req.method!=="POST"||req.headers["content-type"]!=="application/octet-stream")return deny();
    try{
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>250000)return deny();chunks.push(chunk)}
      const packet=Buffer.concat(chunks),iv=packet.subarray(0,12),id=iv.toString("hex");
      if(packet.length<29||seen.size>=10000||seen.has(id))return deny();
      const data=await webcrypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:Buffer.from("zb-request")},key,packet.subarray(12));
      const msg=JSON.parse(Buffer.from(data).toString());
      if(seen.has(id)||!Number.isFinite(msg.time)||Math.abs(Date.now()-msg.time)>30000)return deny();
      seen.add(id);
      let reply={error:"다른 요청을 처리 중이에요."};
      if(!busy){
        busy=true;
        const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),150000);
        res.on("close",()=>ctrl.abort());
        try{reply=await run(msg,ctrl.signal)}
        catch{reply={error:"ChatGPT 요청 실패 · 로그인, 구독 권한, 한도와 모델을 확인하세요."}}
        finally{clearTimeout(timer);busy=false}
      }
      if(res.destroyed)return;
      const nonce=randomBytes(12);
      const body=await webcrypto.subtle.encrypt({name:"AES-GCM",iv:nonce,additionalData:iv},key,Buffer.from(JSON.stringify(reply)));
      res.end(Buffer.concat([nonce,Buffer.from(body)]));
    }catch{if(!res.destroyed)deny()}
  });
  server.requestTimeout=15000;
  await new Promise((resolve,reject)=>server.once("error",reject).listen(port,"127.0.0.1",resolve));
  return {server,code:secret.toString("hex")};
}
async function main(){
  if(!vault.isAvailable())throw Error("Windows only");
  const {createChatGPT}=await import("./sdk/packages/local/dist/index.js");
  const client=createChatGPT({appId:"zerobook-connect",appName:"ZeroBook Connect",redirectPort:0,sendHostId:true,credentialEncryption:vault,
    openBrowser(url){
      const u=new URL(url);
      if(u.origin!=="https://auth.openai.com"||u.username||u.password)throw Error();
      const run=spawnSync(ps(),["-NoProfile","-NonInteractive","-Command","Start-Process -FilePath ([Console]::In.ReadToEnd())"],{input:url,windowsHide:true});
      if(run.status!==0)throw Error();
    }});
  const io=createInterface({input:process.stdin,output:process.stdout});
  let server;
  try{
    const session=await client.getSession();
    console.log("ZeroBook Connect | ChatGPT plan usage for manual reviews only.");
    const ans=await io.question("1 Continue with ChatGPT | 2 Disconnect | Enter Exit > ");
    if(ans==="2"){await client.disconnect();console.log("Disconnected");return}
    if(ans!=="1")return;
    const active=session.sharing?session:await client.signIn({reconsent:true});
    if(!active.sharing){console.log("Plan usage permission unavailable.");return}
    const pair=await bridge(client);server=pair.server;
    console.log("Pairing code (keep private, valid until exit):",pair.code);
    await io.question("Press Enter to stop. ");
  }finally{server?.closeAllConnections();server?.close();io.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error("Connect failed. Check SDK installation, account permission, Windows protection and port 47931.");process.exitCode=1});
