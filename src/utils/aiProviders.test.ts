import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_PROVIDERS,
  buildOpenCodePrompt,
  getProviderMeta,
  isProviderConfigured,
} from "./aiProviders";
import type { Storyboard, StudioConfig } from "../types/studio";

test("AI_PROVIDERS includes gemini, groq, openai, and custom", () => {
  const ids = AI_PROVIDERS.map((p) => p.id);
  assert.deepEqual(ids, ["gemini", "groq", "openai", "custom"]);
});

test("isProviderConfigured reads server flags accurately", () => {
  const cfg: StudioConfig = {
    geminiConfigured: true,
    elevenlabsConfigured: false,
    groqConfigured: true,
    openaiConfigured: false,
    customAiConfigured: true,
    customAiLabel: "openrouter.ai",
  };
  assert.equal(isProviderConfigured("gemini", cfg), true);
  assert.equal(isProviderConfigured("groq", cfg), true);
  assert.equal(isProviderConfigured("openai", cfg), false);
  assert.equal(isProviderConfigured("custom", cfg), true);
});

test("getProviderMeta returns matching metadata and falls back cleanly", () => {
  assert.equal(getProviderMeta("groq").shortLabel, "Groq");
  assert.equal(getProviderMeta("custom").shortLabel, "Custom");
});

test("buildOpenCodePrompt outputs structured stickman director brief", () => {
  const board: Storyboard = {
    id: "p1",
    title: "Solar Batteries Explained",
    hook: "Sunlight does not stop powering your home at night.",
    category: "Science",
    styleId: "whiteboard",
    aspectRatio: "9:16",
    updatedAt: 0,
    scenes: [
      {
        id: "s1",
        heading: "Daytime Power",
        narration: "Panels turn sunlight straight into electricity.",
        caption: "Sunlight into power",
        durationSec: 4.2,
        pose: "present",
        hasPartner: true,
        secondaryPose: "think",
        prop: "lightning",
        camera: "zoom_in",
        sfx: "pop",
        mood: "excited",
      },
    ],
  };
  const prompt = buildOpenCodePrompt(board);
  assert.match(prompt, /directing-stickman-videos/);
  assert.match(prompt, /9:16 MP4/);
  assert.match(prompt, /Solar Batteries Explained/);
  assert.match(prompt, /1\. Daytime Power \(4\.2s\)/);
  assert.match(prompt, /partner \(think\)/);
});
