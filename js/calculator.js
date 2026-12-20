async function setupCalculator() {
    const form = document.querySelector("#cost");
    const status = document.querySelector(".price-status");
    const items = [...form.querySelectorAll(".calc-item")].map(item => ({
        toggle: item.querySelector("input[type=checkbox]"),
        options: item.querySelector("fieldset"),
        count: item.querySelector("input[type=number]"),
        subtotal: item.querySelector(".subtotal"),
    }));
    const { detail, duration } = form.elements;
    const fields = [...document.querySelectorAll("[data-price]")];
    const keys = [...fields.map(field => field.dataset.price), ...Array.from(detail.options, option => option.value)];
    let prices;
    try {
        prices = (await window.portfolioContent).prices;
        if (!keys.every(key => Number.isFinite(prices[key]) && prices[key] >= 0)) throw new Error("Проверьте значения прайса");
    } catch (error) {
        console.warn("Не удалось загрузить прайс", error);
        return;
    }

    const money = value => value.toLocaleString("ru-RU") + " ₽";
    const levels = Array.from(detail.options, option => ({ option, label: option.textContent }));
    function renderPrices(values) {
        prices = { ...values };
        for (const field of fields) field.textContent = prices[field.dataset.price].toLocaleString("ru-RU");
        for (const { option, label } of levels) option.textContent = label + " · +" + money(prices[option.value]);
        calculate();
    }

    const formula = form.querySelector(".formula");
    const note = form.querySelector(".calc-note");
    const initialNote = note.textContent;
    const result = form.querySelector("output");

    const rates = document.querySelectorAll("[data-service]");
    const jump = document.querySelector(".to-estimate");
    function calculate() {
        let total = 0;
        let message = "";
        for (const { toggle, options, count, subtotal } of items) {
            options.disabled = options.hidden = !toggle.checked;
            subtotal.textContent = "";
            if (!toggle.checked) continue;
            const animation = toggle.name === "animation";
            if (animation) formula.textContent = "";
            if (!count.validity.valid || (animation && !duration.validity.valid)) {
                message = !count.validity.valid ? "Введите целое количество от 1 до 20." : "Укажите длительность от 1 до 300 целых секунд.";
                continue;
            }
            const n = count.valueAsNumber;
            let unit = prices[toggle.name + "Base"];
            if (animation) {
                const extra = prices[detail.value];
                const seconds = duration.valueAsNumber;
                formula.textContent = `(${money(unit)} + ${seconds} × ${money(prices.animationPerSecond)} + ${money(extra)}) × ${n}`;
                unit += seconds * prices.animationPerSecond + extra;
            }
            subtotal.textContent = money(unit * n);
            total += unit * n;
        }
        if (!items.some(item => item.toggle.checked)) message = "Выберите хотя бы одну услугу.";
        result.value = message ? "—" : money(total);
        note.textContent = message || initialNote;
        for (const rate of rates) {
            rate.setAttribute("aria-pressed", form.elements[rate.dataset.service].checked);
        }
        jump.querySelector("span").textContent = message ? "" : "≈ " + money(total);
        for (const step of form.querySelectorAll("[data-step]")) {
            const input = step.parentElement.querySelector("input");
            step.disabled = step.dataset.step === "1" ? input.valueAsNumber >= Number(input.max) : input.valueAsNumber <= Number(input.min);
        }
    }

    form.addEventListener("input", calculate);
    form.addEventListener("submit", event => event.preventDefault());
    form.addEventListener("click", event => {
        const button = event.target.closest("[data-step]");
        if (!button) return;
        button.parentElement.querySelector("input").stepUp(Number(button.dataset.step));
        calculate();
    });
    for (const rate of rates) {
        rate.disabled = false;
        rate.addEventListener("click", () => form.elements[rate.dataset.service].click());
    }
    document.querySelector(".service-hint").hidden = false;
    jump.hidden = false;
    renderPrices(prices);
    form.hidden = false;
    status.hidden = true;
    return { prices, renderPrices };
}

window.portfolioCalculator = setupCalculator();
