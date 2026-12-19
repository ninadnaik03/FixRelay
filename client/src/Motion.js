import { useEffect, useState } from 'react';

const preference = '(prefers-reduced-motion: reduce)';
export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia(preference).matches);
  useEffect(() => {
    const query = matchMedia(preference);
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

export function useVisibility(ref) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let intersecting = false;
    const update = () => setVisible(intersecting && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => { intersecting = entry.isIntersecting; update(); }, { threshold: 0.04 });
    observer.observe(ref.current);
    document.addEventListener('visibilitychange', update);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, [ref]);
  return visible;
}

export function useTimeline(playing, generation, resolution = 120) {
  const [clock, setClock] = useState({ generation, elapsed: 0 });
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const step = Math.min(now - last, resolution * 1.5);
      last = now;
      setClock((previous) => ({ generation, elapsed: (previous.generation === generation ? previous.elapsed : 0) + step }));
    }, resolution);
    return () => window.clearInterval(timer);
  }, [playing, generation, resolution]);
  return clock.generation === generation ? clock.elapsed : 0;
}
