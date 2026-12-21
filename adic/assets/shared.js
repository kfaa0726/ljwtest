export const kinds = {
  archive: "광고물DB", magazine: "매거진", resources: "전문자료",
  trends: "광고계동향", world: "애드월드", jobs: "채용정보", notices: "공지사항",
  "overseas-print": "해외 인쇄광고", "overseas-video": "해외 영상광고", reports: "리포트",
};

export const collections = {
  overseas: ["overseas-print", "overseas-video"],
  magazine: ["magazine", "reports"],
};

export const media = ["TVCF", "인쇄광고", "라디오", "옥외광고", "온라인·모바일", "해외광고", "기타"];

export const select = (selector) => document.querySelector(selector);

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function httpsUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

export async function readContent(url) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error("콘텐츠 파일을 불러오지 못했습니다.");
  const data = await response.json();
  if (!Array.isArray(data.items)) throw new Error("콘텐츠 형식이 올바르지 않습니다.");
  return data;
}

export function recent(items) {
  return [...items].sort((first, second) => (second.date || "").localeCompare(first.date || ""));
}
