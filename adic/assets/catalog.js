import { element } from "./shared.js";

const sources = {
  print: ["overseas-print", "adic-print-", "forum/text/show.do"],
  video: ["overseas-video", "adic-video-", "forum/video/show.do"],
  mag: ["magazine", "adic-column-", "journal/column/show.do"],
  1970: ["archive", "adic-tvcf-", "ad/tv/show.cjsp"],
  1980: ["archive", "adic-tvcf-", "ad/tv/show.cjsp"],
};

async function readPart(folder, file) {
  const response = await fetch(new URL(file, folder));
  if (!response.ok) throw new Error("등록 자료 파일을 불러올 수 없습니다.");
  const bytes = await response.arrayBuffer();
  const header = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  if (header[0] !== 0x1f || header[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).json();
}

export async function loadOriginalLists(keys) {
  const folder = new URL("../data/imports/", import.meta.url);
  try {
    const manifest = await readPart(folder, "index.json");
    const requests = keys.flatMap((key) => manifest[key].files.map((file) => ({
      key, promise: readPart(folder, file),
    })));
    const responses = await Promise.allSettled(requests.map(({ promise }) => promise));
    const available = responses.flatMap((result, index) => {
      if (result.status !== "fulfilled") return [];
      const [kind, prefix, route] = sources[requests[index].key];
      return result.value.map(([id, title, date, brand, image, video]) => ({
        id: prefix + id, kind, title, date, brand, image, video,
        url: `https://www.ad.co.kr/${route}?ukey=${id}`,
        ...(kind === "archive" ? { media: "TVCF" } : {}),
        imported: true,
      }));
    });
    return { items: available, incomplete: responses.some((item) => item.status !== "fulfilled") };
  } catch {
    return { items: [], incomplete: true };
  }
}

export function mergeOriginalLists(imported, local) {
  const records = new Map(imported.map((item) => [item.id, item]));
  for (const item of local) records.set(item.id, item);
  return [...records.values()];
}

export function catalogPager(current, total, onPage, label = "자료 목록 페이지") {
  const nav = element("nav", undefined, "pager");
  nav.setAttribute("aria-label", label);
  const previous = pageStep("이전", current - 1, current === 1, onPage);
  const next = pageStep("다음", current + 1, current === total, onPage);
  const jump = element("form", undefined, "page-jump");
  const input = element("input");
  input.type = "number";
  input.min = "1";
  input.max = String(total);
  input.required = true;
  input.value = String(current);
  input.setAttribute("aria-label", "이동할 페이지");
  const go = element("button", "이동", "secondary");
  jump.append(input, element("span", "/ " + total.toLocaleString("ko-KR"), "muted"), go);
  jump.addEventListener("submit", (event) => {
    event.preventDefault();
    if (input.valueAsNumber !== current) onPage(input.valueAsNumber);
  });
  nav.append(previous, jump, next);
  return nav;
}

function pageStep(label, page, disabled, onPage) {
  const button = element("button", label, "secondary");
  button.type = "button";
  button.disabled = disabled;
  button.addEventListener("click", () => onPage(page));
  return button;
}
