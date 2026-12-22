const mediaFolder = new URL("./preserved/", import.meta.url);

export const preservedUrl = (name) => name ? new URL(name, mediaFolder).href : "";

export function legacyUrl(value) {
  try {
    const host = new URL(value).hostname;
    return ["ad.co.kr", "adic.co.kr"].some((domain) => host === domain || host.endsWith("." + domain));
  } catch {
    return false;
  }
}

export async function readPreserved() {
  const response = await fetch(new URL("../data/preserved.json", import.meta.url));
  if (!response.ok) throw new Error("보존 자료 목록을 불러올 수 없습니다.");
  return response.json();
}
