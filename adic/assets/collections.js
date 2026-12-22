import { legacyUrl, preservedUrl, readPreserved } from "./preserved.js";
import { catalogPager, loadOriginalLists, mergeOriginalLists } from "./catalog.js";
import { collections, element, httpsUrl, kinds, readContent, recent, select } from "./shared.js";

const view = document.body.dataset.collection;
const sections = collections[view];
const ads = view === "overseas";
const list = select("#collection-items");
const filters = select("#collection-filters");
const status = select("#collection-status");
const queryField = select("#collection-query");
const dialog = select("#creative");
let items = [];
let category = sections.includes(location.hash.slice(1)) ? location.hash.slice(1) : "";
let ready = false;
let incomplete = false;
const pages = new Map();
const pageSize = 12;

function youtubeId(value) {
  const source = httpsUrl(value);
  if (!source) return "";
  const url = new URL(source);
  const id = url.hostname === "youtu.be" ? url.pathname.slice(1)
    : ["www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname)
      ? url.searchParams.get("v") || url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)$/)?.[1] : "";
  return /^[\w-]{11}$/.test(id || "") ? id : "";
}

function coverUrl(item) {
  const image = item.savedImage || (!legacyUrl(item.image) ? httpsUrl(item.image) : "");
  const id = item.kind === "overseas-video" ? youtubeId(item.url) : "";
  return image || (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "");
}

function sourceLink(item, label) {
  const href = httpsUrl(item.url);
  if (!href) return element("span", label);
  const link = element("a", label);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function details(item) {
  return [item.brand, item.date].filter(Boolean).join(" · ");
}

function addImage(container, imageUrl, alt) {
  if (!imageUrl) return;
  const image = element("img");
  image.alt = alt;
  image.src = imageUrl;
  image.loading = "lazy";
  image.addEventListener("error", () => image.remove(), { once: true });
  container.append(image);
}

function openAd(item) {
  const heading = select("#creative-title");
  const area = select("#creative-media");
  select("#creative-meta").textContent = [kinds[item.kind], details(item)].filter(Boolean).join(" · ");
  heading.textContent = item.title;
  select("#creative-description").textContent = item.body || "";
  area.replaceChildren();

  const id = item.kind === "overseas-video" ? youtubeId(item.url) : "";
  const source = legacyUrl(item.url) ? "" : httpsUrl(item.url);
  const video = item.savedVideo || (!legacyUrl(item.video) ? httpsUrl(item.video) : "") || source;
  const mp4 = item.kind === "overseas-video" && video && /\.mp4$/i.test(new URL(video).pathname);
  if (id) {
    const player = element("iframe", undefined, "creative-player");
    player.src = `https://www.youtube-nocookie.com/embed/${id}`;
    player.title = item.title;
    player.allow = "encrypted-media; fullscreen; picture-in-picture";
    player.allowFullscreen = true;
    area.append(player);
  } else if (mp4) {
    const player = element("video", undefined, "creative-player");
    player.src = video;
    player.controls = true;
    player.preload = "none";
    player.playsInline = true;
    area.append(player);
  } else {
    const images = item.savedImages.length ? item.savedImages : [coverUrl(item)];
    for (const image of images) addImage(area, image, item.title);
  }
  area.hidden = !area.childElementCount;
  if (area.hidden && !item.body) select("#creative-description").textContent = "이 자료는 목록 정보만 보존되어 있습니다.";

  const link = select("#creative-source");
  link.hidden = !source;
  if (source) link.href = source;
  else link.removeAttribute("href");
  dialog.showModal();
}

dialog?.addEventListener("close", () => {
  if (!dialog.open) select("#creative-media").replaceChildren();
});

function adCard(item) {
  const card = element("button", undefined, "international-card");
  card.type = "button";
  const poster = element("span", undefined, "international-poster");
  poster.setAttribute("aria-hidden", "true");
  poster.classList.toggle("print-poster", item.kind === "overseas-print");
  poster.append(element("span", item.kind === "overseas-print" ? "인쇄 광고" : "영상 광고", "poster-placeholder"));
  addImage(poster, coverUrl(item), "");
  card.append(poster);
  const copy = element("span", undefined, "international-copy");
  if (details(item)) copy.append(element("span", details(item), "muted"));
  copy.append(element("strong", item.title));
  if (item.body) copy.append(element("span", item.body, "international-description muted"));
  card.append(copy);
  card.addEventListener("click", () => openAd(item));
  return card;
}

function publicationCard(item) {
  const card = element("article", undefined, "publication-card");
  if (item.imported && coverUrl(item)) {
    const thumbnail = element("div", undefined, "column-thumbnail");
    addImage(thumbnail, coverUrl(item), "");
    card.append(thumbnail);
  }
  if (details(item)) card.append(element("p", details(item), "publication-publisher"));
  card.append(element("h3", item.title));
  if (item.savedBody) {
    const full = element("details");
    full.append(element("summary", "보존 기사 보기"));
    const body = element("p", item.savedBody, "publication-description");
    body.style.whiteSpace = "pre-line";
    full.append(body);
    for (const image of item.savedImages) addImage(full, image, item.title);
    card.append(full);
  } else if (item.body) {
    card.append(element("p", item.body, "publication-description"));
  } else if (legacyUrl(item.url)) {
    card.append(element("p", "목록 정보만 보존", "muted"));
  }
  const href = legacyUrl(item.url) ? "" : httpsUrl(item.url);
  if (href) {
    const link = sourceLink(item, item.kind === "reports" ? "리포트 보기 ↗" : "매거진 보기 ↗");
    link.className = "external publication-link";
    link.setAttribute("aria-label", item.title + " 원문 보기");
    card.append(link);
  }
  return card;
}

function render() {
  const tokens = queryField.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const visible = category ? [category] : sections;
  const matches = recent(items.filter((item) => {
    if (!visible.includes(item.kind)) return false;
    const fields = [item.title, item.brand, item.body, item.date, kinds[item.kind]].filter(Boolean).join(" ").toLocaleLowerCase();
    return tokens.every((token) => fields.includes(token));
  }));
  filters.querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.category === category));
  });
  const count = matches.length.toLocaleString("ko-KR");
  const result = tokens.length ? `검색 결과 ${count}건` : `${kinds[category] || "전체"} ${count}건`;
  status.textContent = incomplete ? result + " · 원본 목록 일부를 불러오지 못했습니다." : result;
  list.replaceChildren();
  if (!matches.length) {
    list.append(element("p", tokens.length ? "검색 조건에 맞는 자료가 없습니다." : "등록된 자료가 없습니다.", "empty"));
    return;
  }

  for (const kind of visible) {
    const entries = matches.filter((item) => item.kind === kind);
    if (!entries.length) continue;
    if (kind === "magazine") {
      const publications = entries.filter((item) => !item.imported);
      if (publications.length) renderSection(kind, "광고회사 매거진", publications, "publishers");
      const articles = entries.filter((item) => item.imported);
      if (articles.length) renderSection(kind, "매거진 기사", articles, "columns");
    } else {
      renderSection(kind, kinds[kind], entries, kind);
    }
  }
}

function renderSection(kind, label, entries, key) {
  const section = element("section", undefined, "collection-section");
  const heading = element("h2", label);
  heading.id = `collection-${key}`;
  heading.tabIndex = -1;
  const grid = element("div", undefined, ads ? "international-grid" : "publication-grid");
  const total = Math.ceil(entries.length / pageSize);
  const page = Math.min(pages.get(key) || 1, total);
  const start = (page - 1) * pageSize;
  grid.append(...entries.slice(start, start + pageSize).map(ads ? adCard : publicationCard));
  section.append(heading, grid);
  if (total > 1) section.append(catalogPager(page, total, (next) => {
    pages.set(key, next);
    render();
    document.getElementById(heading.id).focus();
  }, `${label} 페이지`));
  list.append(section);
}

for (const kind of ["", ...sections]) {
  const button = element("button", kind ? kinds[kind] : "전체");
  button.type = "button";
  button.dataset.category = kind;
  button.addEventListener("click", () => {
    if (!ready) return;
    category = kind;
    pages.clear();
    history.replaceState(null, "", kind ? `#${kind}` : location.pathname + location.search);
    render();
  });
  filters.append(button);
}

select("#collection-search").addEventListener("submit", (event) => {
  event.preventDefault();
  if (ready) {
    pages.clear();
    render();
  }
});
queryField.addEventListener("search", () => {
  if (!ready || queryField.value) return;
  pages.clear();
  render();
});

try {
  const [data, original, preserved] = await Promise.all([
    readContent(new URL("../data/content.json", import.meta.url)),
    loadOriginalLists(ads ? ["print", "video"] : ["mag"]),
    readPreserved(),
  ]);
  const local = data.items.filter((item) => item && sections.includes(item.kind) && typeof item.title === "string");
  items = mergeOriginalLists(original.items, local).map((item) => {
    const saved = preserved[item.id] || {};
    return {
      ...item,
      body: ads ? saved.body || item.body : item.body,
      savedBody: saved.body,
      savedImage: preservedUrl(saved.image),
      savedImages: (saved.images || []).map(preservedUrl),
      savedVideo: preservedUrl(saved.video),
    };
  });
  incomplete = original.incomplete;
  ready = true;
  render();
} catch {
  status.textContent = "자료 목록을 불러오지 못했습니다. 잠시 후 다시 접속해 주세요.";
}
