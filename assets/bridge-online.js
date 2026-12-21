import {$,element,applicationLabels,supa,status,supabaseConfig} from "./bridge-core.js?v=shared-1";
const statuses=["접수","검토 중","승인","보완 요청","종료"];
let config,token,items=[];
const message=(m,e=false)=>status($("#online-status"),m,e);
function button(label,fn){
  const b=element("button",label,"bridge-button");b.type="button";b.addEventListener("click",fn);return b;
}
function render(){
  const root=$("#online-list");root.replaceChildren();
  if(!items.length){root.append(element("p","온라인 신청 내역이 없습니다.","bridge-note"));return;}
  for(const item of items){
    const row=element("div",undefined,"bridge-row"),info=element("div");
    info.append(element("strong",item.payload.companyName),element("p",item.status+" · "+new Date(item.created_at).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"})));
    row.append(info,button("검토",()=>editor(item,row)));root.append(row);
  }
}
function editor(item,row){
  const previous=row.querySelector("form");if(previous){previous.remove();return;}
  const form=element("form",undefined,"bridge-panel bridge-wide"),dl=element("dl",undefined,"bridge-details");
  for(const [k,label] of Object.entries(applicationLabels)){
    const v=item.payload[k];dl.append(element("dt",label),element("dd",Array.isArray(v)?v.join(", "):String(v??"")));
  }
  const sl=element("label","처리 상태","bridge-field"),select=element("select");
  for(const s of statuses){const o=element("option",s);o.value=s;select.append(o);}select.value=item.status;sl.append(select);
  const nl=element("label","관리 메모","bridge-field"),note=element("textarea");note.maxLength=5000;note.value=item.note||"";nl.append(note);
  const actions=element("div",undefined,"bridge-actions"),save=element("button","저장","bridge-button primary");save.type="submit";
  actions.append(save,button("삭제",async()=>{
    if(!confirm("이 온라인 신청 기록을 영구 삭제할까요?"))return;
    try{
      const result=await supa(config,"/rest/v1/bridge_applications?id=eq."+encodeURIComponent(item.id),{method:"DELETE",token,headers:{Prefer:"return=representation"}});
      if(!result?.length)throw new Error();items=items.filter(x=>x.id!==item.id);render();message("삭제했습니다.");
    }catch{message("삭제하지 못했습니다. 로그인과 권한을 확인해 주세요.",true);}
  }),button("닫기",()=>form.remove()));
  form.append(dl,sl,nl,actions);
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    try{
      const result=await supa(config,"/rest/v1/bridge_applications?id=eq."+encodeURIComponent(item.id),{method:"PATCH",token,body:{status:select.value,note:note.value},headers:{Prefer:"return=representation"}});
      if(!result?.length)throw new Error();Object.assign(item,result[0]);render();message("변경 내용을 저장했습니다.");
    }catch{message("저장하지 못했습니다. 로그인과 권한을 확인해 주세요.",true);}
  });
  row.append(form);
}
async function refresh(){
  let result=[];
  for(let offset=0;;offset+=100){
    const page=await supa(config,`/rest/v1/bridge_applications?select=id,created_at,payload,status,note&order=created_at.desc&limit=100&offset=${offset}`,{token});
    if(!Array.isArray(page))throw new Error();result.push(...page);if(page.length<100)break;
  }
  items=result;render();message(`신청 ${items.length}건을 불러왔습니다.`);
}
function clear(){
  token=undefined;items=[];$("#online-list").replaceChildren();$("#online-logout").hidden=true;
  $("#online-login button[type=submit]").hidden=false;$("#online-login").reset();
}
export function initOnline(settings){
  config=supabaseConfig(settings);$("#online-panel").hidden=!config;clear();
  if(!config)return;
}
$("#online-login").addEventListener("submit",async e=>{
  e.preventDefault();if(!config)return;
  const f=e.target,email=f.elements.email.value,password=f.elements.password.value;f.elements.password.value="";
  try{
    const session=await supa(config,"/auth/v1/token?grant_type=password",{method:"POST",body:{email,password}});
    if(!session?.access_token)throw new Error();
    const allowed=await supa(config,"/rest/v1/rpc/bridge_is_admin",{method:"POST",body:{},token:session.access_token});
    if(allowed!==true)throw new Error();
    token=session.access_token;
    await refresh();$("#online-logout").hidden=false;f.querySelector("button[type=submit]").hidden=true;
  }catch{clear();message("로그인하지 못했습니다. 계정과 관리자 등록 여부를 확인해 주세요.",true);}
});
$("#online-logout").addEventListener("click",async()=>{
  const t=token;clear();
  try{if(t)await supa(config,"/auth/v1/logout",{method:"POST",token:t});}catch{}
  message("로그아웃했습니다.");
});
