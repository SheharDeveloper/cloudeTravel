/**
 * Shown while the 3D scene loads, and instead of it where WebGL is unavailable:
 * a still passport on its glowing plinth, drawn with CSS/SVG.
 */
export default function SceneFallback() {
    return (
        <div className="tl-fallback" aria-hidden="true">
            <div className="tl-fallback-globe" />
            <div className="tl-fallback-passport">
                <span className="tl-fallback-pass" />
                <div className="tl-fallback-cover">
                    <span className="tl-fallback-title">PASSPORT</span>
                    <svg viewBox="0 0 100 100" width="44%">
                        <g fill="none" stroke="currentColor" strokeWidth="4">
                            <circle cx="50" cy="50" r="44" />
                            <ellipse cx="50" cy="50" rx="22" ry="44" />
                            <line x1="50" y1="6" x2="50" y2="94" />
                            <path d="M8 34 Q50 24 92 34 M6 50 H94 M8 66 Q50 76 92 66" />
                        </g>
                    </svg>
                    <svg viewBox="0 0 60 40" width="22%">
                        <g fill="none" stroke="currentColor" strokeWidth="3.5">
                            <rect x="2" y="2" width="56" height="36" />
                            <line x1="2" y1="13" x2="58" y2="13" />
                            <line x1="2" y1="27" x2="58" y2="27" />
                        </g>
                        <circle cx="30" cy="20" r="6" fill="currentColor" />
                    </svg>
                </div>
            </div>
            <div className="tl-fallback-platform" />
        </div>
    );
}
