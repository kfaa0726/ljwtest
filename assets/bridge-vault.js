import {$,element,applicationLabels,parseApplication,status} from "./bridge-core.js";
const storageKey="adic.bridge.private.v1";
const statuses=["접수","검토 중","승인","보완 요청","종료"];
let key,salt,items=[];
const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
const encode=b=>btoa(String.fromCharCode(...b));
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const message=(m,e=false)=>status($("#vault-status"),m,e);
async function derive(password,salt){
  const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:310000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
function envelope(raw){
  const obj=JSON.parse(raw);
  if(obj.v!==1||typeof obj.salt!=="string"||typeof obj.iv!=="string"||typeof obj.cipher!=="string"||decode(obj.salt).length!==16||decode(obj.iv).length!==12)throw new Error("백업 형식 오류");
  return obj;
}
async function save(){
  if(!key)return;
  const iv=bytes(12),plain=new TextEncoder().encode(JSON.stringify(items));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,plain);
  // 큰 보관함도 처리할 수 있도록 나누어 인코딩합니다.
  const b=new Uint8Array(cipher);let binary="";
  for(let i=0;i<b.length;i+=8192)binary+=String.fromCharCode(...b.subarray(i,i+8192));
  localStorage.setItem(storageKey,JSON.stringify({v:1,salt:encode(salt),iv:encode(iv),cipher:btoa(binary)}));
}
function button(label,fn){const b=element("button",label,"bridge-button");b.type="button";b.addEventListener("click",fn);return b;}
function render(){
  const root=$("#vault-list");root.replaceChildren();
  if(!items.length){root.append(element("p","보관된 신청이 없습니다.","bridge-note"));return;}
  for(const item of [...items].reverse()){
    const row=element("div",undefined,"bridge-row"),info=element("div");
    info.append(element("strong",item.payload.companyName),element("p",`${item.status} · ${item.receivedAt}`));
    const edit=button("검토",()=>showEditor(item,row));
    row.append(info,edit);root.append(row);
  }
}
function showEditor(item,row){
  const prior=row.querySelector("form");if(prior){prior.remove();return;}
  const form=element("form",undefined,"bridge-panel bridge-wide");
  const dl=element("dl",undefined,"bridge-details");
  for(const [k,label] of Object.entries(applicationLabels)){
    const v=item.payload[k];dl.append(element("dt",label),element("dd",Array.isArray(v)?v.join(", "):String(v??"")));
  }
  const sl=element("label","처리 상태","bridge-field"),sel=element("select");
  for(const s of statuses){const o=element("option",s);o.value=s;sel.append(o);}sel.value=item.status;sl.append(sel);
  const nl=element("label","관리 메모","bridge-field"),note=element("textarea");note.maxLength=5000;note.value=item.note||"";nl.append(note);
  const actions=element("div",undefined,"bridge-actions");
  const submit=element("button","저장","bridge-button primary");submit.type="submit";
  actions.append(submit,button("삭제",async()=>{
    if(!confirm("이 신청 기록을 보관함에서 삭제할까요?"))return;
    const previous=items;items=items.filter(x=>x.id!==item.id);
    try{await save();render();message("삭제했습니다.");}catch{items=previous;message("저장하지 못했습니다.",true);}
  }),button("닫기",()=>form.remove()));
  form.append(dl,sl,nl,actions);
  form.addEventListener("submit",async e=>{
    e.preventDefault();const old={status:item.status,note:item.note};item.status=sel.value;item.note=note.value;
    try{await save();render();message("변경 내용을 저장했습니다.");}
    catch{Object.assign(item,old);message("저장하지 못했습니다.",true);}
  });
  row.append(form);
}
function lock(){
  key=undefined;salt=undefined;items=[];$("#vault-list").replaceChildren();$("#vault-work").hidden=true;
  $("#vault-lock").hidden=true;$("#vault-export").hidden=true;$("#vault-open").hidden=false;
  $("#vault-password").disabled=false;$("#vault-password").value="";$("#vault-confirm").value="";
  $("#vault-confirm-label").hidden=Boolean(localStorage.getItem(storageKey));message("보관함을 잠갔습니다.");
}
$("#vault-confirm-label").hidden=Boolean(localStorage.getItem(storageKey));
$("#vault-login").addEventListener("submit",async e=>{
  e.preventDefault();if(key)return;
  const password=$("#vault-password").value,raw=localStorage.getItem(storageKey);
  if(!raw&&password!==$("#vault-confirm").value){message("비밀번호 확인이 일치하지 않습니다.",true);return;}
  if(!crypto.subtle){message("HTTPS 환경에서 보관함을 열어 주세요.",true);return;}
  try{
    if(raw){
      const obj=envelope(raw);salt=decode(obj.salt);key=await derive(password,salt);
      const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(obj.iv)},key,decode(obj.cipher));
      items=JSON.parse(new TextDecoder().decode(plain));if(!Array.isArray(items))throw new Error();
    }else{salt=bytes(16);key=await derive(password,salt);items=[];await save();}
    $("#vault-password").value="";$("#vault-confirm").value="";$("#vault-password").disabled=true;
    $("#vault-confirm-label").hidden=true;$("#vault-open").hidden=true;$("#vault-lock").hidden=false;
    $("#vault-export").hidden=false;$("#vault-work").hidden=false;render();message("보관함을 열었습니다.");
  }catch{key=undefined;items=[];message("보관함을 열지 못했습니다. 비밀번호와 백업을 확인해 주세요.",true);}
});
$("#vault-lock").addEventListener("click",lock);
$("#import-form").addEventListener("submit",async e=>{
  e.preventDefault();if(!key)return;
  try{
    const payload=parseApplication($("#import-text").value);
    const item={id:crypto.randomUUID(),receivedAt:new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date()),status:"접수",note:"",payload};
    items.push(item);try{await save();}catch(error){items.pop();throw error;}
    $("#import-text").value="";render();message("신청 내용을 보관함에 추가했습니다.");
  }catch(error){message(error.message||"신청 내용을 가져오지 못했습니다.",true);}
});
$("#vault-export").addEventListener("click",()=>{
  const raw=localStorage.getItem(storageKey);if(!key||!raw)return;
  const url=URL.createObjectURL(new Blob([raw],{type:"application/json"})),a=element("a");
  a.href=url;a.download="bridge-private-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$("#vault-file").addEventListener("change",async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>10000000)throw new Error();
    const raw=await file.text();envelope(raw);
    if(localStorage.getItem(storageKey)&&!confirm("현재 보관함을 선택한 암호화 백업으로 교체할까요?"))return;
    localStorage.setItem(storageKey,raw);lock();message("백업을 가져왔습니다. 백업 비밀번호로 열어 주세요.");
  }catch{message("올바른 암호화 백업 파일을 선택해 주세요.",true);}
  finally{e.target.value="";}
});
