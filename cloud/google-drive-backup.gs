// ZETA Archive personal Google Drive encrypted backup endpoint.
// Set BACKUP_TOKEN (>=32 random characters) only in Script Properties.
// Deploy as Web app, Execute as me, access Anyone (if supported by your account).
// Only the encrypted payload is stored. Never put the encryption password here.
function json_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function equal_(a,b){a=String(a||"");b=String(b||"");var n=Math.max(a.length,b.length),d=a.length^b.length;for(var i=0;i<n;i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
function validSlot_(v){return typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);}
function validVersion_(v){return typeof v==="string"&&/^v-[0-9]{13}-[a-f0-9]{32}$/.test(v);}
function records_(folder,slot){var rows=[],it=folder.getFiles();while(it.hasNext()){var f=it.next(),m=/^zeta-([a-f0-9]{64})-(v-[0-9]{13}-[a-f0-9]{32})\.json$/.exec(f.getName());if(!m||(slot&&m[1]!==slot))continue;rows.push({slot:m[1],version:m[2],at:f.getDateCreated().getTime(),size:f.getSize(),file:f});}return rows.sort(function(a,b){return b.at-a.at||b.version.localeCompare(a.version);});}
// Preserve an existing destination, even if renamed. Never adopt an unrelated same-name folder.
function backupFolder_(props){
  var id=props.getProperty("FOLDER_ID");
  if(!id){
    var init=LockService.getScriptLock();
    init.waitLock(15000);
    try{
      id=props.getProperty("FOLDER_ID");
      if(!id){
        var created=DriveApp.createFolder("제로북 백업");
        props.setProperty("FOLDER_ID",created.getId());
        return created;
      }
    }finally{init.releaseLock();}
  }
  var folder=DriveApp.getFolderById(id);
  if(folder.isTrashed())throw Error("folder-trashed");
  return folder;
}
function doPost(e){
  var lock=null;
  try{
    var p=PropertiesService.getScriptProperties(),secret=p.getProperty("BACKUP_TOKEN");
    if(!secret||secret.length<32)return json_({ok:false,error:"not-configured"});
    var raw=e&&e.postData&&e.postData.contents;if(!raw||raw.length>12582912)return json_({ok:false,error:"request-size"});
    var req=JSON.parse(raw);if(typeof req.token!=="string"||req.token.length>512||!equal_(secret,req.token))return json_({ok:false,error:"unauthorized"});
    if(["ping","list","get","put"].indexOf(req.action)<0)return json_({ok:false,error:"bad-request"});
    var folder=backupFolder_(p);
    if(req.action==="ping")return json_({ok:true,protocol:1,provider:"drive"});
    if(req.action==="list")return json_({ok:true,items:records_(folder,null).slice(0,1000).map(function(r){return {slot:r.slot,version:r.version,at:r.at,size:r.size};})});
    if(!validSlot_(req.slot)||!validVersion_(req.version))return json_({ok:false,error:"bad-key"});
    var name="zeta-"+req.slot+"-"+req.version+".json";
    if(req.action==="get"){var it=folder.getFilesByName(name);if(!it.hasNext())return json_({ok:false,error:"not-found"});var file=it.next();if(file.getSize()>12582912)return json_({ok:false,error:"size"});return json_({ok:true,envelope:JSON.parse(file.getBlob().getDataAsString())});}
    if(req.action!=="put"||!req.envelope||req.envelope.format!=="zeta-memory-cloud-v1"||typeof req.envelope.data!=="string")return json_({ok:false,error:"bad-request"});
    lock=LockService.getScriptLock();if(!lock.tryLock(15000))return json_({ok:false,error:"busy"});
    var prior=folder.getFilesByName(name);if(!prior.hasNext())folder.createFile(name,JSON.stringify(req.envelope),MimeType.PLAIN_TEXT);
    var rows=records_(folder,req.slot);for(var i=3;i<rows.length;i++)rows[i].file.setTrashed(true);
    return json_({ok:true,version:req.version});
  }catch(err){return json_({ok:false,error:"backup-operation-failed"});}
  finally{if(lock)try{lock.releaseLock();}catch(_){}}
}
