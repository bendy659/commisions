for (const sample of document.querySelectorAll(".palette li")) {
    const value = document.createElement("code");
    value.textContent = getComputedStyle(sample).getPropertyValue("--sample").trim().toUpperCase();
    sample.append(value);
}

const preview = document.querySelector("#welcome iframe");
const replay = document.querySelector(".replay");
replay.hidden = false;
replay.addEventListener("click", () => preview.contentWindow.location.reload());

const motions = {
    fade: [{ opacity: 0 }, { opacity: 1 }],
    slide: [{ transform: "translateX(-90%)" }, { transform: "translateX(0)" }],
    rise: [{ transform: "translateY(100%)" }, { transform: "translateY(0)" }],
    zoom: [{ transform: "scale(0.2)" }, { transform: "scale(1)" }],
    bounce: [0, -26, 0, -10, 0].map(y => ({ transform: `translateY(${y}px)` })),
    flip: [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0)" }],
};

for (const button of document.querySelectorAll("[data-motion]")) {
    const block = document.createElement("span");
    button.prepend(block);
    button.addEventListener("click", () => {
        for (const animation of block.getAnimations()) animation.cancel();
        block.animate(motions[button.dataset.motion], {
            duration: 850,
            easing: button.dataset.motion === "bounce" ? "linear" : "ease-out",
        });
    });
}
