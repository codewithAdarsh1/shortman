import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

const GEMINI_VOICES = [
  { id: "Puck", label: "Puck", description: "Upbeat, energetic explainer", provider: "gemini" },
  { id: "Kore", label: "Kore", description: "Clear, crisp narrator", provider: "gemini" },
  { id: "Charon", label: "Charon", description: "Deep, documentary tone", provider: "gemini" },
  { id: "Fenrir", label: "Fenrir", description: "Bold, punchy storyteller", provider: "gemini" },
  { id: "Zephyr", label: "Zephyr", description: "Warm, calm presenter", provider: "gemini" },
];

const DEFAULT_ELEVENLABS_VOICES = [
  { id: "JBFqnCBsd6RMkjVDRZzb", label: "George", description: "Warm British storyteller", provider: "elevenlabs" },
  { id: "21m00Tcm4TlvDq8ikWAM", label: "Rachel", description: "Calm, clear narration", provider: "elevenlabs" },
  { id: "pNInz6obpgDQGcFmaJgB", label: "Adam", description: "Deep viral explainer", provider: "elevenlabs" },
  { id: "EXAVITQu4vr4xnSDxMaL", label: "Sarah", description: "Soft, engaging host", provider: "elevenlabs" },
];

const ALLOWED_POSES = [
  "wave", "point", "walk", "run", "think", "celebrate",
  "shocked", "typing", "present", "shrug", "climb", "look",
];
const ALLOWED_PROPS = [
  "chart_up", "chart_down", "globe", "rocket", "lightbulb",
  "laptop", "phone", "money", "lightning", "clock",
  "trophy", "news", "brain", "heart", "target",
];
const ALLOWED_CAMERAS = ["static", "zoom_in", "pan_left", "pan_right", "bounce"];
const ALLOWED_SFX = ["whoosh", "pop", "ding", "boom", "type", "rise", "applause", "swoosh"];
const ALLOWED_MOODS = ["curious", "excited", "dramatic", "funny", "calm"];

function safeJsonParse(raw: string): unknown {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(unfenced);
  } catch {
    const startObj = unfenced.indexOf("{");
    const startArr = unfenced.indexOf("[");
    const start =
      startObj === -1 ? startArr : startArr === -1 ? startObj : Math.min(startObj, startArr);
    if (start === -1) throw new Error("No JSON payload returned by model.");
    const end = unfenced[start] === "[" ? unfenced.lastIndexOf("]") : unfenced.lastIndexOf("}");
    if (end <= start) throw new Error("Malformed JSON payload returned by model.");
    return JSON.parse(unfenced.slice(start, end + 1));
  }
}

function getErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return "Unexpected server error.";
}

function getErrorStatus(err: unknown): number {
  if (err && typeof err === "object" && "status" in err && typeof err.status === "number") {
    return err.status;
  }
  return 500;
}

type AiProviderId = "gemini" | "groq" | "openai" | "custom";

function getGroqKey(): string {
  return (process.env.GROQ_API_KEY || "").trim();
}

function getOpenAIKey(): string {
  return (process.env.OPENAI_API_KEY || "").trim();
}

function getCustomConfig(): { baseUrl: string; apiKey: string; model: string; label: string } | null {
  const apiKey = (
    process.env.CUSTOM_AI_API_KEY ||
    process.env.OPENCODE_API_KEY ||
    process.env.OPENROUTER_API_KEY ||
    ""
  ).trim();
  const baseUrl = (process.env.CUSTOM_AI_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!apiKey || !baseUrl) return null;
  if (!/^https?:\/\//i.test(baseUrl)) return null;
  let label = "custom endpoint";
  try {
    label = new URL(baseUrl).hostname;
  } catch {
    label = "custom endpoint";
  }
  const model = (process.env.CUSTOM_AI_MODEL || "openai/gpt-4o-mini").trim();
  return { baseUrl, apiKey, model, label };
}

function resolveExternalProvider(provider: AiProviderId): {
  baseUrl: string;
  apiKey: string;
  model: string;
  name: string;
  envHint: string;
} {
  if (provider === "groq") {
    return {
      baseUrl: "https://api.groq.com/openai/v1",
      apiKey: getGroqKey(),
      model: (process.env.GROQ_MODEL || "llama-3.3-70b-versatile").trim(),
      name: "Groq",
      envHint: "GROQ_API_KEY",
    };
  }
  if (provider === "openai") {
    return {
      baseUrl: "https://api.openai.com/v1",
      apiKey: getOpenAIKey(),
      model: (process.env.OPENAI_MODEL || "gpt-4o-mini").trim(),
      name: "OpenAI",
      envHint: "OPENAI_API_KEY",
    };
  }
  const custom = getCustomConfig();
  return {
    baseUrl: custom?.baseUrl || "",
    apiKey: custom?.apiKey || "",
    model: custom?.model || "openai/gpt-4o-mini",
    name: custom ? `Custom (${custom.label})` : "OpenCode / Custom API",
    envHint: "CUSTOM_AI_BASE_URL + CUSTOM_AI_API_KEY",
  };
}

async function callOpenAICompatibleChat(
  provider: Exclude<AiProviderId, "gemini">,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const cfg = resolveExternalProvider(provider);
  if (!cfg.apiKey || !cfg.baseUrl) {
    const err = new Error(
      `${cfg.name} is not configured. Add ${cfg.envHint} in Settings > Secrets.`
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    const err = new Error(
      `${cfg.name} error (${response.status}): ${bodyText.slice(0, 200) || response.statusText}`
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    const err = new Error(`${cfg.name} returned an empty response.`) as Error & { status?: number };
    err.status = 502;
    throw err;
  }
  return text;
}

function normalizeProvider(raw: unknown): AiProviderId {
  if (raw === "groq" || raw === "openai" || raw === "custom") return raw;
  return "gemini";
}

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/api/config", (_req, res) => {
  const custom = getCustomConfig();
  res.json({
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    elevenlabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_API_KEY.trim()),
    groqConfigured: Boolean(getGroqKey()),
    openaiConfigured: Boolean(getOpenAIKey()),
    customAiConfigured: Boolean(custom),
    customAiLabel: custom?.label || undefined,
  });
});

app.get("/api/voices", async (_req, res) => {
  const elevenKey = process.env.ELEVENLABS_API_KEY?.trim();
  let elevenVoices = DEFAULT_ELEVENLABS_VOICES;

  if (elevenKey) {
    try {
      const response = await fetch("https://api.elevenlabs.io/v1/voices", {
        headers: { "xi-api-key": elevenKey },
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          voices?: Array<{ voice_id: string; name: string; labels?: { description?: string; accent?: string; use_case?: string } }>;
        };
        if (Array.isArray(data.voices) && data.voices.length > 0) {
          elevenVoices = data.voices.slice(0, 12).map((v) => ({
            id: v.voice_id,
            label: v.name,
            description: v.labels?.description || v.labels?.use_case || v.labels?.accent || "ElevenLabs voice",
            provider: "elevenlabs",
          }));
        }
      }
    } catch {
      // Keep curated ElevenLabs defaults if listing fails
    }
  }

  res.json({
    geminiVoices: GEMINI_VOICES,
    elevenlabsVoices: elevenVoices,
    elevenlabsConfigured: Boolean(elevenKey),
  });
});

app.post("/api/trends", async (req, res) => {
  const provider = normalizeProvider(req.body?.provider);
  const categoryRaw = typeof req.body?.category === "string" ? req.body.category.trim() : "All";
  const category = categoryRaw || "All";
  const customQuery = typeof req.body?.query === "string" ? req.body.query.trim().slice(0, 120) : "";

  const scope = customQuery
    ? `trending stories and viral topics right now related to "${customQuery}"`
    : category === "All"
      ? "top breaking and viral trending topics across the internet right now (tech, AI, science, world news, culture, and sports)"
      : `top trending and viral stories on the internet right now in the "${category}" category`;

  const prompt = `Provide 6 compelling ${scope} suitable for short animated stickman explainer videos. Return ONLY a valid JSON array (no markdown commentary) where each object has:
- "title": catchy 5-9 word headline
- "category": one short category name (e.g. "Tech & AI", "Science", "World News", "Culture", "Sports", "Finance")
- "summary": 1-2 crisp sentences explaining what is happening right now
- "hook": a punchy 1-sentence opening line for a short stickman explainer video
- "suggestedStyle": one of "classic_noir", "minimal_ink", "whiteboard", "colorful", "retro_tv", "pixel", "amber_noir", "meme"
- "suggestedMood": one of "curious", "excited", "dramatic", "funny", "calm"`;

  try {
    let rawOutput = "[]";
    const citations: Array<{ url: string; title?: string }> = [];

    if (provider === "gemini") {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        res.status(503).json({
          error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to search live trends.",
        });
        return;
      }
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Search the web for the 6 most interesting ${scope}. ${prompt}`,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const seenUrls = new Set<string>();
      for (const step of interaction.steps ?? []) {
        if (step.type === "model_output") {
          for (const block of step.content ?? []) {
            if (block.type === "text") {
              for (const ann of block.annotations ?? []) {
                if (ann.type === "url_citation" && ann.url && !seenUrls.has(ann.url)) {
                  seenUrls.add(ann.url);
                  citations.push({ url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }
      rawOutput = interaction.output_text ?? "[]";
    } else {
      rawOutput = await callOpenAICompatibleChat(
        provider,
        "You are a viral trend researcher for animated explainer videos. Always respond strictly with a valid JSON array.",
        prompt
      );
    }

    const parsed = safeJsonParse(rawOutput);
    const items = Array.isArray(parsed) ? parsed : [];

    const trends = items.slice(0, 8).map((item, idx) => {
      const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      const source = citations[idx] ?? citations[0];
      return {
        id: `trend-${Date.now()}-${idx}`,
        title: typeof obj.title === "string" && obj.title.trim() ? obj.title.trim() : `Trending Topic ${idx + 1}`,
        category: typeof obj.category === "string" && obj.category.trim() ? obj.category.trim() : category,
        summary: typeof obj.summary === "string" ? obj.summary.trim() : "",
        hook: typeof obj.hook === "string" ? obj.hook.trim() : "",
        suggestedStyle: typeof obj.suggestedStyle === "string" ? obj.suggestedStyle : "whiteboard",
        suggestedMood: typeof obj.suggestedMood === "string" ? obj.suggestedMood : "curious",
        sourceUrl: source?.url,
        sourceTitle: source?.title,
      };
    });

    res.json({
      trends,
      sources: citations.slice(0, 10),
      provider,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Trends error:", err);
    res.status(getErrorStatus(err) >= 400 ? getErrorStatus(err) : 500).json({
      error: getErrorMessage(err),
    });
  }
});

app.post("/api/direct", async (req, res) => {
  const provider = normalizeProvider(req.body?.provider);
  const topic = typeof req.body?.topic === "string" ? req.body.topic.trim().slice(0, 300) : "";
  const summary = typeof req.body?.summary === "string" ? req.body.summary.trim().slice(0, 600) : "";
  const styleId = typeof req.body?.styleId === "string" ? req.body.styleId : "whiteboard";
  const sceneCount = Math.min(7, Math.max(3, Number(req.body?.sceneCount) || 5));

  if (!topic) {
    res.status(400).json({ error: "Please provide a topic or trend headline to direct." });
    return;
  }

  const systemInstruction = `You are StickDirector, an expert short-form animated stickman video director inspired by fast, punchy whiteboard and minimal-line explainer videos.
Create a crisp, engaging ${sceneCount}-scene storyboard designed for voiceover narration.
Rules:
- Each scene narration must be short, conversational, and spoken in 3 to 5 seconds (10 to 18 words per scene).
- The caption is a bold 3 to 6 word visual takeaway matching the scene.
- Pick varied poses (${ALLOWED_POSES.join(", ")}), props (${ALLOWED_PROPS.join(", ")}), camera moves (${ALLOWED_CAMERAS.join(", ")}), SFX (${ALLOWED_SFX.join(", ")}), and moods (${ALLOWED_MOODS.join(", ")}).
- End with a punchy takeaway or question that keeps viewers thinking.
- Output strictly valid JSON with keys: "title", "hook", "category", "scenes" (array of { heading, narration, caption, durationSec, pose, secondaryPose, hasPartner, prop, camera, sfx, mood }).`;

  const userPrompt = `Direct a ${sceneCount}-scene stickman video in style "${styleId}" about:\nTopic: ${topic}\n${summary ? `Context: ${summary}` : ""}`;

  try {
    let rawText = "{}";

    if (provider === "gemini") {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        res.status(503).json({
          error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate scripts.",
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: systemInstruction,
        input: userPrompt,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              hook: { type: "string" },
              category: { type: "string" },
              scenes: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    heading: { type: "string" },
                    narration: { type: "string" },
                    caption: { type: "string" },
                    durationSec: { type: "number" },
                    pose: { type: "string", enum: ALLOWED_POSES },
                    secondaryPose: { type: "string", enum: ALLOWED_POSES },
                    hasPartner: { type: "boolean" },
                    prop: { type: "string", enum: ALLOWED_PROPS },
                    camera: { type: "string", enum: ALLOWED_CAMERAS },
                    sfx: { type: "string", enum: ALLOWED_SFX },
                    mood: { type: "string", enum: ALLOWED_MOODS },
                  },
                  required: [
                    "heading",
                    "narration",
                    "caption",
                    "durationSec",
                    "pose",
                    "prop",
                    "camera",
                    "sfx",
                    "mood",
                  ],
                },
              },
            },
            required: ["title", "hook", "category", "scenes"],
          },
        },
        store: false,
      });

      rawText = interaction.output_text ?? "{}";
    } else {
      rawText = await callOpenAICompatibleChat(provider, systemInstruction, userPrompt);
    }

    const raw = safeJsonParse(rawText) as Record<string, unknown>;
    const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
    const scenes = rawScenes.map((s, idx) => {
      const obj = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
      const narration = typeof obj.narration === "string" ? obj.narration.trim() : "";
      const words = narration.split(/\s+/).filter(Boolean).length;
      const estimatedDuration = Math.max(3.2, Math.min(8, Math.round((words / 2.6 + 0.9) * 10) / 10));
      const givenDuration = typeof obj.durationSec === "number" ? obj.durationSec : estimatedDuration;
      return {
        id: `scene-${Date.now()}-${idx}`,
        heading: typeof obj.heading === "string" && obj.heading.trim() ? obj.heading.trim() : `Scene ${idx + 1}`,
        narration,
        caption: typeof obj.caption === "string" && obj.caption.trim() ? obj.caption.trim() : narration.slice(0, 36),
        durationSec: Math.max(2.8, Math.min(9, Math.round(Math.max(givenDuration, estimatedDuration * 0.85) * 10) / 10)),
        pose: ALLOWED_POSES.includes(String(obj.pose)) ? String(obj.pose) : "present",
        secondaryPose: ALLOWED_POSES.includes(String(obj.secondaryPose)) ? String(obj.secondaryPose) : "look",
        hasPartner: Boolean(obj.hasPartner),
        prop: ALLOWED_PROPS.includes(String(obj.prop)) ? String(obj.prop) : "lightbulb",
        camera: ALLOWED_CAMERAS.includes(String(obj.camera)) ? String(obj.camera) : "zoom_in",
        sfx: ALLOWED_SFX.includes(String(obj.sfx)) ? String(obj.sfx) : "pop",
        mood: ALLOWED_MOODS.includes(String(obj.mood)) ? String(obj.mood) : "curious",
      };
    });

    if (scenes.length === 0) {
      res.status(502).json({ error: "Model did not return any storyboard scenes. Please try again." });
      return;
    }

    res.json({
      title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : topic,
      hook: typeof raw.hook === "string" ? raw.hook.trim() : "",
      category: typeof raw.category === "string" && raw.category.trim() ? raw.category.trim() : "Explainer",
      provider,
      scenes,
    });
  } catch (err) {
    console.error("Direct error:", err);
    res.status(getErrorStatus(err) >= 400 ? getErrorStatus(err) : 500).json({
      error: getErrorMessage(err),
    });
  }
});

app.post("/api/tts", async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, 800) : "";
  const requestedProvider = req.body?.provider === "elevenlabs" ? "elevenlabs" : "gemini";
  const voiceId = typeof req.body?.voiceId === "string" && req.body.voiceId.trim() ? req.body.voiceId.trim() : "";
  const styleHint = typeof req.body?.style === "string" && req.body.style.trim() ? req.body.style.trim() : "Energetic, clear explainer host";

  if (!text) {
    res.status(400).json({ error: "Narration text is required for voiceover synthesis." });
    return;
  }

  const elevenKey = process.env.ELEVENLABS_API_KEY?.trim();

  if (requestedProvider === "elevenlabs" && elevenKey) {
    const resolvedVoice = voiceId || DEFAULT_ELEVENLABS_VOICES[0].id;
    try {
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(resolvedVoice)}`, {
        method: "POST",
        headers: {
          "xi-api-key": elevenKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_turbo_v2_5",
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
        signal: AbortSignal.timeout(20000),
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => "");
        res.status(response.status).json({
          error: `ElevenLabs error (${response.status}): ${bodyText.slice(0, 180) || response.statusText}`,
        });
        return;
      }

      const arrayBuffer = await response.arrayBuffer();
      res.json({
        audioBase64: Buffer.from(arrayBuffer).toString("base64"),
        mimeType: "audio/mpeg",
        provider: "elevenlabs",
      });
      return;
    } catch (err) {
      console.error("ElevenLabs TTS error:", err);
      res.status(502).json({ error: `ElevenLabs request failed: ${getErrorMessage(err)}` });
      return;
    }
  }

  if (requestedProvider === "elevenlabs" && !elevenKey) {
    res.status(400).json({
      error: "ELEVENLABS_API_KEY is not set in Settings > Secrets. Switch to Free Gemini Voice or add your key.",
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate voiceovers.",
    });
    return;
  }

  const geminiVoice = GEMINI_VOICES.some((v) => v.id === voiceId) ? voiceId : "Puck";

  try {
    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text,
          annotations: [
            {
              type: "speech_metadata",
              style: styleHint,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language: "en-US",
            voice: geminiVoice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: "Voiceover model returned empty audio." });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
      provider: "gemini",
    });
  } catch (err) {
    console.error("Gemini TTS error:", err);
    res.status(getErrorStatus(err) >= 400 ? getErrorStatus(err) : 500).json({
      error: getErrorMessage(err),
    });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`StickDirector server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
