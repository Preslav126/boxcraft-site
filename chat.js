// ==========================================
// ЧАТБОТ С ГОТОВИ ОТГОВОРИ (без AI модел)
// ==========================================
(function () {
  const QA = [
    {
      q: "Как се плаща?",
      keys: ["плащ", "revolut", "револют", "евро", "платя", "превод", "€", "тикет", "ticket"],
      a: "След като направиш поръчката на сайта, получаваш код (#BC-xxxx). Влез в нашия Discord сървър, отвори тикет и напиши кода вътре — оттам ще се разберем за плащането и доставката."
    },
    {
      q: "Трябва ли ми парола?",
      keys: ["парол", "логин", "акаунт", "безопас", "риск", "login"],
      a: "Не. Никога не искаме парола. Нужен е само Epic Display Name, за да ти пратим покана за приятелство."
    },
    {
      q: "Защо се чака 48 часа?",
      keys: ["48", "часа", "чака", "чакам", "колко време", "бавно", "време"],
      a: "Това е правило на Fortnite. За да изпратим подарък, трябва да сме приятели поне 48 часа. При следващите поръчки доставката е бърза."
    },
    {
      q: "Какво е Gift?",
      keys: ["gift", "гифт", "подарък", "как работи", "доставка", "изпращ"],
      a: "Gift е системата на Fortnite, с която изпращаме V-Bucks или предмет директно в твоя профил, без да влизаме в акаунта ти."
    },
    {
      q: "Какво става, ако скинът излезе от магазина?",
      keys: ["излезе", "магазин", "изчез", "item shop", "shop", "махнат"],
      a: "Стойността в V-Bucks остава при нас и можеш да я използваш за друг скин, когато пожелаеш."
    },
    {
      q: "Как да поръчам?",
      keys: ["поръчам", "поръчк", "как да", "стъпк", "пакет", "цена", "колко струва", "купя"],
      a: "Избери пакет, натисни Купи, попълни никнейма, Discord и имейла. Ще получиш код на поръчката (#BC-xxxx) — влез в Discord сървъра ни, отвори тикет и напиши кода вътре."
    },
    {
      q: "Сбърках никнейма",
      keys: ["ник", "грешк", "сбърк", "display", "име"],
      a: "Пиши ни в Discord веднага, за да поправим данните, преди да изпратим поканата."
    }
  ];

  const FALLBACK =
    "Не разбрах въпроса. Избери някой от бутоните или опитай с други думи, например „плащане“, „парола“ или „48 часа“.";

  // ---------- Стилове ----------
  const style = document.createElement("style");
  style.textContent = `
    .bc-chat { position: fixed; right: 20px; bottom: 20px; z-index: 150; font-family: "Segoe UI", Roboto, Arial, sans-serif; }
    .bc-chat-toggle {
      background: var(--blue-primary, #b5480f); color: #fff; border: none;
      border-radius: 999px; padding: 12px 20px; font-weight: 600; font-size: 0.95rem;
      cursor: pointer; box-shadow: 0 6px 18px rgba(0,0,0,0.3); font-family: inherit;
    }
    .bc-chat-panel {
      position: absolute; right: 0; bottom: 56px; width: 340px; max-width: calc(100vw - 40px);
      height: 480px; max-height: calc(100vh - 110px);
      display: none; flex-direction: column;
      background: var(--bg-surface, #ffffff); border: 1px solid var(--border-color, #e4dccd);
      border-radius: 14px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.25);
    }
    .bc-chat-panel.open { display: flex; }
    .bc-chat-head {
      display: flex; justify-content: space-between; align-items: center;
      padding: 14px 16px; background: var(--bg-main, #f7f3ec);
      border-bottom: 1px solid var(--border-color, #e4dccd);
      color: var(--text-main, #2a2118); font-weight: 700;
    }
    .bc-chat-head small { display: block; font-weight: 400; color: var(--text-muted, #6b5e4f); font-size: 0.78rem; }
    .bc-chat-close { background: none; border: none; color: var(--text-muted, #6b5e4f); font-size: 1.5rem; cursor: pointer; line-height: 1; }
    .bc-chat-body { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .bc-msg { max-width: 85%; padding: 9px 12px; border-radius: 12px; font-size: 0.9rem; line-height: 1.45; color: var(--text-main, #2a2118); }
    .bc-msg.bot { align-self: flex-start; background: var(--bg-main, #f7f3ec); border: 1px solid var(--border-color, #e4dccd); border-bottom-left-radius: 4px; }
    .bc-msg.user { align-self: flex-end; background: var(--blue-primary, #b5480f); color: #fff; border-bottom-right-radius: 4px; }
    .bc-chat-options { display: flex; flex-direction: column; gap: 6px; padding: 10px 14px; max-height: 170px; overflow-y: auto; border-top: 1px solid var(--border-color, #e4dccd); }
    .bc-chat-options button {
      background: var(--bg-surface, #ffffff); border: 1px solid var(--border-color, #e4dccd); color: var(--text-main, #2a2118);
      text-align: left; padding: 8px 12px; border-radius: 8px; cursor: pointer; font-family: inherit; font-size: 0.85rem;
    }
    .bc-chat-options button:hover { border-color: var(--blue-primary, #b5480f); color: var(--blue-primary, #b5480f); }
    .bc-chat-form { display: flex; gap: 8px; padding: 10px 14px 14px; }
    .bc-chat-form input {
      flex: 1; background: var(--bg-main, #f7f3ec); border: 1px solid var(--border-color, #e4dccd);
      color: var(--text-main, #2a2118); border-radius: 8px; padding: 9px 12px; font-family: inherit; font-size: 0.88rem;
    }
    .bc-chat-form input:focus { outline: none; border-color: var(--blue-primary, #b5480f); }
    .bc-chat-form button {
      background: var(--blue-primary, #b5480f); color: #fff; border: none; border-radius: 8px;
      padding: 0 14px; font-weight: 600; cursor: pointer; font-family: inherit;
    }
    .bc-chat-toggle:focus-visible, .bc-chat-options button:focus-visible, .bc-chat-form button:focus-visible {
      outline: 2px solid var(--blue-primary, #b5480f); outline-offset: 2px;
    }
    @media (max-width: 480px) {
      .bc-chat { right: 12px; bottom: 12px; }
      .bc-chat-panel { width: calc(100vw - 24px); right: 0; }
    }
  `;
  document.head.appendChild(style);

  // ---------- HTML ----------
  const root = document.createElement("div");
  root.className = "bc-chat";
  root.innerHTML = `
    <div class="bc-chat-panel" id="bcChatPanel" role="dialog" aria-label="Помощ за поръчки">
      <div class="bc-chat-head">
        <div>BOX CRAFT помощник<small>Отговаряме на често задавани въпроси</small></div>
        <button type="button" class="bc-chat-close" aria-label="Затвори">&times;</button>
      </div>
      <div class="bc-chat-body" id="bcChatBody" aria-live="polite"></div>
      <div class="bc-chat-options" id="bcChatOptions"></div>
      <form class="bc-chat-form" id="bcChatForm" autocomplete="off">
        <input type="text" id="bcChatInput" placeholder="Напиши въпрос..." maxlength="200" aria-label="Твоят въпрос" />
        <button type="submit">Прати</button>
      </form>
    </div>
    <button type="button" class="bc-chat-toggle" id="bcChatToggle" aria-expanded="false" aria-controls="bcChatPanel">Помощ</button>
  `;
  document.body.appendChild(root);

  const panel = document.getElementById("bcChatPanel");
  const toggle = document.getElementById("bcChatToggle");
  const closeBtn = root.querySelector(".bc-chat-close");
  const body = document.getElementById("bcChatBody");
  const optionsBox = document.getElementById("bcChatOptions");
  const form = document.getElementById("bcChatForm");
  const input = document.getElementById("bcChatInput");

  let greeted = false;

  function addMsg(text, who) {
    const div = document.createElement("div");
    div.className = `bc-msg ${who}`;
    div.textContent = text;
    body.appendChild(div);
    body.scrollTop = body.scrollHeight;
  }

  function answer(item) {
    addMsg(item.q, "user");
    addMsg(item.a, "bot");
  }

  function findAnswer(text) {
    const t = text.toLowerCase();
    let best = null;
    let bestScore = 0;
    QA.forEach((item) => {
      const score = item.keys.reduce((n, k) => (t.includes(k) ? n + 1 : n), 0);
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    });
    return best;
  }

  function renderOptions() {
    optionsBox.innerHTML = "";
    QA.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = item.q;
      btn.addEventListener("click", () => answer(item));
      optionsBox.appendChild(btn);
    });
  }

  function greet() {
    if (greeted) return;
    greeted = true;
    addMsg("Здравей! Аз съм помощникът на BOX CRAFT. Избери въпрос от списъка или напиши своя.", "bot");
    renderOptions();
  }

  function setOpen(open) {
    panel.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      greet();
      input.focus();
    }
  }

  toggle.addEventListener("click", () => setOpen(!panel.classList.contains("open")));
  closeBtn.addEventListener("click", () => setOpen(false));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && panel.classList.contains("open")) setOpen(false);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    addMsg(text, "user");
    const match = findAnswer(text);
    addMsg(match ? match.a : FALLBACK, "bot");
    input.value = "";
  });
})();