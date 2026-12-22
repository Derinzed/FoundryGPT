import { createProceduralWorld, enrichWorld } from "./world.js";

export function bindWorldControls(app, dependencies) {
  const { getGenerator, resolveInputs, provider, reviewPrompt, startGeneration, finishGeneration } = dependencies;
  app.element.querySelector('[name="worldJournal"]')?.addEventListener("change", event => {
    app.worldJournalId = event.currentTarget.value;
  });
  app.element.querySelector('[data-action="create-world"]')?.addEventListener("click", async () => {
    try {
      if (!app.disableLists) await app.applyOptionSelections();
      app.override = app.element.querySelector('[name="override"]')?.value ?? "";
      const generator = getGenerator(app.type);
      const { lists, selectedOptions } = resolveInputs(generator, app.optionValues, app.disableLists);
      startGeneration();
      try {
        const journal = await createProceduralWorld({
          generator, options: selectedOptions, lists, listRanges: app.listRanges, override: app.override,
          onProgress: (phase, completed, total) => {
            const status = app.element?.querySelector("[data-generation-status]");
            if (status) { status.hidden = false; status.textContent = `${phase}: ${completed}/${total}.`; }
          }
        });
        app.worldJournalId = journal.id;
        ui.notifications.info(`Created procedural world "${journal.name}". Review its pages before starting AI generation.`);
        if (journal.flags.FoundryGPT.world.variationShortfalls) {
          ui.notifications.warn(`${journal.flags.FoundryGPT.world.variationShortfalls} reference tiles have fewer variations than requested because enabled alternatives were unavailable. Review their pages.`);
        }
        journal.sheet.render(true);
        app.render(true);
      } finally {
        finishGeneration();
      }
    } catch (error) {
      console.error("FoundryGPT | Procedural world creation failed", error);
      ui.notifications.error(`FoundryGPT procedural world creation failed: ${error.message}`);
    }
  });
  app.element.querySelector('[data-action="enrich-world"]')?.addEventListener("click", async () => {
    try {
      const journal = game.journal.get(app.element.querySelector('[name="worldJournal"]')?.value);
      if (!journal) throw new Error("Select a procedural world journal first.");
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Generate world descriptions?" },
        content: "<p><strong>Warning:</strong> large worlds can take a very long time and consume a lot of tokens and money. Journal content will be sent to your configured text provider. Completed locations are saved and can be resumed after interruption.</p>"
      });
      if (!confirmed) return;
      startGeneration();
      try {
        const result = await enrichWorld(journal, {
          provider: provider(),
          reviewPrompt: game.settings.get("FoundryGPT", "reviewPreparedPrompt") ? prompt => reviewPrompt("World", prompt) : null,
          onProgress: (completed, total) => {
            const status = app.element?.querySelector("[data-generation-status]");
            if (status) { status.hidden = false; status.textContent = `World locations completed: ${completed}/${total}.`; }
          }
        });
        if (result) ui.notifications.info(`World generation complete: ${result.completed}/${result.total} locations.`);
      } finally {
        finishGeneration();
      }
    } catch (error) {
      console.error("FoundryGPT | World generation failed", error);
      ui.notifications.error(`FoundryGPT world generation failed: ${error.message}. Retry the same journal to resume.`);
    }
  });
}

export function addWorldSceneButtons(app, html, openScene) {
  const root = html?.querySelectorAll ? html : html?.[0] ?? app.element;
  const document = app.document;
  if (!root || !document) return;
  const journal = document.documentName === "JournalEntryPage" ? document.parent : document;
  if (!journal?.flags?.FoundryGPT?.world || journal.isOwner === false) return;
  const pages = document.documentName === "JournalEntryPage" ? [document] : (journal.pages.contents ?? []);
  for (const page of pages) {
    if (!page.flags?.FoundryGPT?.worldLocation) continue;
    const containers = document === page ? [root] : root.querySelectorAll(`.journal-entry-page[data-page-id="${CSS.escape(page.id)}"]`);
    for (const container of containers) {
      if (container.querySelector(".foundrygpt-world-scene")) continue;
      const button = globalThis.document.createElement("button");
      button.type = "button";
      button.className = "foundrygpt-world-scene";
      button.textContent = journal.flags.FoundryGPT.world.generator.output.rules.sections.sceneButton;
      button.addEventListener("click", () => openScene(page));
      container.append(button);
    }
  }
}

export function worldSceneRequest(page) {
  const content = page.text.content.replace(/<\/(?:p|div|li|h[1-6])\s*>|<br\s*\/?>/gi, "$&\n");
  const text = new DOMParser().parseFromString(content, "text/html").body.textContent;
  return `Create a location-scale battlemap based on this location and its NPCs:\n${page.name}\n${text}`;
}

export async function linkWorldScene(pageUuid, result) {
  if (!pageUuid || !result?.document?.uuid) return;
  const page = await fromUuid(pageUuid);
  if (!page || page.isOwner === false) throw new Error("The scene was created, but the world location is no longer editable.");
  await page.update({ "text.content": `${page.text.content}<p>@UUID[${result.document.uuid}]{Open generated scene}</p>` });
}
