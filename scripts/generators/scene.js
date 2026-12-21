import { generationFolder, parseDocument } from "./common.js";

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
    const scene = await Scene.create({
      name, folder: await generationFolder("Scene"), img: imagePath, background: { src: imagePath }, padding: generator.output.rules.padding,
      width: image.naturalWidth, height: image.naturalHeight,
      grid: { type: CONST.GRID_TYPES[generator.output.rules.grid.toUpperCase()] }
    });
    ui.notifications.info(`FoundryGPT created scene "${name}".`);
    return scene;
  }
};
