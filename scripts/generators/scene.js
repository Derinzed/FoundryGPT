import { parseDocument, SHARED_SLOTS } from "./common.js";

export const sceneDefinition = {
  lines: [
    "Design a tabletop role-playing game map using these selected details.",
    "Setting genre: {sceneWorld}.", "Region: {sceneRegion}.", "Location type: {sceneLocation}.",
    "Settlement type: {sceneSettlement}.", "Terrain: {sceneTerrain}.", "Time of day: {sceneTime}.",
    "Weather: {sceneWeather}.", "Atmosphere: {sceneMood}.", ...SHARED_SLOTS
  ],
  options: [{
    id: "sceneScale", label: "Scene scale", default: "location",
    choices: ["world", "region", "city", "location"]
  }, {
    id: "locationKind", label: "Location type", sourceList: "sceneLocationKind",
    when: { sceneScale: "location" }
  }],
  listOverrides: { sceneLocation: { when: { sceneScale: "location" }, prompt: "Surrounding setting: {sceneLocation}." } },
  extraLists: [["Building", "sceneBuildingType"], ["Ship", "sceneShipType"], ["Outdoor", "sceneOutdoorType"]]
    .map(([kind, key]) => ({ key, prompt: `${kind} type: {${key}}.`, when: { sceneScale: "location", locationKind: kind } })),
  outputDefaults: {
    textPrompt: "Describe a {sceneScale}-scale TTRPG map: {sceneScaleDetail}. The selected scale determines the main subject; treat other list selections as surrounding context. This must be a usable map, not a landscape picture or character portrait. Return a concise map prompt beginning with SCENE: and name it.",
    imagePrompt: "Create a {sceneScale}-scale TTRPG map: {sceneScaleDetail}. Use a straight-down, overhead map view, not a perspective illustration, landscape picture, or character portrait. No text, labels, characters, or tokens. The selected scale determines the main subject.\n{selectedPrompt}\nMap details: {description}",
    rules: { padding: 0, grid: "square" },
    sceneScales: {
      world: "a top-down cartographic world map showing continents and oceans",
      region: "a top-down regional map showing geography and terrain",
      city: "a top-down city map showing streets, buildings, and districts",
      location: "a top-down playable tactical battlemap of a specific location with navigable spaces"
    }
  }
};

export const sceneGenerator = {
  prepare(generator, options) {
    const sceneScale = options.sceneScale ?? "location";
    if (!Object.hasOwn(generator.output.sceneScales, sceneScale)) throw new Error(`Unknown scene scale: ${sceneScale}`);
    return { sceneScale, sceneScaleDetail: generator.output.sceneScales[sceneScale] };
  },
  parse(text) {
    const result = parseDocument(text, "Generated Scene");
    return { ...result, imageDescription: text.replace(/^.*?SCENE:\s*/is, "") };
  },
  async create({ generator, name, imagePath }) {
    await Scene.create({
      name, img: imagePath, background: { src: imagePath }, padding: generator.output.rules.padding,
      grid: { type: CONST.GRID_TYPES[generator.output.rules.grid.toUpperCase()] }
    });
    ui.notifications.info(`FoundryGPT created scene "${name}".`);
  }
};
