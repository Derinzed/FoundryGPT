export class FoundryGPTStorage {
  static async ensureFolders() {
    if (!globalThis.FilePicker) return;
    for (const path of [
      "modules/FoundryGPT/Generated",
      "modules/FoundryGPT/Generated/Images",
      "modules/FoundryGPT/Generated/Descriptions",
      "modules/FoundryGPT/Generated/Chats"
    ]) {
      try { await FilePicker.browse("data", path); } catch (_error) { /* The folder may be created by upload. */ }
    }
  }

  static safeName(name) {
    return String(name || "generated").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "").slice(0, 80) || "generated";
  }

  static async saveText(category, name, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const fileName = `${this.safeName(name)}-${Date.now()}.txt`;
    const target = `modules/FoundryGPT/Generated/${category}`;
    if (globalThis.FilePicker?.upload) {
      await FilePicker.upload("data", target, new File([blob], fileName, { type: blob.type }), {});
    }
    return `${target}/${fileName}`;
  }

  static async saveGeneratedImage(name, image) {
    let blob;
    if (image.b64) {
      const bytes = Uint8Array.from(atob(image.b64), character => character.charCodeAt(0));
      blob = new Blob([bytes], { type: "image/png" });
    } else if (image.url) {
      const response = await fetch(image.url);
      if (!response.ok) throw new Error("Could not download the generated image.");
      blob = await response.blob();
    } else {
      throw new Error("No generated image data was provided.");
    }
    const fileName = `${this.safeName(name)}-${Date.now()}.png`;
    const target = "modules/FoundryGPT/Generated/Images";
    if (!globalThis.FilePicker?.upload) throw new Error("Foundry FilePicker is unavailable.");
    await FilePicker.upload("data", target, new File([blob], fileName, { type: "image/png" }), {});
    return `${target}/${fileName}`;
  }
}
