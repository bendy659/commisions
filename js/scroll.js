const layer = document.querySelector(".content-layer");
const welcome = layer.querySelector(".welcome");
const greeting = welcome.querySelector(".greeting");
const transitionTitle = document.querySelector(".transition-title");
const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
const categories = [...layer.querySelectorAll(":scope > .category")];
const order = layer.querySelector(".order");
const cards = [...order.querySelectorAll(".order-cards article")];
const orderBody = order.querySelector(".order-body");
const cardPosition = document.createElement("span");
cardPosition.className = "card-position";
cardPosition.setAttribute("aria-hidden", "true");
orderBody.append(cardPosition);
const screens = [welcome, ...categories];
const readingBuffer = 480;
const returnBuffer = 360;
const cardIntroMs = 960;
const scrollQuietMs = 180;
const hiddenFraction = 0.125;
const firstReadingDuration = 0.9;
const repeatReadingDuration = 0.25;
const dockDuration = 0.9;

let current = 0;
let destination = 0;
let trip = null;
let frame = 0;
let previousTime = 0;
let preview = 0;
let reveal = 0;
let velocity = 0;
const cardRanges = [];
let activeCard = -1;
let nextCardAt = 0;

const cardObserver = new IntersectionObserver(entries => {
    let delay = 0;
    for (const entry of entries) {
        if (!entry.isIntersecting || !entry.target.closest(".active")) continue;
        const card = entry.target;
        card.style.setProperty("--delay", `${delay}ms`);
        card.classList.add("revealed");
        cardObserver.unobserve(card);
        delay += 180;
    }
}, { threshold: 0.15 });

function layoutCards() {
    const heading = order.querySelector("h2");
    const step = Math.round(Math.max(680, Math.min(920, window.innerHeight * 0.8)));
    let travel = 0;
    for (let i = 0; i < cards.length; i++) {
        const distance = i === 0 || i === cards.length - 1 ? step : Math.round(step * 1.5);
        cardRanges[i] = { start: travel, end: travel + distance };
        travel += distance;
    }
    order.style.setProperty("--heading-height", `${heading.offsetHeight}px`);
    order.style.setProperty("--travel", `${travel}px`);
    order.classList.add("carousel");
    const bottom = parseFloat(getComputedStyle(heading).top) + heading.offsetHeight + orderBody.offsetHeight;
    // Keep every line reachable when a full card cannot fit below the header.
    if (bottom + 16 > window.innerHeight) order.classList.remove("carousel");
    if (order.classList.contains("active") && !trip) showCards();
}

// Keep fast gestures within one neighbouring card, including on repeat visits.
function limitCardScroll(y) {
    if (!order.classList.contains("carousel")) return y;
    const top = order.offsetTop;
    const now = performance.now();
    let stop = y;
    if (screens[current] === welcome) {
        stop = Math.min(y, top);
    } else if (screens[current] === order && activeCard >= 0) {
        const start = top + cardRanges[activeCard].start;
        const end = top + cardRanges[activeCard].end;
        if (y >= end && activeCard < cards.length - 1) {
            if (now < nextCardAt) stop = end - 1;
            else if (y >= top + cardRanges[activeCard + 1].end) stop = end;
        } else if (y < start && activeCard > 0) {
            if (now < nextCardAt) stop = start;
            else {
                const previousStart = top + cardRanges[activeCard - 1].start;
                if (y < previousStart) stop = Math.floor((previousStart + start) / 2);
            }
        }
    }
    if (stop === y) return y;

    // Discard the tail of a trackpad fling instead of queuing it for the next card.
    nextCardAt = Math.max(nextCardAt, now + scrollQuietMs);
    window.scrollTo({ top: stop, behavior: "instant" });
    return stop;
}

function showCards() {
    cardObserver.disconnect();
    if (!order.classList.contains("carousel")) {
        cards.filter(card => !card.classList.contains("revealed")).forEach(card => cardObserver.observe(card));
        return;
    }
    const offset = window.scrollY - order.offsetTop;
    const selected = Math.max(0, cardRanges.findLastIndex(range => offset >= range.start));
    if (selected !== activeCard) {
        activeCard = selected;
        const delay = cards[selected].classList.contains("revealed") ? scrollQuietMs : cardIntroMs;
        nextCardAt = performance.now() + delay;
    }
    for (const [i, card] of cards.entries()) {
        if (i !== selected && card.classList.contains("selected")) {
            card.style.setProperty("--art-delay", "100ms");
        }
        const { start, end } = cardRanges[i];
        const advance = i === 0 && offset < 0
            ? -phase(-offset / returnBuffer)
            : phase((offset - start) / (end - start));
        card.style.setProperty("--advance", advance);
        card.classList.toggle("previous", i < selected);
        card.classList.toggle("selected", i === selected);
    }
    cards[selected].classList.add("revealed");
    cardPosition.textContent = `${selected + 1} / ${cards.length}`;
}

function phase(value) {
    return Math.max(0, Math.min(1, value));
}

function smoothstep(t) {
    return t * t * (3 - 2 * t);
}

function drawTitle(section, elapsed, readingDuration) {
    const title = section.querySelector(":scope > h2");
    const placed = smoothstep(phase((elapsed - readingDuration) / dockDuration));
    const scale = Math.min(2.2, section.clientWidth / title.offsetWidth);
    const targetY = parseFloat(getComputedStyle(title).top) + (title.offsetHeight - window.innerHeight) / 2;
    const settle = 0.065 * (1 - phase(elapsed / 0.32)) ** 3;
    const drift = 0.035 * (readingDuration / 2 - elapsed);
    const offset = (settle + drift) * window.innerHeight * (1 - placed) + targetY * placed;
    transitionTitle.style.setProperty("--title-scale", 1 + (scale - 1) * (1 - placed));
    transitionTitle.style.setProperty("--badge-opacity", placed ** 3);
    transitionTitle.style.setProperty("--title-y", `${offset}px`);
}

// The curtain travels from 0 (below) through 1 (fully black) to 2 (above).
function paint(index, position, docking = false) {
    const shift = index === 0 ? position : position >= 1 ? position - 2 : position;
    const opacity = 1 - Math.abs(shift);
    document.body.style.setProperty("--curtain", position);
    document.body.style.setProperty("--reveal", index === 0 ? position : 1);
    document.body.style.setProperty("--exit", index === 0 ? 0 : opacity);
    welcome.inert = index !== 0 || opacity === 0;
    for (const section of categories) {
        const active = section === screens[index];
        section.classList.toggle("active", active);
        section.classList.toggle("docking", active && docking);
        if (active) {
            section.style.setProperty("--shift", -shift);
            document.body.style.setProperty("--category-pan", section.style.getPropertyValue("--pan"));
        }
    }
}

function startTrip() {
    cardObserver.disconnect();
    const down = destination > current;
    const section = screens[destination];
    const speed = Math.max(0, velocity);
    const duration = speed > 0 ? Math.min(0.8, (1 - reveal) / speed) : 0.8;
    const readingDuration = section.classList.contains("presented") ? repeatReadingDuration : firstReadingDuration;
    trip = { to: destination, down, elapsed: 0, from: reveal, speed, duration, readingDuration };
    if (down) {
        transitionTitle.textContent = section.querySelector(":scope > h2").textContent;
        transitionTitle.hidden = false;
    }
}

function finishTrip() {
    current = trip.to;
    trip = null;
    reveal = velocity = 0;
    transitionTitle.hidden = true;
    if (current > 0) screens[current].classList.add("presented");
    paint(current, 0);
    if (screens[current] === order) showCards();
}

function advanceTrip(dt) {
    const { down, to, duration, from, speed, readingDuration } = trip;
    const returning = down ? destination <= current : destination >= current;
    trip.elapsed = Math.max(0, trip.elapsed + (returning ? -dt : dt));
    if (returning && trip.elapsed === 0) {
        trip.to = current;
        finishTrip();
        return;
    }
    if (!down) {
        const t = phase(trip.elapsed / 1.2);
        const position = 2 * (1 - smoothstep(t));
        paint(position >= 1 ? current : to, position);
        if (t === 1) finishTrip();
        return;
    }

    // On reversal, bypass the reading interval and take the title back with the curtain.
    if (returning && trip.elapsed <= duration + readingDuration) {
        trip.elapsed = Math.min(duration, trip.elapsed);
    }
    const elapsed = Math.max(0, trip.elapsed - duration);
    const t = phase(trip.elapsed / duration);
    const linear = speed * duration;
    const cover = from + linear * t + (1 - from - linear) * t ** 3;
    const dock = phase((elapsed - readingDuration) / dockDuration);
    const position = dock > 0 ? 2 - (1 - dock) ** 3 : cover;
    // Keep the last reading position when the curtain reverses mid-title.
    if (!returning || elapsed > readingDuration) drawTitle(screens[to], elapsed, readingDuration);
    paint(position >= 1 ? to : current, position, position >= 1);
    if (dock === 1) finishTrip();
}

function animate(time) {
    const dt = Math.max(0, (time - previousTime) / 1000);
    previousTime = time;
    if (!trip && destination !== current) startTrip();
    if (trip) {
        advanceTrip(dt);
    } else {
        followScroll(dt);
        paint(current, reveal);
    }
    const done = !trip && current === destination && reveal === preview && velocity === 0;
    frame = done ? 0 : requestAnimationFrame(animate);
}

function followScroll(dt) {
    const rate = 11;
    const decay = Math.exp(-rate * dt);
    const delta = reveal - preview;
    const slope = velocity + rate * delta;
    reveal = preview + (delta + slope * dt) * decay;
    velocity = (velocity - rate * slope * dt) * decay;
    if (Math.abs(reveal - preview) < 0.001 && Math.abs(velocity) < 0.01) {
        reveal = preview;
        velocity = 0;
    }
}

function updateReveal() {
    if (!document.body.classList.contains("with-transition")) return;
    const height = window.innerHeight;
    const start = Math.max(0, welcome.offsetHeight - height);
    const trigger = Math.ceil(Math.max(start + readingBuffer, greeting.offsetTop + greeting.offsetHeight * hiddenFraction));
    layer.style.setProperty("--trigger", `${trigger}px`);
    const y = limitCardScroll(Math.max(0, window.scrollY));
    layer.style.setProperty("--read-scroll", `${Math.min(start, y)}px`);

    destination = 0;
    for (const [i, section] of categories.entries()) {
        const top = section.offsetTop;
        const overflow = Math.max(0, section.offsetHeight - height);
        const scroll = Math.min(overflow, Math.max(0, y - top));
        section.style.setProperty("--offset", `${y - top - scroll}px`);
        section.style.setProperty("--pan", Math.min(1, (height + scroll) / section.offsetHeight));
        // Enter at the normal threshold, but require a deliberate scroll back out.
        const returning = section === order && (screens[current] === order || screens[trip?.to] === order);
        const threshold = returning && section.classList.contains("carousel") ? top - returnBuffer : top;
        if (y >= threshold) destination = i + 1;
    }
    preview = destination === 0 ? hiddenFraction * phase((y - start) / (trigger - start)) ** 3 : 0;
    if (!trip && screens[current] === order && current === destination && order.classList.contains("carousel")) {
        showCards();
    }
    if (!frame) {
        previousTime = performance.now();
        frame = requestAnimationFrame(animate);
    }
}

function configureTransition() {
    cancelAnimationFrame(frame);
    cardObserver.disconnect();
    activeCard = -1;
    trip = null;
    frame = current = destination = reveal = velocity = preview = 0;
    transitionTitle.hidden = true;
    layer.style.setProperty("--reading-buffer", `${readingBuffer}px`);
    document.body.classList.toggle("with-transition", motion.matches && location.hash !== "#preview-welcome");
    if (document.body.classList.contains("with-transition")) layoutCards();
    else order.classList.remove("carousel");
    paint(0, 0);
    updateReveal();
}

motion.addEventListener("change", configureTransition);
window.addEventListener("hashchange", configureTransition);
window.addEventListener("scroll", updateReveal, { passive: true });
window.addEventListener("resize", () => {
    if (document.body.classList.contains("with-transition")) layoutCards();
    updateReveal();
});
const observer = new ResizeObserver(updateReveal);
observer.observe(greeting);
categories.forEach(section => observer.observe(section));
configureTransition();
