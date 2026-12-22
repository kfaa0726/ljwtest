import {$,areas,element,loadBridge,today,dateLabel,supabaseConfig,supa,applicationText,status} from "./bridge-core.js?v=shared-1";
const form=$("#application-form"), output=$("#application-status");
let data,config,prepared;
for(const area of areas){
  const label=element("label"), input=element("input");input.type="checkbox";input.name="areas";input.value=area;
  label.append(input,document.createTextNode(area));$("#application-areas").append(label);
}
$("#application-areas").addEventListener("change",()=>{
  const other=form.querySelector('[name="areas"][value="기타"]').checked;
  $("#other-area-field").hidden=!other;form.elements.otherArea.required=other;
  if(!other)form.elements.otherArea.value="";
});
try{
  data=await loadBridge();config=supabaseConfig(data.settings);
  const s=data.settings;
  if(s.acceptingApplications===false || (s.deadline && s.deadline<today())){
    form.hidden=true;$("#apply-deadline").textContent="현재 기업 참여 신청 접수가 종료되었습니다. "+s.email;
  }
  $("#apply-deadline").textContent=s.deadline?`모집 안내 마감 ${dateLabel(s.deadline)} · 문의 ${s.email}`:`문의 ${s.email}`;
  $("#privacy-notice").textContent=`제공받는 곳은 한국광고총연합회입니다. 수집 항목은 대표자명, 담당자 성명, 직위, 연락처, 이메일이며 참여 신청 접수와 연락에 사용합니다. `+
    (s.privacyRetention?`보유기간 ${s.privacyRetention}.`:`보유기간은 ${s.email}로 문의해 주세요.`)+
    " 동의를 거부할 수 있으며, 동의하지 않으면 이 양식으로 신청할 수 없습니다.";
  $("#submit-application").textContent=config?"신청서 제출":"이메일 제출 내용 만들기";
}catch(error){
  status(output,error.message,true);$("#submit-application").disabled=true;
}
form.addEventListener("submit",async event=>{
  event.preventDefault();if(!data)return;
  const fd=new FormData(form), selected=fd.getAll("areas");
  if(!selected.length){status(output,"주요 사업 분야를 하나 이상 선택해 주세요.",true);return;}
  const payload={};
  for(const k of ["companyName","representative","registrationNumber","employees","address","contactName","position","phone","email"])payload[k]=String(fd.get(k)||"").trim();
  payload.areas=selected;payload.otherArea=selected.includes("기타")?String(fd.get("otherArea")||"").trim():"";payload.consent=fd.has("consent");payload.terms=fd.has("terms");
  if(Object.entries(payload).some(([k,v])=>k!=="otherArea"&&v==="")||(selected.includes("기타")&&!payload.otherArea)||!payload.consent||!payload.terms){status(output,"필수 항목을 확인해 주세요.",true);return;}
  const button=$("#submit-application");button.disabled=true;let submitted=false;
  try{
    if(config){
      const result=await supa(config,"/rest/v1/rpc/submit_bridge_application",{method:"POST",body:{p_payload:payload}});
      status(output,`신청 정보가 접수되었습니다. 접수번호 ${result}. 사업자등록증 사본은 ${data.settings.email}로 접수번호와 함께 보내 주세요.`);
      form.reset();submitted=true;
      const mail=element("a","사업자등록증 메일 작성","bridge-text-link");
      mail.href=`mailto:${encodeURIComponent(data.settings.email)}?subject=${encodeURIComponent("인재브릿지 사업자등록증 "+payload.companyName)}&body=${encodeURIComponent("접수번호: "+result+"\n사업자등록증 사본을 첨부합니다.")}`;
      output.after(mail);
    }else{
      prepared=applicationText(payload);
      $("#application-text").value=prepared;
      const href=`mailto:${encodeURIComponent(data.settings.email)}?subject=${encodeURIComponent("인재브릿지 참여 신청 - "+payload.companyName)}&body=${encodeURIComponent(prepared+"\n\n사업자등록증 사본을 첨부해 주세요.")}`;
      $("#email-link").href=href;$("#email-result").hidden=false;
      status(output,"아래에서 메일을 열고 사업자등록증 사본을 첨부해 주세요.");
      $("#email-result").scrollIntoView({behavior:"smooth",block:"start"});
    }
  }catch(error){status(output,"접수하지 못했습니다. 잠시 후 다시 시도하거나 운영기관에 문의해 주세요.",true);}
  finally{button.disabled=submitted;}
});
$("#copy-application").addEventListener("click",async()=>{
  try{await navigator.clipboard.writeText(prepared);status(output,"신청 내용이 복사되었습니다.");}
  catch{const t=$("#application-text");t.focus();t.select();status(output,"선택된 내용을 직접 복사해 주세요.");}
});
