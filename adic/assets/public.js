import { collections, element, httpsUrl, kinds, media, readContent, recent, select } from "./shared.js";

const archiveResults = select("#archive-results");
const informationResults = select("#information-results");
const noticeResults = select("#notice-results");
const dialog = select("#detail");
const queryInput = select("#query");
const archiveTitle = select("#archive-title");
const video = select("#detail-video");
const detailImage = select("#detail-image");
const mediaFilter = select("#archive-media");
const sortFilter = select("#archive-sort");
const resultCount = select("#result-count");
const gridView = select("#grid-view");
const listView = select("#list-view");
const periods = [["", "전체 연대"], ["1970", "1970년대"], ["1980", "1980년대"], ["1990", "1990년대"], ["2000", "2000년대"], ["2010", "2010년"]];
const pageSize = 12;
let items = [];
let previews = {};
let period = "";
let layout = "grid";
let pageNumber = 1;
let query = "";
let ready = false;

function artwork(item) {
  const ad = previews[item.id] || {};
  const source = httpsUrl(item.url);
  const isDirectVideo = source && /\.mp4$/i.test(new URL(source).pathname);
  const original = !ad.source || ad.source === item.url;
  const suppliedImage = httpsUrl(item.image);
  const featuredImage = original && ad.featured ? new URL("./stills/featured.webp", import.meta.url).href : "";
  return {
    image: suppliedImage || featuredImage || (original ? httpsUrl(ad.image) : ""),
    tile: original && !suppliedImage && !featuredImage ? ad.tile : undefined,
    duration: original ? ad.duration : undefined,
    video: isDirectVideo ? source : (original ? httpsUrl(ad.video) : ""),
  };
}

function durationText(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function openDetail(item) {
  const ad = artwork(item);
  select("#detail-type").textContent = item.media || kinds[item.kind];
  select("#detail-title").textContent = item.title;
  select("#detail-meta").textContent = [item.brand, item.date, durationText(ad.duration)].filter(Boolean).join(" · ");
  select("#detail-body").textContent = item.body || "";
  select("#video-error").hidden = true;

  detailImage.hidden = !ad.image || Boolean(ad.video);
  if (ad.image && !ad.video) detailImage.src = ad.image;
  else detailImage.removeAttribute("src");
  video.hidden = !ad.video;
  if (ad.video) {
    if (ad.image) video.poster = ad.image;
    else video.removeAttribute("poster");
    video.src = ad.video;
  }

  const link = select("#detail-link");
  const url = httpsUrl(item.url);
  link.textContent = item.kind === "archive" ? "원문 보기 ↗" : "자료 열기 ↗";
  link.hidden = !url;
  if (url) link.href = url;
  else link.removeAttribute("href");
  dialog.showModal();
}

video.addEventListener("error", () => {
  if (!dialog.open || video.hidden) return;
  video.hidden = true;
  select("#video-error").hidden = false;
  if (video.poster) {
    detailImage.src = video.poster;
    detailImage.hidden = false;
  }
});
detailImage.addEventListener("error", () => { detailImage.hidden = true; });
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  video.pause();
  video.removeAttribute("src");
  video.removeAttribute("poster");
  video.load();
});

function detailButton(item, className) {
  const button = element("button", undefined, className);
  button.type = "button";
  button.addEventListener("click", () => openDetail(item));
  return button;
}

function poster(item, priority = false) {
  const ad = artwork(item);
  const frame = element("span", undefined, "poster");
  frame.setAttribute("aria-hidden", "true");
  if (Array.isArray(ad.tile) && ad.tile.length === 3 && ad.tile.every(Number.isInteger)) {
    const [sheet, x, y] = ad.tile;
    const tile = element("span", undefined, "poster-tile");
    tile.style.backgroundImage = `url("${new URL(`./stills/adic-${sheet}.webp`, import.meta.url).href}")`;
    tile.style.backgroundPosition = `${x * 100 / 3}% ${y * 100 / 3}%`;
    frame.append(tile);
  } else if (ad.image) {
    const image = element("img");
    image.alt = "";
    image.decoding = "async";
    image.loading = priority ? "eager" : "lazy";
    image.addEventListener("error", () => image.remove(), { once: true });
    image.addEventListener("load", () => { if (image.naturalWidth < 5) image.remove(); }, { once: true });
    image.src = ad.image;
    frame.append(image);
  }
  if (item.date) frame.append(element("span", item.date.slice(0, 4), "poster-year"));
  frame.append(element("span", ad.video ? "▶" : "↗", "poster-icon"));
  const duration = durationText(ad.duration);
  if (duration) frame.append(element("span", duration, "poster-duration"));
  return frame;
}

function resultCards(matches) {
  const grid = element("div", undefined, "card-grid");
  for (const item of matches) {
    const card = detailButton(item, "ad-card");
    card.append(
      poster(item),
      element("strong", item.title),
      element("span", [item.brand || kinds[item.kind], item.date].filter(Boolean).join(" · "), "muted"),
    );
    grid.append(card);
  }
  return grid;
}

function renderFeatured() {
  const featured = items.find((item) => item.id === "adic-tvcf-1353419")
    || items.find((item) => item.kind === "archive" && artwork(item).image);
  if (!featured) return;
  const button = detailButton(featured, "feature-button");
  const caption = element("span", undefined, "feature-copy");
  caption.append(element("strong", featured.brand + " · " + featured.title), element("span", "추천 TV CF", "muted"));
  button.append(poster(featured, true), caption);
  select("#featured-ad").replaceChildren(button);
}

function resultTable(matches) {
  const table = element("table", undefined, "archive-table");
  const head = table.createTHead().insertRow();
  for (const label of ["광고 제목", "브랜드", "등록일"]) {
    const column = element("th", label);
    column.scope = "col";
    head.append(column);
  }
  const body = table.createTBody();
  for (const item of matches) {
    const row = body.insertRow();
    const title = detailButton(item, "result-title");
    title.textContent = item.title;
    row.insertCell().append(title, element("span", item.media || kinds[item.kind], "muted result-type"));
    row.insertCell().textContent = item.brand || "–";
    row.insertCell().textContent = item.date || "–";
  }
  return table;
}

function pager(total) {
  const nav = element("nav", undefined, "pager");
  nav.setAttribute("aria-label", "자료 목록 페이지");
  const current = element("span", `${pageNumber} / ${total}`, "muted");
  const previous = pageButton("이전", -1, pageNumber === 1);
  const next = pageButton("다음", 1, pageNumber === total);
  nav.append(previous, current, next);
  return nav;
}

function pageButton(label, offset, disabled) {
  const button = element("button", label, "secondary");
  button.type = "button";
  button.disabled = disabled;
  button.addEventListener("click", () => {
    pageNumber += offset;
    renderArchive();
    archiveTitle.focus();
  });
  return button;
}

function renderArchive() {
  const selectedMedia = mediaFilter.value;
  const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matches = recent(items.filter((item) => {
    if (!query && item.kind !== "archive") return false;
    if (selectedMedia && item.media !== selectedMedia) return false;
    if (period && !inPeriod(item.date, period)) return false;
    const text = [item.title, item.brand, item.body, item.media, kinds[item.kind], item.date].filter(Boolean).join(" ").toLocaleLowerCase();
    return terms.every((term) => text.includes(term));
  }));
  if (sortFilter.value === "oldest") {
    matches.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  } else if (sortFilter.value === "brand") {
    matches.sort((a, b) => (a.brand || a.title).localeCompare(b.brand || b.title, "ko"));
  }
  archiveTitle.textContent = query ? "검색 결과" : selectedMedia === "TVCF" ? "TV CF 둘러보기" : "광고 자료 둘러보기";
  select("#periods").querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.period === period));
  });
  gridView.setAttribute("aria-pressed", String(layout === "grid"));
  listView.setAttribute("aria-pressed", String(layout === "list"));

  const count = matches.length.toLocaleString("ko-KR");
  resultCount.textContent = query ? `“${query}” · ${count}건` : `총 ${count}건`;
  archiveResults.replaceChildren();
  if (!matches.length) {
    const message = query ? "일치하는 자료가 없습니다." : "이 분류에 등록된 광고물이 없습니다.";
    archiveResults.append(element("p", message, "empty"));
    return;
  }
  const start = (pageNumber - 1) * pageSize;
  const entries = matches.slice(start, start + pageSize);
  archiveResults.append(layout === "grid" ? resultCards(entries) : resultTable(entries));
  const total = Math.ceil(matches.length / pageSize);
  if (total > 1) archiveResults.append(pager(total));
}

function inPeriod(date, selected) {
  const year = Number(date?.slice(0, 4));
  const start = Number(selected);
  return start === 2010 ? year === 2010 : year >= start && year < start + 10;
}

function renderInformation() {
  for (const [kind, label] of Object.entries(kinds)) {
    if (["archive", "notices", "reports", ...collections.overseas].includes(kind)) continue;
    const card = element("section", undefined, "info-card");
    card.id = kind;
    const title = element("h3", label);
    title.tabIndex = -1;
    card.append(title);
    if (kind === "magazine") {
      const link = element("a", "광고회사 매거진과 리포트 보기 ↗", "info-link");
      link.href = "./magazine/";
      card.append(link);
      informationResults.append(card);
      continue;
    }
    const entries = recent(items.filter((item) => item.kind === kind));
    if (!entries.length) card.append(element("p", "등록된 자료가 없습니다.", "muted"));
    for (const item of entries) {
      const button = detailButton(item, "info-link");
      button.append(element("span", item.title), element("span", "↗"));
      card.append(button);
    }
    informationResults.append(card);
  }
  const academy = element("section", undefined, "info-card");
  academy.append(element("h3", "광고교육"));
  const link = element("a", "한국광고아카데미 ↗", "info-link");
  link.href = "https://adacademy.ad.co.kr/";
  academy.append(link);
  informationResults.append(academy);
}

function renderNotices(featuredNotice) {
  const notices = recent(items.filter((item) => item.kind === "notices"));
  for (const item of notices) {
    const button = detailButton(item, "notice-row");
    button.append(element("strong", item.title), element("span", item.date || "", "muted"), element("span", "↗"));
    noticeResults.append(button);
  }
  if (!notices.length) noticeResults.append(element("p", "등록된 공지사항이 없습니다.", "muted"));
  const featured = notices.find((item) => item.id === featuredNotice);
  if (!featured) return;
  select("#bulletin-button").textContent = featured.title + " →";
  select("#bulletin-button").addEventListener("click", () => openDetail(featured));
  select("#bulletin").hidden = false;
}

function openArchive() {
  location.hash = "archive";
  archiveTitle.focus();
}

function resetPage() {
  if (!ready) return;
  pageNumber = 1;
  renderArchive();
}

select("#search").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ready) return;
  query = queryInput.value.trim();
  resetPage();
  openArchive();
});

select('.nav-links a[href="#archive"]').addEventListener("click", () => {
  if (!ready) return;
  query = "";
  queryInput.value = "";
  mediaFilter.value = "TVCF";
  period = "";
  resetPage();
});

for (const [value, label] of periods) {
  const button = element("button", label);
  button.type = "button";
  button.dataset.period = value;
  button.addEventListener("click", () => {
    period = value;
    resetPage();
  });
  select("#periods").append(button);
}

for (const label of ["", ...media]) {
  const option = element("option", label || "모든 매체");
  option.value = label;
  mediaFilter.append(option);
}
mediaFilter.value = "TVCF";
mediaFilter.addEventListener("change", resetPage);
sortFilter.addEventListener("change", resetPage);
for (const [button, mode] of [[gridView, "grid"], [listView, "list"]]) {
  button.addEventListener("click", () => {
    if (!ready) return;
    layout = mode;
    renderArchive();
  });
}

try {
  const mediaRequest = fetch(new URL("../data/previews.json", import.meta.url))
    .then((response) => response.ok ? response.json() : {})
    .catch(() => ({}));
  const [data, mediaData] = await Promise.all([
    readContent(new URL("../data/content.json", import.meta.url)),
    mediaRequest,
  ]);
  items = data.items.filter((item) => item && Object.hasOwn(kinds, item.kind) && typeof item.title === "string");
  previews = mediaData || {};
  ready = true;
  renderArchive();
  renderFeatured();
  renderInformation();
  renderNotices(data.featuredNotice);
  const hash = location.hash.slice(1);
  if (["archive", "notice", "information", ...Object.keys(kinds)].includes(hash)) {
    document.getElementById(hash)?.scrollIntoView();
  }
} catch {
  for (const section of [archiveResults, informationResults, noticeResults]) {
    section.replaceChildren(element("p", "자료를 불러오지 못했습니다. 잠시 후 다시 접속해 주세요.", "empty"));
  }
}
