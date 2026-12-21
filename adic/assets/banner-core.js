const base = new URL("../", import.meta.url);
export const el = (selector) => document.querySelector(selector);
export function make(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function safeLink(value, image = false) {
  if (typeof value !== "string" || !value || value.length > 1500000) return "";
  if (image && /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
  try {
    const url = new URL(value, base);
    if (url.username || url.password || !["https:", "http:"].includes(url.protocol)) return "";
    const local = url.origin === base.origin && url.pathname.startsWith(base.pathname);
    if (!local && url.protocol !== "https:") return "";
    return url.href;
  } catch { return ""; }
}
export function validateBanners(data) {
  if (!data || !Array.isArray(data.items) || data.items.length > 12 || !Number.isInteger(data.interval) || data.interval < 3000 || data.interval > 30000) throw new Error("배너 설정 형식이 올바르지 않습니다.");
  const ids = new Set();
  for (const item of data.items) {
    if (!item || typeof item.id !== "string" || ids.has(item.id) || typeof item.title !== "string" || !item.title.trim() || item.title.length > 80 || typeof item.category !== "string" || item.category.length > 40 || typeof item.description !== "string" || item.description.length > 180 || typeof item.alt !== "string" || item.alt.length > 160 || typeof item.active !== "boolean" || !safeLink(item.href) || !safeLink(item.image, true)) throw new Error("배너 제목, 이미지 또는 연결 주소를 확인해 주세요.");
    ids.add(item.id);
  }
  return data;
}
export async function loadBanners() {
  const response = await fetch(new URL("../data/banners.json", import.meta.url), {cache:"no-cache"});
  if (!response.ok) throw new Error("배너를 불러오지 못했습니다.");
  return validateBanners(await response.json());
}
export function encodeJson(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data, null, 2) + "\n");
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
export function decodeJson(content) {
  const bytes = Uint8Array.from(atob(content.replace(/\s/g, "")), x => x.charCodeAt(0));
  return validateBanners(JSON.parse(new TextDecoder().decode(bytes)));
}
