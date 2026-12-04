const list = document.querySelector("#parcel-list");
const status = document.querySelector("#status");
const summary = document.querySelector("#summary");
const scenario = document.querySelector("#scenario");
const loadButton = document.querySelector("#load-button");
const cancelButton = document.querySelector("#cancel-button");

let activeController = null;
let serial = 0;
cancelButton.disabled = true;

function setStatus(message, kind = "info") {
  status.textContent = message;
  status.dataset.kind = kind;
}

function renderParcels(items) {
  list.innerHTML = "";
  summary.textContent = `Найдено доставок: ${items.length}`;

  if (items.length === 0) {
    const emptyMessage = document.createElement("li");
    emptyMessage.className = "empty-state";
    emptyMessage.textContent = "Список доставок пуст.";
    list.appendChild(emptyMessage);
    return;
  }

  items.forEach((item) => {
    const li = document.createElement("li");
    li.className = "parcel-card";

    const title = document.createElement("strong");
    title.textContent = item.title || item.name || `Посылка #${item.id ?? "без номера"}`;

    const details = document.createElement("span");
    const statusText = item.status ? `Статус: ${item.status}` : "";
    const cityText = item.city || item.destination ? ` • Куда: ${item.city || item.destination}` : "";
    details.textContent = `${statusText}${cityText}`;

    li.appendChild(title);
    if (details.textContent) {
      li.appendChild(document.createElement("br"));
      li.appendChild(details);
    }

    list.appendChild(li);
  });
}

async function loadParcels() {
  if (activeController) {
    activeController.abort("SUPERSEDED");
  }

  const currentSerial = ++serial;

  const controller = new AbortController();
  activeController = controller;

  const timeoutId = setTimeout(() => {
    controller.abort("TIMEOUT");
  }, 2500);
  cancelButton.disabled = false;
  setStatus("Загрузка данных...", "loading");

  try {
    const mode = scenario ? scenario.value : "ok";
    const response = await fetch(`/api/parcels?mode=${encodeURIComponent(mode)}`, {
      signal: controller.signal,
    });

    if (currentSerial !== serial) return;


    if (!response.ok) {
      if (response.status === 503) {
        throw new Error("HTTP_503");
      }
      throw new Error(`HTTP_${response.status}`);
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error("INVALID_JSON");
    }

    if (currentSerial !== serial) return;

    const items = Array.isArray(data) ? data : data?.items;
    if (!Array.isArray(items)) {
      throw new Error("INVALID_FORMAT");
    }

    renderParcels(items);
    setStatus(`Успешно загружено элементов: ${items.length}`, "success");

  } catch (err) {
    if (controller.signal.reason === "SUPERSEDED" || currentSerial !== serial) {
      return;
    }

    if (err.name === "AbortError" || controller.signal.aborted) {
      if (controller.signal.reason === "TIMEOUT") {
        setStatus("Ошибка: превышено время ожидания (тайм-аут 2500 мс).", "error");
      } else {
        setStatus("Запрос отменён пользователем.", "warning");
      }
    } else if (err.message === "HTTP_503") {
      setStatus("Сервис временно недоступен (HTTP 503). Попробуйте позже.", "error");
    } else if (err.message === "INVALID_JSON" || err.message === "INVALID_FORMAT") {
      setStatus("Ошибка обработки данных: сервер вернул некорректный JSON.", "error");
    } else if (err.message.startsWith("HTTP_")) {
      setStatus(`Ошибка сервера: ${err.message.replace("_", " ")}.`, "error");
    } else {
      setStatus("Сетевая ошибка: проверьте подключение к серверу.", "error");
    }
  } finally {
    clearTimeout(timeoutId);
    if (activeController === controller) {
      activeController = null;
      cancelButton.disabled = true;
    }
  }
}

loadButton.addEventListener("click", loadParcels);

cancelButton.addEventListener("click", () => {
  if (activeController) {
    activeController.abort("MANUAL");
  }
});