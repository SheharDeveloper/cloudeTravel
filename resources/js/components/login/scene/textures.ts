import * as THREE from 'three';

/**
 * Every texture of the login scene, painted on canvases at start-up — no image
 * files to download. Colour textures are sRGB; data maps (bump/metal/rough) stay linear.
 */

type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function canvasTexture(w: number, h: number, paint: Paint, color = true): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d')!, w, h);
    const t = new THREE.CanvasTexture(c);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
}

/* ---------------- shared drawing helpers ---------------- */

let noiseTile: HTMLCanvasElement | null = null;
/** A small grain tile (leather / paper fibre), reused as a pattern */
function noise(): HTMLCanvasElement {
    if (noiseTile) return noiseTile;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const img = g.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
        const v = 128 + (Math.random() - 0.5) * 90;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // soften into a pebbled grain
    g.globalAlpha = 0.5;
    g.filter = 'blur(1.2px)';
    g.drawImage(c, 0, 0);
    noiseTile = c;
    return c;
}

function grain(g: CanvasRenderingContext2D, w: number, h: number, alpha: number, mode: GlobalCompositeOperation = 'overlay') {
    g.save();
    g.globalAlpha = alpha;
    g.globalCompositeOperation = mode;
    g.fillStyle = g.createPattern(noise(), 'repeat')!;
    g.fillRect(0, 0, w, h);
    g.restore();
}

/** Fine security-print waves (guilloche) */
function guilloche(g: CanvasRenderingContext2D, w: number, h: number, color: string, alpha: number, rows = 46) {
    g.save();
    g.strokeStyle = color;
    g.globalAlpha = alpha;
    g.lineWidth = 1.2;
    for (let r = 0; r < rows; r++) {
        const y0 = (r / rows) * h;
        g.beginPath();
        for (let x = 0; x <= w; x += 6) {
            const y = y0 + Math.sin(x * 0.018 + r * 0.6) * 10 + Math.sin(x * 0.006 + r) * 14;
            x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
    }
    g.restore();
}

function rosette(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, alpha: number) {
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = color;
    g.globalAlpha = alpha;
    g.lineWidth = 1;
    for (let i = 0; i < 36; i++) {
        g.rotate(Math.PI / 36);
        g.beginPath();
        g.ellipse(0, 0, r, r * 0.38, 0, 0, Math.PI * 2);
        g.stroke();
    }
    g.restore();
}

/** Top view airliner, nose up, fitted to a 100×100 box centred on (0,0) */
export function airplaneIcon(g: CanvasRenderingContext2D, cx: number, cy: number, size: number, rotate = 0) {
    g.save();
    g.translate(cx, cy);
    g.rotate(rotate);
    g.scale(size / 100, size / 100);
    g.beginPath();
    g.moveTo(0, -50);
    g.bezierCurveTo(6, -50, 8, -40, 8, -30);
    g.lineTo(8, -8);
    g.lineTo(48, 12);
    g.lineTo(48, 20);
    g.lineTo(8, 10);
    g.lineTo(8, 32);
    g.lineTo(20, 42);
    g.lineTo(20, 48);
    g.lineTo(0, 44);
    g.lineTo(-20, 48);
    g.lineTo(-20, 42);
    g.lineTo(-8, 32);
    g.lineTo(-8, 10);
    g.lineTo(-48, 20);
    g.lineTo(-48, 12);
    g.lineTo(-8, -8);
    g.lineTo(-8, -30);
    g.bezierCurveTo(-8, -40, -6, -50, 0, -50);
    g.closePath();
    g.fill();
    g.restore();
}

function photo(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    const bg = g.createLinearGradient(x, y, x, y + h);
    bg.addColorStop(0, '#c9d6e3');
    bg.addColorStop(1, '#9fb2c6');
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    g.fillStyle = '#5d7590';
    g.beginPath();
    g.arc(x + w / 2, y + h * 0.4, w * 0.2, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(x + w / 2, y + h * 1.02, w * 0.42, h * 0.36, 0, Math.PI, 0);
    g.fill();
    g.strokeStyle = 'rgba(30,50,80,.35)';
    g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
}

function fields(g: CanvasRenderingContext2D, x: number, y: number, rows: [string, string][], gap: number, valueSize = 30) {
    rows.forEach(([label, value], i) => {
        g.fillStyle = '#5c6f86';
        g.font = '600 19px Arial, sans-serif';
        g.fillText(label.toUpperCase(), x, y + i * gap);
        g.fillStyle = '#13294b';
        g.font = `700 ${valueSize}px Arial, sans-serif`;
        g.fillText(value, x, y + i * gap + valueSize + 6);
    });
}

function mrz(g: CanvasRenderingContext2D, lines: string[], y: number, w: number) {
    g.fillStyle = '#1b2435';
    g.font = `700 ${Math.floor((w - 80) / 44 / 0.6)}px "Courier New", monospace`;
    lines.forEach((l, i) => g.fillText(l, 40, y + i * 46));
}

/* ---------------- passport cover ---------------- */

const GOLD_STOPS: [number, string][] = [[0, '#8a6a1f'], [0.3, '#f3d57a'], [0.5, '#b8902d'], [0.72, '#f7e08f'], [1, '#9c7826']];

/**
 * The cover art, painted three ways so gold foil and leather get different
 * surfaces: colour, metal/rough mask (G = roughness, B = metalness) and bump.
 */
function coverArt(g: CanvasRenderingContext2D, w: number, h: number, mode: 'color' | 'mask' | 'bump') {
    // leather base
    g.fillStyle = mode === 'color' ? '#071637' : mode === 'mask' ? 'rgb(0,200,0)' : 'rgb(128,128,128)';
    g.fillRect(0, 0, w, h);
    if (mode === 'color') {
        const shade = g.createRadialGradient(w * 0.35, h * 0.3, 50, w * 0.5, h * 0.5, h * 0.75);
        shade.addColorStop(0, 'rgba(50,90,160,.18)');
        shade.addColorStop(1, 'rgba(0,0,15,.45)');
        g.fillStyle = shade;
        g.fillRect(0, 0, w, h);
        grain(g, w, h, 0.55);
    } else if (mode === 'bump') {
        grain(g, w, h, 1, 'source-over');
    }

    let ink: string | CanvasGradient;
    if (mode === 'color') {
        const gold = g.createLinearGradient(0, h * 0.1, w, h * 0.9);
        GOLD_STOPS.forEach(([o, c]) => gold.addColorStop(o, c));
        ink = gold;
    } else {
        ink = mode === 'mask' ? 'rgb(0,80,255)' : 'rgb(55,55,55)'; // foil: shiny metal, slightly debossed
    }
    g.fillStyle = ink;
    g.strokeStyle = ink;

    // PASSPORT
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 132px Georgia, "Times New Roman", serif';
    (g as any).letterSpacing = '10px';
    g.fillText('PASSPORT', w / 2, h * 0.2);
    (g as any).letterSpacing = '0px';

    // globe emblem
    const cx = w / 2, cy = h * 0.5, r = 190;
    g.lineWidth = 13;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(cx, cy - r);
    g.lineTo(cx, cy + r);
    g.stroke();
    g.beginPath();
    g.ellipse(cx, cy, r * 0.5, r, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.ellipse(cx, cy, r * 0.82, r, 0, 0, Math.PI * 2);
    g.stroke();
    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.clip();
    for (const k of [-0.55, 0, 0.55]) {
        const y = cy + k * r;
        g.beginPath();
        g.moveTo(cx - r, y);
        g.quadraticCurveTo(cx, y + (k === 0 ? 0 : k * 50), cx + r, y);
        g.stroke();
    }
    g.restore();

    // e-passport chip symbol
    const cw = 150, ch = 96, cxl = w / 2 - cw / 2, cyl = h * 0.84 - ch / 2;
    g.lineWidth = 9;
    g.strokeRect(cxl, cyl, cw, ch);
    g.beginPath();
    g.moveTo(cxl, cyl + ch * 0.32);
    g.lineTo(cxl + cw, cyl + ch * 0.32);
    g.moveTo(cxl, cyl + ch * 0.68);
    g.lineTo(cxl + cw, cyl + ch * 0.68);
    g.stroke();
    g.beginPath();
    g.arc(w / 2, cyl + ch / 2, ch * 0.24, 0, Math.PI * 2);
    g.fill();
}

export function coverTextures() {
    const W = 1024, H = 1442;
    return {
        map: canvasTexture(W, H, (g, w, h) => coverArt(g, w, h, 'color')),
        mask: canvasTexture(W, H, (g, w, h) => coverArt(g, w, h, 'mask'), false),
        bump: canvasTexture(W, H, (g, w, h) => coverArt(g, w, h, 'bump'), false),
    };
}

/** Plain leather for the back cover and spine */
export function leatherTextures() {
    return {
        map: canvasTexture(512, 512, (g, w, h) => {
            g.fillStyle = '#071637';
            g.fillRect(0, 0, w, h);
            grain(g, w, h, 0.55);
        }),
        bump: canvasTexture(512, 512, (g, w, h) => {
            g.fillStyle = '#808080';
            g.fillRect(0, 0, w, h);
            grain(g, w, h, 1, 'source-over');
        }, false),
    };
}

/* ---------------- pages ---------------- */

/** Page edges: thin cream lines, along u (side edges) or v (top/bottom edges) */
export function pageEdges(along: 'u' | 'v') {
    return canvasTexture(along === 'u' ? 128 : 8, along === 'u' ? 8 : 128, (g, w, h) => {
        const n = 64;
        for (let i = 0; i < n; i++) {
            g.fillStyle = i % 2 ? '#efe7d2' : '#d8ccb0';
            if (along === 'u') g.fillRect((i / n) * w, 0, w / n + 1, h);
            else g.fillRect(0, (i / n) * h, w, h / n + 1);
        }
    });
}

export function dataPage() {
    return canvasTexture(900, 1260, (g, w, h) => {
        g.fillStyle = '#e8f0ec';
        g.fillRect(0, 0, w, h);
        guilloche(g, w, h, '#3f8f86', 0.16);
        rosette(g, w * 0.6, h * 0.45, 300, '#3f8f86', 0.08);
        grain(g, w, h, 0.18);

        g.fillStyle = '#13294b';
        g.font = '700 34px Georgia, serif';
        g.fillText('PASSPORT', 60, 110);
        g.font = '600 20px Arial, sans-serif';
        g.fillStyle = '#5c6f86';
        g.fillText('TYPE  P        CODE  UTO        PASSPORT No.  X1234567', 60, 160);

        photo(g, 60, 220, 270, 350);
        fields(g, 380, 245, [
            ['Surname', 'TRAVELLER'],
            ['Given names', 'ALEX'],
            ['Nationality', 'UTOPIAN'],
            ['Date of birth', '12 MAR 1990'],
            ['Date of expiry', '18 DEC 2031'],
        ], 92, 30);
        fields(g, 60, 650, [['Place of birth', 'CITY CENTRE'], ['Authority', 'PASSPORT OFFICE']], 92, 28);

        // signature
        g.strokeStyle = '#1d3a73';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(420, 880);
        g.bezierCurveTo(470, 800, 500, 930, 560, 860);
        g.bezierCurveTo(600, 820, 610, 900, 680, 850);
        g.bezierCurveTo(720, 830, 760, 880, 820, 840);
        g.stroke();

        mrz(g, ['P<UTOTRAVELLER<<ALEX<<<<<<<<<<<<<<<<<<<<<<<', 'X12345678UTO9003124M3112180<<<<<<<<<<<<<<02'], h - 120, w);
    });
}

export function visaPage() {
    return canvasTexture(900, 1260, (g, w, h) => {
        g.fillStyle = '#f2ebf3';
        g.fillRect(0, 0, w, h);
        guilloche(g, w, h, '#7a4f96', 0.14);
        rosette(g, w * 0.5, h * 0.55, 330, '#7a4f96', 0.07);
        grain(g, w, h, 0.18);

        // header
        g.fillStyle = '#3b2363';
        g.font = '800 92px Georgia, serif';
        g.fillText('VISA', 60, 140);
        g.font = '600 22px Arial, sans-serif';
        g.fillStyle = '#6f5b88';
        g.fillText('TRAVEL AUTHORISATION', 64, 182);

        // hologram
        const holo = g.createLinearGradient(w - 260, 50, w - 60, 200);
        ['#7fe3ff', '#c59bff', '#ffd27f', '#8dffcf', '#7fb8ff'].forEach((c, i, a) => holo.addColorStop(i / (a.length - 1), c));
        g.globalAlpha = 0.75;
        g.fillStyle = holo;
        g.beginPath();
        g.roundRect(w - 250, 60, 180, 140, 18);
        g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = 'rgba(255,255,255,.8)';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(w - 160, 130, 44, 0, Math.PI * 2);
        g.stroke();

        photo(g, 60, 240, 220, 290);
        fields(g, 320, 262, [
            ['Valid for', 'INTERNATIONAL TRAVEL'],
            ['Type / Category', 'TOURIST · C'],
            ['Number of entries', 'MULTIPLE'],
            ['Duration of stay', '90 DAYS'],
        ], 82, 28);
        fields(g, 60, 600, [
            ['Name', 'TRAVELLER, ALEX'],
            ['Passport No.', 'X1234567'],
            ['Valid from / until', '18-12-2026   17-12-2027'],
        ], 82, 28);

        mrz(g, ['V<UTOTRAVELLER<<ALEX<<<<<<<<<<<<<<<<<<<<<<<', 'X12345678UTO9003124M2712170<<<<<<<<<<<<<<<<'], h - 120, w);
    });
}

/** Round "APPROVED" ink stamp with worn edges */
export function stampTexture() {
    return canvasTexture(512, 512, (g, w) => {
        const ink = '#0f8a4b';
        const c = w / 2;
        g.translate(c, c);
        g.rotate(-0.2);
        g.strokeStyle = ink;
        g.fillStyle = ink;
        g.lineWidth = 14;
        g.beginPath();
        g.arc(0, 0, 228, 0, Math.PI * 2);
        g.stroke();
        g.lineWidth = 5;
        g.beginPath();
        g.arc(0, 0, 196, 0, Math.PI * 2);
        g.stroke();

        const arcText = (text: string, radius: number, start: number, dir: 1 | -1) => {
            g.font = '800 38px Arial, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            const step = 0.135;
            const total = step * (text.length - 1);
            [...text].forEach((ch, i) => {
                const a = start + dir * (i * step - total / 2);
                g.save();
                g.rotate(a);
                g.translate(0, -radius * dir);
                g.fillText(ch, 0, 0);
                g.restore();
            });
        };
        arcText('VISA APPROVED', 160, 0, 1);
        arcText('IMMIGRATION', 160, Math.PI, -1);

        g.fillRect(-205, -52, 410, 104);
        g.fillStyle = '#ffffff';
        g.font = '900 76px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('APPROVED', 0, 4);
        g.fillStyle = ink;
        g.font = '700 30px "Courier New", monospace';
        g.fillText('18 DEC 2026', 0, 88);
        g.font = '700 34px Arial';
        g.fillText('★', -150, 88);
        g.fillText('★', 150, 88);

        // worn ink
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 2600; i++) {
            g.globalAlpha = Math.random() * 0.8;
            g.beginPath();
            g.arc(Math.random() * w, Math.random() * w, Math.random() * 2.6, 0, Math.PI * 2);
            g.fill();
        }
    });
}

export function boardingPass() {
    return canvasTexture(600, 900, (g, w, h) => {
        const body = g.createLinearGradient(0, 0, 0, h);
        body.addColorStop(0, '#ffffff');
        body.addColorStop(1, '#e8f1fb');
        g.fillStyle = body;
        g.fillRect(0, 0, w, h);

        const band = g.createLinearGradient(0, 0, w, 0);
        band.addColorStop(0, '#0a63d1');
        band.addColorStop(1, '#00b6ff');
        g.fillStyle = band;
        g.fillRect(0, 0, w, 230);
        g.fillStyle = '#ffffff';
        airplaneIcon(g, 110, 115, 120, Math.PI / 4);
        g.font = '800 44px Arial, sans-serif';
        g.fillText('BOARDING', 200, 105);
        g.fillText('PASS', 200, 158);

        g.fillStyle = '#6b7f99';
        g.font = '700 22px Arial';
        g.fillText('FROM', 50, 300);
        g.fillText('TO', 390, 300);
        g.fillStyle = '#0d2a55';
        g.font = '800 76px Arial';
        g.fillText('LHR', 50, 380);
        g.fillText('DXB', 390, 380);
        g.fillStyle = '#0a7ce0';
        airplaneIcon(g, 300, 352, 56, Math.PI / 2);
        g.fillStyle = '#6b7f99';
        g.font = '600 22px Arial';
        g.fillText('London', 52, 418);
        g.fillText('Dubai', 392, 418);

        g.setLineDash([12, 10]);
        g.strokeStyle = '#b8c7da';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(30, 470);
        g.lineTo(w - 30, 470);
        g.stroke();
        g.setLineDash([]);

        fields(g, 50, 530, [['Flight', 'CT 247'], ['Boarding', '21:45']], 110, 36);
        fields(g, 330, 530, [['Gate', 'B12'], ['Seat', '14A']], 110, 36);

        g.fillStyle = '#0d2a55';
        let x = 50;
        while (x < w - 50) {
            const bw = 2 + Math.floor(Math.random() * 6);
            g.fillRect(x, h - 130, bw, 90);
            x += bw + 2 + Math.floor(Math.random() * 5);
        }
    });
}

/* ---------------- glows and fx ---------------- */

export function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(0,217,255,.45)') {
    return canvasTexture(128, 128, (g, w) => {
        const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        r.addColorStop(0, inner);
        r.addColorStop(0.25, mid);
        r.addColorStop(1, 'rgba(0,140,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, w, w);
    });
}

/** Platform top: concentric rings, ticks and arc segments */
export function platformDial(variant: 'rings' | 'arcs') {
    return canvasTexture(1024, 1024, (g, w) => {
        const c = w / 2;
        g.translate(c, c);
        g.strokeStyle = '#00d9ff';
        g.fillStyle = '#00d9ff';
        if (variant === 'rings') {
            for (const [r, a, lw] of [[500, 0.9, 6], [455, 0.35, 2], [380, 0.25, 2], [300, 0.18, 1.5], [200, 0.12, 1.5]] as const) {
                g.globalAlpha = a;
                g.lineWidth = lw;
                g.beginPath();
                g.arc(0, 0, r, 0, Math.PI * 2);
                g.stroke();
            }
            g.globalAlpha = 0.5;
            for (let i = 0; i < 120; i++) {
                const a = (i / 120) * Math.PI * 2, long = i % 10 === 0;
                g.lineWidth = long ? 3 : 1.5;
                g.beginPath();
                g.moveTo(Math.cos(a) * 470, Math.sin(a) * 470);
                g.lineTo(Math.cos(a) * (long ? 430 : 450), Math.sin(a) * (long ? 430 : 450));
                g.stroke();
            }
        } else {
            g.lineCap = 'round';
            for (const [r, segs, lw, a] of [[420, 3, 10, 0.8], [340, 5, 5, 0.5], [250, 2, 4, 0.4]] as const) {
                g.globalAlpha = a;
                g.lineWidth = lw;
                for (let i = 0; i < segs; i++) {
                    const s = (i / segs) * Math.PI * 2;
                    g.beginPath();
                    g.arc(0, 0, r, s, s + (Math.PI * 2) / segs * 0.55);
                    g.stroke();
                }
            }
        }
    });
}

export function dashedRing() {
    return canvasTexture(1024, 1024, (g, w) => {
        const c = w / 2;
        g.translate(c, c);
        g.strokeStyle = '#00d9ff';
        g.lineWidth = 7;
        g.setLineDash([26, 22]);
        g.globalAlpha = 0.9;
        g.beginPath();
        g.arc(0, 0, 490, 0, Math.PI * 2);
        g.stroke();
    });
}

/** Round soft dot for point sprites */
export function dotTexture() {
    return canvasTexture(64, 64, (g, w) => {
        const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        r.addColorStop(0, 'rgba(255,255,255,1)');
        r.addColorStop(0.4, 'rgba(255,255,255,.6)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, w, w);
    });
}

/** Fuselage skin: UV u runs around (0.25 right side, 0.5 top), v from nose (0) to tail (1) */
export function fuselageSkin() {
    return canvasTexture(512, 1024, (g, w, h) => {
        g.fillStyle = '#f6f8fb';
        g.fillRect(0, 0, w, h);
        const yv = (v: number) => (1 - v) * h; // canvas is flipped onto v
        // belly
        g.fillStyle = '#d7dde6';
        g.fillRect(0, 0, w * 0.12, h);
        g.fillRect(w * 0.88, 0, w * 0.12, h);
        // cheat line
        g.fillStyle = '#0a63d1';
        for (const u of [0.235, 0.765]) g.fillRect(u * w - 5, yv(0.86), 10, yv(0.06) - yv(0.86));
        g.fillStyle = '#00b6ff';
        for (const u of [0.218, 0.782]) g.fillRect(u * w - 2, yv(0.86), 4, yv(0.06) - yv(0.86));
        // windows
        g.fillStyle = '#1b2a44';
        for (const u of [0.285, 0.715]) {
            for (let v = 0.2; v < 0.8; v += 0.018) {
                g.beginPath();
                g.ellipse(u * w, yv(v), 5, 7, 0, 0, Math.PI * 2);
                g.fill();
            }
        }
        // cockpit
        g.fillStyle = '#16233a';
        for (const u of [0.33, 0.39, 0.61, 0.67]) {
            g.beginPath();
            g.roundRect(u * w - 14, yv(0.075) - 10, 28, 20, 5);
            g.fill();
        }
        // doors
        g.strokeStyle = 'rgba(80,95,120,.45)';
        g.lineWidth = 2;
        for (const v of [0.16, 0.82]) for (const u of [0.27, 0.73]) g.strokeRect(u * w - 9, yv(v) - 22, 18, 44);
    });
}
