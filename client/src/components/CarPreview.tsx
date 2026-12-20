import React, { useEffect, useRef } from 'react';
import type { CarCustomization } from '@formula-typing/shared';
import { drawFormulaCarToContext } from '../car/CarRenderer';

interface CarPreviewProps {
  car: CarCustomization;
  width?: number;
  height?: number;
  animate?: boolean;
  boostPreview?: boolean;
  className?: string;
}

export const CarPreview: React.FC<CarPreviewProps> = ({
  car,
  width = 360,
  height = 126,
  animate = true,
  boostPreview = false,
  className = ''
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let angle = 0;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const targetW = width * dpr;
      const targetH = height * dpr;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      drawFormulaCarToContext(ctx, car, {
        width,
        height,
        wheelAngleRad: angle,
        boostActive: boostPreview,
        includeShadow: true
      });
      ctx.restore();

      if (animate) {
        angle += boostPreview ? 0.34 : 0.08;
        rafId = requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [car, width, height, animate, boostPreview]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${width}px`, maxWidth: '100%', height: 'auto', aspectRatio: `${width} / ${height}` }}
      className={className}
    />
  );
};
