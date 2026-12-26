"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}

export function TiltCard({ children, className = "", maxTilt = 6 }: TiltCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [style, setStyle] = useState<{
    transform: string;
    glareX: number;
    glareY: number;
    active: boolean;
  }>({
    transform: "perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px)",
    glareX: 50,
    glareY: 50,
    active: false,
  });

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const rotateY = (x - 0.5) * maxTilt * 2;
    const rotateX = (0.5 - y) * maxTilt * 2;
    setStyle({
      transform: `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateZ(4px)`,
      glareX: Math.round(x * 100),
      glareY: Math.round(y * 100),
      active: true,
    });
  };

  const handleLeave = () => {
    setStyle((prev) => ({
      ...prev,
      transform: "perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px)",
      active: false,
    }));
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        transform: reducedMotion ? undefined : style.transform,
        transformStyle: "preserve-3d",
        transition: style.active
          ? "transform 90ms ease-out"
          : "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className={`relative will-change-transform ${className}`}
    >
      {children}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          style={{
            opacity: style.active ? 1 : 0,
            background: `radial-gradient(280px circle at ${style.glareX}% ${style.glareY}%, rgba(129, 140, 248, 0.16), rgba(16, 185, 129, 0.08) 40%, transparent 72%)`,
            transition: "opacity 240ms ease",
          }}
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
        />
      )}
    </div>
  );
}
