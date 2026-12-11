const views = {
  ratting: "Ratting Activity",
  sessions: "My Ratting Sessions",
  buyback: "Buyback Calculator",
  watchlist: "Market Browser",
  alliance: "Pilot & Alliance",
  activation: "Lifetime Access",
};

const regionNames = {
  10000002: "The Forge (Jita)",
  10000043: "Domain (Amarr)",
  10000032: "Sinq Laison (Dodixie)",
  10000030: "Heimatar (Rens)",
  10000042: "Metropolis (Hek)",
};
const MAX_SAVED_SESSIONS = 500;
let rattingRequestId = 0;
let marketRequestId = 0;

function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active"));
    document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
    button.classList.add("active");
    document.querySelector(`#${button.dataset.view}`).classList.add("active");
    document.querySelector("#view-title").textContent = views[button.dataset.view];
  });
});

document.querySelector("#session-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const minutes = Number(data.get("minutes"));
  const bounty = Number(data.get("bounty"));
  const session = {
    system: String(data.get("system")).trim(),
    bounty,
    minutes,
    kills: Number(data.get("kills")),
    iskPerHour: minutes > 0 ? Math.round((bounty / minutes) * 60) : 0,
  };
  const status = document.querySelector("#session-status");
  if (
    !session.system
    || !Number.isFinite(session.bounty)
    || session.bounty < 0
    || !Number.isInteger(session.minutes)
    || session.minutes <= 0
    || !Number.isInteger(session.kills)
    || session.kills < 0
  ) {
    status.textContent = "Enter a system, non-negative bounty and kills, and a positive whole number of minutes.";
    return;
  }

  try {
    const sessions = readSessions();
    sessions.unshift(session);
    if (sessions.length > MAX_SAVED_SESSIONS) {
      sessions.length = MAX_SAVED_SESSIONS;
    }
    writeLocal("ratting-sessions", sessions);
    event.currentTarget.reset();
    status.textContent = sessions.length === MAX_SAVED_SESSIONS
      ? `Session saved. The local log keeps the most recent ${MAX_SAVED_SESSIONS} entries.`
      : "Session saved on this device.";
    renderSessions();
  } catch {
    status.textContent = "Could not save this session to local storage.";
  }
});

function readSessions() {
  const stored = readLocal("ratting-sessions", []);
  if (!Array.isArray(stored)) return [];
  return stored.filter((session) =>
    session
    && typeof session.system === "string"
    && session.system.trim().length > 0
    && Number.isFinite(session.bounty)
    && session.bounty >= 0
    && Number.isInteger(session.minutes)
    && session.minutes > 0
    && Number.isInteger(session.kills)
    && session.kills >= 0,
  ).slice(0, MAX_SAVED_SESSIONS);
}

function renderSessions() {
  const sessions = readSessions();
  const list = document.querySelector("#session-list");
  if (!sessions.length) {
    list.innerHTML = '<p class="muted">No sessions saved.</p>';
    return;
  }
  list.innerHTML = sessions.map((session) => `
    <div class="session-row">
      <strong>${escapeHtml(session.system)}</strong>
      <span>${formatIsk(session.bounty)} ISK</span>
      <span>${session.minutes} min</span>
      <span>${formatIsk(session.iskPerHour)} / hour</span>
    </div>
  `).join("");
}

document.querySelector("#buyback-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const estimate = MinepireCalculations.calculatePayout(
    Number(data.get("quantity")),
    Number(data.get("price")),
    Number(data.get("payout")),
  );
  document.querySelector("#buyback-result").textContent = estimate === null
    ? "Enter valid non-negative values and a payout from 0% to 100%."
    : `${formatIsk(estimate)} ISK estimated payout`;
});

document.querySelector("#system-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = new FormData(event.currentTarget).get("system");
  await loadSystemRatting(String(name));
});

document.querySelector("#refresh-ratting").addEventListener("click", loadRattingBoard);

async function loadRattingBoard() {
  const requestId = ++rattingRequestId;
  const status = document.querySelector("#ratting-status");
  const button = document.querySelector("#refresh-ratting");
  button.disabled = true;
  status.textContent = "Loading recent public EVE activity…";
  try {
    const result = await window.minepireDesk.getRattingBoard();
    if (requestId !== rattingRequestId) return;
    document.querySelector("#ratting-updated").textContent =
      `Feed updated ${formatTimestamp(result.fetchedAt)}`;
    document.querySelector("#ratting-board").innerHTML = result.systems.map((system) => `
      <tr>
        <td>${escapeHtml(system.systemName)}</td>
        <td>${formatIsk(system.npcKills)}</td>
        <td>${formatIsk(system.shipKills)}</td>
        <td>${formatIsk(system.podKills)}</td>
        <td><button class="small-button" type="button" data-system="${escapeHtml(system.systemName)}">Inspect</button></td>
      </tr>
    `).join("");
    status.textContent = "Recent public system-activity statistics from EVE ESI.";
  } catch (error) {
    if (requestId === rattingRequestId) status.textContent = error.message;
  } finally {
    if (requestId === rattingRequestId) button.disabled = false;
  }
}

document.querySelector("#ratting-board").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-system]");
  if (button) await loadSystemRatting(button.dataset.system);
});

async function loadSystemRatting(name) {
  const requestId = ++rattingRequestId;
  const status = document.querySelector("#ratting-status");
  status.textContent = `Loading activity for ${name}…`;
  try {
    const result = await window.minepireDesk.getSystemRatting(name);
    if (requestId !== rattingRequestId) return;
    document.querySelector("#npc-kills").textContent = formatIsk(result.npcKills);
    document.querySelector("#ship-kills").textContent = formatIsk(result.shipKills);
    document.querySelector("#pod-kills").textContent = formatIsk(result.podKills);
    status.textContent =
      `${result.systemName}: recent public activity, updated ${formatTimestamp(result.fetchedAt)}.`;
  } catch (error) {
    if (requestId === rattingRequestId) status.textContent = error.message;
  }
}

document.querySelector("#market-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  await loadMarketItem(String(data.get("item")), Number(data.get("regionId")));
});

async function loadMarketItem(name, regionId, saveToWatchlist = false) {
  const requestId = ++marketRequestId;
  const status = document.querySelector("#market-status");
  const resultElement = document.querySelector("#market-result");
  const submitButton = document.querySelector("#market-form button[type=submit]");
  submitButton.disabled = true;
  status.textContent = `Querying ${regionNames[regionId] ?? "selected region"}…`;
  resultElement.replaceChildren();

  try {
    const result = await window.minepireDesk.getMarketOrders(name, regionId);
    if (requestId !== marketRequestId) return;
    renderMarketResult(result);
    status.textContent = result.partial
      ? `Showing the first ${result.pagesFetched} of ${result.pagesAvailable} order pages; best prices may be outside the sampled pages.`
      : `Regional order book updated ${formatTimestamp(result.fetchedAt)}.`;
    if (saveToWatchlist) {
      saveWatchlistItem(result);
    }
  } catch (error) {
    if (requestId === marketRequestId) status.textContent = error.message;
  } finally {
    if (requestId === marketRequestId) submitButton.disabled = false;
  }
}

function renderMarketResult(result) {
  const resultElement = document.querySelector("#market-result");
  const sell = result.lowestSell === null ? "No sell orders" : `${formatPrice(result.lowestSell)} ISK`;
  const buy = result.highestBuy === null ? "No buy orders" : `${formatPrice(result.highestBuy)} ISK`;
  resultElement.innerHTML = `
    <div class="market-summary">
      <div><span>Item</span><strong>${escapeHtml(result.itemName)}</strong><small>Type ID ${result.typeId}</small></div>
      <div><span>Lowest observed sell</span><strong>${sell}</strong><small>${formatIsk(result.sellOrderCount)} orders sampled</small></div>
      <div><span>Highest observed buy</span><strong>${buy}</strong><small>${formatIsk(result.buyOrderCount)} orders sampled</small></div>
    </div>
    <div class="market-actions">
      <span class="muted">${escapeHtml(regionNames[result.regionId] ?? "EVE region")}</span>
      <button id="save-market-item" class="secondary" type="button">Add to watchlist</button>
    </div>
    <div class="table-scroll">
      <table>
        <thead><tr><th>Side</th><th>Price (ISK)</th><th>Remaining</th><th>Location ID</th><th>Range</th></tr></thead>
        <tbody>
          ${result.orders.map((order) => `
            <tr>
              <td>${order.is_buy_order ? "Buy" : "Sell"}</td>
              <td>${formatPrice(order.price)}</td>
              <td>${formatIsk(order.volume_remain)}</td>
              <td>${order.location_id}</td>
              <td>${escapeHtml(order.range)}</td>
            </tr>
          `).join("") || '<tr><td colspan="5" class="muted">No active orders found.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
  document.querySelector("#save-market-item").addEventListener("click", () => {
    saveWatchlistItem(result);
  });
}

function readWatchlist() {
  const items = readLocal("market-watchlist", []);
  if (!Array.isArray(items)) return [];
  return items.filter((item) =>
    item
    && Number.isSafeInteger(item.typeId)
    && item.typeId > 0
    && Number.isSafeInteger(item.regionId)
    && regionNames[item.regionId]
    && typeof item.name === "string",
  );
}

function saveWatchlistItem(result) {
  const items = readWatchlist();
  if (items.some((item) => item.typeId === result.typeId && item.regionId === result.regionId)) {
    document.querySelector("#market-status").textContent = "This item is already in your watchlist.";
    return;
  }
  try {
    items.push({ typeId: result.typeId, name: result.itemName, regionId: result.regionId });
    writeLocal("market-watchlist", items);
    renderWatchlist();
    document.querySelector("#market-status").textContent = `${result.itemName} added to your local watchlist.`;
  } catch {
    document.querySelector("#market-status").textContent = "Could not save the watchlist on this device.";
  }
}

function renderWatchlist() {
  const items = readWatchlist();
  const container = document.querySelector("#watchlist-list");
  if (!items.length) {
    container.innerHTML = '<p class="muted">No items saved yet. Search for an item and add it to your watchlist.</p>';
    return;
  }
  container.innerHTML = `
    <table>
      <thead><tr><th>Item</th><th>Region</th><th></th><th></th></tr></thead>
      <tbody>
        ${items.map((item) => `
          <tr>
            <td>${escapeHtml(item.name)}</td>
            <td>${escapeHtml(regionNames[item.regionId])}</td>
            <td><button class="small-button" type="button" data-watch-action="refresh" data-type-id="${item.typeId}" data-region-id="${item.regionId}">Refresh</button></td>
            <td><button class="small-button secondary" type="button" data-watch-action="remove" data-type-id="${item.typeId}" data-region-id="${item.regionId}">Remove</button></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

document.querySelector("#watchlist-list").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-watch-action]");
  if (!button) return;
  const typeId = Number(button.dataset.typeId);
  const regionId = Number(button.dataset.regionId);
  if (button.dataset.watchAction === "refresh") {
    const item = readWatchlist().find((entry) => entry.typeId === typeId && entry.regionId === regionId);
    if (item) await loadMarketItem(item.name, regionId);
    return;
  }
  try {
    const items = readWatchlist().filter(
      (item) => item.typeId !== typeId || item.regionId !== regionId,
    );
    writeLocal("market-watchlist", items);
    renderWatchlist();
  } catch {
    document.querySelector("#market-status").textContent = "Could not update the local watchlist.";
  }
});

function formatIsk(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function formatPrice(value) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function formatTimestamp(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "unknown time" : date.toLocaleString();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

renderSessions();
renderWatchlist();
loadRattingBoard();
