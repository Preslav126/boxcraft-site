/* =====================================================================
   BOX CRAFT — Live Daily Fortnite Item Shop
   Auto-fetches https://fortnite-api.com/v2/shop?language=en
   Zero dependencies · Strict CSP friendly
   ===================================================================== */
(function () {
  "use strict";

  const SHOP_API = "https://fortnite-api.com/v2/shop?language=en";
  const byId = (id) => document.getElementById(id);

  let allItems = [];
  let activeFilter = "all";
  let selectedItem = null;

  function rarityKey(raw) {
    const v = String(raw || "common").toLowerCase();
    if (v.includes("legendary")) return "legendary";
    if (v.includes("epic")) return "epic";
    if (v.includes("rare")) return "rare";
    if (v.includes("uncommon")) return "uncommon";
    if (v.includes("marvel") || v.includes("dc") || v.includes("icon") || v.includes("starwars") || v.includes("gaming") || v.includes("series")) return "series";
    return "common";
  }

  function categoryFromEntry(entry, primary) {
    if (entry.bundle) return { key: "bundle", label: "Комплект" };
    const t = String((primary && primary.type && primary.type.value) || "").toLowerCase();
    if (t === "outfit") return { key: "outfit", label: "Скин" };
    if (t === "pickaxe") return { key: "pickaxe", label: "Кирка" };
    if (t === "emote") return { key: "emote", label: "Емоция" };
    if (t === "backpack") return { key: "backpack", label: "Раница" };
    if (t === "glider") return { key: "glider", label: "Glider" };
    if (t === "wrap") return { key: "wrap", label: "Wrap" };
    return { key: "other", label: (primary && primary.type && primary.type.displayValue) || "Предмет" };
  }

  function parseEntries(data) {
    const entries = (data && data.data && data.data.entries) || [];
    const seen = new Set();
    const out = [];

    for (const entry of entries) {
      const brItems = Array.isArray(entry.brItems) ? entry.brItems : [];
      const tracks = Array.isArray(entry.tracks) ? entry.tracks : [];
      const cars = Array.isArray(entry.cars) ? entry.cars : [];
      if (!entry.bundle && brItems.length === 0 && tracks.length === 0 && cars.length === 0) continue;

      const primary = brItems[0] || null;
      const price = Number(entry.finalPrice || entry.regularPrice || 0);
      if (price <= 0) continue;

      let name = "";
      let desc = "";
      let img = "";
      let rarity = "common";
      let rarityLabel = "Common";
      let cat = { key: "other", label: "Предмет" };

      if (entry.bundle) {
        name = entry.bundle.name || "Bundle";
        desc = entry.bundle.info || `Включва ${brItems.length} предмета.`;
        img = entry.bundle.image || (entry.newDisplayAsset && entry.newDisplayAsset.renderImages && entry.newDisplayAsset.renderImages[0] && entry.newDisplayAsset.renderImages[0].image) || (primary && primary.images && (primary.images.featured || primary.images.icon)) || "";
        rarity = "epic";
        rarityLabel = "Bundle";
        cat = { key: "bundle", label: "Комплект" };
      } else if (primary) {
        name = primary.name || "Item";
        desc = primary.description || "";
        img = (primary.images && (primary.images.featured || primary.images.icon || primary.images.smallIcon))
          || (entry.newDisplayAsset && entry.newDisplayAsset.renderImages && entry.newDisplayAsset.renderImages[0] && entry.newDisplayAsset.renderImages[0].image)
          || "";
        rarity = rarityKey(primary.rarity && (primary.rarity.value || primary.rarity.displayValue));
        rarityLabel = (primary.rarity && primary.rarity.displayValue) || "Common";
        cat = categoryFromEntry(entry, primary);
      } else if (cars[0]) {
        name = cars[0].name || "Vehicle";
        desc = cars[0].description || "";
        img = (cars[0].images && (cars[0].images.large || cars[0].images.small)) || "";
        rarity = "rare";
        rarityLabel = "Vehicle";
        cat = { key: "other", label: "Автомобил" };
      } else if (tracks[0]) {
        name = `${tracks[0].title || "Track"}`;
        desc = tracks[0].artist || "Jam Track";
        img = tracks[0].albumArt || "";
        rarity = "uncommon";
        rarityLabel = "Jam Track";
        cat = { key: "other", label: "Музика" };
      }

      if (!name || !img) continue;
      const dedupeKey = `${name.toLowerCase()}|${price}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      out.push({
        name,
        desc,
        price,
        regularPrice: Number(entry.regularPrice || price),
        img,
        rarity,
        rarityLabel,
        catKey: cat.key,
        catLabel: cat.label,
        section: (entry.layout && entry.layout.name) || ""
      });
    }

    // Bundles and outfits first, then higher rarity
    const order = { bundle: 0, outfit: 1, pickaxe: 2, emote: 3, backpack: 4, glider: 5, wrap: 6, other: 7 };
    out.sort((a, b) => (order[a.catKey] ?? 9) - (order[b.catKey] ?? 9) || b.price - a.price);
    return out;
  }

  function updateRequestText() {
    if (!selectedItem) return;
    const epic = (byId("itemEpicInput").value || "").trim() || "[твоят Epic никнейм]";
    const msg = `Заявка за Gift: ${selectedItem.name} (${selectedItem.price.toLocaleString("en-US")} V-Bucks) | Epic: ${epic}`;
    byId("itemRequestText").textContent = msg;
  }

  function openItemModal(item) {
    selectedItem = item;
    const modal = byId("itemModal");
    const art = byId("itemModalArt");
    art.className = `item-modal-head rarity-${item.rarity}`;
    byId("itemModalImg").src = item.img;
    byId("itemModalImg").alt = item.name;
    byId("itemModalRarity").textContent = item.rarityLabel;
    byId("itemModalType").textContent = item.catLabel;
    byId("itemModalTitle").textContent = item.name;
    byId("itemModalDesc").textContent = item.desc || "Достъпен в днешния Fortnite Item Shop.";
    byId("itemModalPrice").textContent = `${item.price.toLocaleString("en-US")} V-Bucks`;
    updateRequestText();

    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeItemModal() {
    const modal = byId("itemModal");
    if (!modal) return;
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
  }

  function renderGrid() {
    const grid = byId("shopGrid");
    const empty = byId("shopEmpty");
    const query = (byId("shopSearch").value || "").trim().toLowerCase();

    const filtered = allItems.filter((item) => {
      if (activeFilter === "cheap" && item.price > 1000) return false;
      if (activeFilter !== "all" && activeFilter !== "cheap" && item.catKey !== activeFilter) return false;
      if (query && !item.name.toLowerCase().includes(query) && !item.catLabel.toLowerCase().includes(query) && !item.rarityLabel.toLowerCase().includes(query)) return false;
      return true;
    });

    byId("shopCount").textContent = String(filtered.length);
    grid.textContent = "";

    if (filtered.length === 0) {
      grid.hidden = true;
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    grid.hidden = false;

    const frag = document.createDocumentFragment();
    filtered.slice(0, 120).forEach((item) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `shop-card rarity-${item.rarity}`;
      card.setAttribute("aria-label", `${item.name} — ${item.price} V-Bucks`);

      const imgWrap = document.createElement("div");
      imgWrap.className = "shop-card-img";
      const img = document.createElement("img");
      img.src = item.img;
      img.alt = item.name;
      img.loading = "lazy";
      imgWrap.appendChild(img);

      const tag = document.createElement("span");
      tag.className = "shop-card-cat";
      tag.textContent = item.catLabel;
      imgWrap.appendChild(tag);

      const body = document.createElement("div");
      body.className = "shop-card-body";

      const title = document.createElement("strong");
      title.className = "shop-card-title";
      title.textContent = item.name;

      const priceRow = document.createElement("div");
      priceRow.className = "shop-card-price";
      priceRow.textContent = `${item.price.toLocaleString("en-US")} VB`;

      body.appendChild(title);
      body.appendChild(priceRow);

      card.appendChild(imgWrap);
      card.appendChild(body);
      card.addEventListener("click", () => openItemModal(item));
      frag.appendChild(card);
    });
    grid.appendChild(frag);
  }

  function startResetTimer() {
    const el = byId("shopResetTimer");
    if (!el) return;
    const pad = (n) => String(n).padStart(2, "0");

    function tick() {
      const now = new Date();
      const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
      const diff = Math.max(0, Math.floor((next - now) / 1000));
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      el.textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;
    }
    tick();
    setInterval(tick, 1000);
  }

  async function loadShop() {
    const status = byId("shopStatus");
    try {
      const res = await fetch(SHOP_API, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      allItems = parseEntries(json);
      if (allItems.length === 0) throw new Error("Empty shop");
      status.hidden = true;
      renderGrid();
    } catch (err) {
      status.innerHTML = '<span>Не успяхме да заредим дневния магазин в момента. Отвори <a href="https://discord.gg/hjCHzsXUeb" target="_blank" rel="noopener noreferrer" style="color:var(--cyan);">Discord</a> и ни пиши кой скин искаш.</span>';
      byId("shopCount").textContent = "—";
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    startResetTimer();

    byId("shopSearch").addEventListener("input", renderGrid);
    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFilter = btn.getAttribute("data-filter");
        document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderGrid();
      });
    });

    byId("closeItemModal").addEventListener("click", closeItemModal);
    byId("itemModal").addEventListener("click", (e) => {
      if (e.target === byId("itemModal")) closeItemModal();
    });
    byId("itemEpicInput").addEventListener("input", updateRequestText);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && byId("itemModal").classList.contains("active")) closeItemModal();
    });

    loadShop();
  });
})();
