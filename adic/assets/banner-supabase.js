import {supabaseProject, supa} from "./bridge-core.js?v=shared-1";
import {validateBanners} from "./banner-core.js";
export function bannerProject() { return supabaseProject({}); }
export async function readBannerRow(project) {
  if (!project) throw new Error("공유 Supabase 설정이 없습니다.");
  const response = await fetch(project.url + "/rest/v1/adic_home_banners?select=data,revision&singleton=eq.true", {
    headers: {apikey:project.key}, cache:"no-store", redirect:"error", signal:AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("Supabase API 응답 " + response.status);
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length !== 1 || !Number.isInteger(rows[0].revision)) throw new Error("배너 설정 행이 없습니다.");
  validateBanners(rows[0].data);
  return rows[0];
}
export async function bannerLogin(project, email, password) {
  const session = await supa(project, "/auth/v1/token?grant_type=password", {method:"POST", body:{email,password}});
  if (!session?.access_token) throw new Error("로그인하지 못했습니다.");
  const allowed = await supa(project, "/rest/v1/rpc/kosac_can_edit_pages", {method:"POST", body:{}, token:session.access_token});
  if (allowed !== true) {
    try { await supa(project, "/auth/v1/logout?scope=local", {method:"POST", token:session.access_token}); } catch {}
    throw new Error("페이지 편집 권한이 없는 계정입니다.");
  }
  return session.access_token;
}
export async function writeBannerRow(project, token, revision, data) {
  validateBanners(data);
  const rows = await supa(project, "/rest/v1/adic_home_banners?singleton=eq.true&revision=eq." + revision, {
    method:"PATCH", token, headers:{Prefer:"return=representation"}, body:{data,revision:revision+1,updated_at:new Date().toISOString()}
  });
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error("다른 변경 사항이 있거나 저장 권한이 없습니다. 최신 내용을 확인해 주세요.");
  return rows[0].revision;
}
export async function bannerLogout(project, token) {
  if (token) try { await supa(project, "/auth/v1/logout?scope=local", {method:"POST", token}); } catch {}
}
