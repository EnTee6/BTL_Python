import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ClusterPoint } from '../types/dataset';

interface Pca3DCanvasProps {
  points: ClusterPoint[];
  explainedVariance: [number, number, number];
  colors: string[];
  selectedId: string | null;
  onSelectPoint: (pt: ClusterPoint) => void;
}

interface ProjectedPoint {
  point: ClusterPoint;
  sx: number;
  sy: number;
  depth: number;
  radius: number;
}

export const Pca3DCanvas: React.FC<Pca3DCanvasProps> = ({
  points,
  explainedVariance,
  colors,
  selectedId,
  onSelectPoint,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const projectedRef = useRef<ProjectedPoint[]>([]);

  const [yaw, setYaw] = useState(0.62);
  const [pitch, setPitch] = useState(0.38);
  const [dragging, setDragging] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number; yaw: number; pitch: number }>({
    x: 0,
    y: 0,
    yaw: 0.62,
    pitch: 0.38,
  });
  const [hovered, setHovered] = useState<ProjectedPoint | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const cx = w / 2;
    const cy = h / 2;

    // Normalize coordinates to [-1, 1] cube
    const maxAbs = Math.max(
      1,
      ...points.flatMap((p) => [Math.abs(p.pc1), Math.abs(p.pc2), Math.abs(p.pc3)])
    );
    const scale = Math.min(w, h) * 0.34;
    const cameraDist = 3.6;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const project = (x: number, y: number, z: number) => {
      const rx = x * cosY - z * sinY;
      const rz1 = x * sinY + z * cosY;
      const ry = y * cosP - rz1 * sinP;
      const rz = y * sinP + rz1 * cosP;
      const perspective = cameraDist / (cameraDist - rz * 0.65);
      return {
        sx: cx + rx * scale * perspective,
        sy: cy - ry * scale * perspective,
        depth: rz,
        perspective,
      };
    };

    ctx.clearRect(0, 0, w, h);

    // Draw subtle 3D grid floor at y = -0.9
    ctx.strokeStyle = 'rgba(56, 32, 84, 0.55)';
    ctx.lineWidth = 1;
    for (let g = -1; g <= 1; g += 0.5) {
      const p1 = project(g, -0.95, -1);
      const p2 = project(g, -0.95, 1);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();

      const q1 = project(-1, -0.95, g);
      const q2 = project(1, -0.95, g);
      ctx.beginPath();
      ctx.moveTo(q1.sx, q1.sy);
      ctx.lineTo(q2.sx, q2.sy);
      ctx.stroke();
    }

    // Draw 3D coordinate axes
    const origin = project(0, 0, 0);
    const axes: { end: [number, number, number]; label: string; color: string }[] = [
      { end: [1.12, 0, 0], label: `PC1 (${explainedVariance[0]}%)`, color: '#00FF87' },
      { end: [0, 1.12, 0], label: `PC2 (${explainedVariance[1]}%)`, color: '#04F5FF' },
      { end: [0, 0, 1.12], label: `PC3 (${explainedVariance[2]}%)`, color: '#FF2882' },
    ];

    axes.forEach((axis) => {
      const tip = project(axis.end[0], axis.end[1], axis.end[2]);
      ctx.strokeStyle = axis.color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(origin.sx, origin.sy);
      ctx.lineTo(tip.sx, tip.sy);
      ctx.stroke();

      ctx.globalAlpha = 0.9;
      ctx.fillStyle = axis.color;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillText(axis.label, tip.sx + 6, tip.sy + 4);
    });
    ctx.globalAlpha = 1;

    // Project and depth-sort player nodes
    const projected: ProjectedPoint[] = points
      .map((pt) => {
        const p = project(pt.pc1 / maxAbs, pt.pc2 / maxAbs, pt.pc3 / maxAbs);
        return {
          point: pt,
          sx: p.sx,
          sy: p.sy,
          depth: p.depth,
          radius: Math.max(5.5, 7.5 * p.perspective),
        };
      })
      .sort((a, b) => a.depth - b.depth);

    projectedRef.current = projected;

    projected.forEach((item) => {
      const color = colors[item.point.cluster % colors.length];
      const isSelected = item.point.id === selectedId;
      const isHovered = hovered?.point.id === item.point.id;

      // Drop line to floor for spatial readability
      const floorPt = project(
        item.point.pc1 / maxAbs,
        -0.95,
        item.point.pc3 / maxAbs
      );
      ctx.strokeStyle = color;
      ctx.globalAlpha = isSelected || isHovered ? 0.45 : 0.16;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(item.sx, item.sy);
      ctx.lineTo(floorPt.sx, floorPt.sy);
      ctx.stroke();

      // Node circle
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(item.sx, item.sy, isSelected || isHovered ? item.radius + 2.5 : item.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isSelected || isHovered ? '#F8F7FC' : '#140821';
      ctx.lineWidth = isSelected || isHovered ? 2 : 1.5;
      ctx.stroke();

      // Label top stars or selected/hovered
      if (isSelected || isHovered || points.length <= 24) {
        ctx.fillStyle = isSelected || isHovered ? '#F8F7FC' : '#B8A9C9';
        ctx.font = `${isSelected || isHovered ? '600' : '500'} 11px "Plus Jakarta Sans", sans-serif`;
        const shortName = item.point.playerName.split(' ').slice(-1)[0];
        ctx.fillText(shortName, item.sx + item.radius + 5, item.sy + 3);
      }
    });
  }, [points, explainedVariance, colors, yaw, pitch, selectedId, hovered]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setDragging(true);
    dragOriginRef.current = { x: e.clientX, y: e.clientY, yaw, pitch };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragging) {
      const dx = e.clientX - dragOriginRef.current.x;
      const dy = e.clientY - dragOriginRef.current.y;
      setYaw(dragOriginRef.current.yaw + dx * 0.008);
      setPitch(Math.max(-1.25, Math.min(1.25, dragOriginRef.current.pitch + dy * 0.008)));
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    let hit: ProjectedPoint | null = null;
    for (let i = projectedRef.current.length - 1; i >= 0; i--) {
      const item = projectedRef.current[i];
      const dist = Math.hypot(mx - item.sx, my - item.sy);
      if (dist <= item.radius + 6) {
        hit = item;
        break;
      }
    }
    setHovered(hit);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    const moved = Math.hypot(
      e.clientX - dragOriginRef.current.x,
      e.clientY - dragOriginRef.current.y
    );
    setDragging(false);
    if (moved < 5 && hovered) {
      onSelectPoint(hovered.point);
    }
  };

  return (
    <div className="relative h-[400px] w-full overflow-hidden rounded-lg border border-[#382054] bg-[#140821]">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setDragging(false);
          setHovered(null);
        }}
        className={`h-full w-full ${dragging ? 'cursor-grabbing' : hovered ? 'cursor-pointer' : 'cursor-grab'}`}
      />

      <div className="pointer-events-none absolute left-3 top-3 text-[11px] text-[#B8A9C9]">
        Kéo chuột để xoay không gian PCA 3D · Nhấp điểm để xem hồ sơ
      </div>

      <button
        type="button"
        onClick={() => {
          setYaw(0.62);
          setPitch(0.38);
        }}
        className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-md border border-[#382054] bg-[#1E0D30] px-2.5 py-1 text-xs text-[#F8F7FC] hover:border-[#00FF87]"
      >
        <RotateCcw className="h-3 w-3" />
        Đặt lại góc nhìn
      </button>

      {hovered && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-[#382054] bg-[#1E0D30]/95 px-3 py-2 text-xs shadow-lg"
          style={{
            left: Math.min(Math.max(12, hovered.sx + 14), 460),
            top: Math.max(12, hovered.sy - 56),
          }}
        >
          <div className="font-semibold text-[#F8F7FC]">{hovered.point.playerName}</div>
          <div className="text-[#B8A9C9]">
            {hovered.point.club} · {hovered.point.position} · Cụm {hovered.point.cluster}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#00FF87]">
            PC1: {hovered.point.pc1} · PC2: {hovered.point.pc2} · PC3: {hovered.point.pc3}
          </div>
        </div>
      )}
    </div>
  );
};
