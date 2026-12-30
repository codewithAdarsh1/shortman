export type StyleId =
  | "whiteboard"
  | "classic_noir"
  | "minimal_ink"
  | "colorful"
  | "retro_tv"
  | "pixel"
  | "amber_noir"
  | "meme";

export type AspectRatio = "16:9" | "9:16";

export type StickmanPose =
  | "wave"
  | "point"
  | "walk"
  | "run"
  | "think"
  | "celebrate"
  | "shocked"
  | "typing"
  | "present"
  | "shrug"
  | "climb"
  | "look";

export type PropType =
  | "chart_up"
  | "chart_down"
  | "globe"
  | "rocket"
  | "lightbulb"
  | "laptop"
  | "phone"
  | "money"
  | "lightning"
  | "clock"
  | "trophy"
  | "news"
  | "brain"
  | "heart"
  | "target";

export type CameraMove = "static" | "zoom_in" | "pan_left" | "pan_right" | "bounce";

export type SfxCue =
  | "whoosh"
  | "pop"
  | "ding"
  | "boom"
  | "type"
  | "rise"
  | "applause"
  | "swoosh";

export type SceneMood = "curious" | "excited" | "dramatic" | "funny" | "calm";

export type VoiceProvider = "gemini" | "elevenlabs";

export type AiProviderId = "gemini" | "groq" | "openai" | "custom";

export type MusicGroove = "none" | "pulse" | "upbeat" | "mystery";

export interface Scene {
  id: string;
  heading: string;
  narration: string;
  caption: string;
  durationSec: number;
  pose: StickmanPose;
  secondaryPose?: StickmanPose;
  hasPartner?: boolean;
  prop: PropType;
  camera: CameraMove;
  sfx: SfxCue;
  mood: SceneMood;
  audioBase64?: string;
  audioMimeType?: string;
  audioProvider?: VoiceProvider;
}

export interface Storyboard {
  id: string;
  title: string;
  hook: string;
  category: string;
  styleId: StyleId;
  aspectRatio: AspectRatio;
  sourceUrl?: string;
  sourceTitle?: string;
  isSample?: boolean;
  scenes: Scene[];
  updatedAt: number;
}

export interface TrendItem {
  id: string;
  title: string;
  category: string;
  summary: string;
  hook: string;
  suggestedStyle: StyleId;
  suggestedMood: SceneMood;
  sourceUrl?: string;
  sourceTitle?: string;
}

export interface VoiceOption {
  id: string;
  label: string;
  description: string;
  provider: VoiceProvider;
}

export interface StudioConfig {
  geminiConfigured: boolean;
  elevenlabsConfigured: boolean;
  groqConfigured?: boolean;
  openaiConfigured?: boolean;
  customAiConfigured?: boolean;
  customAiLabel?: string;
}

export interface SavedVideoRecord {
  id: string;
  title: string;
  category: string;
  styleId: StyleId;
  aspectRatio: AspectRatio;
  durationSec: number;
  sizeBytes: number;
  mimeType: string;
  createdAt: number;
  sceneCount: number;
  hasVoiceover: boolean;
  storyboard: Storyboard;
}

export interface StyleDefinition {
  id: StyleId;
  code: string;
  name: string;
  description: string;
  background: string;
  surface: string;
  stroke: string;
  secondaryStroke: string;
  accent: string;
  captionBg: string;
  captionText: string;
  wobble: number;
  lineWidth: number;
  pixelated?: boolean;
  scanlines?: boolean;
  paperGrid?: boolean;
  vignette?: boolean;
}
