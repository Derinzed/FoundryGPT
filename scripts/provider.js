export class FoundryGPTProvider {
  constructor(settings) {
    this.settings = settings;
  }

  async generateText(prompt, options = {}) {
    if (!this.settings.textApiKey) throw new Error("No text API key is configured.");
    const model = this.settings.textModel;
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.settings.textApiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: options.temperature ?? 0.8,
        messages: [
          { role: "system", content: "You are a concise, system-neutral Foundry VTT worldbuilding assistant. Return useful game-ready content." },
          { role: "user", content: prompt }
        ]
      })
    });
    if (!response.ok) throw new Error(`Text API error ${response.status}: ${await this.extractError(response)}`);
    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() ?? "";
  }

  async generateImage(prompt) {
    if (!this.settings.imageApiKey) throw new Error("No image API key is configured.");
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.settings.imageApiKey}`
      },
      body: JSON.stringify({ model: this.settings.imageModel, prompt, n: 1, size: "1024x1024" })
    });
    if (!response.ok) throw new Error(`Image API error ${response.status}: ${await this.extractError(response)}`);
    const data = await response.json();
    if (data.data?.[0]?.b64_json) return { b64: data.data[0].b64_json };
    if (data.data?.[0]?.url) return { url: data.data[0].url };
    throw new Error("The image API returned no image.");
  }

  async extractError(response) {
    try {
      const data = await response.json();
      return data.error?.message ?? JSON.stringify(data);
    } catch (_error) {
      return response.statusText;
    }
  }
}
