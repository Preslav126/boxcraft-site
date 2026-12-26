// ==========================================
// НАСТРОЙКИ
// ==========================================
const CONFIG = {
  // true = ИСТИНСКИ ДЕМО РЕЖИМ (не изпраща никакви реални поръчки или данни)
  // false = реален режим (връща се веднага, когато имаш регистрирана фирма)
  DEMO_MODE: false,
  // Локална Netlify функция (без CORS, крие Discord webhook-а)
  ORDER_URL: "/.netlify/functions/order",
  REVOLUT_TAG: "@d_petkov85",
  GIFT_WAIT_MS: 48 * 60 * 60 * 1000,
  COOLDOWN_MS: 60 * 1000,
  REQUEST_TIMEOUT_MS: 10000,
  VIP_VB: [9000, 12500]
};

const PACKAGES = [
  {
    vb: 800, price: 6.21, type: "Стартов",
    desc: "За Uncommon скинове, кирки и емоти от магазина.",
    long: "Подходящ за първа поръчка или за по-малък предмет от Item Shop.",
    features: ["Доставка като Gift", "Без парола", "Завършване в Discord тикет"]
  },
  {
    vb: 2400, price: 16.21, type: "Популярен",
    desc: "За Epic и Legendary скинове или нови колаборации.",
    long: "Най-често избирания пакет за предмети от по-висок рейтинг.",
    features: ["Доставка като Gift", "Без парола", "Завършване в Discord тикет"]
  },
  {
    vb: 4500, price: 22.21, type: "Bundle",
    desc: "За комплект със скин, раница, кирка и glider.",
    long: "Удобен, когато искаш цял комплект наведнъж.",
    features: ["Доставка като Gift", "Без парола", "Завършване в Discord тикет"]
  },
  {
    vb: 9000, price: 34.21, type: "Mega",
    desc: "За няколко големи комплекта или целия сезон.",
    long: "Голям пакет за няколко предмета. Поръчката се маркира като VIP.",
    features: ["Доставка като Gift", "Без парола", "Завършване в Discord тикет"]
  },
  {
    vb: 12500, price: 51.21, type: "Максимален",
    desc: "За колекционери, които искат голяма част от Item Shop.",
    long: "Най-големият пакет. Поръчката се маркира като VIP.",
    features: ["Доставка като Gift", "Без парола", "Завършване в Discord тикет"]
  }
];

// ==========================================
// ПОМОЩНИ ФУНКЦИИ
// ==========================================
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const fmtVb = (n) => Number(n).toLocaleString("en-US");
const fmtPrice = (n) => `${Number(n).toFixed(2)} €`;
const findPkg = (vb) => PACKAGES.find((p) => p.vb === Number(vb)) || null;
const isVip = (vb) => CONFIG.VIP_VB.includes(Number(vb));

// Премахва знаци, които могат да счупят форматирането, и ограничава дължината
function clean(value, max) {
  return String(value || "").replace(/[`<>\x00-\x1f\x7f]/g, "").trim().slice(0, max);
}

function showError(message) {
  const el = $("formError");
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
}

function hideError() {
  const el = $("formError");
  if (!el) return;
  el.textContent = "";
  el.hidden = true;
}

// ==========================================
// ТЕМА (светла / тъмна) с плавен преход
// ==========================================
let themeTimer = null;

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function setTheme(theme, animate = false) {
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (animate && !reduce) {
    root.classList.add("theme-switching");
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => root.classList.remove("theme-switching"), 450);
  }

  root.setAttribute("data-theme", theme);
  try {
    localStorage.setItem("bc_theme", theme);
  } catch (e) {
    // localStorage може да е недостъпен
  }
  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    const dark = theme === "dark";
    btn.textContent = dark ? "Светла тема" : "Тъмна тема";
    btn.setAttribute("aria-pressed", String(dark));
  });
}

// ==========================================
// СТРАНИЦА НА ПАКЕТ (package.html?vb=...)
// ==========================================
function renderPackagePage() {
  const root = $("pkgRoot");
  if (!root) return;

  const pkg = findPkg(new URLSearchParams(window.location.search).get("vb"));
  if (!pkg) {
    root.hidden = true;
    $("pkgMissing").hidden = false;
    return;
  }

  document.title = `${fmtVb(pkg.vb)} V-Bucks — BOX CRAFT`;
  $("pkgType").textContent = pkg.type;
  $("pkgTitle").textContent = `${fmtVb(pkg.vb)} V-Bucks`;
  $("pkgDesc").textContent = pkg.desc;
  $("pkgLong").textContent = pkg.long;
  $("pkgPrice").textContent = fmtPrice(pkg.price);
  $("pkgVip").hidden = !isVip(pkg.vb);
  if ($("pkgOrderBtn")) $("pkgOrderBtn").dataset.orderVb = String(pkg.vb);

  const list = $("pkgFeatures");
  list.textContent = "";
  pkg.features.forEach((f) => {
    const li = document.createElement("li");
    li.textContent = f;
    list.appendChild(li);
  });
}

// ==========================================
// МОДАЛ ЗА ПОРЪЧКА
// ==========================================
let activePkg = null;
let timerId = null;
let lastFocus = null;

function openOrder(pkg) {
  const modal = $("orderModal");
  if (!modal) return;

  activePkg = pkg;
  lastFocus = document.activeElement;

  $("orderFormStep").hidden = false;
  $("orderSuccessStep").hidden = true;
  $("checkoutForm").reset();
  hideError();

  $("selectedSummary").textContent = `${fmtVb(pkg.vb)} V-Bucks — ${fmtPrice(pkg.price)}`;
  $("vipNote").hidden = !isVip(pkg.vb);

  modal.classList.add("active");
  modal.setAttribute("aria-hidden", "false");
  setTimeout(() => $("epicName").focus(), 100);
}

function closeOrder() {
  const modal = $("orderModal");
  if (!modal) return;

  modal.classList.remove("active");
  modal.setAttribute("aria-hidden", "true");
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
}

function startTimer(startTs) {
  const el = $("giftTimer");
  if (!el) return;

  const tick = () => {
    const remaining = startTs + CONFIG.GIFT_WAIT_MS - Date.now();
    if (remaining <= 0) {
      el.textContent = "Готово";
      clearInterval(timerId);
      timerId = null;
      return;
    }
    const total = Math.floor(remaining / 1000);
    el.textContent = `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
  };

  if (timerId) clearInterval(timerId);
  tick();
  timerId = setInterval(tick, 1000);
}

// Проверка на полетата в браузъра (сървърът проверява пак)
function validateOrder() {
  const epic = clean($("epicName").value, 16);
  const discord = clean($("discordTag").value, 32);
  const email = clean($("customerEmail").value, 120);
  const skin = clean($("desiredSkin").value, 80);

  if (!/^[A-Za-z0-9 _.\-]{3,16}$/.test(epic)) {
    return { error: "Epic никнеймът трябва да е 3–16 символа: букви, цифри, интервал, _ . или -." };
  }
  if (!/^[A-Za-z0-9_.]{2,32}$/.test(discord)) {
    return { error: "Discord username е невалиден. Използвай букви, цифри, _ или точка." };
  }
  if (!/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(email)) {
    return { error: "Имейлът е невалиден." };
  }
  if (!$("agreeTerms").checked) {
    return { error: "Трябва да приемеш правилата, за да продължиш." };
  }

  return { data: { epic, discord, email, skin } };
}

// Колко милисекунди трябва да се изчакат преди нова поръчка от този браузър
function cooldownLeftMs() {
  try {
    const last = Number(localStorage.getItem("bc_last_order") || 0);
    return Math.max(0, CONFIG.COOLDOWN_MS - (Date.now() - last));
  } catch (e) {
    return 0;
  }
}

function setBusy(isBusy) {
  const btn = $("submitOrderBtn");
  btn.disabled = isBusy;
  if (CONFIG.DEMO_MODE) {
    btn.textContent = isBusy ? "Симулиране..." : "Тествай поръчка (Демо)";
  } else {
    btn.textContent = isBusy ? "Изпращане..." : "Изпрати поръчката";
  }
}

async function submitOrder(e) {
  e.preventDefault();
  hideError();

  // Honeypot: скритото поле се попълва само от ботове
  if ($("hpField").value) return;

  if (!activePkg) {
    showError("Избери пакет и опитай отново.");
    return;
  }

  if (CONFIG.ORDER_URL.includes("твоето-име")) {
    showError("Поръчките още не са настроени. Пиши ни в Discord.");
    return;
  }

  const left = cooldownLeftMs();
  if (left > 0) {
    showError(`Изчакай ${Math.ceil(left / 1000)} секунди преди нова поръчка.`);
    return;
  }

  const check = validateOrder();
  if (check.error) {
    showError(check.error);
    return;
  }

  const { epic, discord, email, skin } = check.data;

  // ДЕМО РЕЖИМ: симулира локално в браузъра, БЕЗ да праща данни никъде
  if (CONFIG.DEMO_MODE) {
    const demoId = `#DEMO-${Math.floor(1000 + Math.random() * 9000)}`;
    $("generatedOrderId").textContent = demoId;
    $("noteOrderId").textContent = demoId;
    $("finalPriceDisplay").textContent = fmtPrice(activePkg.price);
    $("orderFormStep").hidden = true;
    $("orderSuccessStep").hidden = false;
    startTimer(Date.now());
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  setBusy(true);

  try {
    const res = await fetch(CONFIG.ORDER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vb: activePkg.vb,
        epic,
        discord,
        email,
        skin,
        agree: true,
        website: $("hpField").value
      }),
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer"
    });

    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result.orderId) {
      throw new Error(result.error || `HTTP ${res.status}`);
    }

    try {
      localStorage.setItem("bc_last_order", String(Date.now()));
    } catch (err) {
      // без запис: ограничението важи само за тази сесия
    }

    $("generatedOrderId").textContent = result.orderId;
    $("noteOrderId").textContent = result.orderId;
    $("finalPriceDisplay").textContent = fmtPrice(activePkg.price);
    if ($("revolutTagDisplay")) $("revolutTagDisplay").textContent = CONFIG.REVOLUT_TAG;

    $("orderFormStep").hidden = true;
    $("orderSuccessStep").hidden = false;
    startTimer(Date.now());
  } catch (err) {
    console.error(err);
    const safeMsg = err.message && err.message.length < 80 && !err.message.startsWith("HTTP");
    showError(safeMsg
      ? err.message
      : "Поръчката не беше изпратена. Опитай отново или ни пиши в Discord.");
  } finally {
    clearTimeout(timeout);
    setBusy(false);
  }
}

function initOrderModal() {
  const modal = $("orderModal");
  if (!modal) return;

  $("closeModalBtn").addEventListener("click", closeOrder);
  $("doneModalBtn").addEventListener("click", closeOrder);
  $("checkoutForm").addEventListener("submit", submitOrder);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeOrder();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("active")) closeOrder();
  });
}

// ==========================================
// КОПИРАНЕ
// ==========================================
async function copyText(btn) {
  const target = $(btn.dataset.copyTarget);
  if (!target) return;
  const original = btn.textContent;
  try {
    await navigator.clipboard.writeText(target.textContent.trim());
    btn.textContent = "Копирано";
  } catch (err) {
    btn.textContent = "Не успя";
  }
  setTimeout(() => (btn.textContent = original), 1500);
}

// ==========================================
// ЕДНО МЯСТО ЗА ВСИЧКИ БУТОНИ
// ==========================================
document.addEventListener("click", (e) => {
  const themeBtn = e.target.closest("[data-theme-toggle]");
  if (themeBtn) {
    setTheme(currentTheme() === "dark" ? "light" : "dark", true);
    return;
  }

  const copyBtn = e.target.closest("[data-copy-target]");
  if (copyBtn) {
    copyText(copyBtn);
    return;
  }

  const orderBtn = e.target.closest("[data-order-vb]");
  if (orderBtn) {
    const pkg = findPkg(orderBtn.dataset.orderVb);
    if (pkg) openOrder(pkg);
  }
});

// ==========================================
// СТАРТ
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
  setTheme(currentTheme());
  renderPackagePage();
  initOrderModal();
});