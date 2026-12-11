const views = {
  ratting: "Ratting Activity",
  navigation: "Star Map & Intel",
  sessions: "My Ratting Sessions",
  buyback: "Buyback Calculator",
  watchlist: "Market Browser",
  appraisal: "Inventory Appraiser",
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
let marketHistoryRequestId = 0;
let appraisalRequestId = 0;
let navigationRequestId = 0;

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

document.querySelector("#navigation-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const settings = {
    jumpRange: Number(data.get("jumpRange")),
    shipThreshold: Number(data.get("shipThreshold")),
    podThreshold: Number(data.get("podThreshold")),
  };
  if (
    !Number.isFinite(settings.jumpRange)
    || settings.jumpRange < 0.1
    || settings.jumpRange > 100
    || !Number.isSafeInteger(settings.shipThreshold)
    || settings.shipThreshold < 0
    || settings.shipThreshold > 10000
    || !Number.isSafeInteger(settings.podThreshold)
    || settings.podThreshold < 0
    || settings.podThreshold > 10000
  ) {
    document.querySelector("#navigation-status").textContent =
      "Use a jump range from 0.1 to 100 light-years and whole-number kill thresholds from 0 to 10,000.";
    return;
  }

  const requestId = ++navigationRequestId;
  const status = document.querySelector("#navigation-status");
  const submit = document.querySelector("#navigation-form button[type=submit]");
  submit.disabled = true;
  status.textContent = "Resolving systems and requesting the public shortest route…";
  let settingsStorageWarning = "";
  try {
    writeLocal("navigation-alert-settings", settings);
  } catch {
    settingsStorageWarning = " Alert settings could not be saved on this device.";
  }
  try {
    const route = await window.minepireDesk.getNavigationRoute(
      String(data.get("origin")),
      String(data.get("destination")),
    );
    if (requestId !== navigationRequestId) return;
    renderNavigationRoute(route, settings);
    const alertCount = route.systems.filter((system) =>
      hasRouteAlert(system, settings),
    ).length;
    status.textContent = (alertCount
      ? `${alertCount} route system(s) meet your public-activity alert thresholds. ESI activity is periodic, not live.`
      : `Route checked against public ESI activity at ${formatTimestamp(route.fetchedAt)}. No systems meet your alert thresholds.`)
      + settingsStorageWarning;
  } catch (error) {
    if (requestId === navigationRequestId) {
      status.textContent = error.message + settingsStorageWarning;
      document.querySelector("#route-summary").replaceChildren();
      document.querySelector("#route-map").replaceChildren();
      document.querySelector("#route-systems").replaceChildren();
    }
  } finally {
    if (requestId === navigationRequestId) submit.disabled = false;
  }
});

function hasRouteAlert(system, settings) {
  return (
    (settings.shipThreshold > 0 && system.shipKills !== null && system.shipKills >= settings.shipThreshold)
    || (settings.podThreshold > 0 && system.podKills !== null && system.podKills >= settings.podThreshold)
  );
}

function renderNavigationRoute(route, settings) {
  const summary = document.querySelector("#route-summary");
  const map = document.querySelector("#route-map");
  const table = document.querySelector("#route-systems");
  const directDistance = route.directDistanceLy;
  const rangeMessage = directDistance === null
    ? "Direct range unavailable"
    : directDistance <= settings.jumpRange
      ? `Within ${settings.jumpRange.toFixed(1)} ly direct range; ship, fuel, bridge, and cyno constraints are not modeled.`
      : `Outside ${settings.jumpRange.toFixed(1)} ly direct range.`;
  const warningCount = route.systems.filter((system) =>
    hasRouteAlert(system, settings),
  ).length;
  summary.innerHTML = `
    <div class="route-summary">
      <div><span>Shortest gate route</span><strong>${escapeHtml(route.origin)} → ${escapeHtml(route.destination)}</strong></div>
      <div><span>Systems / gates</span><strong>${route.systems.length} systems / ${Math.max(0, route.systems.length - 1)} gates</strong></div>
      <div><span>Direct distance</span><strong>${directDistance === null ? "—" : `${directDistance.toFixed(2)} ly`}</strong><small>${escapeHtml(rangeMessage)}</small></div>
    </div>
    <p class="muted route-source">Map geometry and gate route: public EVE ESI · Activity: ESI aggregate ship/pod kills · Updated ${formatTimestamp(route.fetchedAt)} · ${warningCount} system alert(s)</p>
  `;

  const points = projectRoute(route.systems);
  const line = points.map((point) => `${point.x},${point.y}`).join(" ");
  const nodes = points.map((point, index) => {
    const system = route.systems[index];
    const alert = hasRouteAlert(system, settings);
    const labelY = point.y < 100 ? point.y + 32 : point.y - 20;
    return `
      <g class="route-point${alert ? " route-point-alert" : ""}">
        <title>${escapeHtml(system.name)} · security ${system.securityStatus === null ? "unknown" : system.securityStatus.toFixed(1)} · ${system.shipKills ?? "no"} ship kills · ${system.podKills ?? "no"} pod kills</title>
        <circle cx="${point.x}" cy="${point.y}" r="${alert ? 9 : 7}"></circle>
        <text x="${point.x}" y="${labelY}" text-anchor="middle">${escapeHtml(system.name)}</text>
      </g>
    `;
  }).join("");
  map.innerHTML = `
    <div class="route-map-scroll">
      <svg class="route-map-svg" viewBox="0 0 900 280" role="img"
        aria-label="Two-dimensional projection of the shortest gate route from ${escapeHtml(route.origin)} to ${escapeHtml(route.destination)}">
        <title>${escapeHtml(route.origin)} to ${escapeHtml(route.destination)} route</title>
        <desc>Systems positioned from public EVE ESI coordinates. Amber nodes meet configured public-activity alert thresholds.</desc>
        <polyline class="route-line" points="${line}"></polyline>
        ${nodes}
      </svg>
    </div>
  `;
  table.innerHTML = `
    <table>
      <thead><tr><th>System</th><th>Security</th><th>Ship kills</th><th>Pod kills</th><th>Next-hop straight-line distance</th><th>Alert</th></tr></thead>
      <tbody>${route.systems.map((system) => {
        const alert = hasRouteAlert(system, settings);
        const nextDistance = system.distanceToNextLy === null
          ? "—"
          : `${system.distanceToNextLy.toFixed(3)} ly`;
        return `
          <tr class="${alert ? "route-alert-row" : ""}">
            <td>${escapeHtml(system.name)}</td>
            <td>${system.securityStatus === null ? "—" : system.securityStatus.toFixed(1)}</td>
            <td>${system.shipKills === null ? "—" : formatIsk(system.shipKills)}</td>
            <td>${system.podKills === null ? "—" : formatIsk(system.podKills)}</td>
            <td>${nextDistance}</td>
            <td>${alert ? "Threshold met" : "—"}</td>
          </tr>
        `;
      }).join("")}</tbody>
    </table>
    <p class="muted route-disclaimer">Next-hop distance is a straight-line coordinate estimate, not the in-game gate distance. Public kill totals can be delayed; check the game and your configured intel sources before making a safety decision.</p>
  `;
}

function projectRoute(systems) {
  const width = 900;
  const height = 280;
  const margin = 90;
  const coordinates = systems.map((system) => ({
    x: system.position[0],
    y: system.position[2],
  }));
  const xValues = coordinates.map(({ x }) => x);
  const yValues = coordinates.map(({ y }) => y);
  const minX = Math.min(...xValues);
  const maxX = Math.max(...xValues);
  const minY = Math.min(...yValues);
  const maxY = Math.max(...yValues);
  return coordinates.map((coordinate, index) => ({
    x: systems.length === 1
      ? width / 2
      : maxX === minX
      ? margin + (index / Math.max(1, systems.length - 1)) * (width - 2 * margin)
      : margin + ((coordinate.x - minX) / (maxX - minX)) * (width - 2 * margin),
    y: systems.length === 1
      ? height / 2
      : maxY === minY
      ? height / 2 + Math.sin(index * 1.5) * 55
      : height - margin - ((coordinate.y - minY) / (maxY - minY)) * (height - 2 * margin),
  }));
}

document.querySelector("#save-pilot-labels").addEventListener("click", () => {
  const status = document.querySelector("#scan-status");
  try {
    const trusted = MinepireCalculations.parsePilotNames(
      document.querySelector("#trusted-pilots").value,
    );
    const watched = MinepireCalculations.parsePilotNames(
      document.querySelector("#watched-pilots").value,
    );
    const trustedNames = new Set(trusted.map((name) => name.toLocaleLowerCase()));
    const overlap = watched.find((name) => trustedNames.has(name.toLocaleLowerCase()));
    if (overlap) {
      throw new Error(`${overlap} cannot be both trusted and watch-listed.`);
    }
    writeLocal("local-pilot-labels", { trusted, watched });
    status.textContent = `Saved ${trusted.length} trusted and ${watched.length} watch-listed pilot name(s) on this device.`;
  } catch (error) {
    status.textContent = error.message || "Could not save pilot labels on this device.";
  }
});

document.querySelector("#analyze-local-scan").addEventListener("click", () => {
  const status = document.querySelector("#scan-status");
  const results = document.querySelector("#local-scan-results");
  try {
    const pilots = MinepireCalculations.parsePilotNames(
      document.querySelector("#local-scan-input").value,
    );
    if (!pilots.length) {
      throw new Error("Paste at least one pilot name from Local.");
    }
    const trusted = MinepireCalculations.parsePilotNames(
      document.querySelector("#trusted-pilots").value,
    );
    const watched = MinepireCalculations.parsePilotNames(
      document.querySelector("#watched-pilots").value,
    );
    const trustedNames = new Set(trusted.map((name) => name.toLocaleLowerCase()));
    const watchedNames = new Set(watched.map((name) => name.toLocaleLowerCase()));
    if ([...watchedNames].some((name) => trustedNames.has(name))) {
      throw new Error("A pilot cannot be both trusted and watch-listed.");
    }
    const matches = pilots.map((name) => ({
      name,
      classification: watchedNames.has(name.toLocaleLowerCase())
        ? "watch"
        : trustedNames.has(name.toLocaleLowerCase())
          ? "trusted"
          : "unknown",
    }));
    results.innerHTML = `
      <div class="scan-counts">
        <span>${matches.filter((pilot) => pilot.classification === "watch").length} watch-listed</span>
        <span>${matches.filter((pilot) => pilot.classification === "trusted").length} trusted</span>
        <span>${matches.filter((pilot) => pilot.classification === "unknown").length} unknown</span>
      </div>
      <div class="scan-results">${matches.map((pilot) => `
        <div class="scan-pilot scan-${pilot.classification}">
          <span>${escapeHtml(pilot.name)}</span><strong>${pilot.classification === "watch" ? "Watch-listed" : pilot.classification === "trusted" ? "Trusted" : "Unknown"}</strong>
        </div>
      `).join("")}</div>
    `;
    status.textContent = "Compared locally. Unknown names are not automatically hostile; this scan was not sent to ESI.";
  } catch (error) {
    results.replaceChildren();
    status.textContent = error.message;
  }
});

function restoreNavigationSettings() {
  const settings = readLocal("navigation-alert-settings", null);
  if (!settings || typeof settings !== "object") return;
  for (const [key, min, max] of [
    ["jumpRange", 0.1, 100],
    ["shipThreshold", 0, 10000],
    ["podThreshold", 0, 10000],
  ]) {
    if (
      Number.isFinite(settings[key])
      && settings[key] >= min
      && settings[key] <= max
      && (key === "jumpRange" || Number.isSafeInteger(settings[key]))
    ) {
      document.querySelector(`[name="${key}"]`).value = settings[key];
    }
  }
}

function restorePilotLabels() {
  const labels = readLocal("local-pilot-labels", {});
  if (!labels || typeof labels !== "object") return;
  document.querySelector("#trusted-pilots").value =
    Array.isArray(labels.trusted) ? labels.trusted.filter((name) => typeof name === "string").join("\n") : "";
  document.querySelector("#watched-pilots").value =
    Array.isArray(labels.watched) ? labels.watched.filter((name) => typeof name === "string").join("\n") : "";
}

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

document.querySelector("#appraisal-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  let items;
  try {
    items = MinepireCalculations.parseInventoryText(String(data.get("inventory")));
  } catch (error) {
    document.querySelector("#appraisal-status").textContent = error.message;
    document.querySelector("#appraisal-results").replaceChildren();
    return;
  }

  const requestId = ++appraisalRequestId;
  const submit = document.querySelector("#appraisal-submit");
  const status = document.querySelector("#appraisal-status");
  submit.disabled = true;
  status.textContent = `Pricing ${items.length} distinct items against recent EVE orders…`;
  try {
    const appraisal = await window.minepireDesk.getMarketAppraisal(
      items,
      Number(data.get("regionId")),
      String(data.get("side")),
    );
    if (requestId !== appraisalRequestId) return;
    renderAppraisal(appraisal);
    const partialCount = appraisal.results.filter((item) => item.partial).length;
    const partialMessage = partialCount
      ? ` ${partialCount} item(s) were sampled across only the first five order pages.`
      : "";
    status.textContent = appraisal.unpricedCount
      ? `${appraisal.unpricedCount} item(s) were not fully matched to observed orders. Check the rows below.${partialMessage}`
      : `Appraised ${appraisal.results.length} items in ${regionNames[appraisal.regionId]}.${partialMessage}`;
  } catch (error) {
    if (requestId === appraisalRequestId) status.textContent = error.message;
  } finally {
    if (requestId === appraisalRequestId) submit.disabled = false;
  }
});

function renderAppraisal(appraisal) {
  const resultElement = document.querySelector("#appraisal-results");
  const total = appraisal.total === null
    ? `${formatIsk(appraisal.pricedSubtotal)} ISK priced subtotal`
    : `${formatIsk(appraisal.total)} ISK estimated total`;
  resultElement.innerHTML = `
    <div class="appraisal-total">
      <div>
        <span>${appraisal.side === "buy" ? "Estimated cost to buy" : "Estimated proceeds to sell"}</span>
        <strong>${total}</strong>
      </div>
      <span class="muted">${escapeHtml(regionNames[appraisal.regionId])} · ${formatTimestamp(appraisal.fetchedAt)}</span>
    </div>
    <div class="table-scroll">
      <table>
        <thead><tr><th>Item</th><th>Quantity</th><th>Unit price</th><th>Estimated value</th><th>Order coverage</th></tr></thead>
        <tbody>
          ${appraisal.results.map((item) => {
            const warnings = [
              item.error,
              item.partial ? `Partial: ${item.pagesFetched}/${item.pagesAvailable} pages` : null,
            ].filter(Boolean).map(escapeHtml).join(" · ");
            return `
              <tr>
                <td>${escapeHtml(item.name)}</td>
                <td>${formatIsk(item.quantity)}</td>
                <td>${item.unitPrice === null ? "—" : `${formatPrice(item.unitPrice)} ISK`}</td>
                <td>${item.matchedQuantity > 0 ? `${formatIsk(item.matchedTotal)} ISK matched` : "Unpriced"}</td>
                <td>${formatIsk(item.matchedQuantity)} / ${formatIsk(item.quantity)} matched${warnings ? ` · ${warnings}` : ""}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
    <div class="appraisal-actions">
      <span class="muted">Estimates use observed orders; available volume, fees, and slippage may change actual results.</span>
      <button id="save-shopping-list" class="secondary" type="button">Add items to shopping list</button>
    </div>
  `;
  document.querySelector("#save-shopping-list").addEventListener("click", () => {
    addAppraisalToShoppingList(appraisal);
  });
}

function readShoppingList() {
  const stored = readLocal("shopping-list", []);
  if (!Array.isArray(stored)) return [];
  return stored.filter((item) =>
    item
    && Number.isSafeInteger(item.typeId)
    && item.typeId > 0
    && typeof item.name === "string"
    && Number.isSafeInteger(item.quantity)
    && item.quantity > 0
    && Number.isSafeInteger(item.regionId)
    && Object.hasOwn(regionNames, item.regionId),
  ).slice(0, 100);
}

function addAppraisalToShoppingList(appraisal) {
  try {
    const list = readShoppingList();
    for (const result of appraisal.results) {
      if (result.typeId === null) continue;
      const current = list.find((item) =>
        item.typeId === result.typeId && item.regionId === appraisal.regionId,
      );
      if (current) {
        const quantity = current.quantity + result.quantity;
        if (!Number.isSafeInteger(quantity)) {
          throw new Error(`${result.name} quantity exceeds the safe limit.`);
        }
        current.quantity = quantity;
      } else {
        if (list.length >= 100) {
          throw new Error("The shopping list is limited to 100 item and region pairs.");
        }
        list.push({
          typeId: result.typeId,
          name: result.name,
          quantity: result.quantity,
          regionId: appraisal.regionId,
        });
      }
    }
    writeLocal("shopping-list", list);
    renderShoppingList();
    document.querySelector("#appraisal-status").textContent =
      "Resolved items added to your local shopping list.";
  } catch (error) {
    document.querySelector("#appraisal-status").textContent =
      error.message || "Could not save your shopping list on this device.";
  }
}

function renderShoppingList() {
  const container = document.querySelector("#shopping-list");
  const list = readShoppingList();
  document.querySelector("#copy-shopping-list").disabled = list.length === 0;
  document.querySelector("#clear-shopping-list").disabled = list.length === 0;
  if (!list.length) {
    container.innerHTML = '<p class="muted">Your local shopping list is empty.</p>';
    return;
  }
  container.innerHTML = `
    <table>
      <thead><tr><th>Item</th><th>Quantity</th><th>Region</th><th></th></tr></thead>
      <tbody>
        ${list.map((item, index) => `
          <tr>
            <td>${escapeHtml(item.name)}</td>
            <td>${formatIsk(item.quantity)}</td>
            <td>${escapeHtml(regionNames[item.regionId])}</td>
            <td><button class="small-button secondary" type="button" data-shopping-remove="${index}">Remove</button></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

document.querySelector("#shopping-list").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-shopping-remove]");
  if (!button) return;
  const index = Number(button.dataset.shoppingRemove);
  try {
    const list = readShoppingList();
    if (!Number.isInteger(index) || index < 0 || index >= list.length) return;
    list.splice(index, 1);
    writeLocal("shopping-list", list);
    renderShoppingList();
  } catch {
    document.querySelector("#appraisal-status").textContent =
      "Could not update the shopping list on this device.";
  }
});

document.querySelector("#clear-shopping-list").addEventListener("click", () => {
  try {
    writeLocal("shopping-list", []);
    renderShoppingList();
    document.querySelector("#appraisal-status").textContent = "Shopping list cleared.";
  } catch {
    document.querySelector("#appraisal-status").textContent =
      "Could not clear the shopping list on this device.";
  }
});

document.querySelector("#copy-shopping-list").addEventListener("click", async () => {
  const list = readShoppingList();
  if (!list.length) return;
  const multibuyText = list.map((item) => `${item.name}\t${item.quantity}`).join("\n");
  try {
    await window.minepireDesk.copyMultibuy(multibuyText);
    document.querySelector("#appraisal-status").textContent =
      "Shopping list copied. Paste it into EVE Multibuy.";
  } catch (error) {
    document.querySelector("#appraisal-status").textContent =
      error.message || "Could not copy the shopping list.";
  }
});

async function loadMarketItem(name, regionId, saveToWatchlist = false) {
  const requestId = ++marketRequestId;
  marketHistoryRequestId += 1;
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
    <div class="market-history">
      <div class="market-history-heading">
        <div>
          <h3>30-day market pulse</h3>
          <p class="muted">Daily average and observed price range · EVE public market history</p>
        </div>
        <button id="load-market-history" class="secondary" type="button">Load chart</button>
      </div>
      <div id="market-history-content" aria-live="polite"></div>
    </div>
  `;
  document.querySelector("#save-market-item").addEventListener("click", () => {
    saveWatchlistItem(result);
  });
  document.querySelector("#load-market-history").addEventListener("click", () => {
    loadMarketHistory(result.typeId, result.regionId, result.itemName);
  });
}

async function loadMarketHistory(typeId, regionId, itemName) {
  const requestId = ++marketHistoryRequestId;
  const button = document.querySelector("#load-market-history");
  const container = document.querySelector("#market-history-content");
  if (!button || !container) return;
  button.disabled = true;
  container.textContent = "Reading 30 days of public market history…";

  try {
    const history = await window.minepireDesk.getMarketHistory(typeId, regionId);
    if (requestId !== marketHistoryRequestId) return;
    renderMarketHistory(container, history, itemName);
  } catch (error) {
    if (requestId === marketHistoryRequestId) {
      container.textContent = error.message;
    }
  } finally {
    if (requestId === marketHistoryRequestId && button.isConnected) {
      button.disabled = false;
    }
  }
}

function renderMarketHistory(container, history, itemName) {
  const points = history.points;
  if (!points.length) {
    container.innerHTML = '<p class="muted">No daily market history is available for this item and region.</p>';
    return;
  }

  const chart = { left: 70, right: 690, top: 16, bottom: 190 };
  const dataMinimum = Math.min(...points.map((point) => point.lowest));
  const dataMaximum = Math.max(...points.map((point) => point.highest));
  const padding = Math.max(Math.abs(dataMaximum) * 0.05, 1);
  const minimum = dataMinimum === dataMaximum
    ? Math.max(0, dataMinimum - padding)
    : dataMinimum;
  const maximum = dataMinimum === dataMaximum
    ? dataMaximum + padding
    : dataMaximum;
  const range = maximum - minimum;
  const x = (index) => points.length === 1
    ? (chart.left + chart.right) / 2
    : chart.left + (index / (points.length - 1)) * (chart.right - chart.left);
  const y = (price) => chart.bottom - ((price - minimum) / range) * (chart.bottom - chart.top);
  const coordinates = (key) => points
    .map((point, index) => `${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`);
  const high = coordinates("highest");
  const low = coordinates("lowest");
  const average = coordinates("average");
  const area = `${high.join(" ")} ${low.toReversed().join(" ")}`;
  const gridLines = Array.from({ length: 4 }, (_, index) => {
    const ratio = index / 3;
    const price = maximum - (ratio * (maximum - minimum));
    const gridY = chart.top + (ratio * (chart.bottom - chart.top));
    return `
      <line class="chart-gridline" x1="${chart.left}" y1="${gridY}" x2="${chart.right}" y2="${gridY}" />
      <text class="chart-axis-label" x="${chart.left - 10}" y="${gridY + 4}" text-anchor="end">${formatPrice(price)}</text>
    `;
  }).join("");
  const firstDate = points[0].date;
  const lastDate = points.at(-1).date;

  container.innerHTML = `
    <div class="market-history-meta">
      <span>${firstDate} — ${lastDate}</span>
      <span>${points.length} daily points</span>
      <span>Updated ${formatTimestamp(history.fetchedAt)}</span>
    </div>
    <div class="market-chart-scroll">
      <svg class="market-chart" viewBox="0 0 720 228" role="img"
        aria-label="Thirty-day price history for ${escapeHtml(itemName)}">
        <title>30-day price pulse for ${escapeHtml(itemName)}</title>
        <desc>Daily average price in mint, with observed high and low prices shown in gold and muted blue.</desc>
        ${gridLines}
        <polygon class="chart-range" points="${area}" />
        <polyline class="chart-high" points="${high.join(" ")}" />
        <polyline class="chart-low" points="${low.join(" ")}" />
        <polyline class="chart-average" points="${average.join(" ")}" />
        <text class="chart-date-label" x="${chart.left}" y="218">${firstDate}</text>
        <text class="chart-date-label" x="${chart.right}" y="218" text-anchor="end">${lastDate}</text>
      </svg>
    </div>
    <div class="market-chart-legend">
      <span><i class="legend-average"></i> Daily average</span>
      <span><i class="legend-high"></i> Daily high</span>
      <span><i class="legend-low"></i> Daily low</span>
    </div>
  `;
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
renderShoppingList();
restoreNavigationSettings();
restorePilotLabels();
loadRattingBoard();
