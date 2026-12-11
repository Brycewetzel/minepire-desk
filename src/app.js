const views = {
  ratting: "Ratting Activity",
  sessions: "My Ratting Sessions",
  buyback: "Buyback Calculator",
  watchlist: "Market Watchlist",
  alliance: "Pilot & Alliance",
  activation: "Lifetime Access",
};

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
  if (!session.system) return;

  const sessions = readLocal("ratting-sessions", []);
  sessions.unshift(session);
  writeLocal("ratting-sessions", sessions);
  event.currentTarget.reset();
  renderSessions();
});

function renderSessions() {
  const sessions = readLocal("ratting-sessions", []);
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
  const quantity = Number(data.get("quantity"));
  const price = Number(data.get("price"));
  const payout = Number(data.get("payout"));
  const estimate = quantity * price * (payout / 100);
  document.querySelector("#buyback-result").textContent =
    `${formatIsk(estimate)} ISK estimated payout`;
});

document.querySelector("#watchlist-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const item = String(data.get("item")).trim();
  if (!item) return;
  const items = readLocal("market-watchlist", []);
  if (!items.includes(item)) {
    items.push(item);
    writeLocal("market-watchlist", items);
  }
  event.currentTarget.reset();
  renderWatchlist();
});

function renderWatchlist() {
  const items = readLocal("market-watchlist", []);
  document.querySelector("#watchlist-list").innerHTML = items.length
    ? items.map((item) => `<span class="chip">${escapeHtml(item)}</span>`).join("")
    : '<span class="muted">No watched items.</span>';
}

function formatIsk(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

renderSessions();
renderWatchlist();
