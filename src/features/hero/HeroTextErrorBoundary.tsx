'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Text } from '@react-three/drei';

interface HeroTextErrorBoundaryProps {
  children: ReactNode;
}

interface HeroTextErrorBoundaryState {
  hasError: boolean;
}

const DEPTH_LAYERS = [-0.14, -0.105, -0.07, -0.035, 0] as const;

function LayeredTextFallback() {
  return (
    <group>
      {DEPTH_LAYERS.map((z, idx) => {
        const isFront = idx === DEPTH_LAYERS.length - 1;
        const shade = isFront ? '#0A0A0A' : '#1F1F1F';
        return (
          <group key={z} position={[0, 0, z]}>
            <Text
              font="/fonts/PlusJakartaSans-Bold.ttf"
              position={[0, 0.56, 0]}
              fontSize={0.62}
              letterSpacing={-0.03}
              anchorX="center"
              anchorY="middle"
              color={shade}
            >
              Nguyen Xuan Hai
            </Text>
            <Text
              font="/fonts/PlusJakartaSans-Bold.ttf"
              position={[0, -0.34, 0]}
              fontSize={1.06}
              letterSpacing={-0.035}
              anchorX="center"
              anchorY="middle"
              color={shade}
            >
              IELTS
            </Text>
          </group>
        );
      })}
    </group>
  );
}

export class HeroTextErrorBoundary extends Component<
  HeroTextErrorBoundaryProps,
  HeroTextErrorBoundaryState
> {
  public state: HeroTextErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(): HeroTextErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Gracefully fall back to layered 2.5D <Text> planes when facetype parsing fails.
  }

  public render() {
    if (this.state.hasError) {
      return <LayeredTextFallback />;
    }
    return this.props.children;
  }
}
