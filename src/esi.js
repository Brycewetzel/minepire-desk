const ESI_BASE = "https://esi.evetech.net/latest";
const MAX_MARKET_PAGES = 20;
const MARKET_REGIONS = new Set([10000002, 10000043, 10000032, 10000030, 10000042]);
const responseCache = new Map();
const { summarizeMarketOrders } = require("./calculations");

async function fetchEsiJson(path, options = {}) {
  const response = await fetch(`${ESI_BASE}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      "User-Agent": "Minepire Desk (github.com/Brycewetzel/minepire-desk; contact via GitHub issues)",
      ...options.headers,
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`EVE ESI returned HTTP ${response.status}. Please try again later.`);
  }

  try {
    return {
      data: await response.json(),
      date: response.headers.get("date"),
      headers: response.headers,
    };
  } catch {
    throw new Error("EVE ESI returned an unreadable response. Please try again later.");
  }
}

function cached(key, load) {
  const existing = responseCache.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    return existing.promise;
  }

  const promise = load().catch((error) => {
    responseCache.delete(key);
    throw error;
  });
  responseCache.set(key, { promise, expiresAt: Date.now() + 30000 });
  while (responseCache.size > 50) {
    responseCache.delete(responseCache.keys().next().value);
  }
  return promise;
}

async function resolveName(name, category) {
  const response = await fetchEsiJson("/universe/ids/?datasource=tranquility&language=en", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify([name]),
  });
  const matches = response.data[category] ?? [];
  const match = matches.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
  if (!match) {
    throw new Error(`No exact EVE ${category === "systems" ? "solar system" : "item"} match for "${name}".`);
  }
  return match;
}

function validateRegionId(regionId) {
  if (!Number.isSafeInteger(regionId) || !MARKET_REGIONS.has(regionId)) {
    throw new Error("Choose one of the supported EVE trade regions.");
  }
}

async function fetchMarketPage(regionId, typeId, page) {
  const path = `/markets/${regionId}/orders/?datasource=tranquility&order_type=all&type_id=${typeId}&page=${page}`;
  const response = await fetchEsiJson(path);
  const pages = Number(response.headers.get("x-pages")) || 1;
  return { orders: response.data, pages };
}

async function getMarketOrders(name, regionId) {
  validateRegionId(regionId);
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
    throw new Error("Enter an item name between 2 and 100 characters.");
  }

  const normalizedName = name.trim();
  return cached(`market:${regionId}:${normalizedName.toLowerCase()}`, async () => {
    const type = await resolveName(normalizedName, "inventory_types");
    const firstPage = await fetchMarketPage(regionId, type.id, 1);
    const pagesToFetch = Math.min(firstPage.pages, MAX_MARKET_PAGES);
    const orders = [...firstPage.orders];

    for (let page = 2; page <= pagesToFetch; page += 4) {
      const batch = Array.from(
        { length: Math.min(4, pagesToFetch - page + 1) },
        (_, offset) => fetchMarketPage(regionId, type.id, page + offset),
      );
      const results = await Promise.all(batch);
      results.forEach((result) => orders.push(...result.orders));
    }

    const summary = summarizeMarketOrders(orders);
    const fetchedAt = new Date().toISOString();

    return {
      typeId: type.id,
      itemName: type.name,
      regionId,
      lowestSell: summary.lowestSell,
      highestBuy: summary.highestBuy,
      sellOrderCount: summary.sellOrderCount,
      buyOrderCount: summary.buyOrderCount,
      partial: firstPage.pages > pagesToFetch,
      pagesFetched: pagesToFetch,
      pagesAvailable: firstPage.pages,
      fetchedAt,
      orders: summary.bestOrders,
    };
  });
}

async function getSystemRatting(name) {
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
    throw new Error("Enter a solar system name between 2 and 100 characters.");
  }
  const normalizedName = name.trim();
  return cached(`system:${normalizedName.toLowerCase()}`, async () => {
    const system = await resolveName(normalizedName, "systems");
    const killData = await fetchEsiJson("/universe/system_kills/?datasource=tranquility");
    const stats = killData.data.find((entry) => entry.system_id === system.id);
    if (!stats) {
      throw new Error(`No recent public activity data is available for ${system.name}.`);
    }
    return {
      systemId: system.id,
      systemName: system.name,
      npcKills: stats.npc_kills,
      shipKills: stats.ship_kills,
      podKills: stats.pod_kills,
      fetchedAt: killData.date ?? new Date().toISOString(),
    };
  });
}

async function getRattingBoard() {
  return cached("ratting-board", async () => {
    const killData = await fetchEsiJson("/universe/system_kills/?datasource=tranquility");
    const topSystems = killData.data
      .toSorted((left, right) => right.npc_kills - left.npc_kills)
      .slice(0, 20);
    const namesResponse = await fetchEsiJson("/universe/names/?datasource=tranquility", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(topSystems.map((entry) => entry.system_id)),
    });
    const namesById = new Map(namesResponse.data.map((entry) => [entry.id, entry.name]));

    return {
      fetchedAt: killData.date ?? new Date().toISOString(),
      systems: topSystems.map((entry) => ({
        systemId: entry.system_id,
        systemName: namesById.get(entry.system_id) ?? `System ${entry.system_id}`,
        npcKills: entry.npc_kills,
        shipKills: entry.ship_kills,
        podKills: entry.pod_kills,
      })),
    };
  });
}

module.exports = { getMarketOrders, getRattingBoard, getSystemRatting };
