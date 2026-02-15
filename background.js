const API_BASE =
  "https://dictionary.yandex.net/api/v1/dicservice.json/lookup";

const ERROR_MESSAGES = {
  401: "Неверный API-ключ. Проверьте ключ в настройках расширения.",
  402: "API-ключ заблокирован.",
  403: "Превышен дневной лимит запросов.",
  413: "Слишком длинный текст.",
  501: "Языковая пара не поддерживается.",
};

// Слушаем запросы от content-script
browser.runtime.onMessage.addListener((message, _sender) => {
  if (message.action === "lookup") {
    return handleLookup(message.word);
  }
});

async function handleLookup(word) {
  try {
    const { apiKey } = await browser.storage.local.get("apiKey");

    if (!apiKey) {
      return { error: "API-ключ не задан. Откройте настройки расширения и введите ключ." };
    }

    const params = new URLSearchParams({
      key: apiKey,
      lang: "en-ru",
      ui: "ru",
      flags: "4", // MORPHO — поиск по словоформам
      text: word,
    });

    const response = await fetch(`${API_BASE}?${params}`);

    if (!response.ok) {
      const errorMsg =
        ERROR_MESSAGES[response.status] ||
        `Ошибка сервера (${response.status})`;
      return { error: errorMsg };
    }

    const data = await response.json();
    return { data };
  } catch (err) {
    return { error: "Нет соединения с сервером Yandex Dictionary." };
  }
}
