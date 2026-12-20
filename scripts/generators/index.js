import { sceneGenerator } from "./scene.js";
import { actorGenerator } from "./actor.js";
import { itemGenerator } from "./item.js";
import { journalGenerator } from "./journal.js";

export const GENERATORS = { scene: sceneGenerator, actor: actorGenerator, item: itemGenerator, journal: journalGenerator };
