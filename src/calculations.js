const LIGHT_YEAR_IN_METERS = 9.4607304725808e15;

function calculatePayout(quantity, unitPrice, payoutPercent) {
  if (![quantity, unitPrice, payoutPercent].every(Number.isFinite)) return null;
  if (quantity < 0 || unitPrice < 0 || payoutPercent < 0 || payoutPercent > 100) return null;
  return quantity * unitPrice * (payoutPercent / 100);
}

function calculateLightYearDistance(left, right) {
  if (
    !Array.isArray(left)
    || !Array.isArray(right)
    || left.length !== 3
    || right.length !== 3
    || ![...left, ...right].every(Number.isFinite)
  ) {
    return null;
  }
  const distanceMeters = Math.hypot(
    left[0] - right[0],
    left[1] - right[1],
    left[2] - right[2],
  );
  return distanceMeters / LIGHT_YEAR_IN_METERS;
}

function parsePilotNames(text, maxNames = 250) {
  if (typeof text !== "string" || text.length > 20000) {
    throw new Error("The local scan paste must be text under 20,000 characters.");
  }

  const pilots = new Map();
  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const name = rawLine.trim().replace(/^[•*-]\s*/, "");
    if (!name) continue;
    if (name.length < 2 || name.length > 100 || /[\u0000-\u001f]/.test(name)) {
      throw new Error(`Pilot name on line ${index + 1} is invalid.`);
    }
    const key = name.toLowerCase();
    if (!pilots.has(key)) pilots.set(key, name);
    if (pilots.size > maxNames) {
      throw new Error(`The local scan is limited to ${maxNames} unique pilot names.`);
    }
  }
  return [...pilots.values()];
}

function summarizeMarketOrders(orders) {
  const sellOrders = orders.filter((order) => !order.is_buy_order);
  const buyOrders = orders.filter((order) => order.is_buy_order);
  const lowestSell = sellOrders.reduce(
    (lowest, order) => Math.min(lowest, order.price),
    Number.POSITIVE_INFINITY,
  );
  const highestBuy = buyOrders.reduce(
    (highest, order) => Math.max(highest, order.price),
    Number.NEGATIVE_INFINITY,
  );

  return {
    lowestSell: Number.isFinite(lowestSell) ? lowestSell : null,
    highestBuy: Number.isFinite(highestBuy) ? highestBuy : null,
    sellOrderCount: sellOrders.length,
    buyOrderCount: buyOrders.length,
    bestOrders: [
      ...sellOrders.toSorted((left, right) => left.price - right.price).slice(0, 5),
      ...buyOrders.toSorted((left, right) => right.price - left.price).slice(0, 5),
    ],
  };
}

function calculateMarketOrderEstimate(orders, quantity, side) {
  if (
    !Array.isArray(orders)
    || !Number.isSafeInteger(quantity)
    || quantity <= 0
    || (side !== "buy" && side !== "sell")
  ) {
    return null;
  }

  const isBuyOrder = side === "sell";
  const eligible = orders
    .filter((order) =>
      order.is_buy_order === isBuyOrder
      && Number.isFinite(order.price)
      && order.price >= 0
      && Number.isSafeInteger(order.volume_remain)
      && order.volume_remain > 0,
    )
    .toSorted((left, right) =>
      isBuyOrder ? right.price - left.price : left.price - right.price,
    );

  let remaining = quantity;
  let matchedTotal = 0;
  for (const order of eligible) {
    const matched = Math.min(remaining, order.volume_remain);
    matchedTotal += matched * order.price;
    remaining -= matched;
    if (remaining === 0) break;
  }

  const matchedQuantity = quantity - remaining;
  return {
    matchedQuantity,
    unfilledQuantity: remaining,
    matchedTotal,
    averagePrice: matchedQuantity > 0 ? matchedTotal / matchedQuantity : null,
    total: remaining === 0 ? matchedTotal : null,
  };
}

function summarizeMarketHistory(history, asOf = new Date()) {
  if (!Array.isArray(history) || Number.isNaN(asOf.getTime())) return [];

  const today = asOf.toISOString().slice(0, 10);
  const firstDay = new Date(`${today}T00:00:00.000Z`);
  firstDay.setUTCDate(firstDay.getUTCDate() - 29);
  const cutoff = firstDay.toISOString().slice(0, 10);

  return history
    .filter((entry) =>
      entry
      && typeof entry.date === "string"
      && /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
      && entry.date >= cutoff
      && entry.date <= today
      && Number.isFinite(entry.average)
      && Number.isFinite(entry.highest)
      && Number.isFinite(entry.lowest)
      && entry.average >= 0
      && entry.highest >= 0
      && entry.lowest >= 0,
    )
    .toSorted((left, right) => left.date.localeCompare(right.date))
    .slice(-30)
    .map((entry) => ({
      date: entry.date,
      average: entry.average,
      highest: entry.highest,
      lowest: entry.lowest,
      volume: Number.isSafeInteger(entry.volume) ? entry.volume : 0,
      orderCount: Number.isSafeInteger(entry.order_count) ? entry.order_count : 0,
    }));
}

function parseInventoryText(text, maxItems = 20) {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new Error("Paste an inventory list with an item name and quantity on each line.");
  }
  if (text.length > 20000) {
    throw new Error("The inventory paste is too large. Keep it under 20,000 characters.");
  }

  const parsed = new Map();
  const invalidLines = [];
  const quantityPattern = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;
  const patterns = [
    { expression: /^(.+?)\t+([\d,]+)$/, quantityFirst: false },
    { expression: /^(.+?)\s+[x×]\s*([\d,]+)$/i, quantityFirst: false },
    { expression: /^([\d,]+)\s*[x×]\s+(.+)$/i, quantityFirst: true },
    { expression: /^(.+?)\s+([\d,]+)$/, quantityFirst: false },
    { expression: /^([\d,]+)\s+(.+)$/, quantityFirst: true },
  ];

  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line) continue;

    let name;
    let quantityText;
    for (const { expression, quantityFirst } of patterns) {
      const match = line.match(expression);
      if (match) {
        name = quantityFirst ? match[2] : match[1];
        quantityText = quantityFirst ? match[1] : match[2];
        break;
      }
    }

    const normalizedName = name?.trim();
    if (!normalizedName || !quantityPattern.test(quantityText ?? "")) {
      invalidLines.push(index + 1);
      continue;
    }

    const quantity = Number(quantityText.replaceAll(",", ""));
    if (
      !Number.isSafeInteger(quantity)
      || quantity <= 0
      || normalizedName.length < 2
      || normalizedName.length > 100
    ) {
      invalidLines.push(index + 1);
      continue;
    }

    const key = normalizedName.toLowerCase();
    const existing = parsed.get(key);
    const total = (existing?.quantity ?? 0) + quantity;
    if (!Number.isSafeInteger(total)) {
      invalidLines.push(index + 1);
      continue;
    }
    parsed.set(key, { name: existing?.name ?? normalizedName, quantity: total });
  }

  if (invalidLines.length) {
    throw new Error(
      `Could not read line${invalidLines.length === 1 ? "" : "s"} ${invalidLines.join(", ")}. Use “Item name<TAB>quantity” or “Item name x quantity”.`,
    );
  }
  if (parsed.size === 0) {
    throw new Error("No valid items were found in the inventory paste.");
  }
  if (parsed.size > maxItems) {
    throw new Error(`Appraisal supports up to ${maxItems} different items per paste.`);
  }

  return [...parsed.values()];
}

if (typeof module !== "undefined") {
  module.exports = {
    calculateMarketOrderEstimate,
    calculateLightYearDistance,
    calculatePayout,
    parsePilotNames,
    parseInventoryText,
    summarizeMarketHistory,
    summarizeMarketOrders,
  };
} else {
  globalThis.MinepireCalculations = {
    calculateMarketOrderEstimate,
    calculateLightYearDistance,
    calculatePayout,
    parsePilotNames,
    parseInventoryText,
    summarizeMarketHistory,
    summarizeMarketOrders,
  };
}
