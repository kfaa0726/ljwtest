import {$,loadBridge,element,link,tag,details,jobCard,activeJob,empty,httpsUrl} from "./bridge-core.js";
const root=$("#company-detail");
try{
  const data=await loadBridge(), id=new URLSearchParams(location.search).get("id");
  const c=data.companies.find(x=>x.id===id&&x.active);
  root.replaceChildren();
  if(!c)empty(root,"해당 참여기업을 찾을 수 없습니다.");
  else{
    const head=element("div",undefined,"bridge-heading");
    head.append(element("p","참여기업 소개","bridge-kicker"),element("h1",c.name),element("p",c.intro));
    const panel=element("section",undefined,"bridge-panel");
    panel.append(element("h2","기업 정보"),details([["소재지",c.region],["사업 분야",(c.areas||[]).join(", ")],["제공 자료상 임직원 수",c.employees?`${c.employees}명`:""]]));
    const url=httpsUrl(c.website);if(url)panel.append(link("기업 홈페이지 ↗",url,"bridge-text-link",true));
    const section=element("section",undefined,"bridge-panel");section.append(element("h2","채용공고"));
    const grid=element("div",undefined,"bridge-grid");
    const jobs=data.jobs.filter(j=>j.companyId===c.id&&activeJob(j,data.companies));
    if(jobs.length)grid.append(...jobs.map(j=>jobCard(j,data.companies,"../")));else empty(grid,"현재 등록된 접수기간 내 공고가 없습니다.");
    section.append(grid);
    root.append(head,panel,section);
    document.title=c.name+" | 인재브릿지";
  }
}catch(error){empty(root,error.message);}
