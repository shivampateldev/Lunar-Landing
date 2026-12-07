import React, { useEffect, useRef } from "react";

interface LanderCanvasProps {
  obs: number[];
  action: number;
  status?: string;
  width?: number;
  height?: number;
  label?: string;
  showOverlay?: boolean;
}

export const LanderCanvas: React.FC<LanderCanvasProps> = ({
  obs,
  action,
  status = "airborne",
  width = 400,
  height = 250,
  label,
  showOverlay = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Sky background
    ctx.fillStyle = "#050811";
    ctx.fillRect(0, 0, w, h);

    // Subtle stars
    ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 73) % 97) * (w / 100);
      const sy = ((i * 41) % 61) * (h / 100);
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }

    // Ground & terrain
    const groundY = h * 0.82;
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, groundY - 12);
    ctx.lineTo(w * 0.25, groundY - 4);
    ctx.lineTo(w * 0.38, groundY);
    ctx.lineTo(w * 0.62, groundY);
    ctx.lineTo(w * 0.75, groundY - 6);
    ctx.lineTo(w, groundY - 16);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Landing pad
    const padLeft = w * 0.4;
    const padRight = w * 0.6;
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padLeft, groundY);
    ctx.lineTo(padRight, groundY);
    ctx.stroke();

    // Landing pad flags
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(padLeft - 2, groundY - 18, 2, 18);
    ctx.fillRect(padRight, groundY - 18, 2, 18);
    ctx.beginPath();
    ctx.moveTo(padLeft, groundY - 18);
    ctx.lineTo(padLeft + 10, groundY - 14);
    ctx.lineTo(padLeft, groundY - 10);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(padRight, groundY - 18);
    ctx.lineTo(padRight - 10, groundY - 14);
    ctx.lineTo(padRight, groundY - 10);
    ctx.fill();

    // Map obs: x in [-1, 1], y in [0, 1.5], angle in [-pi, pi]
    const x = obs[0] ?? 0;
    const y = obs[1] ?? 0.8;
    const angle = obs[4] ?? 0;
    const leg1 = (obs[6] ?? 0) > 0.5;
    const leg2 = (obs[7] ?? 0) > 0.5;

    const px = w * 0.5 + x * (w * 0.42);
    const py = groundY - y * (h * 0.48) - 10;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-angle);

    // Thruster flames
    if (action === 2) {
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.moveTo(-5, 10);
      ctx.lineTo(5, 10);
      ctx.lineTo(0, 26 + Math.random() * 6);
      ctx.closePath();
      ctx.fill();
    } else if (action === 1) {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.moveTo(10, -4);
      ctx.lineTo(10, 4);
      ctx.lineTo(22, 0);
      ctx.closePath();
      ctx.fill();
    } else if (action === 3) {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-10, 4);
      ctx.lineTo(-22, 0);
      ctx.closePath();
      ctx.fill();
    }

    // Lander legs
    ctx.strokeStyle = leg1 || leg2 ? "#10b981" : "#94a3b8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(-14, 14);
    ctx.moveTo(8, 6);
    ctx.lineTo(14, 14);
    ctx.stroke();

    // Lander body
    ctx.fillStyle = status === "crashed" ? "#ef4444" : "#8b5cf6";
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-9, -8);
    ctx.lineTo(9, -8);
    ctx.lineTo(11, 6);
    ctx.lineTo(-11, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    if (showOverlay) {
      const vx = obs[2] ?? 0;
      const vy = obs[3] ?? 0;
      // Velocity vector (cyan)
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + vx * 35, py - vy * 35);
      ctx.stroke();

      // Gravity vector (amber)
      ctx.strokeStyle = "rgba(245, 158, 11, 0.7)";
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py + 24);
      ctx.stroke();
    }

    if (label) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
      ctx.fillRect(8, 8, 120, 22);
      ctx.fillStyle = "#22d3ee";
      ctx.font = "600 11px Inter, sans-serif";
      ctx.fillText(label, 14, 23);
    }
  }, [obs, action, status, width, height, label]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{
        width: "100%",
        height: "auto",
        display: "block",
        borderRadius: 6,
        border: "1px solid #1e293b",
        background: "#050811",
      }}
    />
  );
};
