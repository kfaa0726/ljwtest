import {el, make, safeLink, loadBanners} from "./banner-core.js";
import {bannerProject, readBannerRow} from "./banner-supabase.js";
const carousel = el("#home-banners");
if (carousel) {
  const image = el("#banner-image"), title = el("#banner-title"), description = el("#banner-description");
  const category = el("#banner-category"), link = el("#banner-link"), dots = el("#banner-dots");
  const controls = el("#banner-controls"), toggle = el("#banner-toggle"), counter = el("#banner-count");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let items = [], index = 0, interval = 6000, timer, playing = !motion.matches, hover = false, focus = false;
  function stop() { clearTimeout(timer); }
  function schedule() {
    stop();
    if (items.length > 1 && playing && !hover && !focus && !document.hidden) timer = setTimeout(() => { show(index + 1); schedule(); }, interval);
  }
  function show(next) {
    if (!items.length) return;
    index = (next + items.length) % items.length;
    const item = items[index];
    image.src = safeLink(item.image, true);
    image.alt = item.alt;
    title.textContent = item.title;
    description.textContent = item.description;
    category.textContent = item.category;
    link.href = safeLink(item.href);
    counter.textContent = String(index + 1).padStart(2, "0") + " / " + String(items.length).padStart(2, "0");
    [...dots.children].forEach((dot, i) => dot.setAttribute("aria-current", String(i === index)));
  }
  function updateToggle() {
    toggle.textContent = playing ? "일시정지" : "자동재생";
    toggle.setAttribute("aria-label", playing ? "배너 자동재생 일시정지" : "배너 자동재생 시작");
  }
  function manual(next) { show(next); schedule(); }
  el("#banner-prev").addEventListener("click", () => manual(index - 1));
  el("#banner-next").addEventListener("click", () => manual(index + 1));
  toggle.addEventListener("click", () => { playing = !playing; updateToggle(); schedule(); });
  carousel.addEventListener("mouseenter", () => { hover = true; stop(); });
  carousel.addEventListener("mouseleave", () => { hover = false; schedule(); });
  carousel.addEventListener("focusin", () => { focus = true; stop(); });
  carousel.addEventListener("focusout", e => { if (!carousel.contains(e.relatedTarget)) { focus = false; schedule(); } });
  carousel.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); manual(index + (e.key === "ArrowLeft" ? -1 : 1)); }
  });
  document.addEventListener("visibilitychange", schedule);
  motion.addEventListener("change", () => { if (motion.matches) playing = false; updateToggle(); schedule(); });
  function apply(data) {
    items = data.items.filter(item => item.active);
    interval = data.interval;
    if (!items.length) { carousel.hidden = true; }
    else {
      dots.replaceChildren();
      items.forEach((item, i) => {
        const dot = make("button", "", "banner-dot");
        dot.type = "button";
        dot.setAttribute("aria-label", (i + 1) + "번 배너 " + item.title);
        dot.addEventListener("click", () => manual(i));
        dots.append(dot);
      });
      controls.hidden = items.length < 2;
      carousel.hidden = false;
      show(0); updateToggle(); schedule();
    }
  }
  try {
    apply(await loadBanners());
    const project = bannerProject();
    if (project) {
      try { apply((await readBannerRow(project)).data); } catch { /* GitHub에 공개된 기본 배너 유지 */ }
    }
  } catch { controls.hidden = true; }
}
