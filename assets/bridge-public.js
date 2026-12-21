import {$,areas,loadBridge,element,tag,link,companyCard,jobCard,activeJob,matches,empty,details,dateLabel} from "./bridge-core.js";
let data;
const tabs=["companies","jobs","program"];
function showTab(){
  const tab=tabs.includes(location.hash.slice(1))?location.hash.slice(1):"companies";
  document.querySelectorAll("[data-panel]").forEach(p=>p.hidden=p.dataset.panel!==tab);
  document.querySelectorAll("[data-tab]").forEach(a=>{
    if(a.dataset.tab===tab)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
  });
}
function companies(){
  const query=$("#company-query").value, area=$("#area-filter").value;
  const list=data.companies.filter(c=>c.active&&(!area||c.areas.includes(area))&&matches([c.name,c.region,c.intro,...c.areas].join(" "),query));
  $("#company-count").textContent=`참여기업 ${list.length.toLocaleString("ko-KR")}곳`;
  const root=$("#company-list");root.replaceChildren();
  if(!list.length)return empty(root,"조건에 맞는 기업이 없습니다.");
  root.append(...list.map(c=>companyCard(c,data.jobs)));
}
function jobs(){
  const query=$("#job-query").value,career=$("#career-filter").value;
  const list=data.jobs.filter(j=>activeJob(j,data.companies)&&(!career||[j.career,j.employment].some(v=>(v||"").includes(career)))&&matches([j.title,j.career,j.employment,data.companies.find(c=>c.id===j.companyId)?.name||""].join(" "),query));
  $("#job-count").textContent=`접수기간 내 공고 ${list.length.toLocaleString("ko-KR")}건`;
  const root=$("#job-list");root.replaceChildren();
  if(!list.length)return empty(root,"조건에 맞는 접수기간 내 공고가 없습니다.");
  root.append(...list.map(j=>jobCard(j,data.companies)));
}
window.addEventListener("hashchange",showTab);showTab();
try{
  data=await loadBridge();
  const options=[...new Set([...areas,...data.companies.flatMap(c=>c.areas||[])])];
  for(const a of options){const o=element("option",a);o.value=a;$("#area-filter").append(o);}
  $("#company-query").addEventListener("input",companies);$("#area-filter").addEventListener("change",companies);
  $("#job-query").addEventListener("input",jobs);$("#career-filter").addEventListener("change",jobs);
  companies();jobs();
  const s=data.settings;
  $("#program-details").replaceWith(Object.assign(details([
    ["프로그램명",s.programName],["모집 대상","광고·마케팅 신규 인력이 필요한 중소기업"],
    ["매칭 직무","광고, 홍보, 마케팅, 미디어, 디자인, 영상 등"],["매칭 대상","신입·인턴"],
    ["참여비","무료"],["신청 마감",s.deadline?dateLabel(s.deadline):"운영기관 문의"],["시작 일정",s.launch],
  ]),{id:"program-details"}));
  $("#program-contact").textContent=`문의 ${s.phone} · ${s.email}`;
}catch(error){
  $("#company-count").textContent=error.message;$("#job-count").textContent=error.message;
}
