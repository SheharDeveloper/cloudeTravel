import * as THREE from 'three';
import { canvasTexture, dotTexture, glowTexture, platformDial } from './textures';

/** The circular plinth the passport floats over: metal disc, glowing rings, light beam, floor glow */
export interface PlatformRig {
    root: THREE.Group;
    update: (time: number) => void;
}

const additive = (opts: THREE.MeshBasicMaterialParameters) =>
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...opts });

export function createPlatform(radius = 1.6): PlatformRig {
    const root = new THREE.Group();
    const flat = (m: THREE.Mesh, y: number) => { m.rotation.x = -Math.PI / 2; m.position.y = y; root.add(m); return m; };

    // soft blue light on the floor around it
    flat(new THREE.Mesh(new THREE.PlaneGeometry(radius * 4, radius * 4), additive({ map: glowTexture('rgba(0,160,255,.45)', 'rgba(0,120,255,.14)'), opacity: 0.45 })), -0.065);
    // glow ring hugging the base (bright just outside the rim, fading outwards)
    const halo = canvasTexture(512, 512, (g, w) => {
        const c = w / 2;
        const r = g.createRadialGradient(c, c, 0, c, c, c);
        r.addColorStop(0, 'rgba(0,150,255,0)');
        r.addColorStop(0.62, 'rgba(0,150,255,0)');
        r.addColorStop(0.7, 'rgba(60,190,255,.95)');
        r.addColorStop(0.8, 'rgba(0,150,255,.35)');
        r.addColorStop(1, 'rgba(0,120,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, w, w);
    });
    flat(new THREE.Mesh(new THREE.PlaneGeometry(radius * 3.1, radius * 3.1), additive({ map: halo, opacity: 0.9 })), -0.06);

    // slim glossy disc with a darker lip underneath
    const top = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 1.015, 0.09, 128),
        new THREE.MeshPhysicalMaterial({ color: '#eef3f8', metalness: 0.55, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
    );
    top.receiveShadow = true;
    const lip = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.03, radius * 1.05, 0.035, 128),
        new THREE.MeshStandardMaterial({ color: '#aebccc', metalness: 0.8, roughness: 0.25 }),
    );
    lip.position.y = -0.06;
    root.add(top, lip);

    // bright blue rim light: top edge and around the lip
    const edge = (r: number, y: number, tube: number, opacity: number) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, 192), additive({ color: '#2fb5ff', opacity }));
        m.rotation.x = Math.PI / 2;
        m.position.y = y;
        root.add(m);
    };
    edge(radius * 1.004, 0.045, 0.014, 0.9);
    edge(radius * 1.045, -0.045, 0.026, 1);

    // faint concentric rings on the glossy top
    const rings = flat(new THREE.Mesh(new THREE.CircleGeometry(radius * 0.97, 96), additive({ map: platformDial('rings'), opacity: 0.28 })), 0.047);

    function update(time: number) {
        rings.rotation.z = -time * 0.05;
    }

    return { root, update };
}

/** Slowly rising dust/light particles */
export function createParticles(count: number, bounds = { x: 7, y: [-2.2, 5.5] as [number, number], z: [-5, 3] as [number, number] }, pixelRatio = 1) {
    const pos = new Float32Array(count * 3), seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * bounds.x * 2;
        pos[i * 3 + 1] = THREE.MathUtils.lerp(bounds.y[0], bounds.y[1], Math.random());
        pos[i * 3 + 2] = THREE.MathUtils.lerp(bounds.z[0], bounds.z[1], Math.random());
        seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio }, uTex: { value: dotTexture() }, uH: { value: bounds.y[1] - bounds.y[0] }, uY0: { value: bounds.y[0] } },
        vertexShader: /* glsl */ `
            attribute float aSeed; uniform float uTime; uniform float uPixelRatio; uniform float uH; uniform float uY0; varying float vA;
            void main(){
                vec3 p = position;
                p.y = uY0 + mod(p.y - uY0 + uTime*(0.08 + aSeed*0.12), uH);
                p.x += sin(uTime*0.3 + aSeed*20.0)*0.15;
                vec4 mv = modelViewMatrix*vec4(p,1.0);
                vA = (0.25 + 0.75*abs(sin(uTime*(0.6+aSeed) + aSeed*40.0))) * smoothstep(0.0, 0.8, (p.y-uY0)) * smoothstep(uH, uH-1.2, p.y-uY0);
                gl_PointSize = (1.2 + aSeed*2.6) * uPixelRatio * (9.0 / -mv.z);
                gl_Position = projectionMatrix*mv;
            }`,
        fragmentShader: /* glsl */ `uniform sampler2D uTex; varying float vA; void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vec3(0.55,0.88,1.0), t.a*vA*0.8); }`,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return { points, update: (t: number) => (mat.uniforms.uTime.value = t) };
}
