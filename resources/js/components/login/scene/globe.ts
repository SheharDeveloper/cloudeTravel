import * as THREE from 'three';
import { glowTexture } from './textures';

/**
 * Holographic Earth: dotted continents (sampled from a land mask), a Fresnel
 * shell, a faint graticule, flight routes with travelling light pulses and
 * pulsing destination points.
 */

const CITIES: Record<string, [number, number]> = {
    london: [51.5, -0.1], dubai: [25.2, 55.3], delhi: [28.6, 77.2], newyork: [40.7, -74], singapore: [1.35, 103.8],
    sydney: [-33.9, 151.2], toronto: [43.7, -79.4], lagos: [6.5, 3.4], tokyo: [35.7, 139.7], paris: [48.9, 2.35],
    johannesburg: [-26.2, 28], saopaulo: [-23.5, -46.6], mumbai: [19.1, 72.9], cairo: [30, 31.2],
};
const ROUTES: [string, string][] = [
    ['london', 'dubai'], ['london', 'newyork'], ['london', 'delhi'], ['dubai', 'singapore'], ['dubai', 'sydney'],
    ['paris', 'toronto'], ['london', 'lagos'], ['delhi', 'tokyo'], ['dubai', 'johannesburg'], ['newyork', 'saopaulo'],
    ['mumbai', 'london'], ['cairo', 'paris'],
];

/** lon 0 faces +z (the camera), east to the right */
export function latLon(lat: number, lon: number, r = 1) {
    const la = THREE.MathUtils.degToRad(lat), lo = THREE.MathUtils.degToRad(lon);
    return new THREE.Vector3(Math.cos(la) * Math.sin(lo) * r, Math.sin(la) * r, Math.cos(la) * Math.cos(lo) * r);
}

function loadMask(url: string): Promise<{ data: Uint8ClampedArray; w: number; h: number } | null> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            const g = c.getContext('2d')!;
            g.drawImage(img, 0, 0);
            resolve({ data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height });
        };
        img.onerror = () => resolve(null);
        img.src = url;
    });
}

export interface GlobeRig {
    root: THREE.Group;
    spin: THREE.Group;
    ready: Promise<void>;
    update: (time: number, camera: THREE.Camera) => void;
}

export function createGlobe(radius: number, pointCount: number, maskUrl: string, pixelRatio: number): GlobeRig {
    const root = new THREE.Group();
    const spin = new THREE.Group();
    root.add(spin);

    // solid blue core (daylight: the globe must read against a bright sky)
    const core = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 0.995, 64, 64),
        new THREE.ShaderMaterial({
            uniforms: { uCenter: { value: new THREE.Color('#3d9dff') }, uEdge: { value: new THREE.Color('#0a4fc4') } },
            vertexShader: /* glsl */ `
                varying vec3 vN; varying vec3 vV;
                void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
            fragmentShader: /* glsl */ `
                uniform vec3 uCenter; uniform vec3 uEdge; varying vec3 vN; varying vec3 vV;
                void main(){
                    float f = max(dot(vN, vV), 0.0);
                    vec3 c = mix(uEdge, uCenter, pow(f, 0.8));
                    c += vec3(0.25, 0.32, 0.4) * pow(max(dot(vN, normalize(vec3(-0.5, 0.6, 0.6))), 0.0), 6.0); // soft highlight
                    gl_FragColor = vec4(c, 1.0);
                }`,
        }),
    );
    root.add(core);

    // Fresnel shell
    const shell = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.01, 64, 64),
        new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: { uColor: { value: new THREE.Color('#8fd3ff') } },
            vertexShader: /* glsl */ `
                varying vec3 vN; varying vec3 vV;
                void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
            fragmentShader: /* glsl */ `
                uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
                void main(){ float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.6); gl_FragColor = vec4(uColor, f*0.75 + 0.035); }`,
        }),
    );
    root.add(shell);

    // atmosphere halo
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(0,160,255,.35)', 'rgba(0,120,255,.12)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(radius * 3.1);
    halo.renderOrder = -1;
    root.add(halo);

    // graticule
    const grid: number[] = [];
    for (let lat = -60; lat <= 60; lat += 30) {
        for (let lon = 0; lon < 360; lon += 4) {
            const a = latLon(lat, lon, radius), b = latLon(lat, lon + 4, radius);
            grid.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
    }
    for (let lon = 0; lon < 360; lon += 30) {
        for (let lat = -88; lat < 88; lat += 4) {
            const a = latLon(lat, lon, radius), b = latLon(lat + 4, lon, radius);
            grid.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    spin.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending })));

    // routes with travelling pulses
    const routeMats: THREE.ShaderMaterial[] = [];
    ROUTES.forEach(([from, to], i) => {
        const a = latLon(...CITIES[from]).normalize(), b = latLon(...CITIES[to]).normalize();
        const lift = 0.12 + a.angleTo(b) * 0.16;
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 48; s++) {
            const t = s / 48;
            const p = new THREE.Vector3().copy(a).lerp(b, t).normalize(); // close enough to slerp for drawing
            pts.push(p.multiplyScalar(radius * (1 + Math.sin(Math.PI * t) * lift)));
        }
        const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: { uTime: { value: 0 }, uOffset: { value: i * 0.37 }, uColor: { value: new THREE.Color('#c9f3ff') } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
            fragmentShader: /* glsl */ `
                uniform float uTime; uniform float uOffset; uniform vec3 uColor; varying vec2 vUv;
                void main(){
                    float head = fract(uTime*0.22 + uOffset) * 1.4 - 0.2;
                    float d = head - vUv.x;
                    float pulse = d > 0.0 ? exp(-d*9.0) : smoothstep(-0.02, 0.0, d);
                    gl_FragColor = vec4(uColor, 0.10 + pulse*0.9);
                }`,
        });
        routeMats.push(mat);
        spin.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, radius * 0.0035, 6), mat));
    });

    // destination points
    const pinTex = glowTexture();
    const pins = Object.values(CITIES).map(([lat, lon], i) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pinTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        s.position.copy(latLon(lat, lon, radius * 1.012));
        s.userData.phase = i * 0.9;
        spin.add(s);
        return s;
    });

    // dotted continents (once the mask has loaded)
    let pointsMat: THREE.ShaderMaterial | null = null;
    const ready = loadMask(maskUrl).then((mask) => {
        const pos: number[] = [], land: number[] = [];
        const golden = Math.PI * (3 - Math.sqrt(5));
        for (let i = 0; i < pointCount; i++) {
            const y = 1 - (i / (pointCount - 1)) * 2;
            const r = Math.sqrt(1 - y * y);
            const th = golden * i;
            const x = Math.cos(th) * r, z = Math.sin(th) * r;
            const lat = Math.asin(y), lon = Math.atan2(x, z);
            let isLand = 0;
            if (mask) {
                const px = Math.min(mask.w - 1, Math.floor(((lon + Math.PI) / (Math.PI * 2)) * mask.w));
                const py = Math.min(mask.h - 1, Math.floor(((Math.PI / 2 - lat) / Math.PI) * mask.h));
                isLand = mask.data[(py * mask.w + px) * 4] > 127 ? 1 : 0;
            }
            if (!isLand && i % 3) continue; // a sparse ocean grid for the hologram feel
            pos.push(x * radius, y * radius, z * radius);
            land.push(isLand);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v) => v / radius), 3));
        geo.setAttribute('aLand', new THREE.Float32BufferAttribute(land, 1));
        pointsMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: { uSize: { value: 0.055 * radius }, uPixelRatio: { value: pixelRatio }, uScale: { value: 400 }, uColor: { value: new THREE.Color('#e6fbff') } },
            vertexShader: /* glsl */ `
                attribute float aLand; uniform float uSize; uniform float uPixelRatio; uniform float uScale; varying float vA;
                void main(){
                    vec4 mv = modelViewMatrix*vec4(position,1.0);
                    vec3 n = normalize(normalMatrix*normal);
                    float facing = dot(n, normalize(-mv.xyz));
                    vA = (smoothstep(-0.35, 0.55, facing)*0.85 + 0.08) * mix(0.16, 1.0, aLand);
                    gl_PointSize = uSize * mix(0.6, 1.0, aLand) * uPixelRatio * uScale / -mv.z;
                    gl_Position = projectionMatrix*mv;
                }`,
            fragmentShader: /* glsl */ `
                uniform vec3 uColor; varying float vA;
                void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(uColor, smoothstep(0.5, 0.05, d)*vA); }`,
        });
        spin.add(new THREE.Points(geo, pointsMat));
    });

    const world = new THREE.Vector3(), toCam = new THREE.Vector3(), normal = new THREE.Vector3();
    function update(time: number, camera: THREE.Camera) {
        routeMats.forEach((m) => (m.uniforms.uTime.value = time));
        root.getWorldPosition(world);
        for (const s of pins) {
            s.getWorldPosition(normal);
            toCam.subVectors(camera.position, normal).normalize();
            normal.sub(world).normalize();
            const facing = THREE.MathUtils.smoothstep(normal.dot(toCam), -0.1, 0.35);
            const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + s.userData.phase);
            s.scale.setScalar(radius * (0.07 + pulse * 0.07));
            (s.material as THREE.SpriteMaterial).opacity = facing * (0.55 + pulse * 0.45);
        }
    }

    return { root, spin, ready, update };
}
