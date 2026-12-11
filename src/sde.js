const SDE_BASE = "https://sde.evetech.net/tranquility";
const SDE_TIMEOUT_MS = 20000;
const MAX_SDE_CATALOG_BYTES = 2_000_000;
let planetaryCatalog;
let planetaryCatalogExpiresAt = 0;

async function fetchSde(url, accept = "application/json") {
  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== "https:" || parsedUrl.hostname !== "sde.evetech.net") {
    throw new Error("The official EVE SDE returned an untrusted data URL.");
  }

  let response;
  try {
    response = await fetch(parsedUrl, {
      headers: { Accept: accept, "User-Agent": "Minepire Desk (github.com/Brycewetzel/minepire-desk)" },
      signal: AbortSignal.timeout(SDE_TIMEOUT_MS),
    });
  } catch (error) {
    if (error.name === "TimeoutError") {
      throw new Error("The official EVE SDE request timed out. Please try again.");
    }
    if (error.name === "TypeError") {
      throw new Error("Could not connect to the official EVE SDE. Check your internet connection.");
    }
    throw error;
  }
  if (!response.ok) {
    throw new Error(`The official EVE SDE returned HTTP ${response.status}. Please try again later.`);
  }
  return response;
}

function parseJsonLines(text) {
  return text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
}

async function getPlanetaryCatalog() {
  if (planetaryCatalog && planetaryCatalogExpiresAt > Date.now()) {
    return planetaryCatalog;
  }

  const latestResponse = await fetchSde(`${SDE_BASE}/latest/`);
  const latest = await latestResponse.json();
  const release = latest.release;
  if (
    typeof release !== "string"
    || !/^\d{8}T\d{6}Z$/.test(release)
    || !latest.tables?.planetSchematics?.jsonl?.url
    || !latest.tables?.types?.record?.urlTemplate
  ) {
    throw new Error("The official EVE SDE returned an unsupported planetary-data catalog.");
  }

  const schematicUrl = new URL(latest.tables.planetSchematics.jsonl.url);
  if (
    schematicUrl.protocol !== "https:"
    || schematicUrl.hostname !== "sde.evetech.net"
    || !schematicUrl.pathname.startsWith(`/tranquility/${release}/`)
  ) {
    throw new Error("The official EVE SDE returned an invalid planetary schematic URL.");
  }
  const schematicsResponse = await fetchSde(schematicUrl.toString(), "application/jsonlines+json");
  const schematicText = await schematicsResponse.text();
  if (schematicText.length > MAX_SDE_CATALOG_BYTES) {
    throw new Error("The official PI recipe catalog exceeded the supported size.");
  }

  let schematics;
  try {
    schematics = parseJsonLines(schematicText);
  } catch {
    throw new Error("The official EVE SDE returned malformed PI recipe data.");
  }
  if (
    schematics.length === 0
    || !schematics.every((schematic) =>
      Number.isSafeInteger(schematic.schematicID)
      && typeof schematic.name?.en === "string"
      && Number.isFinite(schematic.cycleTime)
      && schematic.cycleTime > 0
      && Array.isArray(schematic.types)
      && schematic.types.length >= 2
      && Array.isArray(schematic.pins)
      && schematic.pins.length > 0
      && schematic.pins.every((typeId) => Number.isSafeInteger(typeId) && typeId > 0)
      && schematic.types.every((entry) =>
        Number.isSafeInteger(entry.typeID)
        && entry.typeID > 0
        && typeof entry.isInput === "boolean"
        && Number.isSafeInteger(entry.quantity)
        && entry.quantity > 0,
      ),
    )
  ) {
    throw new Error("The official EVE SDE returned incomplete PI recipe data.");
  }

  const typeIds = [...new Set(schematics.flatMap((schematic) =>
    [...schematic.types.map((entry) => entry.typeID), ...schematic.pins],
  ))];
  const { getUniverseNames } = require("./esi");
  const namesById = await getUniverseNames(typeIds);
  const recipes = schematics.map((schematic) => ({
    schematicId: schematic.schematicID,
    name: schematic.name.en,
    cycleTimeSeconds: schematic.cycleTime,
    facilityTypeIds: schematic.pins,
    inputs: schematic.types
      .filter((entry) => entry.isInput)
      .map((entry) => ({
        typeId: entry.typeID,
        name: namesById.get(entry.typeID) ?? null,
        quantity: entry.quantity,
      })),
    outputs: schematic.types
      .filter((entry) => !entry.isInput)
      .map((entry) => ({
        typeId: entry.typeID,
        name: namesById.get(entry.typeID) ?? null,
        quantity: entry.quantity,
      })),
  }));
  if (recipes.some((recipe) =>
    recipe.inputs.some((entry) => !entry.name)
    || recipe.outputs.length !== 1
    || recipe.outputs.some((entry) => !entry.name)
    || !Array.isArray(recipe.facilityTypeIds)
    || recipe.facilityTypeIds.length === 0,
  )) {
    throw new Error("The current SDE recipe catalog is missing required PI commodity or facility data.");
  }

  const facilityTypeIds = [...new Set(recipes.flatMap((recipe) => recipe.facilityTypeIds))];
  const typesTable = latest.tables.types.record.urlTemplate;
  const facilityTemplate = new URL(typesTable.replace("{key}", "1"));
  if (
    facilityTemplate.protocol !== "https:"
    || facilityTemplate.hostname !== "sde.evetech.net"
    || !facilityTemplate.pathname.startsWith(`/tranquility/${release}/types/`)
  ) {
    throw new Error("The official EVE SDE returned an invalid facility-data URL.");
  }
  const facilityTypes = [];
  for (let start = 0; start < facilityTypeIds.length; start += 4) {
    const batch = await Promise.all(facilityTypeIds.slice(start, start + 4).map(async (typeId) => {
      const url = typesTable.replace("{key}", String(typeId));
      const response = await fetchSde(url);
      const type = await response.json();
      return {
        typeId,
        name: namesById.get(typeId) ?? null,
        basePrice: Number.isFinite(type.basePrice) && type.basePrice >= 0
          ? type.basePrice
          : null,
      };
    }));
    facilityTypes.push(...batch);
  }
  if (facilityTypes.some((type) => !type.name)) {
    throw new Error("The current SDE facility catalog is missing required facility names.");
  }

  const outputs = new Set(recipes.flatMap((recipe) => recipe.outputs.map((entry) => entry.typeId)));
  const inputIds = new Set(recipes.flatMap((recipe) => recipe.inputs.map((entry) => entry.typeId)));
  const items = [...new Set([...outputs, ...inputIds])]
    .map((typeId) => ({ typeId, name: namesById.get(typeId) }))
    .filter((item) => item.name)
    .sort((left, right) => left.name.localeCompare(right.name));
  const catalog = {
    release,
    buildNumber: latest.buildNumber,
    releaseDate: latest.releaseDate,
    recipes,
    items,
    rawMaterials: items.filter((item) => inputIds.has(item.typeId) && !outputs.has(item.typeId)),
    facilityTypes,
  };
  planetaryCatalog = catalog;
  planetaryCatalogExpiresAt = Date.now() + 60 * 60 * 1000;
  return catalog;
}

module.exports = { getPlanetaryCatalog };
