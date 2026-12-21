import { element, httpsUrl, kinds, media, readContent, recent, select } from "./shared.js";

const archiveResults = select("#archive-results");
const informationResults = select("#information-results");
const noticeResults = select("#notice-results");
const dialog = select("#detail");
const queryInput = select("#query");
const archiveTitle = select("#archive-title");
let items = [];
let selectedMedia = "TVCF";
let pageNumber = 1;
const pageSize = 15;
const archiveYear = select("#archive-year");
let query = "";
let ready = false;

function openDetail(item) {
  select("#detail-type").textContent = item.media || kinds[item.kind];
  select("#detail-title").textContent = item.title;
  select("#detail-meta").textContent = [item.brand, item.date].filter(Boolean).join(" · ");
  select("#detail-body").textContent = item.body || "";

  const image = select("#detail-image");
  const imageUrl = httpsUrl(item.image);
  image.hidden = !imageUrl;
  if (imageUrl) image.src = imageUrl;
  else image.removeAttribute("src");

  const link = select("#detail-link");
  const url = httpsUrl(item.url);
  link.textContent = item.kind === "archive" ? "광고정보센터 원문 보기 ↗" : "원문 또는 자료 열기 ↗";
  link.hidden = !url;
  if (url) link.href = url;
  else link.removeAttribute("href");
  dialog.showModal();
}

function detailButton(item, className) {
  const button = element("button", undefined, className);
  button.type = "button";
  button.addEventListener("click", () => openDetail(item));
  return button;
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
  const source = query ? items : items.filter((item) => item.kind === "archive");
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matches = recent(source.filter((item) => {
    const haystack = [item.title, item.brand, item.body, item.media, kinds[item.kind], item.date].filter(Boolean).join(" ").toLocaleLowerCase();
    const year = item.date?.slice(0, 4);
    const period = year === "2010" ? year : year?.slice(0, 3) + "0";
    return (query || !selectedMedia || item.media === selectedMedia)
      && (query || !archiveYear.value || archiveYear.value === period && Number(year) <= 2010)
      && words.every((word) => haystack.includes(word));
  }));
  archiveTitle.textContent = query ? "통합검색 결과" : selectedMedia === "TVCF" ? "TV CF 자료 목록" : "광고 자료 목록";
  select(".archive-controls").hidden = Boolean(query);
  select("#date-note").hidden = Boolean(query);
  select("#filters").querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.media === selectedMedia));
  });

  const count = element("p", query ? `“${query}” 검색 결과 ${matches.length}건` : `총 ${matches.length.toLocaleString("ko-KR")}건`, "muted result-count");
  count.setAttribute("role", "status");
  archiveResults.replaceChildren(count);
  if (!matches.length) {
    const empty = element("div", undefined, "empty");
    empty.append(element("strong", query ? "일치하는 자료가 없습니다." : "이 분류에 등록된 광고물이 없습니다."));
    if (query) empty.append(element("p", "다른 광고명, 브랜드 또는 연도로 검색해 보세요."));
    archiveResults.append(empty);
    return;
  }
  const start = (pageNumber - 1) * pageSize;
  archiveResults.append(resultTable(matches.slice(start, start + pageSize)));
  const total = Math.ceil(matches.length / pageSize);
  if (total > 1) archiveResults.append(pager(total));
}

function renderInformation() {
  for (const [kind, label] of Object.entries(kinds)) {
    if (kind === "archive" || kind === "notices") continue;
    const card = element("section", undefined, "info-card");
    card.id = kind;
    const title = element("h3", label);
    title.tabIndex = -1;
    card.append(title);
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

select("#search").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ready) return;
  query = queryInput.value.trim();
  pageNumber = 1;
  renderArchive();
  openArchive();
});

select('.nav-links a[href="#archive"]').addEventListener("click", () => {
  if (!ready) return;
  query = "";
  queryInput.value = "";
  selectedMedia = "TVCF";
  archiveYear.value = "";
  pageNumber = 1;
  renderArchive();
});

for (const category of ["", ...media]) {
  const button = element("button", category || "전체");
  button.type = "button";
  button.dataset.media = category;
  button.disabled = true;
  button.addEventListener("click", () => {
    selectedMedia = category;
    pageNumber = 1;
    renderArchive();
  });
  select("#filters").append(button);
}

archiveYear.addEventListener("change", () => {
  if (!ready) return;
  pageNumber = 1;
  renderArchive();
});

try {
  const data = await readContent(new URL("../data/content.json", import.meta.url));
  items = data.items.filter((item) => item && Object.hasOwn(kinds, item.kind) && typeof item.title === "string");
  ready = true;
  select("#filters").querySelectorAll("button").forEach((button) => { button.disabled = false; });
  renderArchive();
  renderInformation();
  renderNotices(data.featuredNotice);
  const hash = location.hash.slice(1);
  if (Object.hasOwn(kinds, hash)) document.getElementById(hash)?.scrollIntoView();
} catch {
  for (const section of [archiveResults, informationResults, noticeResults]) {
    section.replaceChildren(element("p", "자료를 불러오지 못했습니다. 잠시 후 다시 접속해 주세요.", "empty"));
  }
}
