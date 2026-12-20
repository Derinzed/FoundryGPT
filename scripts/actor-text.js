export function getActorTextField(actor, path, field) {
  if (!/^system(?:\.[A-Za-z_$][\w$]*)+$/.test(path) || path.split(".").some(part => ["__proto__", "prototype", "constructor"].includes(part))) {
    throw new Error(`Configure a valid actor ${field} field path under system in FoundryGPT settings.`);
  }
  if (actor.isOwner === false) throw new Error(`You do not have permission to update "${actor.name}".`);
  const value = foundry.utils.getProperty(actor, path);
  if (typeof value !== "string") throw new Error(`Actor "${actor.name}" has no text ${field} field at "${path}". Configure the correct field in FoundryGPT settings.`);
  return value;
}

export async function appendActorNotes(actor, path, html) {
  const previous = getActorTextField(actor, path, "notes");
  await actor.update({ [path]: `${previous}${html}` });
}
