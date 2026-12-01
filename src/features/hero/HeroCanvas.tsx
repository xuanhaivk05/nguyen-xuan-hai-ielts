'use client';

import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { HeroScene } from './HeroScene';

export interface HeroCanvasProps {
  scrollProgressRef: MutableRefObject<number>;
  onSceneReady?: () => void;
}

export default function HeroCanvas({ scrollProgressRef, onSceneReady }: HeroCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(true);
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) {
          setIsInView(entry.isIntersecting);
        }
      },
      { threshold: 0.02 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!webglSupported) {
    return null;
  }

  return (
    <div
      ref={wrapperRef}
      data-testid="hero-3d-canvas"
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
    >
      <Canvas
        dpr={[1, 1.75]}
        frameloop={isInView ? 'always' : 'never'}
        shadows
        camera={{ position: [0, 0.26, 6.15], fov: 36, near: 0.1, far: 40 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.NoToneMapping,
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
        fallback={null}
        onError={() => setWebglSupported(false)}
      >
        <HeroScene scrollProgressRef={scrollProgressRef} onFirstFrame={onSceneReady} />
      </Canvas>
    </div>
  );
}
