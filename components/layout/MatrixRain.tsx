"use client";

import { useEffect, useRef } from "react";

const GLYPHS = "01アイウエオカキクケコサシスセソタチツテトナニヌネノ<>{}[]/\\|=+*#$%&";
const FONT_SIZE = 14;
const FRAME_MS = 90;

/**
 * Decorative falling-glyph field for the hero.
 *
 * Deliberately cheap: one canvas, ~11fps, and the classic trailing effect comes
 * from painting a translucent black rectangle over the previous frame rather
 * than from tracking per-glyph history. Skipped entirely for anyone who has
 * asked their OS to reduce motion.
 */
export function MatrixRain({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    let columns: number[] = [];
    let frame = 0;
    let last = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.font = `${FONT_SIZE}px ui-monospace, monospace`;
      context.textBaseline = "top";

      const count = Math.ceil(width / FONT_SIZE);
      columns = Array.from({ length: count }, () => Math.random() * -40);
    };

    const draw = (time: number) => {
      frame = window.requestAnimationFrame(draw);
      if (time - last < FRAME_MS) return;
      last = time;

      context.fillStyle = "rgba(0, 0, 0, 0.09)";
      context.fillRect(0, 0, width, height);

      for (let index = 0; index < columns.length; index += 1) {
        const x = index * FONT_SIZE;
        const y = columns[index] * FONT_SIZE;
        const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

        // The leading glyph is brighter, which is what makes the trail read.
        context.fillStyle = "rgba(180, 255, 214, 0.85)";
        context.fillText(glyph, x, y);
        context.fillStyle = "rgba(0, 255, 106, 0.55)";
        context.fillText(glyph, x, y - FONT_SIZE);

        if (y > height && Math.random() > 0.975) {
          columns[index] = 0;
        } else {
          columns[index] += 1;
        }
      }
    };

    resize();
    frame = window.requestAnimationFrame(draw);

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={className} />;
}
