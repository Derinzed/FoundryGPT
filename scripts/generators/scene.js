import { generationFolder, parseDocument, SHARED_SLOTS } from "./common.js";

export const sceneDefinition = {
  lines: [
    "Design a tabletop role-playing game map using these selected details.",
    "Terrain: {sceneRegion}.", "Location type: {sceneLocation}.", "Time of day: {sceneTime}.",
    "Weather: {sceneWeather}.", "Atmosphere: {sceneMood}.", ...SHARED_SLOTS
  ],
  options: [{
    id: "sceneScale", label: "Scene scale", default: "location",
    choices: ["world", "region", "city", "location"]
  }, {
    id: "locationKind", label: "Location category", choices: ["Building", "Ship", "Outdoor"],
    when: { sceneScale: "location" }
  }],
  listOverrides: { sceneLocation: { when: { sceneScale: "location" } } },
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
  prepare(generator, options, _selections, { disableLists = false } = {}) {
    const sceneScale = disableLists ? "requested" : options.sceneScale ?? "location";
    if (!disableLists && !Object.hasOwn(generator.output.sceneScales, sceneScale)) throw new Error(`Unknown scene scale: ${sceneScale}`);
    return {
      sceneScale, sceneScaleDetail: disableLists
        ? "a top-down map at the scale and of the subject described in the user request"
        : generator.output.sceneScales[sceneScale],
      imageOptions: { size: "auto" },
      imageInstructions: "Choose a landscape, portrait, or square map shape appropriate to the request, following any requested orientation."
    };
  },
  parse(text) {
    const result = parseDocument(text, "Generated Scene");
    return { ...result, imageDescription: text.replace(/^.*?SCENE:\s*/is, "") };
  },
  async create({ generator, name, imagePath }) {
    const image = new Image();
    image.src = imagePath;
    try {
      await image.decode();
    } catch (error) {
      throw new Error("FoundryGPT could not read the generated scene image dimensions.", { cause: error });
    }
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("The generated scene image has invalid dimensions.");
    await Scene.create({
      name, folder: await generationFolder("Scene"), img: imagePath, background: { src: imagePath }, padding: generator.output.rules.padding,
      width: image.naturalWidth, height: image.naturalHeight,
      grid: { type: CONST.GRID_TYPES[generator.output.rules.grid.toUpperCase()] }
    });
    ui.notifications.info(`FoundryGPT created scene "${name}".`);
  }
};
