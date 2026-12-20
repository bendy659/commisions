let availabilityTimer;

function updateAvailability() {
    clearTimeout(availabilityTimer);
    if (document.hidden) return;

    const moscowOffsetHours = 3;
    const now = Date.now();
    const moscowDate = new Date(now + moscowOffsetHours * 3600000);
    const schedule = [7, 19];
    // В Москве интервал не пересекает полночь, даже если у посетителя это 13:00–01:00.
    const hour = moscowDate.getUTCHours();
    const outsideHours = hour < schedule[0] || hour >= schedule[1];
    const localTime = new Intl.DateTimeFormat("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    });
    const hours = schedule.map(hour => {
        const time = new Date(moscowDate);
        time.setUTCHours(hour - moscowOffsetHours, 0, 0, 0);
        return localTime.format(time);
    });

    for (const badge of document.querySelectorAll(".availability")) {
        badge.querySelector("strong").textContent = hours.join("–");
        badge.classList.toggle("outside-hours", outsideHours);
        badge.hidden = false;
    }
    availabilityTimer = setTimeout(updateAvailability, 60000 - now % 60000);
}

updateAvailability();
document.addEventListener("visibilitychange", updateAvailability);

async function showOrderStatus() {
    const labels = new Map([
        ["open", "Принимаю заказы"],
        ["queue", "Есть очередь"],
        ["closed", "Временно не принимаю заказы"],
    ]);
    function renderStatus(status) {
        for (const badge of document.querySelectorAll(".order-status")) {
            badge.dataset.status = status;
            badge.textContent = labels.get(status);
            badge.hidden = false;
        }
    }
    if (!document.querySelector(".order-status")) return;
    try {
        const { status } = (await window.portfolioContent).orders;
        if (!labels.has(status)) return;
        renderStatus(status);
        return { status, labels, renderStatus };
    } catch (error) {
        console.warn("Не удалось загрузить статус заказов", error);
    }
}

window.portfolioOrders = showOrderStatus();
