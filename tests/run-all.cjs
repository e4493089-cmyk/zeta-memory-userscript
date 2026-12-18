// Runs every tests/zerobook-*.cjs and fails if any one fails. The baseline is zero failures.
const {spawnSync}=require("node:child_process"),fs=require("node:fs"),path=require("node:path");
const files=fs.readdirSync(__dirname).filter(f=>/^zerobook-.*\.cjs$/.test(f)).sort();
const failed=[];
for(const f of files){
  const r=spawnSync(process.execPath,[path.join(__dirname,f)],{encoding:"utf8",timeout:300000,cwd:path.join(__dirname,"..")});
  const ok=r.status===0&&!r.error;
  if(!ok)failed.push(f);
  console.log((ok?"PASS ":"FAIL ")+f+(ok?"":"\n"+String(r.stderr||r.error||"").split("\n").slice(0,6).join("\n")));
}
console.log(`${files.length-failed.length}/${files.length} passed`);
if(failed.length)process.exitCode=1;
