import { element, httpsUrl, kinds, media, readContent, recent, select } from "./shared.js";

const repository = "kfaa0726/adic-site";
const endpoint = `https://api.github.com/repos/${repository}/contents/data/content.json`;
const tokenForm = select("#token-form");
const editor = select("#editor-form");
const publish = select("#publish");
const featured = select("#featured");
const filter = select("#record-filter");
const records = select("#records");

let data;
let credentials;
let baseSha;
let editingId;
let dirty = false;
let busy = false;

function status(message, error = false) {
  const output = select("#manager-status");
  output.textContent = message;
  output.dataset.error = String(error);
}

function updateControls() {
  select("#connect").disabled = busy || Boolean(credentials);
  select("#disconnect").hidden = !credentials;
  select("#disconnect").disabled = busy;
  select("#token").disabled = busy || Boolean(credentials);
  publish.disabled = busy || !credentials || !dirty;
  featured.disabled = busy || !credentials;
  editor.querySelectorAll("input, select, textarea, button").forEach((control) => {
    control.disabled = busy || !credentials;
  });
  records.querySelectorAll("button").forEach((button) => { button.disabled = busy || !credentials; });
}

function option(value, name) {
  const item = element("option", name);
  item.value = value;
  return item;
}

const brandKinds = new Set(["archive", "overseas-print", "overseas-video", "magazine", "reports"]);

function updateEditorFields() {
  const kind = editor.elements.kind.value;
  select("#brand-field").hidden = !brandKinds.has(kind);
  select("#brand-label").textContent = ["magazine", "reports"].includes(kind) ? "발행처" : "브랜드·광고주";
  select("#media-field").hidden = kind !== "archive";
}

function resetEditor() {
  editor.reset();
  editingId = undefined;
  select("#editor-title").textContent = "새 콘텐츠 등록";
  select("#apply").textContent = "변경 목록에 추가";
  select("#cancel").hidden = true;
  updateEditorFields();
}

function startEdit(item) {
  editingId = item.id;
  for (const field of ["kind", "title", "date", "body", "media", "brand", "url", "image"]) {
    const input = editor.elements[field];
    input.value = item[field] || "";
  }
  select("#editor-title").textContent = "콘텐츠 수정";
  select("#apply").textContent = "변경 목록에 반영";
  select("#cancel").hidden = false;
  updateEditorFields();
  editor.elements.title.focus();
}

function renderWorkspace() {
  const notices = recent(data.items.filter((item) => item.kind === "notices"));
  featured.replaceChildren(option("", "상단에 고정하지 않음"), ...notices.map((item) => option(item.id, item.title)));
  featured.value = data.featuredNotice || "";
  records.replaceChildren();
  const visible = recent(data.items.filter((item) => !filter.value || item.kind === filter.value));
  if (!visible.length) records.append(element("p", "이 구분에 등록된 콘텐츠가 없습니다.", "muted"));
  for (const item of visible) {
    const row = element("div", undefined, "admin-row");
    const info = element("div");
    info.append(element("strong", item.title), element("span", [kinds[item.kind], item.date].filter(Boolean).join(" · "), "muted"));
    const actions = element("div", undefined, "admin-actions");
    const edit = element("button", "수정", "secondary");
    edit.addEventListener("click", () => startEdit(item));
    const remove = element("button", "삭제", "secondary");
    remove.addEventListener("click", () => {
      if (!confirm(`“${item.title}”을(를) 변경 목록에서 삭제할까요? 공개 반영은 GitHub에 저장할 때 적용됩니다.`)) return;
      data.items = data.items.filter((entry) => entry.id !== item.id);
      if (data.featuredNotice === item.id) data.featuredNotice = "";
      if (editingId === item.id) resetEditor();
      markChanged();
    });
    actions.append(edit, remove);
    row.append(info, actions);
    records.append(row);
  }
  select("#workspace").hidden = false;
  updateControls();
}

function markChanged() {
  dirty = true;
  select("#commit-link").hidden = true;
  renderWorkspace();
  status("변경 사항이 준비되었습니다. GitHub에 저장하면 공개 홈페이지에 반영됩니다.");
}

async function github({ auth, body } = {}) {
  const response = await fetch(body ? endpoint : endpoint + "?ref=main", {
    method: body ? "PUT" : "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${auth}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
  });
  if (response.status === 401) throw new Error("토큰이 만료되었거나 올바르지 않습니다.");
  if (response.status === 403 || response.status === 404) throw new Error("저장소 접근 권한을 확인해 주세요. 저장소가 생성되었고 토큰에 Contents 읽기·쓰기 권한이 있어야 합니다.");
  if (response.status === 409 || response.status === 422) throw new Error("GitHub에서 저장을 거부했습니다. 다른 관리자가 먼저 수정했거나 저장소의 쓰기 설정이 변경되었을 수 있습니다. 변경 사항은 현재 탭에 남아 있습니다.");
  if (!response.ok) throw new Error(`GitHub 연결에 실패했습니다. (${response.status})`);
  return response.json();
}

function decodeContent(content) {
  const bytes = Uint8Array.from(atob(content.replace(/\s/g, "")), (character) => character.charCodeAt(0));
  const parsed = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(parsed.items)) throw new Error("저장소의 콘텐츠 형식을 확인해 주세요.");
  return parsed;
}

function encodeContent(content) {
  const bytes = new TextEncoder().encode(JSON.stringify(content, null, 2) + "\n");
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  return btoa(binary);
}

tokenForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const field = select("#token");
  const candidate = field.value.trim();
  field.value = "";
  if (!candidate.startsWith("github_pat_")) {
    status("GitHub 세분화된 액세스 토큰을 입력해 주세요.", true);
    return;
  }
  busy = true;
  updateControls();
  status("GitHub 저장소에 연결하는 중입니다.");
  try {
    const file = await github({ auth: candidate });
    if (dirty && file.sha !== baseSha) {
      throw new Error("GitHub에 더 최근 변경이 있습니다. 이 탭의 변경 내용을 보존한 채 다른 탭에서 최신 데이터를 확인해 주세요.");
    }
    if (!dirty) {
      data = decodeContent(file.content);
      resetEditor();
    }
    baseSha = file.sha;
    credentials = candidate;
    status(dirty ? "연결되었습니다. 이전에 준비한 변경 사항을 저장할 수 있습니다." : "연결되었습니다. 편집한 항목은 저장 후 공개됩니다.");
    renderWorkspace();
  } catch (error) {
    status(error.message || "GitHub에 연결할 수 없습니다.", true);
  } finally {
    busy = false;
    updateControls();
  }
});

select("#disconnect").addEventListener("click", () => {
  credentials = undefined;
  updateControls();
  status(dirty ? "연결을 해제했습니다. 반영 대기 중인 변경 사항은 현재 탭에 보관됩니다." : "GitHub 연결을 해제했습니다.");
});

publish.addEventListener("click", async () => {
  if (!dirty || busy || !credentials) return;
  if (!confirm("변경 목록을 GitHub에 저장해 공개 홈페이지에 반영할까요? 편집 양식에 입력만 한 내용은 저장 목록에 포함되지 않습니다.")) return;
  busy = true;
  updateControls();
  status("GitHub에 변경 사항을 저장하는 중입니다.");
  try {
    const result = await github({
      auth: credentials,
      body: { message: "광고정보센터 공개 콘텐츠 업데이트", content: encodeContent(data), sha: baseSha, branch: "main" },
    });
    baseSha = result.content.sha;
    dirty = false;
    const commitLink = select("#commit-link");
    const commitUrl = httpsUrl(result.commit?.html_url);
    if (commitUrl) {
      commitLink.href = commitUrl;
      commitLink.hidden = false;
    }
    status("GitHub에 저장했습니다. Pages 배포가 완료되면 공개 홈페이지에 표시됩니다.");
  } catch (error) {
    status(error.message || "저장에 실패했습니다. 변경 사항은 현재 탭에 남아 있습니다.", true);
  } finally {
    busy = false;
    updateControls();
  }
});

editor.addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy || !credentials) return;
  const input = Object.fromEntries(new FormData(editor));
  const title = input.title.trim();
  if (!title) {
    editor.elements.title.focus();
    return;
  }
  for (const field of ["url", "image"]) {
    if (input[field] && !httpsUrl(input[field])) {
      editor.elements[field].setCustomValidity("https://로 시작하는 공개 링크를 입력해 주세요.");
      editor.elements[field].reportValidity();
      return;
    }
  }
  const item = { id: editingId || crypto.randomUUID(), kind: input.kind, title };
  const fields = ["date", "body", "url", "image"];
  if (brandKinds.has(item.kind)) fields.push("brand");
  if (item.kind === "archive") fields.push("media");
  for (const field of fields) {
    if (input[field]?.trim()) item[field] = input[field].trim();
  }
  if (editingId) data.items = data.items.map((entry) => entry.id === editingId ? item : entry);
  else data.items.unshift(item);
  if (data.featuredNotice === item.id && item.kind !== "notices") data.featuredNotice = "";
  resetEditor();
  markChanged();
});

for (const field of ["url", "image"]) {
  editor.elements[field].addEventListener("input", (event) => event.target.setCustomValidity(""));
}
select("#cancel").addEventListener("click", resetEditor);
editor.elements.kind.addEventListener("change", updateEditorFields);
featured.addEventListener("change", () => {
  data.featuredNotice = featured.value;
  markChanged();
});
filter.addEventListener("change", renderWorkspace);
window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});

for (const [value, name] of Object.entries(kinds)) {
  editor.elements.kind.append(option(value, name));
  filter.append(option(value, name));
}
filter.prepend(option("", "전체"));
filter.value = "";
editor.elements.media.append(option("", "매체 선택"), ...media.map((name) => option(name, name)));
resetEditor();
try {
  const publicData = await readContent(new URL("../data/content.json", import.meta.url));
  if (!data) {
    data = publicData;
    if (!busy) status("등록된 콘텐츠를 불러왔습니다. 편집하려면 GitHub를 연결하세요.");
    renderWorkspace();
  }
} catch (error) {
  if (!credentials && !busy) status(error.message, true);
}
