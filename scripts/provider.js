export class FoundryGPTProvider {
  constructor(settings) {
    this.settings = settings;
  }

  normalizeKey(key) {
    return String(key ?? "").trim();
  }

  async postJson(url, apiKey, body, timeoutMs = 180000) {
    const controller = typeof AbortController === "undefined" ? null : new AbortController();
    let timeout;
    if (controller) timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify(body),
        signal: controller?.signal
      });
    } catch (error) {
      if (error?.name === "AbortError") throw new Error("The AI request timed out before a response was received.");
      throw new Error("No response was received from the OpenAI API. Check the browser console and network connection; a browser policy may have blocked the request.", { cause: error });
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  async generateText(prompt, options = {}) {
    const apiKey = this.normalizeKey(this.settings.textApiKey);
    if (!apiKey) throw new Error("No text API key is configured.");
    if (!apiKey.startsWith("sk-")) throw new Error("The text API key does not look like an API key. Enter the secret key beginning with sk-, not a ChatGPT account password or browser-session token.");
    const model = this.settings.textModel;
    const response = await this.postJson(
      "https://api.openai.com/v1/chat/completions",
      apiKey,
      {
        model,
        temperature: options.temperature ?? 0.8,
        messages: [
          { role: "system", content: options.systemPrompt ?? "You are a concise, system-neutral Foundry VTT worldbuilding assistant. Return useful game-ready content." },
          { role: "user", content: prompt }
        ]
      }
    );
    if (!response.ok) {
      throw new Error(await this.describeError(response, "Text"));
    }
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("The text API returned no content.");
    return text;
  }

  async generateImage(prompt, options = {}) {
    const apiKey = this.normalizeKey(this.settings.imageApiKey);
    if (!apiKey) throw new Error("No image API key is configured.");
    if (!apiKey.startsWith("sk-")) throw new Error("The image API key does not look like an API key.");
    const response = await this.postJson(
      "https://api.openai.com/v1/images/generations",
      apiKey,
      { model: this.settings.imageModel, prompt, n: 1, size: options.size ?? "1024x1024" }
    );
    if (!response.ok) {
      throw new Error(await this.describeError(response, "Image"));
    }
    const data = await response.json();
    if (data.data?.[0]?.b64_json) return { b64: data.data[0].b64_json };
    if (data.data?.[0]?.url) return { url: data.data[0].url };
    throw new Error("The image API returned no image.");
  }

  async describeError(response, kind) {
    let detail = response.statusText || "No error details were provided.";
    let code;
    try {
      const data = await response.json();
      detail = data.error?.message || detail;
      code = data.error?.code || data.error?.type;
    } catch (_error) {
      // Some HTTP errors have no JSON body.
    }
    const requestId = response.headers?.get("x-request-id");
    const metadata = [code && `code: ${code}`, requestId && `request ID: ${requestId}`].filter(Boolean).join("; ");
    return `${kind} API error ${response.status}: ${detail}${metadata ? ` (${metadata})` : ""}`;
  }
}
