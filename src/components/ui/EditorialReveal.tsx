'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotionPreference } from './useReducedMotionPreference';

export interface EditorialRevealProps {
  children: ReactNode;
  delay?: number;
  yOffset?: number;
  className?: string;
}

const EDITORIAL_EASE: [number, number, number, number] = [0.65, 0, 0.35, 1];

export function EditorialReveal({
  children,
  delay = 0,
  yOffset = 20,
  className = '',
}: EditorialRevealProps) {
  const prefersReducedMotion = useReducedMotionPreference();
  const hasIntersectionObserver = typeof IntersectionObserver !== 'undefined';

  if (prefersReducedMotion || !hasIntersectionObserver) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-48px' }}
      transition={{
        duration: 0.68,
        delay,
        ease: EDITORIAL_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
