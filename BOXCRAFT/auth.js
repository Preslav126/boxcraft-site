/* =====================================================================
   BOX CRAFT — Supabase Auth & V-Bucks Wallet (Zero Dependencies)
   Uses Supabase REST & GoTrue API directly (strict CSP 'self' friendly).
   Public publishable key only — protected by Postgres RLS & atomic RPC.
   ===================================================================== */
(function () {
  "use strict";

  const SUPABASE_URL = "https://yquysgcgjmgshhifftxl.supabase.co";
  const SUPABASE_KEY = "sb_publishable_V2Hd518y_1alO0pcAmaDnw__DLjWN1L";
  const SESSION_KEY = "bc_sb_session";

  const fmt = (n) => Number(n || 0).toLocaleString("en-US");

  let session = null;
  let profile = null;
  let orders = [];
  let modalMode = "login"; // "login" | "register"

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.access_token) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function saveSession(s) {
    session = s;
    try {
      if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore storage errors
    }
  }

  async function sbFetch(path, opts = {}) {
    const headers = {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
      ...(opts.headers || {})
    };
    if (session && session.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
    const res = await fetch(`${SUPABASE_URL}${path}`, {
      ...opts,
      headers
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!res.ok) {
      const msg = (json && (json.msg || json.message || json.error_description || json.error)) || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  async function refreshSessionIfNeeded() {
    if (!session || !session.refresh_token) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (session.expires_at && session.expires_at - 60 > nowSec) return true;
    try {
      const data = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      }).then((r) => r.ok ? r.json() : null);
      if (data && data.access_token) {
        data.expires_at = Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600);
        saveSession(data);
        return true;
      }
    } catch {
      // ignore
    }
    saveSession(null);
    return false;
  }

  async function loadProfileAndOrders() {
    if (!session || !session.user || !session.user.id) {
      profile = null;
      orders = [];
      updateNavUI();
      return;
    }
    const ok = await refreshSessionIfNeeded();
    if (!ok) {
      profile = null;
      orders = [];
      updateNavUI();
      return;
    }
    try {
      const rows = await sbFetch(`/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}&select=*`);
      profile = Array.isArray(rows) && rows[0] ? rows[0] : {
        id: session.user.id,
        email: session.user.email || "",
        epic_name: "",
        discord_username: "",
        vb_bought: 0,
        vb_spent: 0
      };
      const ord = await sbFetch(`/rest/v1/gift_orders?user_id=eq.${encodeURIComponent(session.user.id)}&order=created_at.desc&limit=8`);
      orders = Array.isArray(ord) ? ord : [];
    } catch (err) {
      if (err.status === 401) {
        saveSession(null);
        profile = null;
        orders = [];
      } else {
        // Still show logged-in user even if profile fetch hits a transient error
        profile = {
          id: session.user.id,
          email: session.user.email || "",
          epic_name: "",
          discord_username: "",
          vb_bought: 0,
          vb_spent: 0
        };
      }
    }
    updateNavUI();
    renderProfileBody();
    updateShopModalButton();
  }

  function remainingVb() {
    if (!profile) return 0;
    return Math.max(0, Number(profile.vb_bought || 0) - Number(profile.vb_spent || 0));
  }

  function updateNavUI() {
    const actions = document.querySelector(".nav-pill .actions");
    if (!actions) return;

    let wrap = document.getElementById("bcAuthNav");
    if (!wrap) {
      wrap = document.createElement("span");
      wrap.id = "bcAuthNav";
      wrap.className = "bc-auth-nav";
      actions.prepend(wrap);
    }

    if (profile) {
      wrap.innerHTML = `<button type="button" class="btn btn-balance btn-small" id="bcProfileBtn" aria-label="Отвори профил">
        <span class="vb-dot" aria-hidden="true"></span>
        <strong>${fmt(remainingVb())} VB</strong>
      </button>`;
      document.getElementById("bcProfileBtn").addEventListener("click", openProfileModal);
    } else {
      wrap.innerHTML = `<button type="button" class="btn btn-ghost btn-small" id="bcLoginBtn">Вход</button>`;
      document.getElementById("bcLoginBtn").addEventListener("click", () => openAuthModal("login"));
    }
  }

  function buildModals() {
    if (document.getElementById("bcAuthModal")) return;

    const authEl = document.createElement("div");
    authEl.className = "modal-backdrop";
    authEl.id = "bcAuthModal";
    authEl.setAttribute("aria-hidden", "true");
    authEl.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="bcAuthTitle">
        <button class="modal-close" type="button" data-close-bc="bcAuthModal" aria-label="Затвори">&times;</button>
        <p class="eyebrow">BOX CRAFT Профил</p>
        <h3 id="bcAuthTitle">Вход в акаунта</h3>

        <div class="bc-auth-tabs" role="tablist">
          <button type="button" class="filter-pill active" data-auth-tab="login">Вход</button>
          <button type="button" class="filter-pill" data-auth-tab="register">Регистрация</button>
        </div>

        <form id="bcAuthForm" novalidate>
          <div class="form-group">
            <label for="bcAuthEmail">Имейл</label>
            <input type="email" id="bcAuthEmail" placeholder="name@example.com" autocomplete="email" required />
          </div>
          <div class="form-group">
            <label for="bcAuthPass">Парола</label>
            <input type="password" id="bcAuthPass" placeholder="Поне 6 символа" autocomplete="current-password" required />
          </div>
          <p id="bcAuthErr" class="form-error" role="alert" hidden></p>
          <p id="bcAuthOk" class="bc-ok" hidden></p>
          <button type="submit" class="btn btn-accent full" id="bcAuthSubmit">Влез</button>
        </form>
      </div>
    `;
    document.body.appendChild(authEl);

    const profEl = document.createElement("div");
    profEl.className = "modal-backdrop";
    profEl.id = "bcProfileModal";
    profEl.setAttribute("aria-hidden", "true");
    profEl.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="bcProfTitle">
        <button class="modal-close" type="button" data-close-bc="bcProfileModal" aria-label="Затвори">&times;</button>
        <p class="eyebrow">Твоят профил</p>
        <h3 id="bcProfTitle">V-Bucks баланс</h3>
        <div id="bcProfBody"></div>
      </div>
    `;
    document.body.appendChild(profEl);

    // Close handlers
    document.querySelectorAll("[data-close-bc]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-bc")));
    });
    [authEl, profEl].forEach((m) => {
      m.addEventListener("click", (e) => {
        if (e.target === m) closeModal(m.id);
      });
    });

    // Tab switching
    authEl.querySelectorAll("[data-auth-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        modalMode = tab.getAttribute("data-auth-tab");
        authEl.querySelectorAll("[data-auth-tab]").forEach((b) => b.classList.toggle("active", b === tab));
        document.getElementById("bcAuthTitle").textContent = modalMode === "login" ? "Вход в акаунта" : "Създай акаунт";
        document.getElementById("bcAuthSubmit").textContent = modalMode === "login" ? "Влез" : "Регистрация";
        document.getElementById("bcAuthErr").hidden = true;
        document.getElementById("bcAuthOk").hidden = true;
      });
    });

    // Submit login/signup
    document.getElementById("bcAuthForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("bcAuthEmail").value.trim();
      const password = document.getElementById("bcAuthPass").value;
      const errEl = document.getElementById("bcAuthErr");
      const okEl = document.getElementById("bcAuthOk");
      const btn = document.getElementById("bcAuthSubmit");
      errEl.hidden = true;
      okEl.hidden = true;

      if (!email || password.length < 6) {
        errEl.textContent = "Въведи валиден имейл и парола (поне 6 символа).";
        errEl.hidden = false;
        return;
      }

      btn.disabled = true;
      try {
        if (modalMode === "login") {
          const data = await sbFetch("/auth/v1/token?grant_type=password", {
            method: "POST",
            body: JSON.stringify({ email, password })
          });
          data.expires_at = Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600);
          saveSession(data);
          await loadProfileAndOrders();
          closeModal("bcAuthModal");
        } else {
          const data = await sbFetch("/auth/v1/signup", {
            method: "POST",
            body: JSON.stringify({ email, password })
          });
          if (data && data.access_token) {
            data.expires_at = Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600);
            saveSession(data);
            await loadProfileAndOrders();
            closeModal("bcAuthModal");
          } else {
            okEl.textContent = "Акаунтът е създаден! Провери имейла си за потвърждение, после влез.";
            okEl.hidden = false;
          }
        }
      } catch (err) {
        errEl.textContent = err.message === "Invalid login credentials"
          ? "Грешен имейл или парола."
          : err.message;
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
  }

  function openAuthModal(mode) {
    modalMode = mode || "login";
    const m = document.getElementById("bcAuthModal");
    if (!m) return;
    m.classList.add("active");
    m.setAttribute("aria-hidden", "false");
  }

  function openProfileModal() {
    renderProfileBody();
    const m = document.getElementById("bcProfileModal");
    if (!m) return;
    m.classList.add("active");
    m.setAttribute("aria-hidden", "false");
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove("active");
    m.setAttribute("aria-hidden", "true");
  }

  function renderProfileBody() {
    const body = document.getElementById("bcProfBody");
    if (!body || !profile) return;

    const bought = Number(profile.vb_bought || 0);
    const spent = Number(profile.vb_spent || 0);
    const rem = Math.max(0, bought - spent);

    const ordersHtml = orders.length === 0
      ? '<p class="small muted">Още нямаш Gift заявки.</p>'
      : orders.map((o) => `
          <div class="bc-order-row">
            <div>
              <strong>${escapeHtml(o.item_name)}</strong>
              <span class="small muted"> · ${escapeHtml(o.epic_name)}</span>
            </div>
            <span class="bc-order-vb">-${fmt(o.item_price)} VB</span>
          </div>
        `).join("");

    body.innerHTML = `
      <p class="small muted" style="margin-bottom: 12px;">Влязъл като: <strong>${escapeHtml(profile.email)}</strong></p>
      <div class="bc-wallet-grid">
        <div class="bc-wallet-stat"><span>Закупени</span><strong>${fmt(bought)}</strong></div>
        <div class="bc-wallet-stat"><span>Похарчени</span><strong>${fmt(spent)}</strong></div>
        <div class="bc-wallet-stat is-rem"><span>Остават</span><strong>${fmt(rem)} VB</strong></div>
      </div>

      <form id="bcProfForm" style="margin-top: 14px;">
        <div class="form-group">
          <label for="bcProfEpic">Epic Display Name</label>
          <input type="text" id="bcProfEpic" value="${escapeAttr(profile.epic_name || "")}" placeholder="Напр. NinjaBG_2026" maxlength="32" />
        </div>
        <div class="form-group">
          <label for="bcProfDiscord">Discord username</label>
          <input type="text" id="bcProfDiscord" value="${escapeAttr(profile.discord_username || "")}" placeholder="Напр. player123" maxlength="32" />
        </div>
        <p id="bcProfMsg" class="bc-ok" hidden></p>
        <button type="submit" class="btn btn-accent full" style="margin-bottom: 14px;">Запази данните</button>
      </form>

      <div class="pay-box" style="margin-bottom: 14px; padding: 12px 14px;">
        <p class="small muted" style="font-weight: 700; margin-bottom: 8px; text-transform: uppercase;">Последни Gift заявки</p>
        ${ordersHtml}
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
        <a href="shop.html" class="btn btn-outline-cyan">Item Shop</a>
        <button type="button" class="btn btn-ghost" id="bcLogoutBtn">Изход</button>
      </div>
    `;

    document.getElementById("bcProfForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const epic_name = document.getElementById("bcProfEpic").value.trim().slice(0, 32);
      const discord_username = document.getElementById("bcProfDiscord").value.trim().slice(0, 32);
      const msg = document.getElementById("bcProfMsg");
      try {
        await sbFetch(`/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}`, {
          method: "PATCH",
          body: JSON.stringify({ epic_name, discord_username, updated_at: new Date().toISOString() })
        });
        profile.epic_name = epic_name;
        profile.discord_username = discord_username;
        msg.textContent = "Данните са запазени.";
        msg.hidden = false;
      } catch (err) {
        msg.textContent = err.message;
        msg.hidden = false;
      }
    });

    document.getElementById("bcLogoutBtn").addEventListener("click", async () => {
      try {
        await sbFetch("/auth/v1/logout", { method: "POST" });
      } catch {
        // ignore
      }
      saveSession(null);
      profile = null;
      orders = [];
      updateNavUI();
      updateShopModalButton();
      closeModal("bcProfileModal");
    });
  }

  // Integrates with shop.html Gift Request modal
  function updateShopModalButton() {
    const modal = document.getElementById("itemModal");
    if (!modal) return;
    let btn = document.getElementById("bcSpendGiftBtn");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "bcSpendGiftBtn";
      btn.className = "btn btn-accent full";
      btn.style.marginBottom = "10px";
      const box = modal.querySelector(".item-modal-box");
      const discordBtn = box && box.querySelector(".btn-discord");
      if (box && discordBtn) box.insertBefore(btn, discordBtn);
      btn.addEventListener("click", handleSpendGift);
    }

    const msgEl = document.getElementById("bcSpendMsg");
    if (msgEl) msgEl.hidden = true;

    if (!profile) {
      btn.textContent = "Влез, за да поръчаш с V-Bucks баланс";
      btn.dataset.action = "login";
    } else {
      const priceText = (document.getElementById("itemModalPrice").textContent || "").replace(/[^0-9]/g, "");
      const price = Number(priceText || 0);
      const rem = remainingVb();
      btn.dataset.action = "spend";
      btn.textContent = rem >= price && price > 0
        ? `Поръчай с баланса ми (-${fmt(price)} VB · остават ${fmt(rem - price)} VB)`
        : `Недостатъчен баланс (${fmt(rem)} VB) — купи в Discord`;
      btn.disabled = price > 0 && rem < price;
    }

    const epicInput = document.getElementById("itemEpicInput");
    if (epicInput && !epicInput.value && profile && profile.epic_name) {
      epicInput.value = profile.epic_name;
      epicInput.dispatchEvent(new Event("input"));
    }
  }

  async function handleSpendGift() {
    const btn = document.getElementById("bcSpendGiftBtn");
    if (!btn) return;
    if (btn.dataset.action === "login") {
      openAuthModal("login");
      return;
    }

    const itemName = (document.getElementById("itemModalTitle").textContent || "").trim();
    const price = Number((document.getElementById("itemModalPrice").textContent || "").replace(/[^0-9]/g, ""));
    const epicName = (document.getElementById("itemEpicInput").value || (profile && profile.epic_name) || "").trim();

    let msgEl = document.getElementById("bcSpendMsg");
    if (!msgEl) {
      msgEl = document.createElement("p");
      msgEl.id = "bcSpendMsg";
      msgEl.className = "bc-ok";
      msgEl.style.marginBottom = "10px";
      btn.parentNode.insertBefore(msgEl, btn.nextSibling);
    }

    if (!epicName) {
      msgEl.className = "form-error";
      msgEl.textContent = "Въведи Epic Display Name по-горе.";
      msgEl.hidden = false;
      return;
    }

    btn.disabled = true;
    try {
      const res = await sbFetch("/rest/v1/rpc/request_gift", {
        method: "POST",
        body: JSON.stringify({
          p_item_name: itemName,
          p_item_price: price,
          p_epic_name: epicName
        })
      });
      // Notify Discord via Supabase Edge Function (best effort — balance is already deducted safely)
      if (res && res.order_id) {
        sbFetch("/functions/v1/notify-gift", {
          method: "POST",
          body: JSON.stringify({ order_id: res.order_id })
        }).catch(() => {});
      }
      await loadProfileAndOrders();
      msgEl.className = "bc-ok";
      msgEl.textContent = `Заявката за ${itemName} е записана! Оставащ баланс: ${fmt(res.vb_remaining)} VB.`;
      msgEl.hidden = false;
    } catch (err) {
      msgEl.className = "form-error";
      msgEl.textContent = err.message;
      msgEl.hidden = false;
      btn.disabled = false;
    }
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function escapeAttr(s) {
    return escapeHtml(s);
  }

  document.addEventListener("DOMContentLoaded", () => {
    buildModals();
    session = loadSession();
    updateNavUI();
    if (session) loadProfileAndOrders();

    // Watch shop.html itemModal opening so the balance button updates for each clicked item
    const itemModal = document.getElementById("itemModal");
    if (itemModal) {
      const mo = new MutationObserver(() => {
        if (itemModal.classList.contains("active")) updateShopModalButton();
      });
      mo.observe(itemModal, { attributes: true, attributeFilter: ["class"] });
    }
  });
})();
