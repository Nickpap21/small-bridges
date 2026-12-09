import { MOTION_LEVELS, type MotionLevel } from '@small-bridges/domain';
import { useCallback, useState } from 'react';

function isMotionLevel(value: unknown): value is MotionLevel {
  return (MOTION_LEVELS as readonly unknown[]).includes(value);
}

/**
 * The child's motion level lives on the document root, where the style sheet
 * reads it. Setting it changes every transition in the app at once.
 */
export function useMotionLevel(): [MotionLevel, (level: MotionLevel) => void] {
  const [level, setLevel] = useState<MotionLevel>(() => {
    const current = document.documentElement.dataset.motion;
    return isMotionLevel(current) ? current : 'calm';
  });
  const change = useCallback((next: MotionLevel) => {
    document.documentElement.dataset.motion = next;
    setLevel(next);
  }, []);
  return [level, change];
}
