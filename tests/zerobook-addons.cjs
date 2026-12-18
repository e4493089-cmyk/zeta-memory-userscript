async function check(s){
  // A Windows checkout (core.autocrlf) has CRLF; the slice below looks for "\n  }\n".
  s=s.replace(/\r\n/g,"\n");
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
  class Node {
    constructor(){this.dataset={};this.style={};this.children=[];this.fields={};this.value="";this.isConnected=true}
    append(...nodes){this.children.push(...nodes)}
    replaceChildren(){this.children=[]}
    contains(n){return this===n||this.children.some(c=>c.contains(n))}
    addEventListener(k,fn){this[k]=fn}
    setAttribute(k,v){this[k]=v}
    get classList(){return {add:()=>{}}}
    showModal(){this.open=true}
    close(){this.open=false}
    querySelector(q){if(q==="textarea")return null;const key=q.split(/["']/)[1];return this.fields[key]??=new Node()}
    dispatchEvent(){}
  }
  const slot=new Node(),vars={id:"a",calls:0};
  const start=s.indexOf("  function refineBubble("),end=s.indexOf("\n  }\n",s.indexOf("  function bindAddonSlot(",start));
  const init=new Function("vars","document",`
    const hostRoomId=()=>vars.id,get=async()=>vars.mode,set=async(k,v)=>vars.mode=v;
    const window={confirm:()=>true},getSettings=async()=>({apiProvider:"openrouter",apiModels:{openrouter:"test"}});
    const askAI=async(p,j,m,o)=>{vars.calls++;vars.model=o.expectedModel;return "수정"};
    ${s.slice(start,end+5)}
    return manageAddons;
  `)(vars,{createElement:()=>new Node()});
  init(slot);await slot.refreshAddons();
  const click=async(i=0)=>slot.children[2].children[i].click({isTrusted:true});
  assert(slot.dataset.mode==="off","default");
  // v1.9.8 moved the refine form into a dialog: [title, info, switches, open button, dialog > form].
  const findApp=()=>slot.children.find(c=>c.id==="zb-refine-dialog")?.children.find(c=>c.id==="zb-refine");
  await click();const app=findApp();
  assert(app&&app.id==="zb-refine"&&vars.calls===0,"opt-in");
  app.querySelector("'original'").value="원문";app.input({target:app.fields.original});
  assert(app.fields.prompt.value.includes("원문"),"prompt");
  const button={dataset:{zbService:"review"},closest:()=>app};
  await slot.click({isTrusted:true,target:{closest:()=>button}});
  assert(vars.calls===1&&vars.model==="openrouter/test"&&app.fields.result.value==="수정","review");
  vars.id="b";await slot.refreshAddons();
  assert(!slot.contains(app)&&findApp()?.dataset.zbRoom==="b","room isolation");
  await click();assert(vars.mode==="paused","disable");
  await click();await click(1);assert(vars.mode==="off","remove");
  return "addon passed";
}
check(require("fs").readFileSync(__dirname+"/../zerobook.user.js","utf8")).then(console.log).catch(e=>{console.error(e);process.exitCode=1});
