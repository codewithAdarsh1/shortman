import test from "node:test";
import assert from "node:assert/strict";
import {
  computeTimeline,
  estimateDurationFromNarration,
  formatBytes,
  formatDurationShort,
  formatTimecode,
  getActiveSceneAtTime,
  getActiveWordIndex,
  moveArrayItem,
  sanitizeFilename,
} from "./timeline";
import type { Scene } from "../types/studio";

function makeScene(id: string, durationSec: number): Scene {
  return {
    id,
    heading: `Scene ${id}`,
    narration: "Hello world stickman video",
    caption: "Hello world",
    durationSec,
    pose: "wave",
    prop: "lightbulb",
    camera: "static",
    sfx: "pop",
    mood: "curious",
  };
}

test("computeTimeline calculates cumulative start and end offsets", () => {
  const { windows, totalDurationSec } = computeTimeline([
    makeScene("1", 3.5),
    makeScene("2", 4.2),
    makeScene("3", 2.3),
  ]);
  assert.equal(windows.length, 3);
  assert.equal(windows[0].startSec, 0);
  assert.equal(windows[0].endSec, 3.5);
  assert.equal(windows[1].startSec, 3.5);
  assert.equal(windows[1].endSec, 7.7);
  assert.equal(windows[2].startSec, 7.7);
  assert.equal(totalDurationSec, 10);
});

test("computeTimeline enforces minimum duration of 1.5s", () => {
  const { windows, totalDurationSec } = computeTimeline([makeScene("1", 0.2)]);
  assert.equal(windows[0].durationSec, 1.5);
  assert.equal(totalDurationSec, 1.5);
});

test("getActiveSceneAtTime returns correct active window and local progress", () => {
  const { windows } = computeTimeline([makeScene("a", 4), makeScene("b", 6)]);
  const atStart = getActiveSceneAtTime(windows, 0);
  assert.equal(atStart?.window.scene.id, "a");
  assert.equal(atStart?.progress, 0);

  const inSecond = getActiveSceneAtTime(windows, 7);
  assert.equal(inSecond?.window.scene.id, "b");
  assert.equal(inSecond?.localSec, 3);
  assert.equal(inSecond?.progress, 0.5);

  const pastEnd = getActiveSceneAtTime(windows, 999);
  assert.equal(pastEnd?.window.scene.id, "b");
  assert.equal(pastEnd?.progress, 1);

  assert.equal(getActiveSceneAtTime([], 1), null);
});

test("estimateDurationFromNarration scales with word count and clamps", () => {
  assert.equal(estimateDurationFromNarration(""), 3.5);
  assert.equal(estimateDurationFromNarration("Hi"), 2.8);
  const medium = estimateDurationFromNarration(
    "One two three four five six seven eight nine ten eleven twelve"
  );
  assert.ok(medium >= 4.5 && medium <= 7, `expected reasonable duration, got ${medium}`);
  assert.equal(estimateDurationFromNarration("word ".repeat(80)), 10);
});

test("getActiveWordIndex tracks word highlight accurately", () => {
  assert.equal(getActiveWordIndex("", 0.5), -1);
  assert.equal(getActiveWordIndex("one two three four", 0), 0);
  assert.equal(getActiveWordIndex("one two three four", 0.5), 2);
  assert.equal(getActiveWordIndex("one two three four", 1), 3);
});

test("formatting helpers produce clean user-facing labels", () => {
  assert.equal(formatTimecode(65.4), "1:05.4");
  assert.equal(formatTimecode(-5), "0:00.0");
  assert.equal(formatDurationShort(125.2), "2:05");
  assert.equal(formatBytes(0), "0 KB");
  assert.equal(formatBytes(45 * 1024), "45 KB");
  assert.equal(formatBytes(2.4 * 1024 * 1024), "2.4 MB");
});

test("sanitizeFilename creates safe slug", () => {
  assert.equal(sanitizeFilename("AI Robots: Are They Ready?!"), "ai-robots-are-they-ready");
  assert.equal(sanitizeFilename("!!!"), "stickman-video");
});

test("moveArrayItem reorders without mutating original array", () => {
  const input = ["a", "b", "c", "d"];
  const moved = moveArrayItem(input, 0, 2);
  assert.deepEqual(moved, ["b", "c", "a", "d"]);
  assert.deepEqual(input, ["a", "b", "c", "d"]);
  assert.deepEqual(moveArrayItem(input, -1, 2), input);
});
