"use strict";

const $ = selector => document.querySelector(selector);
const frame = $("iframe");
const amounts = {
    renderBase: "Рендер",
    modelBase: "Модель",
    animationBase: "Анимация · база",
    animationPerSecond: "За секунду",
    animationDetailBasic: "Доплата · базовая",
    animationDetailMedium: "Доплата · средняя",
    animationDetailHigh: "Доплата · высокая",
};
let noticeTimer;
function notify(message, duration = 5000) {
    clearTimeout(noticeTimer);
    $("aside").textContent = message;
    $("aside").hidden = false;
    if (duration) noticeTimer = setTimeout(() => $("aside").hidden = true, duration);
}

function equal(a, b) {
    return a && Object.keys(a).length === Object.keys(b).length &&
        Object.keys(b).every(key => Object.hasOwn(a, key) && a[key] === b[key]);
}

async function start() {
    const page = frame.contentWindow;
    const doc = frame.contentDocument;
    const [calculator, orders, saved] = await Promise.all([
        page.portfolioCalculator, page.portfolioOrders, page.portfolioContent,
    ]);
    if (!calculator || !orders || !saved) throw new Error("Не удалось загрузить данные из content.json.");
    let draft = structuredClone(saved);
    const nodes = [...doc.querySelectorAll("[data-copy]")];
    const originals = new Map(nodes.map(node => [node.dataset.copy, node.textContent]));
    const changed = () => ["prices", "orders", "texts"].filter(key => !equal(saved[key], draft[key]));
    function refresh() {
        const count = changed().reduce((sum, group) => sum + Object.keys(draft[group])
            .filter(key => draft[group][key] !== saved[group][key]).length, 0);
        if (count && $("footer").hidden) $("aside").hidden = true;
        $("footer").hidden = !count;
        $("#changes").textContent = "Правок · " + count;
    }

    const style = doc.createElement("style");
    style.textContent = `
        .welcome *, .welcome *::before, .welcome *::after { animation-delay: -10s !important; }
        .editing .rate:enabled::after { display: none; }
        .editing [data-copy] { cursor: text; overflow-wrap: anywhere; pointer-events: auto; }
        .editing .order-status { cursor: pointer; }
        .editing :is([data-copy], .rate, .order-status):is(:hover, :focus) {
            outline: 1px dashed #4ade80;
            outline-offset: 3px;
            background-color: #4ade801c;
        }
        .editing [data-copy]:focus { outline-style: solid; }
    `;
    doc.head.append(style);
    function mode(edit) {
        doc.documentElement.classList.toggle("editing", edit);
        for (const node of nodes) node.contentEditable = edit ? "plaintext-only" : "inherit";
        $("#mode").setAttribute("aria-pressed", edit);
        $("#preview").setAttribute("aria-pressed", !edit);
        page.layoutGuide();
    }
    $("#mode").onclick = () => mode(true);
    $("#preview").onclick = () => mode(false);
    for (const node of nodes) {
        const key = node.dataset.copy;
        let before;
        node.onfocus = () => before = node.textContent;
        node.onkeydown = event => {
            if (!node.isContentEditable || event.isComposing || !["Enter", "Escape"].includes(event.key)) return;
            event.preventDefault();
            if (event.key === "Escape") node.textContent = before;
            node.blur();
        };
        node.onblur = () => {
            if (!node.isContentEditable) return;
            const value = node.textContent === before ? before : node.textContent.trim() || before;
            node.textContent = value;
            if (value === originals.get(key) && !Object.hasOwn(saved.texts, key)) delete draft.texts[key];
            else draft.texts[key] = value;
            refresh();
        };
    }

    const select = $("#orders");
    for (const [value, label] of orders.labels) select.add(new Option(label, value));
    select.value = orders.status;
    select.onchange = () => {
        draft.orders.status = select.value;
        orders.renderStatus(select.value);
        refresh();
    };
    const dialog = $("dialog");
    for (const [key, name] of Object.entries(amounts)) {
        const label = document.createElement("label");
        label.textContent = name;
        const input = document.createElement("input");
        Object.assign(input, {name: key, type: "number", min: 0, max: 100000, required: true});
        label.append(input);
        $("#fields").append(label);
    }
    function prices(key = "renderBase") {
        for (const name in amounts) $("form").elements[name].value = draft.prices[name];
        dialog.showModal();
        $("form").elements[key].select();
    }
    $("#rates").onclick = () => prices();
    $("#back").onclick = () => dialog.close();
    $("form").onsubmit = event => {
        event.preventDefault();
        for (const name in amounts) draft.prices[name] = $("form").elements[name].valueAsNumber;
        calculator.renderPrices(draft.prices);
        dialog.close();
        refresh();
    };
    doc.addEventListener("click", event => {
        if (!doc.documentElement.classList.contains("editing")) return;
        const target = event.target.closest("[data-copy], .rate, .order-status, a[target]");
        if (!target) return;
        event.preventDefault();
        event.stopPropagation();
        if (target.matches(".rate")) prices((event.target.closest("[data-price]") || target.querySelector("[data-price]")).dataset.price);
        else if (target.matches(".order-status")) {
            select.focus();
            if (navigator.userActivation.isActive) select.showPicker?.();
        } else if (target.isContentEditable) target.focus();
    }, true);

    $("#cancel").onclick = () => {
        draft = structuredClone(saved);
        for (const node of nodes) node.textContent = originals.get(node.dataset.copy);
        select.value = saved.orders.status;
        orders.renderStatus(select.value);
        calculator.renderPrices(saved.prices);
        refresh();
    };
    window.onbeforeunload = event => {
        if (changed().length || doc.activeElement?.isContentEditable) event.preventDefault();
    };

    $("#save").onclick = async () => {
        $("body").inert = true;
        try {
            const response = await fetch("./save", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({previous: saved, data: draft}),
            });
            if (response.status === 409) return notify("content.json изменён на диске. Сверьте правки перед обновлением страницы.", 9000);
            if (response.status === 422) return notify("Проверьте цены и заполните пустые строки.", 9000);
            if (!response.ok) return notify("Ошибка записи content.json (" + response.status + "). Правки остались в редакторе.", 9000);
            Object.assign(saved, structuredClone(draft));
            for (const node of nodes) originals.set(node.dataset.copy, node.textContent);
            notify("Изменения сохранены в content.json. Публикация через Git отдельно.");
        } catch {
            notify("Нет связи с редактором. Запустите editor.cmd и повторите сохранение.", 9000);
        } finally {
            $("body").inert = false;
            refresh();
        }
    };
    $("header").hidden = false;
    mode(true);
    notify("Нажмите на текст или цену. Изменения сохраняются в content.json.");
}

if (["127.0.0.1", "localhost", "[::1]"].includes(location.hostname) && window.top === window) {
    if (location.port === "4173") {
        notify("Запустите editor.cmd из корня проекта. Редактор откроется на порту 4174.", 0);
    } else {
        frame.addEventListener("load", () => start().catch(error => notify(error.message, 0)), {once: true});
        frame.src = "../index.html";
    }
} else {
    notify("Редактор доступен только на локальном сервере.", 0);
}
