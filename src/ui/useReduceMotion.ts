import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useSettings } from './settings';

/**
 * Whether to reduce motion: the motion setting, or the OS's reduce-motion preference when set to
 * follow it. `null` until known (so animations can wait for it).
 */
export function useReduceMotion(): boolean | null {
  const { settings, loaded } = useSettings();
  const system = useSystemReduceMotion();
  if (!loaded) return null;
  if (settings.motion === 'system') return system;
  return settings.motion === 'reduced';
}

/** Whether the OS asks for reduced motion; `null` until known. */
function useSystemReduceMotion(): boolean | null {
  const [reduce, setReduce] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (alive) setReduce(value);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}
