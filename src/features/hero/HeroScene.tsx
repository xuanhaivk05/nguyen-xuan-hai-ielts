'use client';

import { Suspense, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Center, ContactShadows, RoundedBox, Text, Text3D } from '@react-three/drei';
import * as THREE from 'three';
import { HeroTextErrorBoundary } from './HeroTextErrorBoundary';

export interface HeroSceneProps {
  scrollProgressRef: MutableRefObject<number>;
  onFirstFrame?: () => void;
}

function ExtrudedBrandMonument() {
  const inkMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#0A0A0A'),
        roughness: 0.36,
        metalness: 0.08,
        clearcoat: 0.35,
        clearcoatRoughness: 0.25,
      }),
    [],
  );

  return (
    <group position={[0, 0.22, 0]}>
      <Center position={[0, 0.62, 0]}>
        <Text3D
          font="/fonts/PlusJakartaSans-Bold.typeface.json"
          size={0.54}
          height={0.18}
          curveSegments={16}
          bevelEnabled
          bevelThickness={0.022}
          bevelSize={0.014}
          bevelOffset={0}
          bevelSegments={5}
          letterSpacing={-0.02}
          material={inkMaterial}
          castShadow
          receiveShadow
        >
          Nguyen Xuan Hai
        </Text3D>
      </Center>

      <Center position={[0, -0.32, 0.06]}>
        <Text3D
          font="/fonts/PlusJakartaSans-Bold.typeface.json"
          size={0.68}
          height={0.22}
          curveSegments={18}
          bevelEnabled
          bevelThickness={0.024}
          bevelSize={0.015}
          bevelOffset={0}
          bevelSegments={6}
          letterSpacing={-0.025}
          material={inkMaterial}
          castShadow
          receiveShadow
        >
          IELTS WRITING
        </Text3D>
      </Center>
    </group>
  );
}

export function HeroScene({ scrollProgressRef, onFirstFrame }: HeroSceneProps) {
  const viewport = useThree((s) => s.viewport);
  const rigRef = useRef<THREE.Group>(null);
  const capsuleRef = useRef<THREE.Mesh>(null);
  const torusRef = useRef<THREE.Mesh>(null);
  const sphereRef = useRef<THREE.Mesh>(null);
  const badgeRef = useRef<THREE.Group>(null);
  const notifiedReadyRef = useRef(false);

  const responsiveScale = Math.min(1.04, Math.max(0.46, viewport.width / 8.4));

  useFrame((state, delta) => {
    if (!notifiedReadyRef.current) {
      notifiedReadyRef.current = true;
      onFirstFrame?.();
    }

    const t = state.clock.getElapsedTime();
    const scroll = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
    const pointerX = state.pointer.x;
    const pointerY = state.pointer.y;

    // Pointer-driven tilt + gentle idle float on main sculptural rig
    if (rigRef.current) {
      const targetRotY = pointerX * 0.16 + scroll * 0.18;
      const targetRotX = -pointerY * 0.1 - scroll * 0.14;
      const targetPosY = Math.sin(t * 0.95) * 0.045 + 0.18 + scroll * 0.25;

      rigRef.current.rotation.y = THREE.MathUtils.damp(
        rigRef.current.rotation.y,
        targetRotY,
        4.5,
        delta,
      );
      rigRef.current.rotation.x = THREE.MathUtils.damp(
        rigRef.current.rotation.x,
        targetRotX,
        4.5,
        delta,
      );
      rigRef.current.position.y = THREE.MathUtils.damp(
        rigRef.current.position.y,
        targetPosY,
        4.5,
        delta,
      );
    }

    // Subtle independent orbital float for the 4 monochrome studio accents
    if (capsuleRef.current) {
      capsuleRef.current.position.y = 0.88 + Math.sin(t * 1.15 + 0.6) * 0.07;
      capsuleRef.current.rotation.z = -0.48 + Math.sin(t * 0.7) * 0.08;
      capsuleRef.current.rotation.x = 0.32 + pointerY * 0.12;
    }

    if (torusRef.current) {
      torusRef.current.position.y = -0.46 + Math.cos(t * 0.95 + 1.2) * 0.06;
      torusRef.current.rotation.x = 0.85 + t * 0.16;
      torusRef.current.rotation.y = -0.35 + pointerX * 0.18;
    }

    if (sphereRef.current) {
      sphereRef.current.position.y = 0.94 + Math.sin(t * 1.25 + 2.3) * 0.065;
    }

    if (badgeRef.current) {
      badgeRef.current.position.y = -0.52 + Math.sin(t * 1.05 + 1.9) * 0.055;
      badgeRef.current.rotation.y = -0.22 + pointerX * 0.14;
      badgeRef.current.rotation.z = 0.05 + Math.cos(t * 0.8) * 0.025;
    }

    // Scroll-linked camera dolly + subtle pitch/yaw handoff into Page 2
    const targetCamZ = 6.15 - scroll * 0.85;
    const targetCamX = pointerX * 0.24 + scroll * 0.22;
    const targetCamY = 0.26 + pointerY * 0.16 - scroll * 0.42;

    state.camera.position.x = THREE.MathUtils.damp(state.camera.position.x, targetCamX, 4, delta);
    state.camera.position.y = THREE.MathUtils.damp(state.camera.position.y, targetCamY, 4, delta);
    state.camera.position.z = THREE.MathUtils.damp(state.camera.position.z, targetCamZ, 4, delta);
    state.camera.lookAt(0, 0.08 - scroll * 0.24, 0);
  });

  return (
    <>
      <color attach="background" args={['#FFFFFF']} />

      {/* Strictly Monochrome Studio Lighting */}
      <ambientLight color="#FFFFFF" intensity={1.35} />
      <directionalLight
        position={[5.5, 7.5, 6.5]}
        color="#FFFFFF"
        intensity={2.1}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[-6, 3.5, -4]} color="#E8E8E8" intensity={1.15} />
      <directionalLight position={[0, -3, 4]} color="#F4F4F4" intensity={0.55} />

      <group ref={rigRef} scale={responsiveScale}>
        {/* Primary Extruded 3D Typography with Facetype -> Layered <Text> ErrorBoundary */}
        <HeroTextErrorBoundary>
          <Suspense fallback={null}>
            <ExtrudedBrandMonument />
          </Suspense>
        </HeroTextErrorBoundary>

        {/* Accent 1 of 4: Matte Near-Black Architectural Capsule */}
        <mesh
          ref={capsuleRef}
          position={[-3.05, 0.88, -0.45]}
          rotation={[0.32, 0.24, -0.48]}
          castShadow
        >
          <capsuleGeometry args={[0.16, 0.52, 16, 32]} />
          <meshPhysicalMaterial
            color="#0A0A0A"
            roughness={0.34}
            metalness={0.08}
            clearcoat={0.3}
            clearcoatRoughness={0.26}
          />
        </mesh>

        {/* Accent 2 of 4: Satin Neutral Grey Torus Ring */}
        <mesh
          ref={torusRef}
          position={[-2.65, -0.46, 0.42]}
          rotation={[0.85, -0.35, 0.2]}
          castShadow
        >
          <torusGeometry args={[0.36, 0.085, 28, 72]} />
          <meshStandardMaterial color="#B8B8B8" roughness={0.28} metalness={0.32} />
        </mesh>

        {/* Accent 3 of 4: Ceramic White Studio Sphere */}
        <mesh ref={sphereRef} position={[3.02, 0.94, -0.35]} castShadow>
          <sphereGeometry args={[0.25, 48, 48]} />
          <meshPhysicalMaterial
            color="#F8F8F8"
            roughness={0.14}
            metalness={0.02}
            clearcoat={0.85}
            clearcoatRoughness={0.1}
          />
        </mesh>

        {/* Accent 4 of 4: Frosted Monochrome Glass Pill Chip ("RACE TO 9.0") */}
        <group ref={badgeRef} position={[2.68, -0.58, 0.58]} rotation={[0.04, -0.22, 0.05]}>
          <RoundedBox args={[1.86, 0.48, 0.12]} radius={0.22} smoothness={6} castShadow>
            <meshPhysicalMaterial
              color="#F2F2F2"
              transmission={0.72}
              transparent
              opacity={0.94}
              roughness={0.22}
              thickness={0.45}
              ior={1.45}
              clearcoat={0.5}
              clearcoatRoughness={0.18}
            />
          </RoundedBox>
          <Suspense fallback={null}>
            <Text
              font="/fonts/PlusJakartaSans-Bold.ttf"
              position={[0, 0, 0.072]}
              fontSize={0.142}
              letterSpacing={0.04}
              anchorX="center"
              anchorY="middle"
              color="#0A0A0A"
            >
              RACE TO 9.0
            </Text>
          </Suspense>
        </group>
      </group>

      {/* Clean White Studio Floor Plane & Soft Monochrome Contact Shadows */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.18, 0]} receiveShadow>
        <planeGeometry args={[28, 28]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.95} metalness={0} />
      </mesh>

      <ContactShadows
        position={[0, -1.16, 0]}
        opacity={0.24}
        scale={13}
        blur={2.4}
        far={3.6}
        resolution={512}
        color="#0A0A0A"
      />
    </>
  );
}
