// ZETA Archive personal R2 encrypted backup endpoint.
// Bind a private R2 bucket as BACKUPS and add BACKUP_TOKEN as a Worker secret.
const validSlot=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const validVersion=v=>typeof v==="string"&&/^v-[0-9]{13}-[a-f0-9]{32}$/.test(v);
function equal(a,b){a=String(a||"");b=String(b||"");let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
function result(value,status=200){return Response.json(value,{status,headers:{"cache-control":"no-store"}});}
async function listAll(bucket,prefix){let cursor,items=[];do{const page=await bucket.list({prefix,limit:1000,...(cursor?{cursor}:{})});items.push(...page.objects);cursor=page.truncated?page.cursor:null;if(items.length>=10000)break;}while(cursor);return items;}
export default {
  async fetch(request,env){
    try{
      if(request.method!=="POST")return result({ok:false,error:"method"},405);
      if(!env.BACKUP_TOKEN||env.BACKUP_TOKEN.length<32||!env.BACKUPS)return result({ok:false,error:"not-configured"},503);
      const size=Number(request.headers.get("content-length")||0);if(size>12582912)return result({ok:false,error:"size"},413);
      const reader=request.body?.getReader();if(!reader)return result({ok:false,error:"body"},400);
      const chunks=[];let total=0;for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>12582912){await reader.cancel();return result({ok:false,error:"size"},413);}chunks.push(value);}
      const req=JSON.parse(await new Blob(chunks).text());
      if(typeof req.token!=="string"||req.token.length>512||!equal(env.BACKUP_TOKEN,req.token))return result({ok:false,error:"unauthorized"},401);
      if(req.action==="ping")return result({ok:true,protocol:1,provider:"r2"});
      if(req.action==="list"){const all=await listAll(env.BACKUPS,"zeta/");const items=all.map(o=>{const m=/^zeta\/([a-f0-9]{64})\/(v-[0-9]{13}-[a-f0-9]{32})\.json$/.exec(o.key);return m?{slot:m[1],version:m[2],at:o.uploaded.getTime(),size:o.size}:null;}).filter(Boolean).sort((a,b)=>b.at-a.at).slice(0,1000);return result({ok:true,items});}
      if(!validSlot(req.slot)||!validVersion(req.version))return result({ok:false,error:"bad-key"},400);
      const prefix="zeta/"+req.slot+"/",key=prefix+req.version+".json";
      if(req.action==="get"){const obj=await env.BACKUPS.get(key);if(!obj)return result({ok:false,error:"not-found"},404);if(obj.size>12582912)return result({ok:false,error:"size"},413);return result({ok:true,envelope:JSON.parse(await obj.text())});}
      if(req.action!=="put"||req.envelope?.format!=="zeta-memory-cloud-v1"||typeof req.envelope.data!=="string")return result({ok:false,error:"bad-request"},400);
      if(!await env.BACKUPS.head(key))await env.BACKUPS.put(key,JSON.stringify(req.envelope),{httpMetadata:{contentType:"application/json"}});
      const rows=(await listAll(env.BACKUPS,prefix)).filter(o=>/^v-[0-9]{13}-[a-f0-9]{32}\.json$/.test(o.key.slice(prefix.length))).sort((a,b)=>b.uploaded.getTime()-a.uploaded.getTime()||b.key.localeCompare(a.key));
      const obsolete=rows.slice(3).map(o=>o.key);if(obsolete.length)await env.BACKUPS.delete(obsolete);
      return result({ok:true,version:req.version});
    }catch(_){return result({ok:false,error:"backup-operation-failed"},500);}
  }
};
