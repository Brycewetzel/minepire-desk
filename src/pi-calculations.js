const EXTRACTOR_DECAY_FACTOR = 0.012;
const EXTRACTOR_NOISE_FACTOR = 0.8;
const SECONDS_PER_DAY = 86400;

function calculateExtractorProgram(firstCycleYield, cycleTimeMinutes, programHours) {
  if (
    !Number.isSafeInteger(firstCycleYield)
    || firstCycleYield <= 0
    || !Number.isSafeInteger(cycleTimeMinutes)
    || cycleTimeMinutes < 5
    || cycleTimeMinutes > 1440
    || !Number.isFinite(programHours)
    || programHours <= 0
    || programHours > 168
  ) {
    throw new Error("Extractor yield, cycle length, or program duration is invalid.");
  }

  const cycleTimeSeconds = cycleTimeMinutes * 60;
  const cycles = Math.floor((programHours * 3600) / cycleTimeSeconds);
  if (cycles < 1) {
    throw new Error("The extractor program must be at least one full cycle long.");
  }

  const barWidth = cycleTimeSeconds / 900;
  const phaseShift = firstCycleYield ** 0.7;
  let totalUnits = 0;
  for (let cycle = 0; cycle < cycles; cycle += 1) {
    const t = (cycle + 0.5) * barWidth;
    const decayValue = firstCycleYield / (1 + t * EXTRACTOR_DECAY_FACTOR);
    const noise = Math.max(
      (
        Math.cos(phaseShift + t / 12)
        + Math.cos(phaseShift / 2 + t * 0.2)
        + Math.cos(t * 0.5)
      ) / 3,
      0,
    );
    totalUnits += Math.floor(barWidth * decayValue * (1 + EXTRACTOR_NOISE_FACTOR * noise));
  }

  return {
    cycles,
    totalUnits,
    unitsPerDay: (totalUnits / programHours) * 24,
  };
}

function calculatePiProduction(plan, catalog, volumesByTypeId = {}) {
  if (!plan || !catalog || !Array.isArray(catalog.recipes) || !Array.isArray(catalog.items)) {
    throw new Error("The official PI recipe catalog is not available.");
  }

  const targetTypeId = Number(plan.targetTypeId);
  const targetUnitsPerDay = Number(plan.targetUnitsPerDay);
  const factoryPlanetType = typeof plan.factoryPlanetType === "string"
    ? plan.factoryPlanetType.trim()
    : "";
  const maxColoniesPerPilot = Number(plan.maxColoniesPerPilot);
  const processorsPerFactoryColony = Number(plan.processorsPerFactoryColony);
  const haulingCapacityM3 = Number(plan.haulingCapacityM3);
  const additionalSetupCapital = Number(plan.additionalSetupCapital);
  const dailyOperatingCosts = Number(plan.dailyOperatingCosts);
  if (
    !Number.isSafeInteger(targetTypeId)
    || targetTypeId <= 0
    || !Number.isSafeInteger(targetUnitsPerDay)
    || targetUnitsPerDay < 1
    || targetUnitsPerDay > 1_000_000_000
    || !/^(Barren|Gas|Ice|Lava|Oceanic|Plasma|Storm|Temperate)$/.test(factoryPlanetType)
    || !Number.isSafeInteger(maxColoniesPerPilot)
    || maxColoniesPerPilot < 1
    || maxColoniesPerPilot > 6
    || !Number.isSafeInteger(processorsPerFactoryColony)
    || processorsPerFactoryColony < 1
    || processorsPerFactoryColony > 100
    || !Number.isFinite(haulingCapacityM3)
    || haulingCapacityM3 <= 0
    || !Number.isFinite(additionalSetupCapital)
    || additionalSetupCapital < 0
    || !Number.isFinite(dailyOperatingCosts)
    || dailyOperatingCosts < 0
  ) {
    throw new Error("Check the PI target, pilot capacity, factory capacity, hauling, and cost inputs.");
  }

  const recipeByOutput = new Map();
  for (const recipe of catalog.recipes) {
    if (
      !Number.isSafeInteger(recipe.schematicId)
      || !Number.isFinite(recipe.cycleTimeSeconds)
      || recipe.cycleTimeSeconds <= 0
      || recipe.cycleTimeSeconds > SECONDS_PER_DAY
      || !Array.isArray(recipe.inputs)
      || recipe.inputs.length === 0
      || !Array.isArray(recipe.outputs)
      || recipe.outputs.length !== 1
    ) {
      throw new Error("The official PI recipe catalog contains an invalid schematic.");
    }
    const output = recipe.outputs[0];
    if (
      !Number.isSafeInteger(output.typeId)
      || !Number.isSafeInteger(output.quantity)
      || output.quantity <= 0
      || recipeByOutput.has(output.typeId)
    ) {
      throw new Error("The official PI recipes contain an invalid or ambiguous product.");
    }
    recipeByOutput.set(output.typeId, recipe);
  }
  if (!recipeByOutput.has(targetTypeId)) {
    throw new Error("Choose a planetary product with an official production schematic.");
  }

  const itemsById = new Map(catalog.items.map((item) => [item.typeId, item]));
  const rawSources = new Map();
  const colonies = plan.colonies;
  if (!Array.isArray(colonies) || colonies.length === 0 || colonies.length > 100) {
    throw new Error("Add between 1 and 100 extraction colonies.");
  }
  const pilots = Array.isArray(plan.pilots)
    ? [...new Set(plan.pilots.map((name) => String(name).trim()).filter(Boolean))]
    : [];
  if (pilots.length === 0 || pilots.length > 20) {
    throw new Error("Enter between 1 and 20 pilot names for colony assignments.");
  }
  const pilotNames = new Set(pilots.map((name) => name.toLowerCase()));
  const pilotColonyCounts = new Map(pilots.map((name) => [name, 0]));
  const colonyResults = [];
  const assignedPlanets = new Set();
  let extractionSetupCapital = 0;

  for (const [index, colony] of colonies.entries()) {
    const pilot = typeof colony.pilot === "string" ? colony.pilot.trim() : "";
    const system = typeof colony.system === "string" ? colony.system.trim() : "";
    const planet = typeof colony.planet === "string" ? colony.planet.trim() : "";
    const typeId = Number(colony.typeId);
    const storageCapacityM3 = Number(colony.storageCapacityM3);
    const setupCapital = Number(colony.setupCapital);
    if (
      !pilotNames.has(pilot.toLowerCase())
      || !system
      || system.length > 100
      || !planet
      || planet.length > 100
      || !itemsById.has(typeId)
      || !Number.isFinite(storageCapacityM3)
      || storageCapacityM3 <= 0
      || !Number.isFinite(setupCapital)
      || setupCapital < 0
    ) {
      throw new Error(`Check pilot, system, planet, resource, storage, and setup cost for colony ${index + 1}.`);
    }
    const planetKey = `${pilot.toLowerCase()}:${system.toLowerCase()}:${planet.toLowerCase()}`;
    if (assignedPlanets.has(planetKey)) {
      throw new Error(`Pilot ${pilot} has more than one extraction colony assigned to ${system} / ${planet}.`);
    }
    assignedPlanets.add(planetKey);

    const extraction = calculateExtractorProgram(
      Number(colony.firstCycleYield),
      Number(colony.cycleTimeMinutes),
      Number(colony.programHours),
    );
    const source = rawSources.get(typeId) ?? {
      typeId,
      name: itemsById.get(typeId).name,
      unitsPerDay: 0,
    };
    source.unitsPerDay += extraction.unitsPerDay;
    rawSources.set(typeId, source);
    const assignedPilot = [...pilotColonyCounts.keys()].find(
      (name) => name.toLowerCase() === pilot.toLowerCase(),
    );
    pilotColonyCounts.set(assignedPilot, pilotColonyCounts.get(assignedPilot) + 1);
    extractionSetupCapital += setupCapital;

    const volume = volumesByTypeId[typeId];
    const programVolume = Number.isFinite(volume) && volume > 0
      ? extraction.totalUnits * volume
      : null;
    colonyResults.push({
      pilot,
      system,
      planet,
      resource: itemsById.get(typeId).name,
      typeId,
      cycles: extraction.cycles,
      totalUnits: extraction.totalUnits,
      unitsPerDay: extraction.unitsPerDay,
      storageLoadsPerProgram: programVolume === null
        ? null
        : Math.ceil(programVolume / storageCapacityM3),
      programVolumeM3: programVolume,
      setupCapital,
    });
  }
  const overloadedPilot = [...pilotColonyCounts].find(
    ([, colonyCount]) => colonyCount > maxColoniesPerPilot,
  );
  if (overloadedPilot) {
    throw new Error(
      `${overloadedPilot[0]} has more extraction colonies than the configured per-pilot capacity.`,
    );
  }

  const supplies = new Map([...rawSources].map(([typeId, source]) => [typeId, source.unitsPerDay]));
  function makeTarget(requestedUnits) {
    const rawRequirements = new Map();
    const intermediateSurplus = new Map();
    const stages = new Map();
    const visiting = new Set();

    function make(typeId, requested) {
      const recipe = recipeByOutput.get(typeId);
      if (!recipe) {
        rawRequirements.set(typeId, (rawRequirements.get(typeId) ?? 0) + requested);
        return requested;
      }
      if (visiting.has(typeId)) {
        throw new Error("The official PI recipe catalog contains a circular production chain.");
      }
      visiting.add(typeId);
      const output = recipe.outputs[0];
      const cycles = Math.ceil(requested / output.quantity);
      const produced = cycles * output.quantity;
      if (!Number.isSafeInteger(cycles) || !Number.isSafeInteger(produced)) {
        throw new Error("The requested PI production exceeds safe whole-number limits.");
      }
      const stage = stages.get(recipe.schematicId) ?? {
        schematicId: recipe.schematicId,
        name: recipe.name,
        cycleTimeSeconds: recipe.cycleTimeSeconds,
        facilityTypeIds: recipe.facilityTypeIds,
        outputTypeId: output.typeId,
        outputName: itemsById.get(output.typeId)?.name ?? recipe.name,
        outputPerCycle: output.quantity,
        requestedUnits: 0,
        cycles: 0,
        producedUnits: 0,
      };
      stage.requestedUnits += requested;
      stage.cycles += cycles;
      stage.producedUnits += produced;
      stages.set(recipe.schematicId, stage);
      if (typeId !== targetTypeId && produced > requested) {
        intermediateSurplus.set(
          typeId,
          (intermediateSurplus.get(typeId) ?? 0) + produced - requested,
        );
      }
      for (const input of recipe.inputs) {
        if (!Number.isSafeInteger(input.typeId) || !Number.isSafeInteger(input.quantity) || input.quantity <= 0) {
          throw new Error("The official PI recipe catalog contains an invalid input quantity.");
        }
        make(input.typeId, cycles * input.quantity);
      }
      visiting.delete(typeId);
      return produced;
    }

    const producedTargetUnits = make(targetTypeId, requestedUnits);
    const feasible = [...rawRequirements].every(([typeId, required]) =>
      required <= (supplies.get(typeId) ?? 0),
    );
    return {
      feasible,
      producedTargetUnits,
      rawRequirements,
      intermediateSurplus,
      stages,
    };
  }

  let low = 0;
  let high = targetUnitsPerDay;
  const requestedProduction = makeTarget(targetUnitsPerDay);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (makeTarget(middle).feasible) low = middle;
    else high = middle - 1;
  }
  const production = makeTarget(low);
  const rawMaterials = [...requestedProduction.rawRequirements].map(([typeId, requiredUnits]) => ({
    typeId,
    name: itemsById.get(typeId)?.name ?? `Type ${typeId}`,
    requiredUnits,
    availableUnits: supplies.get(typeId) ?? 0,
    surplusUnits: (supplies.get(typeId) ?? 0) - requiredUnits,
    actualRequiredUnits: production.rawRequirements.get(typeId) ?? 0,
  }));
  const rawSupplyShortfall = [...requestedProduction.rawRequirements].some(([typeId, required]) =>
    required > (supplies.get(typeId) ?? 0),
  );
  const facilityTypes = new Map((catalog.facilityTypes ?? []).map((type) => [type.typeId, type]));
  const stages = [...production.stages.values()].map((stage) => {
    const cyclesPerProcessor = Math.floor(SECONDS_PER_DAY / stage.cycleTimeSeconds);
    const processors = cyclesPerProcessor > 0
      ? Math.ceil(stage.cycles / cyclesPerProcessor)
      : Number.POSITIVE_INFINITY;
    const facilityType = stage.facilityTypeIds
      .map((typeId) => facilityTypes.get(typeId))
      .filter((type) =>
        typeof type?.name === "string" && type.name.startsWith(`${factoryPlanetType} `),
      )
      .toSorted((left, right) =>
        (left.basePrice ?? Number.POSITIVE_INFINITY)
          - (right.basePrice ?? Number.POSITIVE_INFINITY)
        || left.typeId - right.typeId,
      )[0];
    if (!facilityType) {
      throw new Error(
        `The ${factoryPlanetType} planet cannot run every recipe in this chain. Choose a compatible factory planet class.`,
      );
    }
    return {
      ...stage,
      processors,
      facility: {
        typeId: facilityType.typeId,
        name: facilityType.name,
        basePrice: Number.isFinite(facilityType.basePrice) ? facilityType.basePrice : null,
      },
    };
  });
  const totalProcessors = stages.reduce((sum, stage) => sum + stage.processors, 0);
  const factoryColonyCount = Math.ceil(totalProcessors / processorsPerFactoryColony);
  const factorySetupCapital = stages.reduce(
    (sum, stage) => sum + (
      Number.isFinite(stage.facility?.basePrice)
        ? stage.processors * stage.facility.basePrice
        : 0
    ),
    0,
  );
  const setupCapitalComplete = stages.every((stage) => Number.isFinite(stage.facility?.basePrice));
  const totalSetupCapital = extractionSetupCapital + factorySetupCapital + additionalSetupCapital;
  if (
    !Number.isFinite(factorySetupCapital)
    || !Number.isFinite(extractionSetupCapital)
    || !Number.isFinite(totalSetupCapital)
  ) {
    throw new Error("The setup capital total exceeds the supported number range.");
  }

  const pilotAllocations = [...pilotColonyCounts].map(([pilot, extractionColonies]) => ({
    pilot,
    extractionColonies,
    factoryColonies: 0,
    totalColonies: extractionColonies,
    capacity: maxColoniesPerPilot,
  }));
  let unassignedFactoryColonies = factoryColonyCount;
  const sortedPilots = pilotAllocations.toSorted(
    (left, right) => left.totalColonies - right.totalColonies || left.pilot.localeCompare(right.pilot),
  );
  for (const allocation of sortedPilots) {
    const slots = Math.max(0, allocation.capacity - allocation.totalColonies);
    const assigned = Math.min(slots, unassignedFactoryColonies);
    allocation.factoryColonies += assigned;
    allocation.totalColonies += assigned;
    unassignedFactoryColonies -= assigned;
  }
  const additionalPilotsNeeded = Math.ceil(unassignedFactoryColonies / maxColoniesPerPilot);
  if (unassignedFactoryColonies > 0) {
    pilotAllocations.push({
      pilot: `Additional pilots (${additionalPilotsNeeded})`,
      extractionColonies: 0,
      factoryColonies: unassignedFactoryColonies,
      totalColonies: unassignedFactoryColonies,
      capacity: `${additionalPilotsNeeded} × ${maxColoniesPerPilot}`,
    });
  }

  const rawVolumeM3 = [...production.rawRequirements].reduce((sum, [typeId, required]) => {
    const volume = volumesByTypeId[typeId];
    return sum + (Number.isFinite(volume) && volume > 0 ? required * volume : 0);
  }, 0);
  const intermediateVolumeM3 = [...production.intermediateSurplus].reduce((sum, [typeId, quantity]) => {
    const volume = volumesByTypeId[typeId];
    return sum + (Number.isFinite(volume) && volume > 0 ? quantity * volume : 0);
  }, 0);
  const targetVolume = volumesByTypeId[targetTypeId];
  const finishedVolumeM3 = Number.isFinite(targetVolume) && targetVolume > 0
    ? production.producedTargetUnits * targetVolume
    : null;
  const transportVolumeM3PerDay = rawVolumeM3
    + intermediateVolumeM3
    + (finishedVolumeM3 ?? 0);
  const hasMissingVolumes = [...production.rawRequirements.keys(), ...production.intermediateSurplus.keys(), targetTypeId]
    .some((typeId) => !Number.isFinite(volumesByTypeId[typeId]) || volumesByTypeId[typeId] <= 0);
  const transferLoadsPerDay = hasMissingVolumes
    ? null
    : Math.ceil(transportVolumeM3PerDay / haulingCapacityM3);

  return {
    targetTypeId,
    targetName: itemsById.get(targetTypeId)?.name ?? `Type ${targetTypeId}`,
    targetRequestedUnitsPerDay: targetUnitsPerDay,
    targetProducedUnitsPerDay: production.producedTargetUnits,
    targetShortfallUnitsPerDay: Math.max(0, targetUnitsPerDay - production.producedTargetUnits),
    rawSupplyShortfall,
    rawMaterials,
    extractionColonies: colonyResults,
    stages,
    totalProcessors,
    factoryColonyCount,
    totalColonies: colonies.length + factoryColonyCount,
    pilotAllocations,
    additionalPilotsNeeded,
    maxColoniesPerPilot,
    processorsPerFactoryColony,
    storageLoadsPerProgram: colonyResults.reduce(
      (sum, colony) => sum + (colony.storageLoadsPerProgram ?? 0),
      0,
    ),
    storageVolumeUnknown: colonyResults.some((colony) => colony.storageLoadsPerProgram === null),
    rawTransferVolumeM3PerDay: rawVolumeM3,
    finishedVolumeM3PerDay: finishedVolumeM3,
    intermediateSurplusVolumeM3PerDay: intermediateVolumeM3,
    transferVolumeM3PerDay: transportVolumeM3PerDay,
    transferLoadsPerDay,
    setupCapital: setupCapitalComplete ? totalSetupCapital : null,
    knownSetupCapital: totalSetupCapital,
    setupCapitalComplete,
    factorySetupCapital,
    additionalSetupCapital,
    dailyOperatingCosts,
  };
}

function calculateMarketCap(productionUnitsPerDay, averageDailyVolume, capPercent) {
  if (
    !Number.isSafeInteger(productionUnitsPerDay)
    || productionUnitsPerDay < 0
    || !Number.isFinite(averageDailyVolume)
    || averageDailyVolume < 0
    || !Number.isFinite(capPercent)
    || capPercent < 0
    || capPercent > 100
  ) {
    return null;
  }
  return Math.min(productionUnitsPerDay, Math.floor(averageDailyVolume * (capPercent / 100)));
}

function calculatePaybackDays(setupCapital, dailyGrossValue, dailyOperatingCosts = 0) {
  if (
    !Number.isFinite(setupCapital)
    || setupCapital < 0
    || !Number.isFinite(dailyGrossValue)
    || dailyGrossValue < 0
    || !Number.isFinite(dailyOperatingCosts)
    || dailyOperatingCosts < 0
  ) {
    return null;
  }
  const netDailyValue = dailyGrossValue - dailyOperatingCosts;
  if (netDailyValue <= 0) return null;
  const paybackDays = setupCapital / netDailyValue;
  return Number.isFinite(paybackDays) ? paybackDays : null;
}

const piCalculations = {
  calculateExtractorProgram,
  calculateMarketCap,
  calculatePaybackDays,
  calculatePiProduction,
};

if (typeof module !== "undefined") {
  module.exports = piCalculations;
} else {
  globalThis.MinepirePiCalculations = piCalculations;
}
