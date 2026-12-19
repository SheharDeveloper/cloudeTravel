import * as THREE from 'three';
import { fuselageSkin } from './textures';

/**
 * A white twin-engine airliner built from geometry, nose along +z (so
 * Object3D.lookAt points it along its flight path). Length ≈ 2.4 units.
 */
export interface AircraftRig {
    root: THREE.Group;
    tail: THREE.Object3D;    // trail anchor
    strobe: THREE.Mesh;      // white anti-collision light (blinks)
}

/** Flat surface from an outline given as [x, z] points (x span, z chord), thickness along y */
function surface(points: [number, number][], thickness: number, mat: THREE.Material) {
    const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelThickness: thickness * 0.4, bevelSize: 0.01, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2); // shape y → −z, extrusion → +y
    geo.translate(0, -thickness / 2, 0);
    return new THREE.Mesh(geo, mat);
}

export function createAircraft(): AircraftRig {
    const root = new THREE.Group();

    const body = new THREE.MeshPhysicalMaterial({ map: fuselageSkin(), roughness: 0.28, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.15 });
    const wingMat = new THREE.MeshPhysicalMaterial({ color: '#dfe4ec', roughness: 0.35, metalness: 0.35, clearcoat: 0.6 });
    const tailMat = new THREE.MeshPhysicalMaterial({ color: '#0b3d91', roughness: 0.3, metalness: 0.2, clearcoat: 1 });
    const engineMat = new THREE.MeshPhysicalMaterial({ color: '#cfd6e0', roughness: 0.25, metalness: 0.7, clearcoat: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: '#1a2233', roughness: 0.6, metalness: 0.4 });

    // fuselage: lathe profile nose (top) → tail, then laid along +z
    const profile = [
        [0, 1.2], [0.05, 1.185], [0.1, 1.14], [0.14, 1.06], [0.17, 0.95], [0.185, 0.8], [0.19, 0.6],
        [0.19, -0.45], [0.18, -0.65], [0.15, -0.85], [0.11, -1.02], [0.065, -1.15], [0.025, -1.22], [0, -1.23],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const fuselageGeo = new THREE.LatheGeometry(profile, 48);
    fuselageGeo.rotateX(Math.PI / 2); // y → z (nose forward)
    const fuselage = new THREE.Mesh(fuselageGeo, body);
    root.add(fuselage);

    // wings (low, swept, a little dihedral)
    const wingR = surface([[0.12, 0.28], [1.32, -0.5], [1.32, -0.7], [0.12, -0.32]], 0.03, wingMat);
    const wingL = surface([[-0.12, 0.28], [-0.12, -0.32], [-1.32, -0.7], [-1.32, -0.5]], 0.03, wingMat);
    wingR.position.set(0, -0.1, 0.05);
    wingL.position.set(0, -0.1, 0.05);
    wingR.rotation.z = 0.07;
    wingL.rotation.z = -0.07;
    root.add(wingR, wingL);

    // winglets
    for (const side of [1, -1]) {
        const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.16, 0.16), tailMat);
        winglet.position.set(side * 1.33, 0.0, -0.58);
        winglet.rotation.x = 0.3;
        root.add(winglet);
    }

    // engines under the wings
    for (const side of [1, -1]) {
        const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.38, 28), engineMat);
        nacelle.rotation.x = Math.PI / 2;
        nacelle.position.set(side * 0.5, -0.2, 0.18);
        const intake = new THREE.Mesh(new THREE.CircleGeometry(0.064, 28), dark);
        intake.position.set(side * 0.5, -0.2, 0.371);
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 0.22), wingMat);
        pylon.position.set(side * 0.5, -0.13, 0.12);
        root.add(nacelle, intake, pylon);
    }

    // tailplane
    root.add(surface([[0.05, -0.82], [0.52, -1.12], [0.52, -1.22], [0.05, -1.08]], 0.02, wingMat));
    root.add(surface([[-0.05, -0.82], [-0.05, -1.08], [-0.52, -1.22], [-0.52, -1.12]], 0.02, wingMat));

    // fin: outline in the z–y plane
    const finShape = new THREE.Shape([[-0.72, 0.1], [-1.12, 0.1], [-1.26, 0.72], [-1.06, 0.72]].map(([z, y]) => new THREE.Vector2(z, y)));
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    finGeo.rotateY(-Math.PI / 2); // shape x → z
    finGeo.translate(0.011, 0, 0);
    root.add(new THREE.Mesh(finGeo, tailMat));

    // navigation lights
    const light = (color: string, x: number, y: number, z: number) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), new THREE.MeshBasicMaterial({ color }));
        m.position.set(x, y, z);
        root.add(m);
        return m;
    };
    light('#ff3b3b', -1.33, -0.02, -0.62);
    light('#3bff7a', 1.33, -0.02, -0.62);
    const strobe = light('#ffffff', 0, 0.2, 0);

    const tail = new THREE.Object3D();
    tail.position.set(0, 0.0, -1.1);
    root.add(tail);

    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
    return { root, tail, strobe };
}

/**
 * A glowing ribbon that follows a moving point (the aircraft's tail) and fades
 * out along its length. Call update() each frame.
 */
export function createTrail(length = 80, width = 0.05, color = '#00d9ff', spacing = 0.03, additive = true) {
    const positions = new Float32Array(length * 2 * 3);
    const colors = new Float32Array(length * 2 * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    const index: number[] = [];
    for (let i = 0; i < length - 1; i++) {
        const a = i * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
    }));
    mesh.frustumCulled = false;

    const history: THREE.Vector3[] = [];
    const tint = new THREE.Color(color);
    const dir = new THREE.Vector3(), toCam = new THREE.Vector3(), side = new THREE.Vector3();

    // Sampled by distance (not per frame), so the trail is the same length at any frame rate
    function update(head: THREE.Vector3, camera: THREE.Camera) {
        if (history.length < 2) history.splice(0, history.length, head.clone(), head.clone());
        history[0].copy(head);
        if (history[0].distanceTo(history[1]) > spacing) {
            history.splice(1, 0, head.clone());
            if (history.length > length) history.pop();
        }
        for (let i = 0; i < length; i++) {
            const p = history[Math.min(i, history.length - 1)] ?? head;
            const q = history[Math.min(i + 1, history.length - 1)] ?? p;
            dir.subVectors(p, q);
            if (dir.lengthSq() < 1e-8) dir.set(1, 0, 0);
            toCam.subVectors(camera.position, p);
            side.crossVectors(dir, toCam).normalize();
            const f = 1 - i / (length - 1);
            const w = width * (0.25 + 0.75 * f);
            positions.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], i * 6);
            const a = i < history.length ? Math.pow(f, 1.6) * 0.85 : 0;
            colors.set([tint.r, tint.g, tint.b, a, tint.r, tint.g, tint.b, a], i * 8);
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
    }

    function reset() { history.length = 0; }

    return { mesh, update, reset };
}
