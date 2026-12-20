window.portfolioContent = (async () => {
    const response = await fetch("content.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(response.statusText);
    const content = await response.json();
    for (const node of document.querySelectorAll("[data-copy]")) {
        const value = content.texts[node.dataset.copy];
        if (typeof value === "string" && value.trim()) node.textContent = value;
    }
    return content;
})().catch(error => {
    console.warn("Не удалось загрузить content.json", error);
});
