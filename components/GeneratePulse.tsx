"use client";

import { useEffect, useRef } from "react";

function cssVar(name: string, fallback: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function parseRgb(color: string): [number, number, number] {
  const hex = color.replace("#", "");
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return [Number.parseInt(hex.slice(0, 2), 16), Number.parseInt(hex.slice(2, 4), 16), Number.parseInt(hex.slice(4, 6), 16)];
  }
  const rgb = color.match(/\d+/g);
  if (rgb && rgb.length >= 3) {
    return [Number(rgb[0]), Number(rgb[1]), Number(rgb[2])];
  }
  return [214, 255, 74];
}

export function GeneratePulse({ label }: { label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let running = true;

    const draw = (time: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width <= 0 || height <= 0) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const lime = parseRgb(cssVar("--lime", dark ? "#d6ff4a" : "#c6ef2d"));
      const ink = parseRgb(cssVar("--ink", dark ? "#f4f7f0" : "#121612"));
      const surface = parseRgb(cssVar("--surface", dark ? "#151a15" : "#ffffff"));
      context.fillStyle = `rgb(${surface[0]} ${surface[1]} ${surface[2]})`;
      context.fillRect(0, 0, width, height);

      const gap = width < 420 ? 5.5 : 6;
      const cols = Math.ceil(width / gap) + 1;
      const rows = Math.ceil(height / gap) + 1;
      const t = reduced ? 1.8 : time * 0.001;
      const sweep = 0.2 + (Math.sin(t * 0.85) * 0.5 + 0.5) * 1.25;
      const sweepB = 0.15 + (Math.sin(t * 0.85 + 2.2) * 0.5 + 0.5) * 1.3;

      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const nx = col / Math.max(cols - 1, 1);
          const ny = row / Math.max(rows - 1, 1);
          const fold =
            Math.sin(nx * 6.2 + t * 1.15) * 0.18 +
            Math.sin(ny * 4.8 - t * 0.92) * 0.14 +
            Math.sin((nx + ny * 0.7) * 11 + t * 0.8) * 0.12;
          const ridge = nx * 0.55 + ny * 1.05 + fold;
          const band = Math.exp(-((ridge - sweep) ** 2) * 12);
          const bandB = Math.exp(-((ridge - sweepB) ** 2) * 16) * 0.55;
          const halo = Math.exp(-((ridge - sweep) ** 2) * 3.6);
          const edge = Math.min(nx, ny, 1 - nx, 1 - ny);
          const vignette = Math.min(1, 0.4 + edge * 5);
          const intensity = Math.max(0, Math.min(1, (0.1 + halo * 0.3 + band * 0.85 + bandB) * vignette));
          const radius = 0.45 + intensity * 1.55;
          const mix = intensity > 0.55 ? (intensity - 0.55) * 1.4 : 0;
          const r = Math.round(ink[0] * (1 - mix) + lime[0] * mix);
          const g = Math.round(ink[1] * (1 - mix) + lime[1] * mix);
          const b = Math.round(ink[2] * (1 - mix) + lime[2] * mix);
          context.beginPath();
          context.fillStyle = `rgb(${r} ${g} ${b} / ${0.1 + intensity * 0.9})`;
          context.arc(col * gap + gap / 2, row * gap + gap / 2, radius, 0, Math.PI * 2);
          context.fill();
        }
      }
    };

    const loop = (time: number) => {
      if (!running) return;
      draw(time);
      if (!reduced) frame = window.requestAnimationFrame(loop);
    };

    const observer = new ResizeObserver(() => {
      draw(performance.now());
    });
    observer.observe(canvas);
    frame = window.requestAnimationFrame(loop);

    return () => {
      running = false;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      className="generate-pulse relative overflow-hidden rounded-[1.75rem] border border-line bg-surface shadow-card"
      role="status"
      aria-live="polite"
    >
      <canvas ref={canvasRef} className="block h-56 w-full sm:h-72" aria-hidden />
      <p className="pointer-events-none absolute inset-x-4 bottom-4 rounded-2xl border border-line/70 bg-background/80 px-3 py-2 text-center text-sm font-semibold text-ink backdrop-blur">
        {label}
      </p>
    </div>
  );
}
