import {el, make, safeLink, loadBanners, validateBanners, encodeJson, decodeJson} from "./banner-core.js";
import {bannerProject, readBannerRow, bannerLogin, writeBannerRow, bannerLogout} from "./banner-supabase.js";
const project = bannerProject();
let source = "loading", session, revision;
const endpoint = "https://api.github.com/repos/kfaa0726/ljwtest/contents/adic/data/banners.json";
let data, baseline, token, sha, dirty = false, busy = false, editing, uploaded = "";
const message = (text, error = false) => { el("#banner-status").textContent = text; el("#banner-status").dataset.error = String(error); };
const form = el("#edit-form"), panel = el("#edit-panel");
function changed() {
  dirty = true;
  el("#publish").disabled = !token || busy || source !== "github";
  el("#supa-publish").disabled = !session || busy || source !== "supabase";
  message("변경 사항을 반영했습니다. 연결한 저장소에 저장하면 공개됩니다.");
}
function button(label, fn) {
  const node = make("button", label, "secondary");
  node.type = "button"; node.addEventListener("click", fn); return node;
}
function render() {
  const list = el("#banner-list");
  list.replaceChildren();
  el("#interval").value = data.interval / 1000;
  el("#add").disabled = data.items.length >= 12;
  data.items.forEach((item, i) => {
    const row = make("div", undefined, "banner-admin-row");
    const img = make("img"); img.src = safeLink(item.image, true); img.alt = "";
    const info = make("div", undefined, "banner-admin-info");
    info.append(make("strong", item.title), make("p", item.category + " · " + (item.active ? "공개" : "비공개"), "muted"));
    const actions = make("div", undefined, "banner-admin-actions");
    const move = delta => { [data.items[i], data.items[i + delta]] = [data.items[i + delta], data.items[i]]; closeEditor(); render(); changed(); };
    const up = button("위로", () => move(-1)), down = button("아래로", () => move(1));
    up.disabled = i === 0; down.disabled = i === data.items.length - 1;
    actions.append(up, down, button("수정", () => edit(item)), button("삭제", () => {
      if (!confirm("이 배너를 변경 목록에서 삭제할까요?")) return;
      data.items = data.items.filter(x => x.id !== item.id); closeEditor(); render(); changed();
    }));
    row.append(img, info, actions); list.append(row);
  });
}
function closeEditor() { panel.hidden = true; editing = undefined; uploaded = ""; form.reset(); el("#preview").hidden = true; }
function preview() {
  const src = safeLink(uploaded || form.elements.image.value, true);
  const img = el("#preview");
  img.hidden = !src;
  if (src) img.src = src; else img.removeAttribute("src");
}
function edit(item) {
  closeEditor();
  editing = item?.id;
  el("#edit-title").textContent = item ? "배너 수정" : "배너 추가";
  for (const key of ["category", "title", "description", "href", "alt"]) form.elements[key].value = item?.[key] || "";
  if (item?.image?.startsWith("data:")) uploaded = item.image;
  else form.elements.image.value = item?.image || "";
  form.elements.active.checked = item?.active ?? true;
  panel.hidden = false; preview(); panel.scrollIntoView({block:"nearest"}); form.elements.title.focus();
}
el("#add").addEventListener("click", () => edit());
el("#cancel").addEventListener("click", closeEditor);
form.elements.image.addEventListener("input", () => { uploaded = ""; el("#image-file").value = ""; preview(); });
el("#image-file").addEventListener("change", async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15000000) throw new Error("15MB 이하 JPG, PNG, WebP 파일을 선택하세요.");
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / bitmap.width, 1200 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
    const result = canvas.toDataURL("image/webp", .8);
    if (!result.startsWith("data:image/webp;base64,") || result.length > 700000) throw new Error("이미지 용량이 큽니다. 작은 파일을 선택하세요.");
    uploaded = result; form.elements.image.value = ""; preview(); message("이미지를 준비했습니다. 변경 목록에 반영해 주세요.");
  } catch (error) { message(error.message || "이미지를 읽지 못했습니다.", true); }
});
form.addEventListener("submit", e => {
  e.preventDefault(); if (!data) return;
  try {
    const item = {id: editing || crypto.randomUUID()};
    for (const key of ["category", "title", "description", "href", "alt"]) item[key] = form.elements[key].value.trim();
    item.image = uploaded || form.elements.image.value.trim(); item.active = form.elements.active.checked;
    const next = structuredClone(data);
    if (editing) next.items = next.items.map(x => x.id === editing ? item : x); else next.items.push(item);
    validateBanners(next);
    if (new TextEncoder().encode(JSON.stringify(next, null, 2)).length > 850000) throw new Error("전체 배너 용량이 큽니다. 이미지 파일을 줄이거나 이미지 주소를 사용하세요.");
    data = next; closeEditor(); render(); changed();
  } catch (error) { message(error.message, true); }
});
el("#interval-form").addEventListener("submit", e => {
  e.preventDefault(); if (!data) return;
  const interval = Number(el("#interval").value) * 1000;
  if (!Number.isInteger(interval) || interval < 3000 || interval > 30000) return;
  if (data.interval !== interval) { data.interval = interval; changed(); }
});
async function github(auth, body) {
  const res = await fetch(endpoint + (body ? "" : "?ref=main"), {
    method: body ? "PUT" : "GET",
    headers: {Accept:"application/vnd.github+json", Authorization:"Bearer " + auth, "X-GitHub-Api-Version":"2022-11-28", ...(body ? {"Content-Type":"application/json"} : {})},
    body: body ? JSON.stringify(body) : undefined, cache:"no-store", redirect:"error"
  });
  if (res.status === 409 || res.status === 422) throw new Error("다른 변경 사항이 있거나 저장이 거부되었습니다. 최신 내용을 확인해 주세요.");
  if (!res.ok) throw new Error("GitHub 접근에 실패했습니다. 토큰과 권한을 확인하세요.");
  return res.json();
}
el("#token-form").addEventListener("submit", async e => {
  e.preventDefault(); if (busy || !data) return;
  const candidate = el("#token").value.trim(); el("#token").value = "";
  if (!candidate.startsWith("github_pat_")) { message("세분화된 GitHub 토큰을 입력하세요.", true); return; }
  busy = true;
  try {
    const file = await github(candidate), remote = decodeJson(file.content);
    if (dirty && JSON.stringify(remote) !== baseline) throw new Error("GitHub에 새 변경이 있습니다. 현재 편집 내용을 보존하고 최신 내용을 확인하세요.");
    if (!dirty) { data = remote; render(); }
    token = candidate; sha = file.sha; baseline = JSON.stringify(remote);
    el("#token-form").hidden = true; el("#disconnect").hidden = false;
    message("GitHub에 연결했습니다.");
  } catch (error) { message(error.message, true); }
  finally { busy = false; el("#publish").disabled = !token || !dirty; }
});
el("#disconnect").addEventListener("click", () => {
  token = sha = undefined; el("#token-form").hidden = false; el("#disconnect").hidden = true;
  el("#publish").disabled = true; message("GitHub 연결을 해제했습니다.");
});
el("#publish").addEventListener("click", async () => {
  if (!token || !dirty || busy || !confirm("메인 배너 변경 사항을 공개할까요?")) return;
  busy = true; el("#publish").disabled = true;
  try {
    validateBanners(data);
    const result = await github(token, {message:"메인 배너 업데이트", content:encodeJson(data), sha, branch:"main"});
    sha = result.content.sha; baseline = JSON.stringify(data); dirty = false;
    message("저장했습니다. Pages 배포 후 홈페이지에 반영됩니다.");
  } catch (error) { message(error.message, true); }
  finally { busy = false; el("#publish").disabled = !token || !dirty; }
});
el("#supabase-form").addEventListener("submit", async e => {
  e.preventDefault(); if (busy || !project || source !== "supabase") return;
  const email = el("#supa-email").value.trim(), password = el("#supa-password").value;
  el("#supa-password").value = ""; busy = true;
  try {
    session = await bannerLogin(project, email, password);
    el("#supabase-form").hidden = true; el("#supa-logout").hidden = false;
    message("Supabase 관리자 권한을 확인했습니다.");
  } catch (error) { message(error.message || "로그인에 실패했습니다.", true); }
  finally { busy = false; el("#supa-publish").disabled = !session || !dirty; }
});
el("#supa-logout").addEventListener("click", async () => {
  const previous = session; session = undefined;
  el("#supa-publish").disabled = true; el("#supa-logout").hidden = true; el("#supabase-form").hidden = false;
  await bannerLogout(project, previous); message("Supabase에서 로그아웃했습니다.");
});
el("#supa-publish").addEventListener("click", async () => {
  if (!session || !dirty || busy || source !== "supabase" || !confirm("메인 배너 변경 사항을 공개할까요?")) return;
  busy = true; el("#supa-publish").disabled = true;
  try {
    revision = await writeBannerRow(project, session, revision, data);
    baseline = JSON.stringify(data); dirty = false;
    message("Supabase에 저장했습니다. 공개 화면에 반영됩니다.");
  } catch (error) { message(error.message, true); }
  finally { busy = false; el("#supa-publish").disabled = !session || !dirty; }
});
window.addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });
try {
  data = await loadBanners();
  if (project) {
    try {
      const row = await readBannerRow(project);
      data = row.data; revision = row.revision; source = "supabase";
      el("#supabase-panel").hidden = false;
      el("#connection-info").textContent = "KOSAC 공유 Supabase 배너 테이블에 연결했습니다.";
    } catch {
      source = "github"; el("#github-panel").hidden = false;
      el("#connection-info").textContent = "Supabase 공개 설정은 감지했지만 배너 테이블 응답을 확인하지 못했습니다. SQL 설치와 프로젝트 상태를 확인하세요.";
    }
  } else {
    source = "github"; el("#github-panel").hidden = false;
    el("#connection-info").textContent = "Supabase 공개 설정을 찾지 못했습니다.";
  }
  baseline = JSON.stringify(data); render(); message("배너를 불러왔습니다.");
} catch (error) { message(error.message, true); el("#add").disabled = true; }
