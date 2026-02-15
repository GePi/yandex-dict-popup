(function () {
  "use strict";

  const POPUP_ID = "yd-popup-host";
  const ENGLISH_WORD_RE = /^[a-zA-Z'-]+$/;

  // ── Перехват двойного клика ──────────────────────────────────────────

  document.addEventListener("dblclick", async (e) => {
    const text = window.getSelection().toString().trim();
    if (!text || !ENGLISH_WORD_RE.test(text)) return;

    removePopup();
    showPopup(e.clientX, e.clientY, null); // состояние загрузки

    try {
      const result = await browser.runtime.sendMessage({
        action: "lookup",
        word: text,
      });

      removePopup();

      if (result.error) {
        showPopup(e.clientX, e.clientY, { error: result.error });
      } else {
        showPopup(e.clientX, e.clientY, {
          word: text,
          data: result.data,
        });
      }
    } catch {
      removePopup();
      showPopup(e.clientX, e.clientY, {
        error: "Не удалось связаться с расширением.",
      });
    }
  });

  // ── Закрытие попапа ──────────────────────────────────────────────────

  document.addEventListener("click", (e) => {
    const host = document.getElementById(POPUP_ID);
    if (host && !host.contains(e.target)) {
      removePopup();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") removePopup();
  });

  // ── Управление попапом ───────────────────────────────────────────────

  function removePopup() {
    const existing = document.getElementById(POPUP_ID);
    if (existing) existing.remove();
  }

  function showPopup(x, y, content) {
    const host = document.createElement("div");
    host.id = POPUP_ID;
    host.style.cssText =
      "position:absolute;z-index:2147483647;margin:0;padding:0;border:none;background:none;";

    const shadow = host.attachShadow({ mode: "closed" });

    // Стили попапа
    const style = document.createElement("style");
    style.textContent = getPopupCSS();
    shadow.appendChild(style);

    // Контейнер попапа
    const popup = document.createElement("div");
    popup.className = "yd-popup";
    shadow.appendChild(popup);

    if (content === null) {
      // Загрузка
      popup.innerHTML = '<div class="yd-loading"><div class="yd-spinner"></div>Загрузка...</div>';
    } else if (content.error) {
      // Ошибка
      popup.innerHTML = `
        <div class="yd-header">
          <span class="yd-error-title">Ошибка</span>
          <button class="yd-close">&times;</button>
        </div>
        <div class="yd-error">${escapeHtml(content.error)}</div>
        ${attribution()}`;
    } else {
      // Словарная статья
      popup.innerHTML = renderArticle(content.word, content.data);
    }

    // Кнопка закрытия
    const closeBtn = shadow.querySelector(".yd-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        removePopup();
      });
    }

    document.body.appendChild(host);

    // Позиционирование с учётом краёв экрана
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    let left = x + scrollX + 8;
    let top = y + scrollY + 12;

    const rect = popup.getBoundingClientRect();
    const viewW = document.documentElement.clientWidth;
    const viewH = document.documentElement.clientHeight;

    if (x + rect.width + 16 > viewW) {
      left = x + scrollX - rect.width - 8;
    }
    if (y + rect.height + 20 > viewH) {
      top = y + scrollY - rect.height - 12;
    }

    host.style.left = Math.max(scrollX, left) + "px";
    host.style.top = Math.max(scrollY, top) + "px";
  }

  // ── Рендеринг словарной статьи ───────────────────────────────────────

  function renderArticle(word, data) {
    const defs = data.def || [];

    if (defs.length === 0) {
      return `
        <div class="yd-header">
          <span class="yd-word">${escapeHtml(word)}</span>
          <button class="yd-close">&times;</button>
        </div>
        <div class="yd-empty">Перевод не найден</div>
        ${attribution()}`;
    }

    let html = "";

    // Заголовок: слово + транскрипция
    const ts = defs[0].ts;
    html += `
      <div class="yd-header">
        <span class="yd-word">${escapeHtml(word)}</span>
        ${ts ? `<span class="yd-ts">[${escapeHtml(ts)}]</span>` : ""}
        <button class="yd-close">&times;</button>
      </div>`;

    // Группы по частям речи
    for (const def of defs) {
      html += '<div class="yd-def">';

      if (def.pos) {
        html += `<div class="yd-pos">${escapeHtml(def.pos)}</div>`;
      }

      if (def.tr && def.tr.length > 0) {
        html += '<ol class="yd-translations">';
        for (const tr of def.tr) {
          html += "<li>";

          // Основной перевод + синонимы
          const parts = [escapeHtml(tr.text)];
          if (tr.syn) {
            for (const s of tr.syn) {
              parts.push(escapeHtml(s.text));
            }
          }
          html += `<span class="yd-tr-text">${parts.join(", ")}</span>`;

          // Значения (mean)
          if (tr.mean && tr.mean.length > 0) {
            const means = tr.mean.map((m) => escapeHtml(m.text)).join(", ");
            html += `<div class="yd-mean">\u2248 ${means}</div>`;
          }

          // Примеры (ex)
          if (tr.ex && tr.ex.length > 0) {
            for (const ex of tr.ex) {
              let exHtml = `<span class="yd-ex-text">${escapeHtml(ex.text)}</span>`;
              if (ex.tr && ex.tr.length > 0) {
                const exTr = ex.tr.map((t) => escapeHtml(t.text)).join(", ");
                exHtml += ` — <span class="yd-ex-tr">${exTr}</span>`;
              }
              html += `<div class="yd-ex">${exHtml}</div>`;
            }
          }

          html += "</li>";
        }
        html += "</ol>";
      }

      html += "</div>";
    }

    html += attribution();
    return html;
  }

  function attribution() {
    return `<div class="yd-attribution">
      <a href="https://tech.yandex.ru/dictionary/" target="_blank" rel="noopener">
        Powered by Yandex.Dictionary
      </a>
    </div>`;
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  // ── CSS попапа ────────────────────────────────────────────────────────

  function getPopupCSS() {
    return `
      .yd-popup {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 14px;
        line-height: 1.45;
        color: #1a1a1a;
        background: #fff;
        border: 1px solid #d0d0d0;
        border-radius: 10px;
        box-shadow: 0 6px 24px rgba(0,0,0,.15);
        max-width: 380px;
        min-width: 200px;
        max-height: 420px;
        overflow-y: auto;
        padding: 14px 16px;
        box-sizing: border-box;
      }

      .yd-popup::-webkit-scrollbar { width: 5px; }
      .yd-popup::-webkit-scrollbar-thumb { background: #c0c0c0; border-radius: 3px; }

      /* Заголовок */
      .yd-header {
        display: flex;
        align-items: baseline;
        gap: 8px;
        margin-bottom: 10px;
      }
      .yd-word {
        font-size: 20px;
        font-weight: 700;
        color: #111;
      }
      .yd-ts {
        font-size: 15px;
        color: #777;
        font-weight: 400;
      }
      .yd-close {
        margin-left: auto;
        background: none;
        border: none;
        font-size: 22px;
        line-height: 1;
        color: #999;
        cursor: pointer;
        padding: 0 2px;
        flex-shrink: 0;
      }
      .yd-close:hover { color: #333; }

      /* Часть речи */
      .yd-def { margin-bottom: 8px; }
      .yd-def:last-of-type { margin-bottom: 4px; }
      .yd-pos {
        font-style: italic;
        font-size: 13px;
        color: #4a7c59;
        font-weight: 600;
        margin-bottom: 3px;
        padding-top: 6px;
        border-top: 1px solid #eee;
      }
      .yd-def:first-of-type .yd-pos { border-top: none; padding-top: 0; }

      /* Переводы */
      .yd-translations {
        margin: 0;
        padding-left: 22px;
      }
      .yd-translations li {
        margin-bottom: 5px;
      }
      .yd-tr-text {
        color: #1a1a1a;
      }

      /* Значения */
      .yd-mean {
        color: #888;
        font-size: 12px;
        margin-top: 1px;
      }

      /* Примеры */
      .yd-ex {
        font-size: 12px;
        color: #666;
        font-style: italic;
        margin-top: 2px;
      }
      .yd-ex-tr {
        font-style: normal;
        color: #888;
      }

      /* Загрузка */
      .yd-loading {
        display: flex;
        align-items: center;
        gap: 10px;
        color: #666;
        padding: 8px 0;
      }
      .yd-spinner {
        width: 18px;
        height: 18px;
        border: 2px solid #ddd;
        border-top-color: #4a7c59;
        border-radius: 50%;
        animation: yd-spin .6s linear infinite;
      }
      @keyframes yd-spin { to { transform: rotate(360deg); } }

      /* Ошибка */
      .yd-error-title {
        font-size: 16px;
        font-weight: 700;
        color: #c44;
      }
      .yd-error {
        color: #c44;
        font-size: 13px;
        margin-bottom: 8px;
      }

      /* Пустой результат */
      .yd-empty {
        color: #888;
        font-style: italic;
        margin-bottom: 8px;
      }

      /* Атрибуция */
      .yd-attribution {
        margin-top: 10px;
        padding-top: 6px;
        border-top: 1px solid #eee;
        font-size: 11px;
      }
      .yd-attribution a {
        color: #888;
        text-decoration: none;
      }
      .yd-attribution a:hover {
        color: #555;
        text-decoration: underline;
      }
    `;
  }
})();
