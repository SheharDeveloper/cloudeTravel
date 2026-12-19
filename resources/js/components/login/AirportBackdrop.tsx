import { useEffect, useRef } from 'react';

/**
 * The airport terminal behind everything, in daylight: bright sky with soft
 * clouds, a pale out-of-focus skyline with the control tower, the terminal's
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

    // back layer: distant towers, hazy
    g.fillStyle = '#c3d6e8';
    for (let x = 0; x < W; ) {
        const w = (30 + r() * 70) * unit, h = (60 + r() * 190) * unit;
        g.fillRect(x, horizon - h, w, h);
        x += w + r() * 12 * unit;
    }

    // front layer: buildings with glass bands
    for (let x = 0; x < W; ) {
        const w = (40 + r() * 90) * unit, h = (40 + r() * 150) * unit;
        g.fillStyle = '#adc4da';
        g.fillRect(x, horizon - h, w, h);
        g.fillStyle = 'rgba(255,255,255,.35)';
        for (let y = horizon - h + 8 * unit; y < horizon - 4 * unit; y += 12 * unit) g.fillRect(x + 4 * unit, y, w - 8 * unit, 3 * unit);
        x += w + (6 + r() * 26) * unit;
    }

    const sil = '#98b2cb';
    // control tower (left)
    const tx = W * 0.05, shaft = 26 * unit, th = 380 * unit;
    g.fillStyle = sil;
    g.fillRect(tx - shaft / 2, horizon - th, shaft, th);
    g.beginPath();
    g.moveTo(tx - 46 * unit, horizon - th);
    g.lineTo(tx + 46 * unit, horizon - th);
    g.lineTo(tx + 36 * unit, horizon - th - 46 * unit);
    g.lineTo(tx - 36 * unit, horizon - th - 46 * unit);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(235,245,255,.75)'; // cab glass
    g.fillRect(tx - 34 * unit, horizon - th - 38 * unit, 68 * unit, 22 * unit);
    g.fillStyle = sil;
    g.fillRect(tx - 40 * unit, horizon - th - 58 * unit, 80 * unit, 12 * unit);
    g.fillRect(tx - 1.5 * unit, horizon - th - 110 * unit, 3 * unit, 52 * unit);

    // lattice tower
    const lx = W * 0.32, lh = 280 * unit;
    g.beginPath();
    g.moveTo(lx - 66 * unit, horizon);
    g.quadraticCurveTo(lx - 16 * unit, horizon - lh * 0.45, lx - 4 * unit, horizon - lh);
    g.lineTo(lx + 4 * unit, horizon - lh);
    g.quadraticCurveTo(lx + 16 * unit, horizon - lh * 0.45, lx + 66 * unit, horizon);
    g.closePath();
    g.fill();

    // spire skyscraper (right)
    const sx = W * 0.8;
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
}

function cloud(g: CanvasRenderingContext2D, x: number, y: number, s: number, a: number) {
    for (const [dx, dy, rr] of [[0, 0, 1], [0.9, 0.15, 0.8], [-0.9, 0.2, 0.75], [0.35, -0.35, 0.7], [-0.4, -0.25, 0.6], [1.6, 0.3, 0.55]]) {
        const cx = x + dx * s, cy = y + dy * s, rad = rr * s;
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
        gr.addColorStop(0, `rgba(255,255,255,${a})`);
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(cx, cy, rad, 0, Math.PI * 2);
        g.fill();
    }
}

function paint(canvas: HTMLCanvasElement) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = Math.floor(canvas.clientWidth * dpr), H = Math.floor(canvas.clientHeight * dpr);
    if (!W || !H) return;
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d')!;
    const horizon = H * 0.64;

    // sky
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#8fc4ec');
    sky.addColorStop(0.5, '#c4e1f6');
    sky.addColorStop(1, '#eaf5fd');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // sun glow, top right
    const sun = g.createRadialGradient(W * 0.78, H * 0.08, 10, W * 0.78, H * 0.08, W * 0.5);
    sun.addColorStop(0, 'rgba(255,255,255,.9)');
    sun.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, W, horizon);

    // clouds
    const r = rand(11);
    for (let i = 0; i < 9; i++) cloud(g, r() * W, H * (0.08 + r() * 0.3), (40 + r() * 70) * (H / 900), 0.55 + r() * 0.3);

    // skyline, out of focus
    const sk = document.createElement('canvas');
    sk.width = W;
    sk.height = H;
    paintSkyline(sk.getContext('2d')!, W, H, horizon);
    g.save();
    g.filter = `blur(${2.2 * dpr}px)`;
    g.globalAlpha = 0.9;
    g.drawImage(sk, 0, 0);
    g.restore();
    // haze over the horizon
    const haze = g.createLinearGradient(0, horizon - H * 0.2, 0, horizon);
    haze.addColorStop(0, 'rgba(234,245,253,0)');
    haze.addColorStop(1, 'rgba(234,245,253,.55)');
    g.fillStyle = haze;
    g.fillRect(0, horizon - H * 0.2, W, H * 0.2);

    // glossy floor with the skyline reflected
    const floor = g.createLinearGradient(0, horizon, 0, H);
    floor.addColorStop(0, '#e6eff7');
    floor.addColorStop(0.4, '#d3e0ec');
    floor.addColorStop(1, '#bccddd');
    g.fillStyle = floor;
    g.fillRect(0, horizon, W, H - horizon);
    g.save();
    g.globalAlpha = 0.35;
    g.filter = `blur(${6 * dpr}px)`;
    g.translate(0, horizon * 2);
    g.scale(1, -1);
    g.drawImage(sk, 0, 0, W, horizon, 0, 0, W, horizon);
    g.restore();
    const fade = g.createLinearGradient(0, horizon, 0, H);
    fade.addColorStop(0, 'rgba(214,226,238,0)');
    fade.addColorStop(0.7, 'rgba(200,214,228,.7)');
    fade.addColorStop(1, 'rgba(190,205,221,.9)');
    g.fillStyle = fade;
    g.fillRect(0, horizon, W, H - horizon);

    // floor seams and sun streaks
    g.strokeStyle = 'rgba(255,255,255,.45)';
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

    // terminal glass wall: light frames, transom, top beam, glare
    const bays = 7;
    for (let i = 0; i <= bays; i++) {
        const x = (i / bays) * W;
        g.fillStyle = 'rgba(232,239,246,.95)';
        g.fillRect(x - 6 * dpr, 0, 12 * dpr, horizon + 4 * dpr);
        g.fillStyle = 'rgba(140,160,185,.35)';
        g.fillRect(x + 6 * dpr, 0, 1.5 * dpr, horizon + 4 * dpr);
    }
    g.fillStyle = 'rgba(232,239,246,.95)';
    g.fillRect(0, H * 0.18, W, 8 * dpr);
    g.fillRect(0, horizon - 2 * dpr, W, 8 * dpr);
    g.fillStyle = 'rgba(214,224,236,1)';
    g.fillRect(0, 0, W, H * 0.04);
    const glare = g.createLinearGradient(0, 0, W, horizon);
    glare.addColorStop(0.12, 'rgba(255,255,255,0)');
    glare.addColorStop(0.2, 'rgba(255,255,255,.22)');
    glare.addColorStop(0.28, 'rgba(255,255,255,0)');
    glare.addColorStop(0.6, 'rgba(255,255,255,0)');
    glare.addColorStop(0.66, 'rgba(255,255,255,.16)');
    glare.addColorStop(0.72, 'rgba(255,255,255,0)');
    g.fillStyle = glare;
    g.fillRect(0, 0, W, horizon);

    // soft light vignette
    const v = g.createRadialGradient(W * 0.45, H * 0.5, Math.min(W, H) * 0.35, W * 0.5, H * 0.5, Math.max(W, H) * 0.85);
    v.addColorStop(0, 'rgba(120,150,190,0)');
    v.addColorStop(1, 'rgba(120,150,190,.22)');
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
