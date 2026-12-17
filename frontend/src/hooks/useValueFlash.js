import { useEffect, useRef, useState } from "react";

/**
 * Tracks a map of keyed values and returns a Set of keys that recently
 * triggered `predicate(prevValue, nextValue)` for `durationMs`.
 */
export function useValueFlash(valuesMap, predicate, durationMs = 1000) {
  const prevRef = useRef(null);
  const timersRef = useRef({});
  const [flashing, setFlashing] = useState({});

  useEffect(() => {
    const prev = prevRef.current;
    if (prev !== null) {
      const triggered = [];
      for (const [key, nextVal] of Object.entries(valuesMap)) {
        if (Object.prototype.hasOwnProperty.call(prev, key)) {
          if (predicate(prev[key], nextVal, key)) {
            triggered.push(key);
          }
        }
      }

      if (triggered.length > 0) {
        setFlashing((curr) => {
          const next = { ...curr };
          for (const key of triggered) {
            next[key] = (next[key] || 0) + 1;
          }
          return next;
        });

        for (const key of triggered) {
          if (timersRef.current[key]) {
            clearTimeout(timersRef.current[key]);
          }
          timersRef.current[key] = setTimeout(() => {
            setFlashing((curr) => {
              if (!(key in curr)) return curr;
              const copy = { ...curr };
              delete copy[key];
              return copy;
            });
            delete timersRef.current[key];
          }, durationMs);
        }
      }
    }
    prevRef.current = { ...valuesMap };
  }, [valuesMap, predicate, durationMs]);

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach(clearTimeout);
    };
  }, []);

  return flashing;
}
