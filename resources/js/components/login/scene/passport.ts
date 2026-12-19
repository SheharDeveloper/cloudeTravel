import * as THREE from 'three';
import { boardingPass, coverTextures, dataPage, leatherTextures, pageEdges, stampTexture, visaPage } from './textures';

/** Passport proportions (88 × 125 mm booklet), in scene units */
export const PASSPORT = { W: 1.25, H: 1.76, COVER: 0.02, BLOCK: 0.048 };

export interface PassportRig {
    root: THREE.Group;        // whole booklet (position / rotation / float)
    coverPivot: THREE.Group;  // front cover hinge: rotation.y 0 (closed) → about -π (open)
    stamp: THREE.Mesh;        // visa stamp: scale + material.opacity
    pass: THREE.Mesh;         // boarding pass: position.y rises
    passRestY: number;
}

function roundedRect(w: number, h: number, r: number) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
}

/** A cover board: extruded rounded rectangle with soft bevelled edges (caps UV-mapped 0..1) */
function coverBoard(W: number, H: number, T: number) {
    const bevel = 0.005;
    const geo = new THREE.ExtrudeGeometry(roundedRect(W, H, 0.075), {
        depth: T - bevel * 2,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 3,
        curveSegments: 8,
    });
    // caps get shape-space UVs (−W/2..W/2): bring them to 0..1
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W + 0.5, uv.getY(i) / H + 0.5);
    geo.translate(0, 0, bevel); // back face at z = 0
    return geo;
}

export function createPassport(): PassportRig {
    const { W, H, COVER, BLOCK } = PASSPORT;
    const root = new THREE.Group();

    const cover = coverTextures();
    const leather = leatherTextures();
    leather.map.wrapS = leather.map.wrapT = leather.bump.wrapS = leather.bump.wrapT = THREE.RepeatWrapping;

    const leatherMat = new THREE.MeshPhysicalMaterial({
        map: leather.map,
        bumpMap: leather.bump,
        bumpScale: 1.2,
        roughness: 0.72,
        metalness: 0,
        envMapIntensity: 0.6,
        sheen: 0.35,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color('#24479a'),
        clearcoat: 0.15,
        clearcoatRoughness: 0.6,
    });
    const frontMat = new THREE.MeshPhysicalMaterial({
        map: cover.map,
        bumpMap: cover.bump,
        bumpScale: 1.4,
        metalnessMap: cover.mask,
        roughnessMap: cover.mask,
        metalness: 1,
        roughness: 1,
        envMapIntensity: 0.7,
        sheen: 0.35,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color('#24479a'),
        clearcoat: 0.15,
        clearcoatRoughness: 0.6,
    });

    const zBack = -(BLOCK / 2 + COVER + 0.002);
    const zFront = BLOCK / 2 + 0.002;

    // back cover
    const back = new THREE.Mesh(coverBoard(W, H, COVER), [leatherMat, leatherMat]);
    back.position.z = zBack;
    back.castShadow = true;
    root.add(back);

    // page block: visa page on top, page lines on the edges
    const paper = new THREE.MeshStandardMaterial({ color: '#efe7d2', roughness: 0.9 });
    const edgeU = new THREE.MeshStandardMaterial({ map: pageEdges('u'), roughness: 0.9 });
    const edgeV = new THREE.MeshStandardMaterial({ map: pageEdges('v'), roughness: 0.9 });
    const visa = new THREE.MeshStandardMaterial({ map: visaPage(), roughness: 0.85 });
    const block = new THREE.Mesh(new THREE.BoxGeometry(W - 0.05, H - 0.05, BLOCK), [edgeU, edgeU, edgeV, edgeV, visa, paper]);
    block.position.x = 0.012;
    root.add(block);

    // spine wraps the left edge
    const spineR = zFront + COVER - (zFront + COVER + zBack) / 2;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(spineR, spineR, H - 0.03, 20, 1, true, Math.PI, Math.PI), leatherMat);
    spine.position.set(-W / 2 + 0.004, 0, (zFront + COVER + zBack) / 2);
    root.add(spine);

    // stamp lands on the visa page
    const stampMat = new THREE.MeshBasicMaterial({ map: stampTexture(), transparent: true, opacity: 0, depthWrite: false });
    const stamp = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.24), stampMat);
    stamp.position.set(0.06, -0.3, BLOCK / 2 + 0.0015);
    stamp.rotation.z = 0.18; // tilted up to the right
    root.add(stamp);

    // boarding pass tucked behind the pages, sticking out of the top
    const passH = 1.29;
    const passRestY = H / 2 - passH / 2 + 0.3;
    const white = new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: 0.6 });
    const passFace = new THREE.MeshStandardMaterial({ map: boardingPass(), roughness: 0.45 });
    const pass = new THREE.Mesh(new THREE.BoxGeometry(0.86, passH, 0.0016), [white, white, white, white, passFace, white]);
    pass.position.set(0.12, passRestY, -BLOCK / 2 - 0.001);
    pass.rotation.z = -0.04;
    root.add(pass);

    // front cover on its hinge, with the data page inside
    const coverPivot = new THREE.Group();
    coverPivot.position.set(-W / 2, 0, zFront);
    const front = new THREE.Mesh(coverBoard(W, H, COVER), [frontMat, leatherMat]);
    front.position.x = W / 2;
    front.castShadow = true;
    coverPivot.add(front);
    const inner = new THREE.Mesh(
        new THREE.PlaneGeometry(W - 0.07, H - 0.07),
        new THREE.MeshStandardMaterial({ map: dataPage(), roughness: 0.85 }),
    );
    inner.position.set(W / 2, 0, -0.0015);
    inner.rotation.y = Math.PI;
    coverPivot.add(inner);
    root.add(coverPivot);

    return { root, coverPivot, stamp, pass, passRestY };
}
