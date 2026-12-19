import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { createPassport, PASSPORT } from './passport';
import { createAircraft, createTrail } from './aircraft';
import { createGlobe } from './globe';
import { createParticles, createPlatform } from './platform';

/**
 * The login page's 3D scene: holographic globe, passport on a glowing plinth
 * (open → stamp → boarding pass → close, an 11 s GSAP loop) and an airliner
 * crossing above. Renders into `container` on a transparent canvas.
 */

export type Quality = 'high' | 'low';

export interface SceneOptions {
    quality: Quality;
    reducedMotion: boolean;
    maskUrl: string;
    onFail: () => void;
}

/** Timings of the passport loop, in seconds */
export const PASSPORT_LOOP = {
    face: 1.4, open: 1.7, stamp: 0.32, passUp: 1.1, passHold: 0.9, passDown: 0.9, close: 1.6, turnBack: 1.4, hold: 0.6,
};

export function createTravelScene(container: HTMLElement, opts: SceneOptions): () => void {
    const high = opts.quality === 'high';

    let renderer: THREE.WebGLRenderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: high, alpha: true, powerPreference: high ? 'high-performance' : 'low-power' });
    } catch {
        opts.onFail();
        return () => {};
    }
    const maxDpr = high ? 2 : 1.25;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = high;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);
    const onLost = (e: Event) => { e.preventDefault(); opts.onFail(); };
    renderer.domElement.addEventListener('webglcontextlost', onLost);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.85;

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    const camBase = new THREE.Vector3(0, 0.9, 11);
    const lookAt = new THREE.Vector3(0, 0.55, 0);

    // lights
    scene.add(new THREE.HemisphereLight('#ffffff', '#9fb6d0', 1.3)); // daylight
    const key = new THREE.DirectionalLight('#fff3e0', 2.0);
    key.position.set(4, 6, 7);
    key.castShadow = high;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -3;
    key.shadow.camera.right = key.shadow.camera.top = 3;
    key.shadow.bias = -0.0005;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#bfe3ff', 1.6);
    rim.position.set(-5, 3, -4);
    scene.add(rim);
    const glow = new THREE.PointLight('#00c8ff', 4, 7, 2);
    glow.position.set(0, -1.5, 0.8);
    scene.add(glow);

    // globe
    const globe = createGlobe(2.3, high ? 16000 : 7000, opts.maskUrl, renderer.getPixelRatio());
    globe.root.position.set(0.25, 1.95, -4.2);
    globe.root.rotation.set(0.2, 0, 0.22);
    globe.spin.rotation.y = -0.5;
    scene.add(globe.root);

    // plinth
    const platform = createPlatform(1.5);
    platform.root.position.y = -2.05;
    scene.add(platform.root);

    // passport
    const passport = createPassport();
    const holder = new THREE.Group();
    holder.scale.setScalar(1.45);
    holder.add(passport.root);
    scene.add(holder);
    // stands on the plinth: passport is H tall, centred on the holder, plinth top is at -2.05 + 0.045
    const holderY = -2.005 + (PASSPORT.H / 2) * 1.45;

    // particles
    const particles = createParticles(high ? 380 : 120, undefined, renderer.getPixelRatio());
    scene.add(particles.points);

    // aircraft + trail
    const aircraft = createAircraft();
    aircraft.root.scale.setScalar(0.46);
    scene.add(aircraft.root);
    const trail = createTrail(high ? 70 : 50, 0.022, '#4fb8ff', 0.028, false);
    scene.add(trail.mesh);
    const flightPath = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-6.8, -0.4, 1.6),
        new THREE.Vector3(-3.4, 1.3, 0.5),
        new THREE.Vector3(-0.2, 2.75, -1.1),
        new THREE.Vector3(3.1, 3.85, -2.9),
        new THREE.Vector3(7.2, 4.9, -5.4),
    ]);
    const tA = new THREE.Vector3(), tB = new THREE.Vector3(), ahead = new THREE.Vector3(), tailPos = new THREE.Vector3();
    const flight = { t: 0 };
    let lastT = 0;
    function placeAircraft(t: number, time: number) {
        flightPath.getPointAt(t, aircraft.root.position);
        flightPath.getTangentAt(t, tA);
        flightPath.getTangentAt(Math.min(1, t + 0.02), tB);
        ahead.copy(aircraft.root.position).add(tA);
        aircraft.root.lookAt(ahead);
        const turn = tA.clone().cross(tB).y;
        aircraft.root.rotateZ(THREE.MathUtils.clamp(-turn * 40, -0.55, 0.55) + Math.sin(time * 0.9) * 0.05);
        aircraft.root.visible = t > 0.001 && t < 0.999;
    }

    // ---- GSAP: passport loop ----
    const { W } = PASSPORT;
    const L = PASSPORT_LOOP;
    const rest = { x: -0.1, y: 0.5, z: 0.1 };
    passport.root.rotation.set(rest.x, rest.y, rest.z);
    const stampMat = passport.stamp.material as THREE.MeshBasicMaterial;
    const tl = gsap.timeline({ repeat: -1, defaults: { ease: 'power2.inOut' } });
    tl.to(passport.root.rotation, { x: -0.03, y: 0.04, z: 0.02, duration: L.face })
        .to(passport.coverPivot.rotation, { y: -Math.PI * 0.96, duration: L.open, ease: 'power3.inOut' }, '>-0.1')
        .to(passport.root.position, { x: W * 0.5, duration: L.open }, '<')
        .fromTo(passport.stamp.scale, { x: 2.4, y: 2.4 }, { x: 1, y: 1, duration: L.stamp, ease: 'power4.in' }, '>+0.25')
        .fromTo(stampMat, { opacity: 0 }, { opacity: 0.92, duration: L.stamp * 0.6, ease: 'power1.in' }, '<+0.12')
        .to(passport.root.position, { z: -0.05, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.out' }, '>-0.02')
        .to(passport.pass.position, { y: passport.passRestY + 0.55, duration: L.passUp, ease: 'power2.out' }, '>+0.4')
        .to(passport.pass.position, { y: passport.passRestY, duration: L.passDown, ease: 'power2.in' }, `>+${L.passHold}`)
        .to(passport.coverPivot.rotation, { y: 0, duration: L.close, ease: 'power3.inOut' }, '>+0.1')
        .to(passport.root.position, { x: 0, duration: L.close }, '<')
        .set(stampMat, { opacity: 0 })
        .to(passport.root.rotation, { ...rest, duration: L.turnBack })
        .to({}, { duration: L.hold });

    const fly = gsap.to(flight, { t: 1, duration: 9, ease: 'none', repeat: -1, repeatDelay: 2.5 });

    // ---- layout ----
    function resize() {
        const w = container.clientWidth, h = container.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // keep the scene inside narrow (portrait) panes
        const z = 11 * Math.max(1, 0.82 / camera.aspect);
        camBase.set(0, 0.9, z);
        camera.position.copy(camBase);
        camera.lookAt(lookAt);
        camera.updateProjectionMatrix();
        if (opts.reducedMotion) render();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // pointer parallax
    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
        pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };

    let time = 0, last = performance.now(), raf = 0;
    let frames = 0, slowFrames = 0, degraded = 0;

    function render() { renderer.render(scene, camera); }

    function tick() {
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        time += dt;

        holder.position.y = holderY; // rests on the platform, no floating
        globe.spin.rotation.y += dt * 0.07;
        globe.update(time, camera);
        platform.update(time);
        particles.update(time);

        if (flight.t < lastT) trail.reset();
        lastT = flight.t;
        placeAircraft(flight.t, time);
        aircraft.tail.getWorldPosition(tailPos);
        trail.mesh.visible = aircraft.root.visible;
        if (aircraft.root.visible) trail.update(tailPos, camera);
        aircraft.strobe.visible = time % 1.3 < 0.07;

        camera.position.x += (camBase.x + pointer.x * 0.35 - camera.position.x) * 0.04;
        camera.position.y += (camBase.y - pointer.y * 0.2 - camera.position.y) * 0.04;
        camera.lookAt(lookAt);

        render();

        // adaptive quality: drop resolution, then particles, if frames run slow
        frames++;
        if (dt > 1 / 40) slowFrames++;
        if (frames === 120) {
            if (slowFrames > 60 && degraded < 2) {
                degraded++;
                if (degraded === 1) renderer.setPixelRatio(1);
                else { particles.points.visible = false; renderer.shadowMap.enabled = false; }
            }
            frames = slowFrames = 0;
        }
    }

    function start() {
        if (raf || opts.reducedMotion) return;
        last = performance.now();
        tl.resume();
        fly.resume();
        raf = requestAnimationFrame(tick);
    }
    function stop() {
        cancelAnimationFrame(raf);
        raf = 0;
        tl.pause();
        fly.pause();
    }
    const onVisibility = () => (document.hidden ? stop() : start());

    resize();
    if (opts.reducedMotion) {
        // one still frame: passport open with the visa stamped, the aircraft mid-flight
        tl.progress(0.42).pause();
        fly.pause();
        holder.position.y = holderY;
        placeAircraft(0.5, 0);
        trail.mesh.visible = false;
        globe.update(0, camera);
        globe.ready.then(render);
        render();
    } else {
        window.addEventListener('pointermove', onPointer, { passive: true });
        document.addEventListener('visibilitychange', onVisibility);
        start();
    }

    return () => {
        stop();
        tl.kill();
        fly.kill();
        ro.disconnect();
        window.removeEventListener('pointermove', onPointer);
        document.removeEventListener('visibilitychange', onVisibility);
        renderer.domElement.removeEventListener('webglcontextlost', onLost);
        scene.traverse((o) => {
            const m = o as THREE.Mesh;
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
            for (const mat of mats) {
                for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
                (mat as THREE.ShaderMaterial).uniforms && Object.values((mat as THREE.ShaderMaterial).uniforms).forEach((u) => u.value instanceof THREE.Texture && u.value.dispose());
                mat.dispose();
            }
        });
        scene.environment?.dispose();
        pmrem.dispose();
        envScene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        renderer.dispose();
        renderer.domElement.remove();
    };
}
