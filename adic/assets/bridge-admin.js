import {$,element,areas,httpsUrl,loadBridge,status,today,publicKeyValid,supabaseProject} from "./bridge-core.js?v=shared-1";
import {initOnline} from "./bridge-online.js?v=shared-1";
import "./bridge-vault.js";
const endpoint="https://api.github.com/repos/kfaa0726/ljwtest/contents/adic/data/bridge.json";
let data,baseline,token,sha,dirty=false,busy=false,tab="companies",editing;
const ghStatus=(m,e=false)=>status($("#github-status"),m,e);
const uid=()=>crypto.randomUUID();
const companyFields=[
  ["name","기업명","text",true],["region","소재지(시·군·구)","text",true],["employees","제공 자료상 임직원 수","number"],
  ["areas","사업 분야(쉼표로 구분)","areas",true],["intro","기업 소개","textarea",true],
  ["website","기업 홈페이지","url"],["active","공개","check"],
];
const jobFields=[
  ["companyId","기업","company",true],["title","공고 제목","text",true],["career","경력 구분","text",true],
  ["employment","고용 형태","text",true],["region","근무 지역","text"],["start","접수 시작일","date"],
  ["end","마감일(상시채용은 비워 둠)","date"],["url","공고 원문 링크","url",true],
  ["source","출처","text",true],["checked","마지막 확인일","date",true],["active","공개","check"],
];
const settingFields=[
  ["programName","프로그램명","text",true],["deadline","모집 안내 마감일","date"],["launch","시작 일정","text",true],
  ["email","문의·신청 이메일","email",true],["phone","문의 전화","text",true],["acceptingApplications","기업 신청 접수 중","check"],
  ["useSharedSupabase","KOSAC Supabase 공개 설정 공유","check"],["privacyRetention","개인정보 보유기간 안내","text"],["supabaseUrl","Supabase 프로젝트 URL","url"],
  ["supabaseAnonKey","Supabase 공개 키(anon 또는 publishable)","text"],
];
function field(spec,value){
  const [name,label,type,required]=spec;
  const wrap=element("label",label,"bridge-field"+(type==="textarea"?" wide":""));
  let input;
  if(type==="company"){
    input=element("select");const empty=element("option","기업 선택");empty.value="";input.append(empty);
    for(const c of data.companies){const o=element("option",c.name+(c.active?"":" (비공개)"));o.value=c.id;input.append(o);}
  }else if(type==="textarea"){input=element("textarea");input.rows=4;input.maxLength=2000;}
  else{input=element("input");input.type=type==="check"?"checkbox":type==="areas"?"text":type;input.maxLength=type==="url"?2000:250;}
  input.name=name;input.required=Boolean(required);
  if(type==="check")input.checked=value!==false;
  else input.value=Array.isArray(value)?value.join(", "):String(value??"");
  if(type==="number"){input.min="1";input.max="100000";}
  if(name==="checked")input.max=today();
  if(type==="check"){wrap.className="bridge-check";wrap.prepend(input);}
  else wrap.append(input);
  return wrap;
}
function changed(){
  dirty=true;$("#github-publish").disabled=!token||busy;ghStatus("변경 사항이 준비되었습니다. GitHub에 저장하면 공개됩니다.");
}
function switchTab(next){
  tab=next;editing=undefined;$("#record-form").hidden=true;
  document.querySelectorAll("[data-admin-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.adminTab===next)));
  $("#public-editor").hidden=!["companies","jobs"].includes(next);
  $("#settings-panel").hidden=next!=="settings";$("#applications-panel").hidden=next!=="applications";
  if(!data)return;
  if(next==="companies"||next==="jobs")renderList();
  if(next==="settings")renderSettings();
}
function button(label,fn){
  const b=element("button",label,"bridge-button");b.type="button";b.addEventListener("click",fn);return b;
}
function renderList(){
  const companies=tab==="companies",root=$("#editor-list");root.replaceChildren();
  $("#editor-heading").textContent=companies?"참여기업 관리":"채용공고 관리";
  root.append(button(companies?"기업 추가":"공고 추가",()=>edit()));
  for(const item of data[tab]){
    const row=element("div",undefined,"bridge-row"),info=element("div");
    info.append(element("strong",companies?item.name:item.title),element("p",item.active?"공개":"비공개","bridge-note"));
    if(!companies)info.append(element("p",data.companies.find(c=>c.id===item.companyId)?.name||"기업 없음","bridge-note"));
    const actions=element("div",undefined,"bridge-actions");
    actions.append(button("수정",()=>edit(item)),button("삭제",()=>{
      if(companies&&data.jobs.some(j=>j.companyId===item.id)){alert("연결된 공고가 있습니다. 기업을 비공개로 전환하거나 공고를 먼저 정리해 주세요.");return;}
      if(!confirm("이 항목을 변경 목록에서 삭제할까요?"))return;
      data[tab]=data[tab].filter(x=>x.id!==item.id);$("#record-form").hidden=true;changed();renderList();
    }));
    row.append(info,actions);root.append(row);
  }
}
function edit(item){
  editing=item?.id;const specs=tab==="companies"?companyFields:jobFields;
  $("#record-title").textContent=(tab==="companies"?"기업":"공고")+(item?" 수정":" 추가");
  const root=$("#record-fields");root.replaceChildren(...specs.map(s=>field(s,item?.[s[0]])));
  $("#record-form").hidden=false;$("#record-form").scrollIntoView({block:"nearest"});
}
function readFields(form,specs){
  const fd=new FormData(form),out={};
  for(const [name,,type] of specs){
    const v=String(fd.get(name)||"").trim();
    out[name]=type==="check"?fd.has(name):type==="areas"?v.split(",").map(x=>x.trim()).filter(Boolean):type==="number"?(v?Number(v):null):v;
    if(type==="url"&&v&&!httpsUrl(v))throw new Error("HTTPS 링크를 입력해 주세요.");
  }
  return out;
}
$("#record-form").addEventListener("submit",e=>{
  e.preventDefault();
  try{
    const specs=tab==="companies"?companyFields:jobFields;
    const values=readFields(e.target,specs);
    if(tab==="companies"&&!values.areas.length)throw new Error("사업 분야를 입력해 주세요.");
    if(tab==="jobs"&&values.end&&values.start&&values.end<values.start)throw new Error("마감일이 시작일보다 빠릅니다.");
    if(tab==="jobs"&&values.checked>today())throw new Error("확인일은 오늘 이전으로 입력해 주세요.");
    const obj={id:editing||uid(),...values};
    if(editing)data[tab]=data[tab].map(x=>x.id===editing?obj:x);else data[tab].unshift(obj);
    $("#record-form").hidden=true;editing=undefined;changed();renderList();
  }catch(error){ghStatus(error.message,true);}
});
$("#record-cancel").addEventListener("click",()=>{$("#record-form").hidden=true;editing=undefined;});
let checkSequence = 0;
async function checkSupabase(settings) {
  const sequence = ++checkSequence, node = $("#supabase-status"), project = supabaseProject(settings);
  if (!project) { status(node, "사용할 Supabase 공개 설정이 없습니다.", true); return; }
  const source = project.source === "shared" ? "KOSAC 공유 설정" : "별도 프로젝트 설정";
  status(node, source + " 감지 · API 응답 확인 중입니다.");
  try {
    const response = await fetch(project.url + "/rest/v1/", {
      headers: {"apikey":project.key, "Accept":"application/openapi+json"}, cache:"no-store", redirect:"error", signal:AbortSignal.timeout(10000)
    });
    if (sequence !== checkSequence) return;
    if (response.ok) {
      const spec = await response.json();
      if (spec.paths?.["/rpc/submit_bridge_application"]) {
        status(node, source + " · 접수 함수 API 확인. 관리자 권한과 실제 접수는 별도 테스트가 필요합니다.");
      } else {
        status(node, source + " · API는 응답했지만 접수 함수가 보이지 않습니다. bridge/setup.sql과 API 설정을 확인하세요.", true);
      }
    } else if (response.status === 404) {
      status(node, source + " · API 문서를 찾지 못했습니다. 프로젝트와 API 설정을 확인하세요.", true);
    } else {
      status(node, source + " · API 응답 " + response.status + ". 프로젝트와 테이블 권한을 확인하세요.", true);
    }
  } catch {
    if (sequence === checkSequence) status(node, source + " · API 응답을 확인하지 못했습니다. 네트워크와 프로젝트 상태를 확인하세요.", true);
  }
}
$("#supabase-check").addEventListener("click", () => { if (data) checkSupabase(data.settings); });
function renderSettings(){
  $("#settings-fields").replaceChildren(...settingFields.map(s=>field(s,data.settings[s[0]]??(["acceptingApplications","useSharedSupabase"].includes(s[0])?true:""))));
}
$("#settings-form").addEventListener("submit",e=>{
  e.preventDefault();
  try{
    const s=readFields(e.target,settingFields);
    if(s.supabaseUrl||s.supabaseAnonKey){
      const u=new URL(s.supabaseUrl);
      if(u.protocol!=="https:"||!/^[a-z0-9-]+\.supabase\.co$/.test(u.hostname)||u.pathname!=="/"||u.search||u.hash||u.username||u.password||!publicKeyValid(s.supabaseAnonKey)||!s.privacyRetention)throw new Error("Supabase 프로젝트 URL, 공개 키와 보유기간을 확인해 주세요.");
    }
    data.settings=s;initOnline(s);checkSupabase(s);changed();
  }catch(error){ghStatus(error.message,true);}
});
function encode(obj){
  const bytes=new TextEncoder().encode(JSON.stringify(obj,null,2)+"\n");let binary="";
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
function decode(str){
  const bytes=Uint8Array.from(atob(str.replace(/\s/g,"")),x=>x.charCodeAt(0));
  const value=JSON.parse(new TextDecoder().decode(bytes));
  if(!Array.isArray(value.companies)||!Array.isArray(value.jobs)||!value.settings)throw new Error("데이터 형식 오류");
  return value;
}
async function github(auth,body){
  const res=await fetch(endpoint+(body?"":"?ref=main"),{
    method:body?"PUT":"GET",headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+auth,"X-GitHub-Api-Version":"2022-11-28",...(body?{"Content-Type":"application/json"}:{})},
    body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",
  });
  if(res.status===409||res.status===422)throw new Error("다른 변경 사항이 있거나 저장이 거부되었습니다. 현재 편집 내용을 확인해 주세요.");
  if(!res.ok)throw new Error("GitHub 접근에 실패했습니다. 토큰과 권한을 확인해 주세요.");
  return res.json();
}
$("#github-form").addEventListener("submit",async e=>{
  e.preventDefault();if(busy)return;
  const candidate=$("#github-token").value.trim();$("#github-token").value="";
  if(!candidate.startsWith("github_pat_")){ghStatus("세분화된 GitHub 토큰을 입력해 주세요.",true);return;}
  busy=true;
  try{
    const file=await github(candidate),remote=decode(file.content);
    if(dirty&&JSON.stringify(remote)!==baseline)throw new Error("GitHub에 새 변경이 있습니다. 현재 편집 내용을 보존하고 최신 내용을 확인해 주세요.");
    if(!dirty){data=remote;switchTab(tab);initOnline(data.settings);checkSupabase(data.settings);}
    token=candidate;sha=file.sha;baseline=JSON.stringify(remote);$("#github-form").hidden=true;$("#github-disconnect").hidden=false;
    $("#github-publish").disabled=!dirty;ghStatus("GitHub에 연결했습니다.");
  }catch(error){ghStatus(error.message,true);}finally{busy=false;}
});
$("#github-disconnect").addEventListener("click",()=>{
  token=undefined;sha=undefined;$("#github-form").hidden=false;$("#github-disconnect").hidden=true;$("#github-publish").disabled=true;ghStatus("GitHub 연결을 해제했습니다.");
});
$("#github-publish").addEventListener("click",async()=>{
  if(!token||!dirty||busy)return;
  if(!confirm("기업 소개, 공고와 프로그램 설정을 공개할까요? 신청자 개인정보는 저장하지 않습니다."))return;
  busy=true;$("#github-publish").disabled=true;
  try{
    const result=await github(token,{message:"인재브릿지 공개 정보 업데이트",content:encode(data),sha,branch:"main"});
    sha=result.content.sha;baseline=JSON.stringify(data);dirty=false;ghStatus("저장했습니다. Pages 배포 후 공개 화면에 반영됩니다.");
  }catch(error){ghStatus(error.message,true);}
  finally{busy=false;$("#github-publish").disabled=!token||!dirty;}
});
document.querySelectorAll("[data-admin-tab]").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.adminTab)));
window.addEventListener("beforeunload",e=>{if(dirty)e.preventDefault();});
try{
  data=await loadBridge();baseline=JSON.stringify(data);switchTab(tab);initOnline(data.settings);checkSupabase(data.settings);ghStatus("공개 정보를 불러왔습니다. 저장하려면 GitHub에 연결하세요.");
}catch(error){ghStatus(error.message,true);$("#public-editor").hidden=true;}
