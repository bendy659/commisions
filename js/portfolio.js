const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const backdrop = document.querySelector(".backdrop");
const cover = document.querySelector(".welcome");
const guide = document.querySelector(".guide");
const stage = guide.querySelector(".guide-stage");
const controls = guide.querySelector(".guide-controls");
const cards = [...stage.querySelectorAll("article")];
const sections = [...document.querySelectorAll(".site-nav a")].map(link => ({
    link, section: document.querySelector(link.hash),
})).sort((a, b) => a.section.offsetTop - b.section.offsetTop);

const grid = stage.querySelector(".order-cards");
const counter = controls.querySelector("span");
const previousCard = controls.querySelector('[data-direction="-1"]');
const nextCard = controls.querySelector('[data-direction="1"]');
let active = -1;
let step = 0;
let travel = 0;
let viewport = 0;
let overflow = 0;
let pending = false;

function layoutGuide() {
    const animate = motion.matches && !document.documentElement.classList.contains("editing");
    const columns = getComputedStyle(grid).gridAutoFlow === "column";
    viewport = Math.round(parseFloat(getComputedStyle(stage).minHeight));
    controls.hidden = !animate || !columns;
    if (stage.offsetHeight > viewport + 1) controls.hidden = true;
    const height = stage.offsetHeight;
    const fits = animate && height <= viewport + 1;
    guide.classList.toggle("is-deck", animate);
    guide.classList.toggle("is-grid", fits && columns);
    guide.classList.toggle("is-stack", fits && !columns);

    // Высокая сетка прокручивается естественно до нижнего края.
    overflow = Math.max(0, height - viewport);
    step = fits ? Math.round(viewport * .58) : 0;
    travel = step * cards.length + Math.round(viewport * .62);
    guide.style.setProperty("--stage-height", height + "px");
    guide.style.setProperty("--travel", travel + "px");
    active = -1;
    if (!animate) {
        cards.forEach(card => {
            card.removeAttribute("aria-hidden");
            card.classList.remove("current");
            card.querySelector(".card-art").removeAttribute("style");
        });
        stage.removeAttribute("style");
    }
    queueScroll();
}

function showCard(index) {
    if (active === index) return;
    active = index;
    const overview = index === cards.length;
    const last = cards[Math.min(index, cards.length - 1)];
    if (guide.classList.contains("is-stack")) {
        const remaining = grid.offsetHeight - last.offsetTop - last.offsetHeight;
        grid.style.setProperty("--shift-y", remaining / 2 + "px");
    }
    changeBackground(backdrop, last.dataset.background, 750);
    cards.forEach((card, i) => {
        card.setAttribute("aria-hidden", i > index);
        card.classList.toggle("current", i === index);
        if (i !== index) card.querySelector(".card-art").removeAttribute("style");
    });
    counter.textContent = overview ? "Все условия" : (index + 1) + " / " + cards.length;
    previousCard.disabled = index === 0;
    nextCard.disabled = overview;
    nextCard.setAttribute("aria-label", index === cards.length - 1 ? "Показать все условия" : "Следующая карточка");
}
bindArrows(controls, by => {
    window.scrollBy({top: guide.getBoundingClientRect().top + (active + by + .5) * step, behavior: "smooth"});
});

function updateScroll() {
    pending = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    const offset = guide.getBoundingClientRect().top;
    const height = viewport;
    const selected = scrollY >= max - 2 ? sections.at(-1) :
        sections.findLast(item => item.section.getBoundingClientRect().top <= 165);
    sections.forEach(item => {
        if (item === selected) item.link.setAttribute("aria-current", "location");
        else item.link.removeAttribute("aria-current");
    });
    if (!guide.classList.contains("is-deck")) return;
    backdrop.style.setProperty("--pan", max > 0 ? scrollY / max : 0);
    cover.style.setProperty("--drift", Math.min(15, scrollY / innerHeight * 15) + "%");

    // Переход зависит только от положения раздела, без перехвата колеса и свайпов.
    const arrival = Math.min(1, Math.max(0, 1 - offset / height));
    const reveal = Math.max(0, (arrival - .68) / .32);
    const lift = 1 - reveal * reveal * (3 - 2 * reveal);
    stage.style.setProperty("--shade", Math.min(1, (arrival * 1.65) ** 3) * lift);
    stage.style.setProperty("--enter", reveal);
    stage.style.setProperty("--rise", lift * height * .04 + "px");
    stage.style.setProperty("--scale", 1 + lift * Math.min(.65, innerWidth / 1700));

    // Сначала даём дочитать последнюю карточку. Затем движение замедляется,
    // а текст гаснет до того, как его перекроет заголовок портфолио.
    const exit = Math.min(1, Math.max(0, (-offset - overflow - travel) / (height * .8)));
    stage.style.setProperty("--recede", 1 - (1 - exit) ** 3);
    stage.style.setProperty("--visibility", 1 - exit * exit * (3 - 2 * exit));
    stage.style.visibility = exit === 1 ? "hidden" : "";

    // На телефоне акцент следует за чтением, без фиксации каждой карточки.
    const distance = Math.max(0, -offset);
    const progress = step ? distance / step :
        distance / Math.max(1, overflow + viewport * .18) * cards.length;
    showCard(Math.min(cards.length, Math.floor(progress)));
    if (active < cards.length) {
        const phase = progress - active;
        const art = cards[active].querySelector(".card-art");
        art.style.setProperty("--angle", (phase * 32 - 13) + "deg");
        art.style.setProperty("--zoom", .72 + .65 * phase);
    }
}
function queueScroll() {
    if (!pending) requestAnimationFrame(updateScroll);
    pending = true;
}
window.addEventListener("scroll", queueScroll, { passive: true });
window.addEventListener("resize", queueScroll);
new ResizeObserver(layoutGuide).observe(cover);
window.addEventListener("resize", layoutGuide);
motion.addEventListener("change", layoutGuide);
document.fonts.ready.then(layoutGuide);
layoutGuide();

const works = [...document.querySelectorAll(".work")];
const filters = document.querySelector(".filters");
const allButton = document.querySelector(".all-works");
const group = document.querySelector(".gallery");
const viewer = document.querySelector("dialog");
const screenArea = viewer.querySelector(".screen");
const canvas = viewer.querySelector(".viewer");
const expand = viewer.querySelector("[data-fullscreen]");
const zoom = viewer.querySelector("[data-zoom]");

function setExpanded(on) {
    viewer.classList.toggle("expanded", on);
    expand.setAttribute("aria-pressed", on);
    expand.setAttribute("aria-label", on ? "Выйти из полноэкранного режима" : "На весь экран");
}

expand.addEventListener("click", async () => {
    if (document.fullscreenElement === canvas) {
        await document.exitFullscreen();
    } else if (viewer.classList.contains("expanded")) {
        setExpanded(false);
    } else {
        // Если браузер не разрешает Fullscreen API, используем всю область вкладки.
        setExpanded(true);
        try {
            await canvas.requestFullscreen?.();
        } catch {
            // Развёрнутая вёрстка уже применена.
        }
    }
});
document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) setExpanded(false);
});
viewer.addEventListener("close", () => {
    if (document.fullscreenElement === canvas) document.exitFullscreen();
    setExpanded(false);
});

function sizeZoom() {
    const media = screenArea.querySelector("img, video");
    if (!media || !screenArea.classList.contains("zoomed")) return;
    const width = media.videoWidth || media.naturalWidth;
    const height = media.videoHeight || media.naturalHeight;
    if (!width || !height) return;
    const scale = 2.5 * Math.min(screenArea.clientWidth / width, screenArea.clientHeight / height);
    media.style.width = width * scale + "px";
    media.style.height = height * scale + "px";
    screenArea.scrollLeft = (screenArea.scrollWidth - screenArea.clientWidth) / 2;
    screenArea.scrollTop = (screenArea.scrollHeight - screenArea.clientHeight) / 2;
}
new ResizeObserver(sizeZoom).observe(screenArea);

function setZoom(on) {
    screenArea.classList.toggle("zoomed", on);
    zoom.setAttribute("aria-pressed", on);
    zoom.setAttribute("aria-label", on ? "Вернуть исходный масштаб" : "Увеличить в 2,5 раза");
    if (on) sizeZoom();
    else screenArea.querySelector("img, video")?.removeAttribute("style");
}
zoom.addEventListener("click", () => setZoom(!screenArea.classList.contains("zoomed")));
let drag;
screenArea.addEventListener("pointerdown", event => {
    drag = null;
    if (event.pointerType !== "mouse" || !screenArea.classList.contains("zoomed")) return;
    screenArea.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, left: screenArea.scrollLeft, top: screenArea.scrollTop };
});
screenArea.addEventListener("pointermove", event => {
    if (!drag || !screenArea.hasPointerCapture(event.pointerId)) return;
    screenArea.scrollLeft = drag.left + drag.x - event.clientX;
    screenArea.scrollTop = drag.top + drag.y - event.clientY;
});
screenArea.addEventListener("click", event => {
    if (zoom.hidden || (drag && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4)) return;
    if (clip) togglePlayback();
    else zoom.click();
});
const player = viewer.querySelector(".player");
const playButton = player.querySelector("[data-play]");
const soundButton = player.querySelector("[data-sound]");
const timeLabel = player.querySelector(".player-time");
const seek = player.querySelector("input");
let clip = null;
let muted = false;
let seekRequest = null;

function videoTime(seconds) {
    return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}

function syncPlayer() {
    if (!clip) return;
    const duration = Number.isFinite(clip.duration) ? clip.duration : 0;
    const playing = !clip.paused && !clip.ended;
    player.classList.toggle("playing", playing);
    player.classList.toggle("muted", clip.muted);
    playButton.setAttribute("aria-label", playing ? "Пауза" : "Воспроизвести");
    soundButton.setAttribute("aria-label", clip.muted ? "Включить звук" : "Выключить звук");
    seek.disabled = !duration;
    seek.max = duration || 1;
    seek.value = clip.currentTime;
    timeLabel.textContent = videoTime(clip.currentTime) + " / " + videoTime(duration);
    seek.setAttribute("aria-valuetext", timeLabel.textContent);
}

function togglePlayback() {
    if (!clip) return;
    if (clip.paused) clip.play().catch(syncPlayer);
    else clip.pause();
}
playButton.addEventListener("click", togglePlayback);
soundButton.addEventListener("click", () => {
    if (!clip) return;
    muted = !clip.muted;
    clip.muted = muted;
});
seek.addEventListener("input", async () => {
    if (!clip || seekRequest) return;
    const time = seek.valueAsNumber;
    if (clip.seekable.length && clip.seekable.end(clip.seekable.length - 1) > 0) {
        clip.currentTime = time;
        return;
    }

    // На статическом сервере без HTTP Range браузер может разрешать переход только к нулю.
    const video = clip;
    const resume = !video.paused;
    seekRequest = new AbortController();
    video.pause();
    seek.disabled = true;
    try {
        const response = await fetch(video.currentSrc, { signal: seekRequest.signal });
        if (!response.ok) throw new Error(response.statusText);
        const file = await response.blob();
        if (clip !== video) return;
        video.autoplay = false;
        video.addEventListener("loadedmetadata", () => {
            if (clip !== video) return;
            video.currentTime = time;
            if (resume) video.play().catch(syncPlayer);
        }, { once: true });
        video.src = URL.createObjectURL(file);
    } catch (error) {
        if (clip === video && resume) video.play().catch(syncPlayer);
    } finally {
        if (clip === video) seekRequest = null;
    }
});

const label = work => work.querySelector("strong").textContent;
let selection = [];
let current = 0;

function bindArrows(element, move) {
    for (const button of element.querySelectorAll("[data-direction]")) {
        button.addEventListener("click", () => move(Number(button.dataset.direction)));
    }
}

function swipe(element, move) {
    let start;
    element.addEventListener("touchstart", event => {
        start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    element.addEventListener("touchend", event => {
        if (!start) return;
        const dx = event.changedTouches[0].clientX - start.clientX;
        const dy = event.changedTouches[0].clientY - start.clientY;
        if (Math.abs(dx) > Math.max(48, 1.6 * Math.abs(dy))) move(dx < 0 ? 1 : -1);
        start = null;
    }, { passive: true });
}

function clearMedia() {
    setZoom(false);
    player.hidden = true;
    if (clip) {
        seekRequest?.abort();
        seekRequest = null;
        clip.pause();
        if (clip.src.startsWith("blob:")) URL.revokeObjectURL(clip.src);
        clip = null;
    }
    screenArea.replaceChildren();
}

function showWork(index) {
    clearMedia();
    current = (index + selection.length) % selection.length;
    const work = selection[current];
    const poster = work.querySelector("img");
    const isVideo = Boolean(work.dataset.preview);
    zoom.hidden = false;
    const media = document.createElement(isVideo ? "video" : "img");
    if (isVideo) {
        clip = media;
        player.hidden = false;
        media.muted = muted;
        media.draggable = false;
        media.addEventListener("loadedmetadata", sizeZoom);
        for (const event of ["durationchange", "timeupdate", "play", "pause", "ended", "volumechange"]) {
            media.addEventListener(event, syncPlayer);
        }
        syncPlayer();
        media.playsInline = true;
        media.autoplay = true;
        media.loop = work.dataset.kind === "model";
        media.poster = poster.src;
        media.setAttribute("aria-label", poster.alt);
    } else {
        media.alt = poster.alt;
        media.draggable = false;
        media.addEventListener("load", sizeZoom);
    }
    media.addEventListener("error", () => {
        if (!media.isConnected) return;
        clearMedia();
        zoom.hidden = true;
        const fallback = document.createElement("a");
        fallback.className = "button secondary";
        fallback.textContent = "Открыть файл отдельно";
        fallback.href = work.href;
        screenArea.replaceChildren(fallback);
    }, { once: true });
    media.src = work.href;
    screenArea.append(media);
    viewer.querySelector("#viewer-type").textContent = work.querySelector("small").textContent;
    viewer.querySelector("#viewer-title").textContent = label(work);
    viewer.querySelector(".viewer-controls span").textContent = `${current + 1} / ${selection.length}`;
    if (!viewer.open) {
        viewer.showModal();
        refreshMedia();
    }
}

function openWork(event, list, index) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || !viewer.showModal) return;
    event.preventDefault();
    selection = list;
    showWork(index);
}
const moveViewer = by => showWork(current + by);
bindArrows(viewer, moveViewer);
swipe(screenArea, by => {
    if (!screenArea.classList.contains("zoomed")) moveViewer(by);
});
viewer.querySelector("[data-close]").addEventListener("click", () => viewer.close());
viewer.addEventListener("close", clearMedia);
viewer.addEventListener("click", event => {
    if (event.target === viewer) viewer.close();
});
viewer.addEventListener("keydown", event => {
    if (event.target === seek) return;
    if (clip && event.code === "KeyK" && !event.repeat) togglePlayback();
    if (event.key === "ArrowRight") moveViewer(1);
    if (event.key === "ArrowLeft") moveViewer(-1);
});

// Сначала декодируем картинку, чтобы при медленной загрузке оставался виден текущий фон.
async function changeBackground(layer, src, duration) {
    layer.dataset.target = src;
    if (layer.lastElementChild.getAttribute("src") === src) return;
    const next = new Image();
    next.alt = "";
    next.src = src;
    try {
        await next.decode();
    } catch {
        return;
    }
    if (layer.dataset.target !== src || layer.lastElementChild.src === next.src) return;
    const previous = layer.lastElementChild;
    layer.append(next);
    if (motion.matches) {
        await next.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration, easing: "ease-in-out",
        }).finished;
    }
    previous.remove();
}

const scene = cover.querySelector(".scene");
const progressBar = cover.querySelector(".cover-progress");
const backgrounds = works.filter(work => work.dataset.cover)
    .sort((a, b) => a.dataset.cover - b.dataset.cover)
    .map(work => work.querySelector("img").getAttribute("src"));
const timer = progressBar.animate(
    [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
    { duration: 9000, fill: "both" }
);
timer.pause();
let slide = 0;
let coverVisible = false;

function mediaEnabled() {
    return motion.matches && !document.hidden && !viewer.open;
}
function updateTimer() {
    progressBar.hidden = !motion.matches;
    if (coverVisible && mediaEnabled()) timer.play();
    else timer.pause();
}
timer.onfinish = () => {
    slide = (slide + 1) % backgrounds.length;
    changeBackground(scene, backgrounds[slide], 1600);
    timer.currentTime = 0;
    updateTimer();
};
new IntersectionObserver(([entry]) => {
    coverVisible = entry.isIntersecting;
    updateTimer();
}).observe(cover);

function stopPreview(work) {
    const video = work.querySelector("video");
    if (video) {
        video.pause();
        video.remove();
    }
    work.classList.remove("playing");
}
function preview(work) {
    const existing = work.querySelector("video");
    if (existing) {
        if (existing.paused) existing.play().catch(() => stopPreview(work));
        return;
    }
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("aria-hidden", "true");
    video.src = work.dataset.preview;
    work.querySelector("img").after(video);
    video.play().then(() => {
        if (video.isConnected) work.classList.add("playing");
    }).catch(() => video.remove());
}
const visiblePreviews = new Set();
const previewObserver = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
        if (isIntersecting) visiblePreviews.add(target);
        else visiblePreviews.delete(target);
        updatePreview(target);
    }
});
function updatePreview(work) {
    if (!work.hidden && visiblePreviews.has(work) && mediaEnabled()) preview(work);
    else stopPreview(work);
}
function refreshMedia() {
    updateTimer();
    visiblePreviews.forEach(updatePreview);
}
document.addEventListener("visibilitychange", refreshMedia);
motion.addEventListener("change", refreshMedia);
viewer.addEventListener("close", refreshMedia);

for (const work of works) {
    if (work.dataset.preview) previewObserver.observe(work);
    work.addEventListener("click", event => {
        const visible = works.filter(item => !item.hidden);
        openWork(event, visible, visible.indexOf(work));
    });
}

function filterWorks(kind) {
    for (const button of filters.querySelectorAll("button")) {
        button.setAttribute("aria-pressed", button.dataset.filter === kind);
    }
    for (const work of works) {
        work.hidden = kind !== "all" && (kind === "featured" ? !work.hasAttribute("data-featured") : work.dataset.kind !== kind);
        if (work.dataset.preview) updatePreview(work);
    }
    allButton.hidden = kind !== "featured";
    if (motion.matches) group.animate([{ opacity: .5, translate: "0 8px" }, { opacity: 1, translate: "0 0" }], 280);
    queueScroll();
}
for (const button of filters.querySelectorAll("button")) {
    button.addEventListener("click", () => filterWorks(button.dataset.filter));
}
for (const link of document.querySelectorAll("[data-examples]")) {
    link.addEventListener("click", () => filterWorks(link.dataset.examples));
}
allButton.addEventListener("click", () => {
    filterWorks("all");
    works.find(work => !work.hasAttribute("data-featured")).focus({ preventScroll: true });
});
filters.hidden = false;
filterWorks("featured");
