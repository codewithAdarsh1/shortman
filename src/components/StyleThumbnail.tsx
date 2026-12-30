import { useEffect, useRef } from "react";
import type { StyleId } from "../types/studio";
import { renderStyleThumbnail } from "../engine/stickmanRenderer";

interface StyleThumbnailProps {
  styleId: StyleId;
  className?: string;
}

export function StyleThumbnail({ styleId, className = "" }: StyleThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderStyleThumbnail(canvas, styleId);
  }, [styleId]);

  return (
    <canvas
      ref={canvasRef}
      width={240}
      height={135}
      aria-hidden="true"
      className={`block h-full w-full object-cover ${className}`}
    />
  );
}
