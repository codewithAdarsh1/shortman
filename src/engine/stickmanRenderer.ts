import type {
  PropType,
  Scene,
  StickmanPose,
  StyleDefinition,
  StyleId,
} from "../types/studio";
import { getStyle } from "../data/styles";
import { getActiveWordIndex } from "../utils/timeline";

interface Point {
  x: number;
  y: number;
}

function wobbleOffset(seed: number, wobble: number): number {
  if (wobble <= 0) return 0;
  return Math.sin(seed * 12.9898) * wobble;
}

function drawSketchLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  style: StyleDefinition,
  seed: number,
  reveal = 1
): void {
  if (reveal <= 0) return;
  const ex = x1 + (x2 - x1) * Math.min(1, reveal);
  const ey = y1 + (y2 - y1) * Math.min(1, reveal);
  const mx = (x1 + ex) / 2 + wobbleOffset(seed + 1.3, style.wobble * 1.4);
  const my = (y1 + ey) / 2 + wobbleOffset(seed + 2.7, style.wobble * 1.4);

  ctx.beginPath();
  ctx.moveTo(x1 + wobbleOffset(seed, style.wobble * 0.4), y1 + wobbleOffset(seed + 0.5, style.wobble * 0.4));
  if (style.wobble > 0) {
    ctx.quadraticCurveTo(mx, my, ex, ey);
  } else {
    ctx.lineTo(ex, ey);
  }
  ctx.stroke();
}

function drawSketchCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  style: StyleDefinition,
  seed: number,
  fill?: string,
  reveal = 1
): void {
  if (reveal <= 0) return;
  ctx.beginPath();
  const endAngle = -Math.PI / 2 + Math.PI * 2 * Math.min(1, reveal);
  if (style.pixelated) {
    const s = Math.max(4, Math.round(r / 4));
    ctx.rect(Math.round((cx - r) / s) * s, Math.round((cy - r) / s) * s, Math.round((r * 2) / s) * s, Math.round((r * 2) / s) * s);
  } else {
    ctx.ellipse(
      cx + wobbleOffset(seed, style.wobble * 0.3),
      cy + wobbleOffset(seed + 1.1, style.wobble * 0.3),
      r + wobbleOffset(seed + 2.2, style.wobble * 0.3),
      r - wobbleOffset(seed + 3.3, style.wobble * 0.3),
      0,
      -Math.PI / 2,
      endAngle
    );
  }
  if (fill) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }
  ctx.stroke();
}

interface PoseAngles {
  headTilt: number;
  bodyLean: number;
  lUpperArm: number;
  lLowerArm: number;
  rUpperArm: number;
  rLowerArm: number;
  lUpperLeg: number;
  lLowerLeg: number;
  rUpperLeg: number;
  rLowerLeg: number;
  bobY: number;
  expression: "happy" | "curious" | "shocked" | "determined" | "calm";
}

function computePose(pose: StickmanPose, t: number): PoseAngles {
  const s = Math.sin(t * 4.5);
  const sFast = Math.sin(t * 9.5);
  const breathe = Math.sin(t * 2.8) * 3;

  switch (pose) {
    case "wave":
      return {
        headTilt: 0.08 * s,
        bodyLean: 0.04,
        lUpperArm: 2.15,
        lLowerArm: 2.5 + Math.sin(t * 8) * 0.25,
        rUpperArm: -0.9 + Math.sin(t * 10) * 0.45,
        rLowerArm: -1.7 + Math.sin(t * 10) * 0.35,
        lUpperLeg: 1.82,
        lLowerLeg: 1.58,
        rUpperLeg: 1.32,
        rLowerLeg: 1.55,
        bobY: breathe,
        expression: "happy",
      };
    case "point":
      return {
        headTilt: -0.05,
        bodyLean: 0.12,
        lUpperArm: 2.1,
        lLowerArm: 2.6,
        rUpperArm: -0.18 + Math.sin(t * 5) * 0.08,
        rLowerArm: -0.05,
        lUpperLeg: 1.9,
        lLowerLeg: 1.65,
        rUpperLeg: 1.25,
        rLowerLeg: 1.48,
        bobY: breathe * 0.7,
        expression: "determined",
      };
    case "walk":
      return {
        headTilt: 0.04 * s,
        bodyLean: 0.1,
        lUpperArm: 1.57 + s * 0.55,
        lLowerArm: 1.2 + s * 0.3,
        rUpperArm: 1.57 - s * 0.55,
        rLowerArm: 1.2 - s * 0.3,
        lUpperLeg: 1.57 - s * 0.5,
        lLowerLeg: 1.57 + Math.max(0, s) * 0.55,
        rUpperLeg: 1.57 + s * 0.5,
        rLowerLeg: 1.57 + Math.max(0, -s) * 0.55,
        bobY: -Math.abs(s) * 8,
        expression: "calm",
      };
    case "run":
      return {
        headTilt: 0.08,
        bodyLean: 0.28,
        lUpperArm: 1.57 + sFast * 0.9,
        lLowerArm: 0.7 + sFast * 0.4,
        rUpperArm: 1.57 - sFast * 0.9,
        rLowerArm: 0.7 - sFast * 0.4,
        lUpperLeg: 1.57 - sFast * 0.85,
        lLowerLeg: 1.9 + Math.max(0, sFast) * 0.7,
        rUpperLeg: 1.57 + sFast * 0.85,
        rLowerLeg: 1.9 + Math.max(0, -sFast) * 0.7,
        bobY: -Math.abs(sFast) * 14,
        expression: "determined",
      };
    case "think":
      return {
        headTilt: -0.14 + Math.sin(t * 2) * 0.04,
        bodyLean: -0.05,
        lUpperArm: 2.0,
        lLowerArm: 0.4,
        rUpperArm: 0.9,
        rLowerArm: -1.6 + Math.sin(t * 3) * 0.08,
        lUpperLeg: 1.75,
        lLowerLeg: 1.58,
        rUpperLeg: 1.38,
        rLowerLeg: 1.55,
        bobY: breathe,
        expression: "curious",
      };
    case "celebrate":
      return {
        headTilt: Math.sin(t * 7) * 0.1,
        bodyLean: 0,
        lUpperArm: -2.25 + Math.sin(t * 9) * 0.22,
        lLowerArm: -2.0 + Math.sin(t * 9) * 0.2,
        rUpperArm: -0.9 - Math.sin(t * 9) * 0.22,
        rLowerArm: -1.1 - Math.sin(t * 9) * 0.2,
        lUpperLeg: 1.95,
        lLowerLeg: 1.65,
        rUpperLeg: 1.2,
        rLowerLeg: 1.5,
        bobY: -Math.abs(Math.sin(t * 6.5)) * 18,
        expression: "happy",
      };
    case "shocked":
      return {
        headTilt: Math.sin(t * 14) * 0.06,
        bodyLean: -0.15,
        lUpperArm: -2.55,
        lLowerArm: -1.7,
        rUpperArm: -0.58,
        rLowerArm: -1.45,
        lUpperLeg: 1.95,
        lLowerLeg: 1.7,
        rUpperLeg: 1.2,
        rLowerLeg: 1.45,
        bobY: -Math.abs(Math.sin(t * 12)) * 6,
        expression: "shocked",
      };
    case "typing":
      return {
        headTilt: 0.14,
        bodyLean: 0.2,
        lUpperArm: 0.9,
        lLowerArm: 0.15 + Math.sin(t * 16) * 0.12,
        rUpperArm: 0.72,
        rLowerArm: 0.05 - Math.sin(t * 18) * 0.12,
        lUpperLeg: 1.72,
        lLowerLeg: 1.6,
        rUpperLeg: 1.42,
        rLowerLeg: 1.55,
        bobY: breathe * 0.6,
        expression: "determined",
      };
    case "present":
      return {
        headTilt: 0.04 * Math.sin(t * 3),
        bodyLean: 0.06,
        lUpperArm: 2.25,
        lLowerArm: 1.7,
        rUpperArm: -0.35 + Math.sin(t * 4.2) * 0.18,
        rLowerArm: -0.55 + Math.sin(t * 4.2) * 0.15,
        lUpperLeg: 1.82,
        lLowerLeg: 1.6,
        rUpperLeg: 1.32,
        rLowerLeg: 1.52,
        bobY: breathe,
        expression: "happy",
      };
    case "shrug":
      return {
        headTilt: Math.sin(t * 3.5) * 0.14,
        bodyLean: 0,
        lUpperArm: 2.4 + Math.sin(t * 4) * 0.1,
        lLowerArm: -2.2,
        rUpperArm: 0.72 - Math.sin(t * 4) * 0.1,
        rLowerArm: -0.95,
        lUpperLeg: 1.8,
        lLowerLeg: 1.58,
        rUpperLeg: 1.35,
        rLowerLeg: 1.56,
        bobY: breathe,
        expression: "curious",
      };
    case "climb":
      return {
        headTilt: -0.1,
        bodyLean: 0.22,
        lUpperArm: -2.1 + s * 0.45,
        lLowerArm: -1.4,
        rUpperArm: -0.9 - s * 0.45,
        rLowerArm: -1.2,
        lUpperLeg: 1.9 + s * 0.4,
        lLowerLeg: 1.45,
        rUpperLeg: 1.25 - s * 0.4,
        rLowerLeg: 1.45,
        bobY: Math.sin(t * 4.5) * 10,
        expression: "determined",
      };
    case "look":
    default:
      return {
        headTilt: 0.05 * Math.sin(t * 2.5),
        bodyLean: 0.08,
        lUpperArm: 1.95,
        lLowerArm: 2.25,
        rUpperArm: 0.25,
        rLowerArm: -1.9,
        lUpperLeg: 1.78,
        lLowerLeg: 1.58,
        rUpperLeg: 1.36,
        rLowerLeg: 1.54,
        bobY: breathe,
        expression: "curious",
      };
  }
}

function limbEnd(origin: Point, angle: number, length: number): Point {
  return {
    x: origin.x + Math.cos(angle) * length,
    y: origin.y + Math.sin(angle) * length,
  };
}

function drawStickman(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  scale: number,
  pose: StickmanPose,
  style: StyleDefinition,
  t: number,
  speaking: boolean,
  facing: 1 | -1,
  isSecondary: boolean,
  reveal: number
): void {
  const p = computePose(pose, t + (isSecondary ? 1.4 : 0));
  const strokeColor = isSecondary ? style.secondaryStroke : style.stroke;

  ctx.save();
  ctx.translate(x, groundY + p.bobY * scale);
  ctx.scale(facing * scale, scale);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = style.lineWidth;
  ctx.lineCap = style.pixelated ? "square" : "round";
  ctx.lineJoin = style.pixelated ? "miter" : "round";

  const hip: Point = { x: 0, y: -96 };
  const shoulder: Point = {
    x: Math.sin(p.bodyLean) * 76,
    y: hip.y - Math.cos(p.bodyLean) * 76,
  };
  const headRadius = 31;
  const headCenter: Point = {
    x: shoulder.x + Math.sin(p.bodyLean + p.headTilt) * (headRadius + 12),
    y: shoulder.y - Math.cos(p.bodyLean + p.headTilt) * (headRadius + 12),
  };

  // Soft ground contact shadow
  ctx.save();
  ctx.fillStyle = style.stroke;
  ctx.globalAlpha = 0.09;
  ctx.beginPath();
  ctx.ellipse(0, -p.bobY * 0.7, 42, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Optional Amber Noir hoodie / Colorful shirt accent
  if (!isSecondary && (style.id === "amber_noir" || style.id === "colorful" || style.id === "meme")) {
    ctx.save();
    ctx.fillStyle = style.id === "amber_noir" ? style.accent : style.id === "colorful" ? "#3B82F6" : style.accent;
    ctx.globalAlpha = style.id === "meme" ? 0.16 : 0.92;
    ctx.beginPath();
    ctx.moveTo(shoulder.x - 16, shoulder.y + 4);
    ctx.lineTo(shoulder.x + 16, shoulder.y + 4);
    ctx.lineTo(hip.x + 18, hip.y + 4);
    ctx.lineTo(hip.x - 18, hip.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Spine
  drawSketchLine(ctx, shoulder.x, shoulder.y, hip.x, hip.y, style, 10, reveal);

  // Legs
  const lKnee = limbEnd(hip, p.lUpperLeg, 50);
  const lFoot = limbEnd(lKnee, p.lLowerLeg, 48);
  const rKnee = limbEnd(hip, p.rUpperLeg, 50);
  const rFoot = limbEnd(rKnee, p.rLowerLeg, 48);

  drawSketchLine(ctx, hip.x, hip.y, lKnee.x, lKnee.y, style, 21, reveal);
  drawSketchLine(ctx, lKnee.x, lKnee.y, lFoot.x, lFoot.y, style, 22, reveal);
  drawSketchLine(ctx, hip.x, hip.y, rKnee.x, rKnee.y, style, 23, reveal);
  drawSketchLine(ctx, rKnee.x, rKnee.y, rFoot.x, rFoot.y, style, 24, reveal);

  // Arms
  const lElbow = limbEnd(shoulder, p.lUpperArm, 38);
  const lHand = limbEnd(lElbow, p.lLowerArm, 36);
  const rElbow = limbEnd(shoulder, p.rUpperArm, 38);
  const rHand = limbEnd(rElbow, p.rLowerArm, 36);

  drawSketchLine(ctx, shoulder.x, shoulder.y + 6, lElbow.x, lElbow.y, style, 31, reveal);
  drawSketchLine(ctx, lElbow.x, lElbow.y, lHand.x, lHand.y, style, 32, reveal);
  drawSketchLine(ctx, shoulder.x, shoulder.y + 6, rElbow.x, rElbow.y, style, 33, reveal);
  drawSketchLine(ctx, rElbow.x, rElbow.y, rHand.x, rHand.y, style, 34, reveal);

  // Head
  const headFill =
    style.id === "retro_tv"
      ? "#162C1E"
      : style.id === "classic_noir" || style.id === "amber_noir"
        ? style.background
        : style.id === "pixel"
          ? "#252742"
          : "#FFFFFF";
  drawSketchCircle(ctx, headCenter.x, headCenter.y, headRadius, style, 40, headFill, Math.min(1, reveal * 1.15));

  // Beanie hat accent on Amber Noir / Classic Noir primary
  if (!isSecondary && style.id === "amber_noir") {
    ctx.save();
    ctx.fillStyle = style.accent;
    ctx.beginPath();
    ctx.arc(headCenter.x, headCenter.y - 6, headRadius + 1, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Face (only once head is drawn)
  if (reveal > 0.55) {
    ctx.save();
    ctx.translate(headCenter.x, headCenter.y);
    ctx.rotate(p.headTilt);

    // Blink periodically
    const blinkCycle = (t + (isSecondary ? 1.7 : 0)) % 3.6;
    const blinking = blinkCycle > 3.45;
    ctx.fillStyle = strokeColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(2, style.lineWidth * 0.65);

    const eyeY = -4;
    const eyeL = -2;
    const eyeR = 13;

    if (blinking) {
      ctx.beginPath();
      ctx.moveTo(eyeL - 4, eyeY);
      ctx.lineTo(eyeL + 4, eyeY);
      ctx.moveTo(eyeR - 4, eyeY);
      ctx.lineTo(eyeR + 4, eyeY);
      ctx.stroke();
    } else if (p.expression === "shocked") {
      ctx.beginPath();
      ctx.arc(eyeL, eyeY, 4.5, 0, Math.PI * 2);
      ctx.arc(eyeR, eyeY, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(eyeL, eyeY, 3.2, 0, Math.PI * 2);
      ctx.arc(eyeR, eyeY, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyebrows for expression
    if (p.expression === "determined") {
      ctx.beginPath();
      ctx.moveTo(eyeL - 5, eyeY - 9);
      ctx.lineTo(eyeL + 4, eyeY - 6);
      ctx.moveTo(eyeR - 4, eyeY - 6);
      ctx.lineTo(eyeR + 5, eyeY - 9);
      ctx.stroke();
    } else if (p.expression === "shocked" || p.expression === "curious") {
      ctx.beginPath();
      ctx.moveTo(eyeL - 4, eyeY - 10);
      ctx.lineTo(eyeL + 4, eyeY - 12);
      ctx.moveTo(eyeR - 4, eyeY - 11);
      ctx.lineTo(eyeR + 4, eyeY - 9);
      ctx.stroke();
    }

    // Mouth with talking animation
    const mouthY = 11;
    const open = speaking ? Math.abs(Math.sin(t * 17)) * 5.5 + 1.5 : 0;
    ctx.beginPath();
    if (p.expression === "shocked") {
      ctx.ellipse(6, mouthY, 5, 6 + open * 0.4, 0, 0, Math.PI * 2);
    } else if (speaking && open > 2.2) {
      ctx.ellipse(6, mouthY, 7, open, 0, 0, Math.PI * 2);
    } else if (p.expression === "happy") {
      ctx.arc(6, mouthY - 4, 9, 0.2, Math.PI - 0.2);
    } else {
      ctx.moveTo(0, mouthY);
      ctx.lineTo(12, mouthY + (p.expression === "curious" ? -2 : 0));
    }
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: PropType,
  cx: number,
  cy: number,
  size: number,
  style: StyleDefinition,
  t: number,
  reveal: number
): void {
  const floatY = Math.sin(t * 3.2) * 8;
  const scalePop = 0.7 + 0.3 * Math.min(1, reveal * 1.4);

  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.scale(scalePop, scalePop);
  ctx.strokeStyle = style.stroke;
  ctx.lineWidth = Math.max(3, style.lineWidth * 0.9);
  ctx.lineCap = style.pixelated ? "square" : "round";
  ctx.lineJoin = style.pixelated ? "miter" : "round";

  const r = size * 0.42;

  // Soft badge plate behind prop
  ctx.save();
  ctx.fillStyle = style.surface;
  ctx.globalAlpha = style.id === "pixel" ? 0.9 : 0.75;
  ctx.beginPath();
  if (style.pixelated) {
    ctx.rect(-r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
  } else {
    ctx.roundRect(-r * 1.25, -r * 1.25, r * 2.5, r * 2.5, 22);
  }
  ctx.fill();
  ctx.strokeStyle = style.secondaryStroke;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  switch (prop) {
    case "chart_up": {
      drawSketchLine(ctx, -r * 0.8, r * 0.7, r * 0.8, r * 0.7, style, 1, reveal);
      drawSketchLine(ctx, -r * 0.8, r * 0.7, -r * 0.8, -r * 0.7, style, 2, reveal);
      const bars = [0.35, 0.55, 0.85];
      ctx.fillStyle = style.accent;
      bars.forEach((h, i) => {
        const bw = r * 0.28;
        const bx = -r * 0.55 + i * r * 0.42;
        const bh = r * 1.2 * h * Math.min(1, reveal * 1.3);
        ctx.fillRect(bx, r * 0.7 - bh, bw, bh);
      });
      ctx.strokeStyle = style.accent;
      drawSketchLine(ctx, -r * 0.6, r * 0.35, r * 0.65, -r * 0.6, style, 3, reveal);
      drawSketchLine(ctx, r * 0.65, -r * 0.6, r * 0.38, -r * 0.55, style, 4, reveal);
      drawSketchLine(ctx, r * 0.65, -r * 0.6, r * 0.6, -r * 0.32, style, 5, reveal);
      break;
    }
    case "chart_down": {
      drawSketchLine(ctx, -r * 0.8, r * 0.7, r * 0.8, r * 0.7, style, 1, reveal);
      drawSketchLine(ctx, -r * 0.8, r * 0.7, -r * 0.8, -r * 0.7, style, 2, reveal);
      ctx.strokeStyle = style.accent;
      drawSketchLine(ctx, -r * 0.65, -r * 0.45, -r * 0.1, -r * 0.05, style, 3, reveal);
      drawSketchLine(ctx, -r * 0.1, -r * 0.05, r * 0.2, -r * 0.2, style, 4, reveal);
      drawSketchLine(ctx, r * 0.2, -r * 0.2, r * 0.65, r * 0.48, style, 5, reveal);
      break;
    }
    case "lightbulb": {
      drawSketchCircle(ctx, 0, -r * 0.15, r * 0.48, style, 10, style.id === "retro_tv" ? undefined : "#FDE04755", reveal);
      drawSketchLine(ctx, -r * 0.2, r * 0.35, r * 0.2, r * 0.35, style, 11, reveal);
      drawSketchLine(ctx, -r * 0.16, r * 0.52, r * 0.16, r * 0.52, style, 12, reveal);
      ctx.strokeStyle = style.accent;
      const pulse = 0.85 + Math.sin(t * 7) * 0.15;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + t * 0.3;
        drawSketchLine(
          ctx,
          Math.cos(a) * r * 0.68,
          -r * 0.15 + Math.sin(a) * r * 0.68,
          Math.cos(a) * r * (0.9 * pulse),
          -r * 0.15 + Math.sin(a) * r * (0.9 * pulse),
          style,
          20 + i,
          reveal
        );
      }
      break;
    }
    case "rocket": {
      ctx.save();
      ctx.rotate(-0.35 + Math.sin(t * 6) * 0.05);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.85);
      ctx.quadraticCurveTo(r * 0.42, -r * 0.2, r * 0.32, r * 0.48);
      ctx.lineTo(-r * 0.32, r * 0.48);
      ctx.quadraticCurveTo(-r * 0.42, -r * 0.2, 0, -r * 0.85);
      ctx.stroke();
      ctx.fillStyle = style.accent;
      ctx.beginPath();
      ctx.arc(0, -r * 0.15, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      // Exhaust flame
      const flame = r * (0.35 + Math.abs(Math.sin(t * 20)) * 0.25);
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, r * 0.52);
      ctx.lineTo(0, r * 0.52 + flame);
      ctx.lineTo(r * 0.2, r * 0.52);
      ctx.fill();
      ctx.restore();
      break;
    }
    case "globe": {
      drawSketchCircle(ctx, 0, 0, r * 0.72, style, 1, undefined, reveal);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.32, r * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
      drawSketchLine(ctx, -r * 0.72, 0, r * 0.72, 0, style, 2, reveal);
      drawSketchLine(ctx, -r * 0.6, -r * 0.35, r * 0.6, -r * 0.35, style, 3, reveal);
      drawSketchLine(ctx, -r * 0.6, r * 0.35, r * 0.6, r * 0.35, style, 4, reveal);
      break;
    }
    case "clock": {
      drawSketchCircle(ctx, 0, 0, r * 0.72, style, 1, undefined, reveal);
      const minA = t * 1.4 - Math.PI / 2;
      const hrA = t * 0.25 - Math.PI / 4;
      drawSketchLine(ctx, 0, 0, Math.cos(hrA) * r * 0.38, Math.sin(hrA) * r * 0.38, style, 2, reveal);
      ctx.strokeStyle = style.accent;
      drawSketchLine(ctx, 0, 0, Math.cos(minA) * r * 0.52, Math.sin(minA) * r * 0.52, style, 3, reveal);
      break;
    }
    case "lightning": {
      ctx.fillStyle = style.accent;
      ctx.beginPath();
      ctx.moveTo(r * 0.12, -r * 0.8);
      ctx.lineTo(-r * 0.42, r * 0.05);
      ctx.lineTo(0, r * 0.05);
      ctx.lineTo(-r * 0.15, r * 0.82);
      ctx.lineTo(r * 0.45, -r * 0.08);
      ctx.lineTo(r * 0.02, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "money": {
      drawSketchCircle(ctx, 0, 0, r * 0.68, style, 1, `${style.accent}22`, reveal);
      ctx.fillStyle = style.accent;
      ctx.font = `700 ${Math.round(r * 0.9)}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$", 0, 3);
      break;
    }
    case "laptop": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.65, -r * 0.55, r * 1.3, r * 0.88, 8);
      ctx.stroke();
      drawSketchLine(ctx, -r * 0.85, r * 0.45, r * 0.85, r * 0.45, style, 4, reveal);
      ctx.strokeStyle = style.accent;
      drawSketchLine(ctx, -r * 0.42, -r * 0.25, r * 0.35, -r * 0.25, style, 5, reveal);
      drawSketchLine(ctx, -r * 0.42, 0, r * 0.18, 0, style, 6, reveal);
      break;
    }
    case "phone": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.42, -r * 0.78, r * 0.84, r * 1.56, 14);
      ctx.stroke();
      ctx.strokeStyle = style.accent;
      drawSketchLine(ctx, -r * 0.2, -r * 0.42, r * 0.2, -r * 0.42, style, 1, reveal);
      drawSketchCircle(ctx, 0, r * 0.56, r * 0.08, style, 2, style.accent, reveal);
      break;
    }
    case "trophy": {
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.6);
      ctx.lineTo(r * 0.5, -r * 0.6);
      ctx.lineTo(r * 0.3, r * 0.12);
      ctx.lineTo(-r * 0.3, r * 0.12);
      ctx.closePath();
      ctx.fillStyle = `${style.accent}35`;
      ctx.fill();
      ctx.stroke();
      drawSketchLine(ctx, 0, r * 0.12, 0, r * 0.55, style, 3, reveal);
      drawSketchLine(ctx, -r * 0.35, r * 0.58, r * 0.35, r * 0.58, style, 4, reveal);
      break;
    }
    case "news": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.72, -r * 0.6, r * 1.44, r * 1.2, 8);
      ctx.stroke();
      ctx.fillStyle = style.accent;
      ctx.fillRect(-r * 0.52, -r * 0.38, r * 0.48, r * 0.42);
      drawSketchLine(ctx, r * 0.12, -r * 0.3, r * 0.52, -r * 0.3, style, 2, reveal);
      drawSketchLine(ctx, r * 0.12, -r * 0.05, r * 0.52, -r * 0.05, style, 3, reveal);
      drawSketchLine(ctx, -r * 0.52, r * 0.28, r * 0.52, r * 0.28, style, 4, reveal);
      break;
    }
    case "brain": {
      drawSketchCircle(ctx, -r * 0.24, -r * 0.1, r * 0.36, style, 1, `${style.accent}22`, reveal);
      drawSketchCircle(ctx, r * 0.24, -r * 0.1, r * 0.36, style, 2, `${style.accent}22`, reveal);
      drawSketchCircle(ctx, 0, r * 0.22, r * 0.32, style, 3, `${style.accent}22`, reveal);
      break;
    }
    case "heart": {
      ctx.fillStyle = style.accent;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.68);
      ctx.bezierCurveTo(-r * 0.9, r * 0.12, -r * 0.85, -r * 0.72, 0, -r * 0.25);
      ctx.bezierCurveTo(r * 0.85, -r * 0.72, r * 0.9, r * 0.12, 0, r * 0.68);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "target":
    default: {
      drawSketchCircle(ctx, 0, 0, r * 0.72, style, 1, undefined, reveal);
      drawSketchCircle(ctx, 0, 0, r * 0.44, style, 2, undefined, reveal);
      drawSketchCircle(ctx, 0, 0, r * 0.16, style, 3, style.accent, reveal);
      break;
    }
  }

  ctx.restore();
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: StyleDefinition,
  t: number
): void {
  ctx.fillStyle = style.background;
  ctx.fillRect(0, 0, w, h);

  if (style.paperGrid) {
    ctx.save();
    ctx.strokeStyle = style.stroke;
    ctx.globalAlpha = 0.05;
    ctx.lineWidth = 1;
    const step = 44;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (style.id === "colorful") {
    // Soft sun & rolling hills
    ctx.save();
    ctx.fillStyle = "#FDE68A";
    ctx.beginPath();
    ctx.arc(w * 0.82, h * 0.22, Math.min(w, h) * 0.09, 0, Math.PI * 2);
    ctx.fill();

    // Gentle drifting cloud
    const cloudX = ((w * 0.15 + t * 14) % (w + 200)) - 100;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(cloudX, h * 0.2, 34, 0, Math.PI * 2);
    ctx.arc(cloudX + 34, h * 0.17, 42, 0, Math.PI * 2);
    ctx.arc(cloudX + 70, h * 0.21, 30, 0, Math.PI * 2);
    ctx.fill();

    // Soft pastel hills
    ctx.fillStyle = style.surface;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.3, h * 0.62, w * 0.6, h * 0.74);
    ctx.quadraticCurveTo(w * 0.85, h * 0.82, w, h * 0.7);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (style.id === "amber_noir") {
    const grad = ctx.createRadialGradient(w * 0.35, h * 0.25, 20, w * 0.35, h * 0.45, w * 0.65);
    grad.addColorStop(0, "rgba(249,115,22,0.22)");
    grad.addColorStop(1, "rgba(22,18,16,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (style.id === "pixel") {
    ctx.save();
    const beam = ctx.createLinearGradient(w * 0.5, 0, w * 0.5, h * 0.8);
    beam.addColorStop(0, "rgba(244,63,94,0.18)");
    beam.addColorStop(1, "rgba(244,63,94,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(w * 0.38, 0);
    ctx.lineTo(w * 0.62, 0);
    ctx.lineTo(w * 0.85, h * 0.85);
    ctx.lineTo(w * 0.15, h * 0.85);
    ctx.closePath();
    ctx.fill();

    // Stage floor tiles
    ctx.fillStyle = style.surface;
    ctx.fillRect(0, h * 0.74, w, h * 0.26);
    ctx.restore();
  }

  if (style.id === "meme") {
    // Comic radial speed lines
    ctx.save();
    ctx.strokeStyle = style.accent;
    ctx.globalAlpha = 0.09;
    ctx.lineWidth = 4;
    const cx = w * 0.5;
    const cy = h * 0.46;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + Math.floor(t * 6) * 0.05;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * Math.min(w, h) * 0.32, cy + Math.sin(a) * Math.min(w, h) * 0.32);
      ctx.lineTo(cx + Math.cos(a) * Math.max(w, h), cy + Math.sin(a) * Math.max(w, h));
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCaptionBar(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  progress: number,
  style: StyleDefinition,
  isVertical: boolean
): void {
  if (!text.trim()) return;
  const words = text.trim().split(/\s+/).filter(Boolean);
  const activeIdx = getActiveWordIndex(text, progress);
  const fontSize = isVertical ? Math.round(w * 0.055) : Math.round(h * 0.056);

  ctx.save();
  ctx.font = `700 ${fontSize}px "Bricolage Grotesque", sans-serif`;
  ctx.textBaseline = "middle";

  // Wrap into lines cleanly
  const maxWidth = w * 0.84;
  const lines: Array<Array<{ word: string; idx: number; width: number }>> = [[]];
  let lineWidth = 0;
  const spaceW = ctx.measureText(" ").width;

  words.forEach((word, idx) => {
    const ww = ctx.measureText(word).width;
    if (lines[lines.length - 1].length > 0 && lineWidth + spaceW + ww > maxWidth) {
      lines.push([{ word, idx, width: ww }]);
      lineWidth = ww;
    } else {
      lineWidth += (lines[lines.length - 1].length > 0 ? spaceW : 0) + ww;
      lines[lines.length - 1].push({ word, idx, width: ww });
    }
  });

  const lineHeight = fontSize * 1.3;
  const boxHeight = lines.length * lineHeight + 24;
  const widestLine = Math.max(
    ...lines.map((line) => line.reduce((acc, item, i) => acc + item.width + (i > 0 ? spaceW : 0), 0))
  );
  const boxWidth = Math.min(w * 0.92, widestLine + 44);
  const boxX = (w - boxWidth) / 2;
  const boxY = h - boxHeight - (isVertical ? h * 0.09 : h * 0.065);

  ctx.fillStyle = style.captionBg;
  ctx.beginPath();
  if (style.pixelated) {
    ctx.rect(boxX, boxY, boxWidth, boxHeight);
  } else {
    ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 14);
  }
  ctx.fill();

  ctx.strokeStyle = style.accent;
  ctx.lineWidth = style.id === "meme" ? 3 : 2;
  ctx.stroke();

  lines.forEach((line, lineIdx) => {
    const totalW = line.reduce((acc, item, i) => acc + item.width + (i > 0 ? spaceW : 0), 0);
    let x = (w - totalW) / 2;
    const y = boxY + 12 + lineIdx * lineHeight + lineHeight / 2;
    line.forEach((item, i) => {
      if (i > 0) x += spaceW;
      ctx.fillStyle = item.idx === activeIdx ? style.accent : style.captionText;
      ctx.textAlign = "left";
      ctx.fillText(item.word, x, y);
      x += item.width;
    });
  });

  ctx.restore();
}

export interface RenderFrameOptions {
  scene: Scene;
  sceneIndex: number;
  totalScenes: number;
  styleId: StyleId;
  localSec: number;
  progress: number;
  speaking: boolean;
  title?: string;
}

export function renderStickmanFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: RenderFrameOptions
): void {
  const style = getStyle(opts.styleId);
  const isVertical = h > w;
  const t = opts.localSec;
  const reveal =
    style.id === "whiteboard" && opts.progress > 0.01 && opts.progress < 0.35
      ? 0.35 + (opts.progress / 0.35) * 0.65
      : 1;

  drawBackground(ctx, w, h, style, t);

  // Camera transform
  ctx.save();
  let camScale = 1;
  let camX = 0;
  let camY = 0;
  switch (opts.scene.camera) {
    case "zoom_in":
      camScale = 1 + opts.progress * 0.08;
      break;
    case "pan_left":
      camX = (0.5 - opts.progress) * 28;
      break;
    case "pan_right":
      camX = (opts.progress - 0.5) * 28;
      break;
    case "bounce":
      camY = Math.sin(opts.progress * Math.PI * 2) * 8;
      camScale = 1 + Math.sin(opts.progress * Math.PI) * 0.035;
      break;
  }

  ctx.translate(w / 2 + camX, h / 2 + camY);
  ctx.scale(camScale, camScale);
  ctx.translate(-w / 2, -h / 2);

  // Ground line
  const groundY = isVertical ? h * 0.72 : h * 0.74;
  ctx.strokeStyle = style.secondaryStroke;
  ctx.lineWidth = Math.max(2, style.lineWidth * 0.55);
  ctx.globalAlpha = style.id === "colorful" ? 0.25 : 0.45;
  drawSketchLine(ctx, w * 0.08, groundY, w * 0.92, groundY, style, 99, reveal);
  ctx.globalAlpha = 1;

  // Layout characters & prop
  const charScale = isVertical ? Math.min(w, h) / 520 : h / 530;
  const propSize = isVertical ? w * 0.34 : h * 0.34;

  if (isVertical) {
    drawProp(ctx, opts.scene.prop, w * 0.5, h * 0.32, propSize, style, t, reveal);
    if (opts.scene.hasPartner) {
      drawStickman(ctx, w * 0.33, groundY, charScale * 0.95, opts.scene.pose, style, t, opts.speaking, 1, false, reveal);
      drawStickman(
        ctx,
        w * 0.68,
        groundY,
        charScale * 0.9,
        opts.scene.secondaryPose || "think",
        style,
        t,
        false,
        -1,
        true,
        reveal
      );
    } else {
      drawStickman(ctx, w * 0.5, groundY, charScale, opts.scene.pose, style, t, opts.speaking, 1, false, reveal);
    }
  } else {
    if (opts.scene.hasPartner) {
      drawStickman(ctx, w * 0.24, groundY, charScale * 0.94, opts.scene.pose, style, t, opts.speaking, 1, false, reveal);
      drawStickman(
        ctx,
        w * 0.46,
        groundY,
        charScale * 0.88,
        opts.scene.secondaryPose || "think",
        style,
        t,
        false,
        -1,
        true,
        reveal
      );
      drawProp(ctx, opts.scene.prop, w * 0.74, h * 0.45, propSize, style, t, reveal);
    } else {
      drawStickman(ctx, w * 0.33, groundY, charScale, opts.scene.pose, style, t, opts.speaking, 1, false, reveal);
      drawProp(ctx, opts.scene.prop, w * 0.68, h * 0.44, propSize * 1.08, style, t, reveal);
    }
  }

  ctx.restore();

  // Top quiet scene heading
  ctx.save();
  const kickerSize = isVertical ? Math.round(w * 0.032) : Math.round(h * 0.028);
  ctx.font = `600 ${kickerSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = style.secondaryStroke;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText(
    `${String(opts.sceneIndex + 1).padStart(2, "0")} / ${String(opts.totalScenes).padStart(2, "0")}  ·  ${opts.scene.heading}`,
    w * 0.055,
    h * 0.05
  );
  ctx.restore();

  // CRT Scanlines & frame
  if (style.scanlines) {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }
    ctx.strokeStyle = style.secondaryStroke;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.restore();
  }

  // Vignette
  if (style.vignette) {
    ctx.save();
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Synced caption bar
  drawCaptionBar(ctx, w, h, opts.scene.caption || opts.scene.narration, opts.progress, style, isVertical);

  // Thin bottom scene progress line
  ctx.fillStyle = style.accent;
  const totalFrac = (opts.sceneIndex + opts.progress) / Math.max(1, opts.totalScenes);
  ctx.fillRect(0, h - 5, w * totalFrac, 5);
}

export function renderStyleThumbnail(
  canvas: HTMLCanvasElement,
  styleId: StyleId
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const sample: Scene = {
    id: "thumb",
    heading: "Preview",
    narration: "",
    caption: "",
    durationSec: 4,
    pose: "wave",
    prop: "lightbulb",
    camera: "static",
    sfx: "pop",
    mood: "curious",
  };
  const style = getStyle(styleId);
  const w = canvas.width;
  const h = canvas.height;
  drawBackground(ctx, w, h, style, 1.2);
  ctx.strokeStyle = style.secondaryStroke;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.4;
  drawSketchLine(ctx, w * 0.1, h * 0.82, w * 0.9, h * 0.82, style, 12, 1);
  ctx.globalAlpha = 1;
  drawStickman(ctx, w * 0.36, h * 0.82, h / 290, sample.pose, style, 1.1, false, 1, false, 1);
  drawProp(ctx, "lightbulb", w * 0.72, h * 0.46, h * 0.42, style, 1.1, 1);
}
