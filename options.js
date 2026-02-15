const input = document.getElementById("apiKey");
const saveBtn = document.getElementById("save");
const statusEl = document.getElementById("status");

// Загрузить текущий ключ
browser.storage.local.get("apiKey").then((result) => {
  if (result.apiKey) {
    input.value = result.apiKey;
  }
});

saveBtn.addEventListener("click", async () => {
  const key = input.value.trim();
  if (!key) {
    showStatus("Введите API-ключ", true);
    return;
  }

  saveBtn.disabled = true;
  saveBtn.textContent = "Проверяю...";

  // Проверяем ключ через getLangs
  try {
    const url = `https://dictionary.yandex.net/api/v1/dicservice.json/getLangs?key=${encodeURIComponent(key)}`;
    const resp = await fetch(url);

    if (!resp.ok) {
      const messages = {
        401: "Неверный API-ключ",
        402: "Ключ заблокирован",
        403: "Превышен лимит запросов",
      };
      showStatus(messages[resp.status] || `Ошибка ${resp.status}`, true);
      return;
    }

    await browser.storage.local.set({ apiKey: key });
    showStatus("Ключ сохранён и проверен");
  } catch {
    showStatus("Нет соединения с Yandex", true);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Сохранить";
  }
});

function showStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.className = "status " + (isError ? "error" : "success");
  statusEl.hidden = false;
  setTimeout(() => {
    statusEl.hidden = true;
  }, 4000);
}
