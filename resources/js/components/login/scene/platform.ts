import * as THREE from 'three';
import { dashedRing, dotTexture, glowTexture, platformDial } from './textures';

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

    // glow pool on the floor
    flat(new THREE.Mesh(new THREE.PlaneGeometry(radius * 5, radius * 5), additive({ map: glowTexture('rgba(0,200,255,.55)', 'rgba(0,120,255,.18)'), opacity: 0.9 })), -0.12);

    // metal plinth (two tiers)
    const metal = new THREE.MeshStandardMaterial({ color: '#0b1d3a', metalness: 0.9, roughness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.06, radius * 1.12, 0.12, 96), metal);
    base.position.y = -0.06;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.03, 0.1, 96), metal);
    top.position.y = 0.05;
    base.receiveShadow = top.receiveShadow = true;
    root.add(base, top);

    // glowing edge rings
    const edge = (r: number, y: number, tube: number, opacity: number) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 160), additive({ color: '#00d9ff', opacity }));
        m.rotation.x = Math.PI / 2;
        m.position.y = y;
        root.add(m);
    };
    edge(radius * 1.005, 0.1, 0.012, 1);
    edge(radius * 1.115, -0.115, 0.01, 0.75);

    // dials on top: static rings + counter-rotating arcs
    const rings = flat(new THREE.Mesh(new THREE.CircleGeometry(radius * 0.98, 96), additive({ map: platformDial('rings'), opacity: 0.85 })), 0.102);
    const arcs = flat(new THREE.Mesh(new THREE.CircleGeometry(radius * 0.98, 96), additive({ map: platformDial('arcs'), opacity: 0.9 })), 0.104);

    // floor rings around the plinth
    const ringTex = dashedRing();
    const floor1 = flat(new THREE.Mesh(new THREE.CircleGeometry(radius * 1.45, 96), additive({ map: ringTex, opacity: 0.55 })), -0.115);
    const floor2 = flat(new THREE.Mesh(new THREE.CircleGeometry(radius * 1.8, 96), additive({ map: ringTex, opacity: 0.28 })), -0.116);

    // soft light beam rising from the dial
    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.8, radius * 0.95, 2.4, 64, 1, true),
        new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
            uniforms: { uColor: { value: new THREE.Color('#00b8ff') } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
            fragmentShader: /* glsl */ `uniform vec3 uColor; varying vec2 vUv; void main(){ gl_FragColor = vec4(uColor, pow(1.0 - vUv.y, 2.2) * 0.16); }`,
        }),
    );
    beam.position.y = 1.3;
    root.add(beam);

    function update(time: number) {
        arcs.rotation.z = time * 0.35;
        rings.rotation.z = -time * 0.08;
        floor1.rotation.z = -time * 0.12;
        floor2.rotation.z = time * 0.06;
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
