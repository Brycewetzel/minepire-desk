const ESI_BASE = "https://esi.evetech.net/latest";
const MAX_MARKET_PAGES = 20;
const MAX_APPRAISAL_PAGES = 5;
const MAX_APPRAISAL_ITEMS = 20;
const MAX_ROUTE_SYSTEMS = 60;
const DEFAULT_CACHE_TTL_MS = 30000;
const MARKET_REGIONS = new Set([10000002, 10000043, 10000032, 10000030, 10000042]);
const responseCache = new Map();
const {
  calculateMarketOrderEstimate,
  calculateLightYearDistance,
  summarizeMarketHistory,
  summarizeMarketOrders,
} = require("./calculations");

async function fetchEsiJson(path, options = {}) {
  let response;
  try {
    response = await fetch(`${ESI_BASE}${path}`, {
      ...options,
      headers: {
        Accept: "application/json",
        "User-Agent": "Minepire Desk (github.com/Brycewetzel/minepire-desk; contact via GitHub issues)",
        ...options.headers,
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error.name === "TimeoutError") {
      throw new Error("The EVE ESI request timed out. Please try again.");
    }
    if (error.name === "TypeError") {
      throw new Error("Could not connect to EVE ESI. Check your internet connection and try again.");
    }
    throw error;
  }

  if (response.status === 420 || response.status === 429) {
    const retryAfter = Number(response.headers.get("retry-after"));
    const retryMessage = Number.isFinite(retryAfter) && retryAfter > 0
      ? ` Try again in about ${Math.ceil(retryAfter)} seconds.`
      : " Please wait a little before trying again.";
    throw new Error(`EVE ESI is rate-limiting requests.${retryMessage}`);
  }
  if (!response.ok) {
    throw new Error(`EVE ESI returned HTTP ${response.status}. Please try again later.`);
  }

  try {
    const expires = Date.parse(response.headers.get("expires") ?? "");
    const responseDate = Date.parse(response.headers.get("date") ?? "");
    const cacheLifetime = Number.isFinite(expires)
      ? Math.max(0, expires - (Number.isFinite(responseDate) ? responseDate : Date.now()))
      : DEFAULT_CACHE_TTL_MS;
    return {
      data: await response.json(),
      date: response.headers.get("date"),
      headers: response.headers,
      expiresAt: Date.now() + cacheLifetime,
    };
  } catch {
    throw new Error("EVE ESI returned an unreadable response. Please try again later.");
  }
}

function cached(key, load) {
  const existing = responseCache.get(key);
  if (existing && (existing.pending || existing.expiresAt > Date.now())) {
    return existing.promise;
  }

  const entry = { promise: null, expiresAt: Number.POSITIVE_INFINITY, pending: true };
  entry.promise = Promise.resolve()
    .then(load)
    .then(({ value, expiresAt }) => {
      entry.pending = false;
      entry.expiresAt = Number.isFinite(expiresAt)
        ? expiresAt
        : Date.now() + DEFAULT_CACHE_TTL_MS;
      return value;
    })
    .catch((error) => {
      if (responseCache.get(key) === entry) {
        responseCache.delete(key);
      }
      throw error;
    });
  responseCache.set(key, entry);
  while (responseCache.size > 50) {
    const oldestResolved = [...responseCache].find(([, candidate]) => !candidate.pending);
    responseCache.delete(oldestResolved?.[0] ?? responseCache.keys().next().value);
  }
  return entry.promise;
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
  return { entry: match, expiresAt: response.expiresAt };
}

async function getUniverseNames(typeIds) {
  if (
    !Array.isArray(typeIds)
    || typeIds.length === 0
    || typeIds.length > 500
    || !typeIds.every((typeId) => Number.isSafeInteger(typeId) && typeId > 0)
  ) {
    throw new Error("Choose between 1 and 500 valid EVE item IDs.");
  }

  const uniqueIds = [...new Set(typeIds)].sort((left, right) => left - right);
  return cached(`universe-names:${uniqueIds.join(",")}`, async () => {
    const response = await fetchEsiJson("/universe/names/?datasource=tranquility", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(uniqueIds),
    });
    if (!Array.isArray(response.data)) {
      throw new Error("EVE ESI returned invalid universe-name data. Please try again later.");
    }
    const names = new Map(
      response.data
        .filter((entry) =>
          entry
          && entry.category === "inventory_type"
          && Number.isSafeInteger(entry.id)
          && typeof entry.name === "string",
        )
        .map((entry) => [entry.id, entry.name]),
    );
    return { value: names, expiresAt: response.expiresAt };
  });
}

async function getUniverseTypeDetails(typeIds) {
  if (
    !Array.isArray(typeIds)
    || typeIds.length === 0
    || typeIds.length > 100
    || !typeIds.every((typeId) => Number.isSafeInteger(typeId) && typeId > 0)
  ) {
    throw new Error("Choose between 1 and 100 valid EVE item IDs.");
  }

  const uniqueIds = [...new Set(typeIds)];
  const details = [];
  for (let start = 0; start < uniqueIds.length; start += 4) {
    const batch = await Promise.all(uniqueIds.slice(start, start + 4).map(async (typeId) => {
      const result = await cached(`universe-type:${typeId}`, async () => {
        const response = await fetchEsiJson(
          `/universe/types/${typeId}/?datasource=tranquility`,
        );
        if (
          !response.data
          || response.data.type_id !== typeId
          || typeof response.data.name !== "string"
          || response.data.name.length === 0
          || !Number.isFinite(response.data.volume)
          || response.data.volume <= 0
        ) {
          throw new Error(`EVE ESI returned invalid item-type data for item ${typeId}.`);
        }
        return {
          value: {
            typeId,
            name: response.data.name,
            volume: response.data.volume,
          },
          expiresAt: response.expiresAt,
        };
      });
      return result;
    }));
    details.push(...batch);
  }
  return details;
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
  return { orders: response.data, pages, expiresAt: response.expiresAt };
}

async function getMarketOrders(name, regionId) {
  validateRegionId(regionId);
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
    throw new Error("Enter an item name between 2 and 100 characters.");
  }

  const normalizedName = name.trim();
  return cached(`market:${regionId}:${normalizedName.toLowerCase()}`, async () => {
    const resolved = await resolveName(normalizedName, "inventory_types");
    const type = resolved.entry;
    const firstPage = await fetchMarketPage(regionId, type.id, 1);
    let expiresAt = Math.min(resolved.expiresAt, firstPage.expiresAt);
    const pagesToFetch = Math.min(firstPage.pages, MAX_MARKET_PAGES);
    const orders = [...firstPage.orders];

    for (let page = 2; page <= pagesToFetch; page += 4) {
      const batch = Array.from(
        { length: Math.min(4, pagesToFetch - page + 1) },
        (_, offset) => fetchMarketPage(regionId, type.id, page + offset),
      );
      const results = await Promise.all(batch);
      results.forEach((result) => {
        orders.push(...result.orders);
        expiresAt = Math.min(expiresAt, result.expiresAt);
      });
    }

    const summary = summarizeMarketOrders(orders);
    const fetchedAt = new Date().toISOString();

    return {
      value: {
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
      },
      expiresAt,
    };
  });
}

async function getMarketHistory(typeId, regionId) {
  validateRegionId(regionId);
  if (!Number.isSafeInteger(typeId) || typeId <= 0) {
    throw new Error("Choose a valid EVE item before requesting market history.");
  }

  return cached(`history:${regionId}:${typeId}`, async () => {
    const response = await fetchEsiJson(
      `/markets/${regionId}/history/?datasource=tranquility&type_id=${typeId}`,
    );
    if (!Array.isArray(response.data)) {
      throw new Error("EVE ESI returned invalid market history. Please try again later.");
    }

    return {
      value: {
        typeId,
        regionId,
        fetchedAt: response.date ?? new Date().toISOString(),
        points: summarizeMarketHistory(response.data),
      },
      expiresAt: response.expiresAt,
    };
  });
}

async function getMarketAppraisal(items, regionId, side) {
  validateRegionId(regionId);
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_APPRAISAL_ITEMS) {
    throw new Error(`Appraisal needs between 1 and ${MAX_APPRAISAL_ITEMS} different items.`);
  }
  if (side !== "buy" && side !== "sell") {
    throw new Error("Choose whether you are buying from sell orders or selling to buy orders.");
  }

  const normalizedItems = items.map((item) => {
    if (
      !item
      || typeof item.name !== "string"
      || item.name.trim().length < 2
      || item.name.trim().length > 100
      || !Number.isSafeInteger(item.quantity)
      || item.quantity <= 0
    ) {
      throw new Error("Every appraisal item needs a valid EVE item name and positive whole-number quantity.");
    }
    return { name: item.name.trim(), quantity: item.quantity };
  });
  const cacheKey = `appraisal:${regionId}:${side}:${normalizedItems
    .map((item) => `${item.name.toLowerCase()}=${item.quantity}`)
    .join("|")}`;

  return cached(cacheKey, async () => {
    const lookup = await fetchEsiJson("/universe/ids/?datasource=tranquility&language=en", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalizedItems.map((item) => item.name)),
    });
    const types = lookup.data.inventory_types ?? [];
    const typesByName = new Map(types.map((type) => [type.name.toLowerCase(), type]));
    const expiresAt = { value: lookup.expiresAt };
    const queue = normalizedItems.map((item) => ({
      ...item,
      type: typesByName.get(item.name.toLowerCase()),
    }));

    async function appraiseItem(item) {
      if (!item.type) {
        return {
          name: item.name,
          quantity: item.quantity,
          typeId: null,
          unitPrice: null,
          total: null,
          matchedTotal: 0,
          matchedQuantity: 0,
          unfilledQuantity: item.quantity,
          error: "No exact EVE item match.",
          partial: false,
        };
      }

      const firstPage = await fetchMarketPage(regionId, item.type.id, 1);
      const pagesFetched = Math.min(firstPage.pages, MAX_APPRAISAL_PAGES);
      const orders = [...firstPage.orders];
      expiresAt.value = Math.min(expiresAt.value, firstPage.expiresAt);

      for (let page = 2; page <= pagesFetched; page += 4) {
        const pages = Array.from(
          { length: Math.min(4, pagesFetched - page + 1) },
          (_, offset) => fetchMarketPage(regionId, item.type.id, page + offset),
        );
        const results = await Promise.all(pages);
        for (const result of results) {
          orders.push(...result.orders);
          expiresAt.value = Math.min(expiresAt.value, result.expiresAt);
        }
      }

      const estimate = calculateMarketOrderEstimate(orders, item.quantity, side);
      const orderSide = side === "buy" ? "sell" : "buy";
      return {
        name: item.type.name,
        quantity: item.quantity,
        typeId: item.type.id,
        unitPrice: estimate.averagePrice,
        total: estimate.total,
        matchedTotal: estimate.matchedTotal,
        matchedQuantity: estimate.matchedQuantity,
        unfilledQuantity: estimate.unfilledQuantity,
        error: estimate.matchedQuantity === 0
          ? `No ${orderSide} orders found.`
          : estimate.unfilledQuantity > 0
            ? `${estimate.unfilledQuantity} units have no matching ${orderSide} order in the sampled pages.`
            : null,
        partial: firstPage.pages > pagesFetched,
        pagesFetched,
        pagesAvailable: firstPage.pages,
      };
    }

    const results = [];
    for (let start = 0; start < queue.length; start += 4) {
      const batch = await Promise.all(queue.slice(start, start + 4).map(appraiseItem));
      results.push(...batch);
    }

    const pricedItems = results.filter((item) => item.total !== null);
    const hasIncompleteItems = pricedItems.length !== results.length;
    return {
      value: {
        regionId,
        side,
        fetchedAt: new Date().toISOString(),
        results,
        total: hasIncompleteItems
          ? null
          : pricedItems.reduce((sum, item) => sum + item.total, 0),
        pricedSubtotal: results.reduce((sum, item) => sum + item.matchedTotal, 0),
        unpricedCount: results.filter((item) => item.unfilledQuantity > 0).length,
      },
      expiresAt: expiresAt.value,
    };
  });
}

async function getSystemRatting(name) {
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
    throw new Error("Enter a solar system name between 2 and 100 characters.");
  }
  const normalizedName = name.trim();
  return cached(`system:${normalizedName.toLowerCase()}`, async () => {
    const resolved = await resolveName(normalizedName, "systems");
    const system = resolved.entry;
    const killData = await fetchEsiJson("/universe/system_kills/?datasource=tranquility");
    const stats = killData.data.find((entry) => entry.system_id === system.id);
    if (!stats) {
      throw new Error(`No recent public activity data is available for ${system.name}.`);
    }
    return {
      value: {
        systemId: system.id,
        systemName: system.name,
        npcKills: stats.npc_kills,
        shipKills: stats.ship_kills,
        podKills: stats.pod_kills,
        fetchedAt: killData.date ?? new Date().toISOString(),
      },
      expiresAt: Math.min(resolved.expiresAt, killData.expiresAt),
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
      value: {
        fetchedAt: killData.date ?? new Date().toISOString(),
        systems: topSystems.map((entry) => ({
          systemId: entry.system_id,
          systemName: namesById.get(entry.system_id) ?? `System ${entry.system_id}`,
          npcKills: entry.npc_kills,
          shipKills: entry.ship_kills,
          podKills: entry.pod_kills,
        })),
      },
      expiresAt: Math.min(killData.expiresAt, namesResponse.expiresAt),
    };
  });
}

async function getNavigationRoute(originName, destinationName) {
  for (const [label, name] of [["origin", originName], ["destination", destinationName]]) {
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
      throw new Error(`Enter a ${label} solar system name between 2 and 100 characters.`);
    }
  }

  const origin = originName.trim();
  const destination = destinationName.trim();
  const cacheKey = `route:${origin.toLowerCase()}:${destination.toLowerCase()}`;
  return cached(cacheKey, async () => {
    const [resolvedOrigin, resolvedDestination] = await Promise.all([
      resolveName(origin, "systems"),
      resolveName(destination, "systems"),
    ]);
    const routeResponse = await fetchEsiJson(
      `/route/${resolvedOrigin.entry.id}/${resolvedDestination.entry.id}/?datasource=tranquility&flag=shortest`,
    );
    if (
      !Array.isArray(routeResponse.data)
      || routeResponse.data.length === 0
      || routeResponse.data.length > MAX_ROUTE_SYSTEMS
      || !routeResponse.data.every((systemId) => Number.isSafeInteger(systemId) && systemId > 0)
    ) {
      throw new Error(
        `EVE ESI returned an invalid route or one longer than ${MAX_ROUTE_SYSTEMS} systems.`,
      );
    }

    const systemBatches = [];
    for (let start = 0; start < routeResponse.data.length; start += 4) {
      systemBatches.push(routeResponse.data.slice(start, start + 4));
    }
    const systemGroupsPromise = (async () => {
      const groups = [];
      for (const batch of systemBatches) {
        groups.push(await Promise.all(batch.map(async (systemId) => {
          const response = await fetchEsiJson(
            `/universe/systems/${systemId}/?datasource=tranquility`,
          );
          const system = response.data;
          const position = system?.position;
          if (
            !system
            || typeof system.name !== "string"
            || !position
            || ![position.x, position.y, position.z].every(Number.isFinite)
          ) {
            throw new Error("EVE ESI returned invalid solar-system map data. Please try again later.");
          }
          return {
            systemId,
            name: system.name,
            position: [position.x, position.y, position.z],
            securityStatus: Number.isFinite(system.security_status)
              ? system.security_status
              : null,
            expiresAt: response.expiresAt,
          };
        })));
      }
      return groups;
    })();
    const [systemGroups, killResponse] = await Promise.all([
      systemGroupsPromise,
      fetchEsiJson("/universe/system_kills/?datasource=tranquility"),
    ]);
    const systems = systemGroups.flat();
    const systemsById = new Map(systems.map((system) => [system.systemId, system]));
    if (!Array.isArray(killResponse.data)) {
      throw new Error("EVE ESI returned invalid system-activity data. Please try again later.");
    }
    const killsById = new Map(
      killResponse.data.map((entry) => [entry.system_id, entry]),
    );
    const routeSystems = routeResponse.data.map((systemId, index) => {
      const system = systemsById.get(systemId);
      const kills = killsById.get(systemId);
      const next = systemsById.get(routeResponse.data[index + 1]);
      return {
        systemId,
        name: system.name,
        position: system.position,
        securityStatus: system.securityStatus,
        npcKills: kills?.npc_kills ?? null,
        shipKills: kills?.ship_kills ?? null,
        podKills: kills?.pod_kills ?? null,
        distanceToNextLy: next
          ? calculateLightYearDistance(system.position, next.position)
          : null,
      };
    });

    return {
      value: {
        origin: resolvedOrigin.entry.name,
        destination: resolvedDestination.entry.name,
        directDistanceLy: calculateLightYearDistance(
          routeSystems[0].position,
          routeSystems.at(-1).position,
        ),
        systems: routeSystems,
        fetchedAt: killResponse.date ?? new Date().toISOString(),
      },
      expiresAt: Math.min(
        resolvedOrigin.expiresAt,
        resolvedDestination.expiresAt,
        routeResponse.expiresAt,
        killResponse.expiresAt,
        ...systems.map((system) => system.expiresAt),
      ),
    };
  });
}

module.exports = {
  getMarketAppraisal,
  getMarketHistory,
  getMarketOrders,
  getNavigationRoute,
  getRattingBoard,
  getSystemRatting,
  getUniverseNames,
  getUniverseTypeDetails,
};
