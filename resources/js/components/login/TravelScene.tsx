import { useEffect, useRef } from 'react';
import { createTravelScene, type Quality } from './scene';

/**
 * Mounts the Three.js scene. Loaded lazily (its own chunk with three + gsap),
 * so the login form is usable before any 3D code arrives.
 */
export default function TravelScene({ onFail }: { onFail: () => void }) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const nav = navigator as Navigator & { deviceMemory?: number };
        const quality: Quality =
            window.innerWidth < 820 || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 ? 'low' : 'high';
        return createTravelScene(el, { quality, reducedMotion, maskUrl: '/images/login/land-mask.png', onFail });
    }, [onFail]);

    return <div ref={ref} className="tl-scene-canvas" aria-hidden="true" />;
}
