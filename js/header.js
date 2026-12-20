const nav = document.querySelector(".site-nav");
const toggle = nav.querySelector(".site-nav-toggle");
const groups = nav.querySelectorAll(".site-nav-group");

function setMenuOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
        hint.disconnect();
        toggle.classList.remove("hint");
    }
    for (const group of groups) group.inert = !open;
}

toggle.addEventListener("click", () => {
    setMenuOpen(toggle.getAttribute("aria-expanded") !== "true");
});

nav.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        setMenuOpen(false);
        toggle.focus();
    }
});

const hint = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    hint.disconnect();
    if (toggle.getAttribute("aria-expanded") === "false") toggle.classList.add("hint");
}, { threshold: 0.75 });
hint.observe(toggle);

if (nav.querySelector("a")) {
    setMenuOpen(false);
    document.addEventListener("click", event => {
        if (!toggle.contains(event.target)) setMenuOpen(false);
    });
    nav.addEventListener("focusout", event => {
        if (event.relatedTarget && !nav.contains(event.relatedTarget)) setMenuOpen(false);
    });
}

const navButtons = nav.querySelectorAll(".site-nav-group button");
for (const button of navButtons) {
    button.addEventListener("click", () => {
        const selected = button.getAttribute("aria-pressed") === "true";
        for (const item of navButtons) {
            item.setAttribute("aria-pressed", String(item === button && !selected));
        }
    });
}
