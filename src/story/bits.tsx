/* Small pieces the story chapters share. */
import type { ReactNode } from 'react';
import { motion, transform, useTransform, type MotionValue } from 'motion/react';

export const EASE = [0.2, 0.7, 0.2, 1] as const;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smoothstep = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

/** Map scroll progress to a value. Going through a function keeps motion from handing opacity to a
    native scroll timeline, which drops back to the first value once the range ends before 1. */
export function useRange<T extends string | number>(p: MotionValue<number>, from: number[], to: T[]): MotionValue<T> {
  const at = transform(from, to);
  return useTransform(p, (v: number) => at(v));
}

/** A large serif line that rises in when seen. The one italic phrase goes inside as <em>. */
export function Say({ children, className = '', as = 'h2', id, delay = 0 }: { children: ReactNode; className?: string; as?: 'h2' | 'h3' | 'p'; id?: string; delay?: number }) {
  const Tag = motion[as];
  return (
    <Tag
      id={id}
      className={`display text-balance ${className}`}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={{ duration: 0.9, delay, ease: EASE }}
    >
      {children}
    </Tag>
  );
}
