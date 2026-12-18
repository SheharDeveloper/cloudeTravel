import { useEffect, useRef } from 'react';

/**
 * The airport terminal behind everything: evening sky, a soft-focus skyline
 * with landmarks (clock tower, lattice tower, dome, spire), the terminal's
 * glass wall and a glossy floor reflecting it. Painted once per resize.
 */

function rand(seed: number) {
    // deterministic, so the skyline doesn't change on every resize
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function paintSkyline(g: CanvasRenderingContext2D, W: number, H: number, horizon: number) {
    const r = rand(7);
    const unit = H / 900;

    // back layer: distant towers
    g.fillStyle = '#0b2347';
    for (let x = 0; x < W; ) {
        const w = (30 + r() * 70) * unit, h = (60 + r() * 170) * unit;
        g.fillRect(x, horizon - h, w, h);
        x += w + r() * 10 * unit;
    }

    const windows = (x: number, y: number, w: number, h: number) => {
        for (let wy = y + 6 * unit; wy < y + h - 4 * unit; wy += 9 * unit) {
            for (let wx = x + 4 * unit; wx < x + w - 4 * unit; wx += 8 * unit) {
                if (r() < 0.42) {
                    g.fillStyle = r() < 0.7 ? `rgba(255,205,120,${0.35 + r() * 0.5})` : `rgba(120,200,255,${0.3 + r() * 0.5})`;
                    g.fillRect(wx, wy, 3 * unit, 4 * unit);
                }
            }
        }
    };

    // front layer: buildings with lit windows
    for (let x = 0; x < W; ) {
        const w = (40 + r() * 90) * unit, h = (40 + r() * 140) * unit;
        g.fillStyle = '#081a36';
        g.fillRect(x, horizon - h, w, h);
        windows(x, horizon - h, w, h);
        x += w + (6 + r() * 26) * unit;
    }

    const sil = '#071630';
    // clock tower (left)
    const ct = W * 0.045, cw = 46 * unit, chh = 330 * unit;
    g.fillStyle = sil;
    g.fillRect(ct, horizon - chh, cw, chh);
    g.fillRect(ct - 6 * unit, horizon - chh - 50 * unit, cw + 12 * unit, 50 * unit);
    g.beginPath();
    g.moveTo(ct - 6 * unit, horizon - chh - 50 * unit);
    g.lineTo(ct + cw / 2, horizon - chh - 150 * unit);
    g.lineTo(ct + cw + 6 * unit, horizon - chh - 50 * unit);
    g.fill();
    g.fillRect(ct + cw / 2 - 2 * unit, horizon - chh - 185 * unit, 4 * unit, 40 * unit);
    const clock = g.createRadialGradient(ct + cw / 2, horizon - chh - 25 * unit, 2, ct + cw / 2, horizon - chh - 25 * unit, 20 * unit);
    clock.addColorStop(0, 'rgba(255,235,180,1)');
    clock.addColorStop(0.6, 'rgba(255,210,130,.85)');
    clock.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = clock;
    g.beginPath();
    g.arc(ct + cw / 2, horizon - chh - 25 * unit, 20 * unit, 0, Math.PI * 2);
    g.fill();
    windows(ct, horizon - chh, cw, chh);

    // lattice tower
    const lx = W * 0.3, lh = 300 * unit;
    g.fillStyle = sil;
    g.beginPath();
    g.moveTo(lx - 70 * unit, horizon);
    g.quadraticCurveTo(lx - 18 * unit, horizon - lh * 0.45, lx - 4 * unit, horizon - lh);
    g.lineTo(lx + 4 * unit, horizon - lh);
    g.quadraticCurveTo(lx + 18 * unit, horizon - lh * 0.45, lx + 70 * unit, horizon);
    g.closePath();
    g.fill();
    g.fillRect(lx - 1.5 * unit, horizon - lh - 40 * unit, 3 * unit, 40 * unit);
    g.strokeStyle = 'rgba(255,200,120,.35)';
    g.lineWidth = 1.2 * unit;
    for (const k of [0.25, 0.5]) {
        const y = horizon - lh * k, half = 70 * unit * (1 - k) * 0.75;
        g.beginPath();
        g.moveTo(lx - half, y);
        g.lineTo(lx + half, y);
        g.stroke();
    }

    // dome
    const dx = W * 0.56;
    g.fillStyle = sil;
    g.fillRect(dx - 80 * unit, horizon - 60 * unit, 160 * unit, 60 * unit);
    g.beginPath();
    g.ellipse(dx, horizon - 60 * unit, 52 * unit, 62 * unit, 0, Math.PI, 0);
    g.fill();
    g.fillRect(dx - 2 * unit, horizon - 150 * unit, 4 * unit, 30 * unit);

    // spire skyscraper (right)
    const sx = W * 0.82;
    g.beginPath();
    g.moveTo(sx - 34 * unit, horizon);
    g.lineTo(sx - 20 * unit, horizon - 240 * unit);
    g.lineTo(sx - 8 * unit, horizon - 330 * unit);
    g.lineTo(sx, horizon - 430 * unit);
    g.lineTo(sx + 8 * unit, horizon - 330 * unit);
    g.lineTo(sx + 20 * unit, horizon - 240 * unit);
    g.lineTo(sx + 34 * unit, horizon);
    g.closePath();
    g.fill();
    windows(sx - 20 * unit, horizon - 240 * unit, 40 * unit, 240 * unit);
    g.fillStyle = '#ff4d4d';
    g.beginPath();
    g.arc(sx, horizon - 430 * unit, 2.5 * unit, 0, Math.PI * 2);
    g.fill();
}

function paint(canvas: HTMLCanvasElement) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = Math.floor(canvas.clientWidth * dpr), H = Math.floor(canvas.clientHeight * dpr);
    if (!W || !H) return;
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d')!;
    const horizon = H * 0.66;

    // sky
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#020a1a');
    sky.addColorStop(0.55, '#061c3d');
    sky.addColorStop(1, '#0b3366');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // stars
    const r = rand(3);
    for (let i = 0; i < 160; i++) {
        g.fillStyle = `rgba(200,225,255,${0.15 + r() * 0.5})`;
        g.fillRect(r() * W, r() * horizon * 0.55, 1.2, 1.2);
    }

    // horizon glow behind the globe
    const hg = g.createRadialGradient(W * 0.28, horizon, 10, W * 0.28, horizon, W * 0.55);
    hg.addColorStop(0, 'rgba(0,150,255,.28)');
    hg.addColorStop(1, 'rgba(0,80,200,0)');
    g.fillStyle = hg;
    g.fillRect(0, 0, W, H);

    // skyline, slightly out of focus
    const sk = document.createElement('canvas');
    sk.width = W;
    sk.height = H;
    paintSkyline(sk.getContext('2d')!, W, H, horizon);
    g.save();
    g.filter = `blur(${1.6 * dpr}px)`;
    g.drawImage(sk, 0, 0);
    g.restore();

    // glossy floor with the skyline reflected
    const floor = g.createLinearGradient(0, horizon, 0, H);
    floor.addColorStop(0, '#0a2a55');
    floor.addColorStop(0.35, '#061a38');
    floor.addColorStop(1, '#020a18');
    g.fillStyle = floor;
    g.fillRect(0, horizon, W, H - horizon);
    g.save();
    g.globalAlpha = 0.3;
    g.filter = `blur(${5 * dpr}px)`;
    g.translate(0, horizon * 2);
    g.scale(1, -1);
    g.drawImage(sk, 0, 0, W, horizon, 0, 0, W, horizon);
    g.restore();
    const fade = g.createLinearGradient(0, horizon, 0, H);
    fade.addColorStop(0, 'rgba(2,10,24,0)');
    fade.addColorStop(0.6, 'rgba(2,10,24,.85)');
    fade.addColorStop(1, 'rgba(2,10,24,1)');
    g.fillStyle = fade;
    g.fillRect(0, horizon, W, H - horizon);

    // floor seams converging to a vanishing point
    g.strokeStyle = 'rgba(120,180,255,.06)';
    g.lineWidth = 1 * dpr;
    for (let i = -12; i <= 12; i++) {
        g.beginPath();
        g.moveTo(W * 0.4 + i * W * 0.02, horizon);
        g.lineTo(W * 0.4 + i * W * 0.22, H);
        g.stroke();
    }
    for (let k = 1; k < 7; k++) {
        const y = horizon + (H - horizon) * Math.pow(k / 7, 1.8);
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(W, y);
        g.stroke();
    }

    // terminal glass wall: mullions, transom, reflections
    g.fillStyle = 'rgba(3,12,28,.85)';
    const bays = 7;
    for (let i = 0; i <= bays; i++) {
        const x = (i / bays) * W;
        g.fillRect(x - 5 * dpr, 0, 10 * dpr, horizon + 4 * dpr);
    }
    g.fillRect(0, H * 0.16, W, 8 * dpr);
    g.fillRect(0, horizon - 2 * dpr, W, 7 * dpr);
    g.fillStyle = 'rgba(2,8,20,.9)';
    g.fillRect(0, 0, W, H * 0.045);
    const glare = g.createLinearGradient(0, 0, W, horizon);
    glare.addColorStop(0.15, 'rgba(255,255,255,0)');
    glare.addColorStop(0.22, 'rgba(160,210,255,.05)');
    glare.addColorStop(0.3, 'rgba(255,255,255,0)');
    glare.addColorStop(0.62, 'rgba(255,255,255,0)');
    glare.addColorStop(0.68, 'rgba(160,210,255,.04)');
    glare.addColorStop(0.74, 'rgba(255,255,255,0)');
    g.fillStyle = glare;
    g.fillRect(0, 0, W, horizon);

    // vignette
    const v = g.createRadialGradient(W * 0.45, H * 0.5, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    v.addColorStop(0, 'rgba(2,8,20,0)');
    v.addColorStop(1, 'rgba(2,8,20,.7)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
}

export default function AirportBackdrop() {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        let t = 0;
        const run = () => { cancelAnimationFrame(t); t = requestAnimationFrame(() => paint(canvas)); };
        run();
        const ro = new ResizeObserver(run);
        ro.observe(canvas);
        return () => { ro.disconnect(); cancelAnimationFrame(t); };
    }, []);
    return <canvas ref={ref} className="tl-backdrop" aria-hidden="true" />;
}
