import type { AiProviderId, Storyboard, StudioConfig } from "../types/studio";

export interface AiProviderMeta {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  envHint: string;
  description: string;
}

export const AI_PROVIDERS: AiProviderMeta[] = [
  {
    id: "gemini",
    label: "Gemini (Built-in)",
    shortLabel: "Gemini",
    envHint: "GEMINI_API_KEY",
    description: "Fast scripting, free WAV voiceover, and Google Search grounding.",
  },
  {
    id: "groq",
    label: "Groq",
    shortLabel: "Groq",
    envHint: "GROQ_API_KEY",
    description: "Ultra-fast Groq inference (Llama 3.3) for scripts and trend briefs.",
  },
  {
    id: "openai",
    label: "OpenAI",
    shortLabel: "OpenAI",
    envHint: "OPENAI_API_KEY",
    description: "Connects to OpenAI models for stickman script directing.",
  },
  {
    id: "custom",
    label: "OpenCode / Custom API",
    shortLabel: "Custom",
    envHint: "CUSTOM_AI_BASE_URL + CUSTOM_AI_API_KEY",
    description: "Any OpenAI-compatible endpoint (OpenCode, OpenRouter, Ollama, xAI).",
  },
];

export function isProviderConfigured(provider: AiProviderId, config: StudioConfig): boolean {
  switch (provider) {
    case "gemini":
      return Boolean(config.geminiConfigured);
    case "groq":
      return Boolean(config.groqConfigured);
    case "openai":
      return Boolean(config.openaiConfigured);
    case "custom":
      return Boolean(config.customAiConfigured);
  }
}

export function getProviderMeta(provider: AiProviderId): AiProviderMeta {
  return AI_PROVIDERS.find((p) => p.id === provider) ?? AI_PROVIDERS[0];
}

export function buildOpenCodePrompt(storyboard: Storyboard): string {
  const lines = [
    `Use the directing-stickman-videos skill to render this storyboard as a finished ${storyboard.aspectRatio} MP4 video with voiceover, captions, and sound effects.`,
    "",
    `Title: ${storyboard.title}`,
    `Category: ${storyboard.category}`,
    `Style: ${storyboard.styleId}`,
    `Aspect Ratio: ${storyboard.aspectRatio}`,
    storyboard.hook ? `Hook: ${storyboard.hook}` : "",
    "",
    "Scenes:",
  ].filter((line, idx) => idx < 2 || line !== "");

  storyboard.scenes.forEach((scene, idx) => {
    lines.push(
      `${idx + 1}. ${scene.heading} (${scene.durationSec.toFixed(1)}s)`,
      `   Narration: ${scene.narration}`,
      `   Caption: ${scene.caption}`,
      `   Action: ${scene.pose}${scene.hasPartner ? ` + partner (${scene.secondaryPose || "think"})` : ""} | Prop: ${scene.prop} | Camera: ${scene.camera} | SFX: ${scene.sfx}`
    );
  });

  return lines.join("\n");
}
