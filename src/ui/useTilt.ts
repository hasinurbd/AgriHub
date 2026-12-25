import { useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import type { PointerEvent } from 'react';

/** Leans a card towards the mouse. Spread the result on a motion element. */
export function useTilt(degrees = 7) {
  const still = useReducedMotion();
  const x = useMotionValue(0), y = useMotionValue(0);
  const rotateX = useSpring(x, { stiffness: 220, damping: 20 }), rotateY = useSpring(y, { stiffness: 220, damping: 20 });
  return {
    style: { rotateX, rotateY, transformPerspective: 900 },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (still || e.pointerType !== 'mouse') return;
      const r = e.currentTarget.getBoundingClientRect();
      x.set((0.5 - (e.clientY - r.top) / r.height) * degrees * 2);
      y.set(((e.clientX - r.left) / r.width - 0.5) * degrees * 2);
    },
    level: () => { x.set(0); y.set(0); }
  };
}
