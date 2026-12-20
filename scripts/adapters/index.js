import { pf2eAdapter } from "./pf2e.js";

const ADAPTERS = { pf2e: pf2eAdapter };

export function getSystemAdapter(systemId, actorType) {
  return actorType === "npc" && Object.hasOwn(ADAPTERS, systemId) ? ADAPTERS[systemId] : null;
}
