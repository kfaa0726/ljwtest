import { element, httpsUrl } from "./shared.js";
export { element, httpsUrl };
export const areas = ["광고","홍보(PR)","마케팅","미디어·매체","광고제작","디자인·영상","광고주","AI 마케팅 솔루션","기타"];
export const $ = (selector) => document.querySelector(selector);
export const today = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const dateLabel = (date) => date ? date.replaceAll("-",".") : "";
export const companyUrl = (id) => `../company/?id=${encodeURIComponent(id)}`;
export function activeJob(job, companies, day=today()) {
  if (!job.active || !companies.some(c=>c.id===job.companyId && c.active)) return false;
  if (job.start && job.start>day || job.end && job.end<day) return false;
  if (!job.end && (!job.checked || (Date.parse(day)-Date.parse(job.checked))>30*86400000)) return false;
  return true;
}
export function jobPeriod(job) {
  return job.end ? `~ ${dateLabel(job.end)}` : "채용 시까지 · 원문 확인";
}
export async function loadBridge() {
  const response=await fetch(new URL("../data/bridge.json",import.meta.url),{cache:"no-cache"});
  if(!response.ok) throw new Error("인재브릿지 정보를 불러오지 못했습니다.");
  const data=await response.json();
  if(!Array.isArray(data.companies)||!Array.isArray(data.jobs)||!data.settings) throw new Error("데이터 형식이 올바르지 않습니다.");
  return data;
}
export function link(label,href,cls="bridge-text-link",external=false) {
  const a=element("a",label,cls);
  a.href=href;
  if(external){a.target="_blank";a.rel="noopener noreferrer";}
  return a;
}
export function tag(text){return element("span",text,"bridge-tag");}
export function details(rows) {
  const dl=element("dl",undefined,"bridge-details");
  for(const [label,value] of rows) if(value!==undefined && value!==null && value!=="") dl.append(element("dt",label),element("dd",String(value)));
  return dl;
}
export function companyCard(c,jobs,base="./") {
  const card=element("article",undefined,"bridge-card");
  card.append(element("p",c.region||"소재지 미등록"),element("h3",c.name));
  const tags=element("div",undefined,"bridge-tags");
  for(const area of c.areas||[]) tags.append(tag(area));
  card.append(tags,element("p",c.intro||"기업 소개가 아직 등록되지 않았습니다."));
  const end=element("div",undefined,"bridge-card-end");
  end.append(link("기업 소개",`${base}company/?id=${encodeURIComponent(c.id)}`));
  const n=jobs.filter(j=>j.companyId===c.id&&activeJob(j,[c])).length;
  if(n) end.append(element("span",`채용공고 ${n}건`,"bridge-tag"));
  card.append(end);
  return card;
}
export function jobCard(job,companies,base="./") {
  const c=companies.find(c=>c.id===job.companyId);
  const card=element("article",undefined,"bridge-card");
  card.append(element("p",c?.name||"기업 미등록"),element("h3",job.title));
  const tags=element("div",undefined,"bridge-tags");
  for(const value of [job.career,job.employment,job.region].filter(Boolean)) tags.append(tag(value));
  card.append(tags,element("p",jobPeriod(job)),element("p",`확인일 ${dateLabel(job.checked)} · ${job.source||"원문"}`));
  const end=element("div",undefined,"bridge-card-end");
  const url=httpsUrl(job.url);
  if(url) end.append(link("채용공고 원문 ↗",url,"bridge-text-link",true));
  if(c) end.append(link("기업 소개",`${base}company/?id=${encodeURIComponent(c.id)}`));
  card.append(end);
  return card;
}
export function empty(target,message){target.replaceChildren(element("p",message,"bridge-note"));}
export function matches(text,query){return String(query||"").trim().toLocaleLowerCase("ko-KR").split(/\s+/).every(q=>text.toLocaleLowerCase("ko-KR").includes(q));}
export function status(node,message,error=false){node.textContent=message;node.dataset.error=String(error);}
export function publicKeyValid(key) {
  if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key||""))return true;
  try {
    const parts=(key||"").split(".");
    return parts.length===3 && JSON.parse(atob(parts[1].replaceAll("-","+").replaceAll("_","/"))).role==="anon";
  }catch{return false;}
}
export function supabaseProject(settings = {}) {
  const shared = window.KOSAC_CONFIG || {};
  const explicit = Boolean(settings.supabaseUrl || settings.supabaseAnonKey);
  const url = explicit ? settings.supabaseUrl : settings.useSharedSupabase !== false ? shared.SUPABASE_URL : "";
  const key = explicit ? settings.supabaseAnonKey : settings.useSharedSupabase !== false ? shared.SUPABASE_ANON_KEY : "";
  try {
    const u = new URL(url || "");
    if (u.protocol !== "https:" || !/^[a-z0-9-]+\.supabase\.co$/.test(u.hostname) || u.pathname !== "/" || u.search || u.hash || u.username || u.password || !publicKeyValid(key)) return null;
    return {url:u.origin, key, source:explicit ? "custom" : "shared"};
  } catch { return null; }
}
export function supabaseConfig(settings) {
  return settings.privacyRetention?.trim() ? supabaseProject(settings) : null;
}
export async function supa(config,path,{method="GET",body,token,headers={}}={}) {
  const response=await fetch(config.url+path,{
    method, headers:{"apikey":config.key,...(token?{Authorization:`Bearer ${token}`}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{}),...headers},
    body:body!==undefined?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",
  });
  const text=await response.text();
  let result;try{result=text?JSON.parse(text):null;}catch{result=null;}
  if(!response.ok) throw new Error(`서버 요청에 실패했습니다. (${response.status})`);
  return result;
}
export const applicationLabels = {
  companyName:"기업명",representative:"대표자명",registrationNumber:"사업자등록번호",employees:"임직원 수",
  areas:"주요 사업 분야",otherArea:"기타 사업 분야",address:"기업 소재지",contactName:"담당자 성명",position:"직위",phone:"연락처",email:"이메일",consent:"개인정보 제공 동의",terms:"상호 확인사항",
};
export function applicationText(data){
  return "인재브릿지 참여 신청\n"+Object.entries(applicationLabels).map(([key,label])=>`${label}: ${Array.isArray(data[key])?data[key].join(", "):typeof data[key]==="boolean"?(data[key]?"동의":"비동의"):data[key]||""}`).join("\n");
}
export function parseApplication(text){
  const data={};
  const labels=new Map(Object.entries(applicationLabels).map(([k,v])=>[v,k]));
  for(const line of text.split(/\r?\n/)){
    const split=line.indexOf(":");if(split<0)continue;
    const key=labels.get(line.slice(0,split).trim()); if(!key)continue;
    const value=line.slice(split+1).trim();
    data[key]=key==="areas"?value.split(",").map(v=>v.trim()).filter(Boolean):["consent","terms"].includes(key)?value==="동의":value;
  }
  if(!data.companyName||!data.contactName||!data.email||!Array.isArray(data.areas)||!data.consent||!data.terms) throw new Error("신청서 형식과 동의 여부를 확인해 주세요.");
  return data;
}
