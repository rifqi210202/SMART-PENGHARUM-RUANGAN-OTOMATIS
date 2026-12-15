import * as THREE from 'three';
import { ScentProfile, SprayInterval } from '../logic/dispenserState';
import {
  createBackSpecPlateTexture,
  createBatteryWrapTexture,
  createBottomPlateTexture,
  createBrushedMetalBumpTexture,
  createCanisterLabelTexture,
  createFrontLogoTexture,
  createPlasticBumpTexture,
  createPowerButtonTexture,
  createTopPanelTexture,
} from './textures';

export interface DispenserModelRig {
  root: THREE.Group;
  doorPivot: THREE.Group;
  rearGroup: THREE.Group;
  topPanelGroup: THREE.Group;
  actuatorGroup: THREE.Group;
  batteryGroup: THREE.Group;
  canisterGroup: THREE.Group;
  baseGroup: THREE.Group;
  // Animated mechanical sub-parts
  camWheel: THREE.Group;
  spurGear: THREE.Mesh;
  motorShaft: THREE.Mesh;
  rockerArmPivot: THREE.Group;
  returnSpring: THREE.Mesh;
  canisterNozzleCap: THREE.Group;
  powerButtonMesh: THREE.Mesh;
  // Nozzle world origin reference for mist emission
  sprayOriginAnchor: THREE.Object3D;
  // Emissive LED indicators on top panel
  leds: {
    '10': THREE.MeshStandardMaterial;
    '20': THREE.MeshStandardMaterial;
    '40': THREE.MeshStandardMaterial;
    boost: THREE.MeshStandardMaterial;
    power: THREE.MeshStandardMaterial;
    refill: THREE.MeshStandardMaterial;
  };
  // Raycast interactive hit targets
  interactables: THREE.Object3D[];
  // Update helpers
  updateScentLabel: (scent: ScentProfile) => void;
  updateIndicators: (opts: {
    poweredOn: boolean;
    interval: SprayInterval;
    lowRefill: boolean;
    spraying: boolean;
  }) => void;
  dispose: () => void;
}

// Parametric shell geometry constants matching the 7 AeroFresh mockups
const BASE_Y = 0.145;
const TOP_BACK_Y = 2.43;
const TOP_FRONT_Y = 2.25;
const WALL_THICKNESS = 0.044;
const SUPERELLIPSE_N = 2.55;

function halfWidthAtV(v: number): number {
  // Organic barrel swell: slightly narrower at bottom & top, fullest at mid-body
  const swell = Math.sin(v * Math.PI);
  return 0.435 + 0.072 * Math.pow(swell, 0.85) - 0.015 * v;
}

function halfDepthAtV(v: number): number {
  const swell = Math.sin(v * Math.PI);
  return 0.375 + 0.062 * Math.pow(swell, 0.85) - 0.02 * v;
}

function topYAtZ(z: number, maxDepth: number): number {
  const t = THREE.MathUtils.clamp((z + maxDepth) / (2 * maxDepth), 0, 1);
  return THREE.MathUtils.lerp(TOP_BACK_Y, TOP_FRONT_Y, t);
}

function superellipsePoint(theta: number, rx: number, rz: number): { x: number; z: number } {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const exp = 2 / SUPERELLIPSE_N;
  const x = Math.sign(c) * Math.pow(Math.abs(c), exp) * rx;
  const z = Math.sign(s) * Math.pow(Math.abs(s), exp) * rz;
  return { x, z };
}

interface CutoutRect {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  cornerR: number;
}

function isInsideRoundedRect(x: number, y: number, r: CutoutRect): boolean {
  if (x < r.xMin || x > r.xMax || y < r.yMin || y > r.yMax) return false;
  const cr = r.cornerR;
  if (x < r.xMin + cr && y < r.yMin + cr) {
    return Math.hypot(x - (r.xMin + cr), y - (r.yMin + cr)) <= cr;
  }
  if (x > r.xMax - cr && y < r.yMin + cr) {
    return Math.hypot(x - (r.xMax - cr), y - (r.yMin + cr)) <= cr;
  }
  if (x < r.xMin + cr && y > r.yMax - cr) {
    return Math.hypot(x - (r.xMin + cr), y - (r.yMax - cr)) <= cr;
  }
  if (x > r.xMax - cr && y > r.yMax - cr) {
    return Math.hypot(x - (r.xMax - cr), y - (r.yMax - cr)) <= cr;
  }
  return true;
}

/**
 * Builds a precision solid-walled curved half-shell (front or rear) with optional
 * watertight window & nozzle aperture cutouts and stitched wall-thickness rims.
 */
function buildCurvedHalfShellGeometry(opts: {
  thetaStart: number;
  thetaEnd: number;
  uSegs: number;
  vSegs: number;
  cutouts?: CutoutRect[];
  offsetX?: number;
  offsetZ?: number;
}): THREE.BufferGeometry {
  const { thetaStart, thetaEnd, uSegs, vSegs, cutouts = [], offsetX = 0, offsetZ = 0 } = opts;
  const positions: number[] = [];
  const uvs: number[] = [];

  const cols = uSegs + 1;
  const rows = vSegs + 1;

  const outerPts: THREE.Vector3[][] = [];
  const innerPts: THREE.Vector3[][] = [];

  for (let j = 0; j < rows; j++) {
    const v = j / vSegs;
    const rx = halfWidthAtV(v);
    const rz = halfDepthAtV(v);
    const rxIn = Math.max(0.1, rx - WALL_THICKNESS);
    const rzIn = Math.max(0.1, rz - WALL_THICKNESS);

    outerPts[j] = [];
    innerPts[j] = [];

    for (let i = 0; i < cols; i++) {
      const u = i / uSegs;
      const theta = THREE.MathUtils.lerp(thetaStart, thetaEnd, u);
      const po = superellipsePoint(theta, rx, rz);
      const pi = superellipsePoint(theta, rxIn, rzIn);

      const yTopOut = topYAtZ(po.z, rz);
      const yTopIn = topYAtZ(pi.z, rz);
      const yOut = THREE.MathUtils.lerp(BASE_Y, yTopOut, v);
      const yIn = THREE.MathUtils.lerp(BASE_Y + 0.01, yTopIn - 0.015, v);

      outerPts[j][i] = new THREE.Vector3(po.x + offsetX, yOut, po.z + offsetZ);
      innerPts[j][i] = new THREE.Vector3(pi.x + offsetX, yIn, pi.z + offsetZ);
    }
  }

  // Determine active (non-cutout) cells
  const active: boolean[][] = Array.from({ length: vSegs }, () => Array(uSegs).fill(true));
  if (cutouts.length > 0) {
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < uSegs; i++) {
        const cx =
          (outerPts[j][i].x +
            outerPts[j][i + 1].x +
            outerPts[j + 1][i].x +
            outerPts[j + 1][i + 1].x) *
            0.25 -
          offsetX;
        const cy =
          (outerPts[j][i].y +
            outerPts[j][i + 1].y +
            outerPts[j + 1][i].y +
            outerPts[j + 1][i + 1].y) *
          0.25;
        for (const rect of cutouts) {
          if (isInsideRoundedRect(cx, cy, rect)) {
            active[j][i] = false;
            break;
          }
        }
      }
    }
  }

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: [number, number], ub: [number, number], uc: [number, number]) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  const pushQuad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
    ud: [number, number],
  ) => {
    pushTri(a, b, c, ua, ub, uc);
    pushTri(a, c, d, ua, uc, ud);
  };

  for (let j = 0; j < vSegs; j++) {
    const v0 = j / vSegs;
    const v1 = (j + 1) / vSegs;
    for (let i = 0; i < uSegs; i++) {
      if (!active[j][i]) continue;
      const u0 = i / uSegs;
      const u1 = (i + 1) / uSegs;

      const o00 = outerPts[j][i];
      const o10 = outerPts[j][i + 1];
      const o11 = outerPts[j + 1][i + 1];
      const o01 = outerPts[j + 1][i];

      const n00 = innerPts[j][i];
      const n10 = innerPts[j][i + 1];
      const n11 = innerPts[j + 1][i + 1];
      const n01 = innerPts[j + 1][i];

      // Outer wall (outward-facing normal)
      pushQuad(o00, o01, o11, o10, [u0, v0], [u0, v1], [u1, v1], [u1, v0]);
      // Inner wall (inward-facing normal)
      pushQuad(n00, n10, n11, n01, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);

      // Stitch exposed rim edges (perimeter & cutouts)
      if (i === 0 || !active[j][i - 1]) {
        pushQuad(o00, n00, n01, o01, [0, v0], [1, v0], [1, v1], [0, v1]);
      }
      if (i === uSegs - 1 || !active[j][i + 1]) {
        pushQuad(o10, o11, n11, n10, [0, v0], [0, v1], [1, v1], [1, v0]);
      }
      if (j === 0 || !active[j - 1][i]) {
        pushQuad(o00, o10, n10, n00, [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
      }
      if (j === vSegs - 1 || !active[j + 1][i]) {
        pushQuad(o01, n01, n11, o11, [u0, 0], [u0, 1], [u1, 1], [u1, 0]);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an extruded spur gear with real involute-style gear teeth.
 */
function createGearGeometry(teeth: number, outerR: number, innerR: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.36;
    const a3 = a0 + step * 0.64;
    const a4 = a0 + step * 0.78;
    const pts = [
      [Math.cos(a0) * innerR, Math.sin(a0) * innerR],
      [Math.cos(a1) * innerR, Math.sin(a1) * innerR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * outerR, Math.sin(a3) * outerR],
      [Math.cos(a4) * innerR, Math.sin(a4) * innerR],
    ];
    if (i === 0) shape.moveTo(pts[0][0], pts[0][1]);
    else shape.lineTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) shape.lineTo(pts[k][0], pts[k][1]);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR * 0.34, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Generates a realistic 3D helical wire coil spring via TubeGeometry.
 */
function createHelicalSpringGeometry(
  radius: number,
  height: number,
  turns: number,
  wireRadius: number,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const totalSteps = turns * 18;
  for (let i = 0; i <= totalSteps; i++) {
    const t = i / totalSteps;
    const angle = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, (t - 0.5) * height, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, totalSteps, wireRadius, 6, false);
}

/**
 * Generates a closed superellipse 2D shape for top deck, base plinth, and trim bezels.
 */
function createSuperellipseShape(rx: number, rz: number, segments = 64): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const p = superellipsePoint(theta, rx, rz);
    if (i === 0) shape.moveTo(p.x, p.z);
    else shape.lineTo(p.x, p.z);
  }
  shape.closePath();
  return shape;
}

/**
 * Generates a rounded rectangle 2D shape centered at origin.
 */
function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

export function buildAeroFreshDispenser(
  initialScent: ScentProfile,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): DispenserModelRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Textures ---
  const plasticBump = track(createPlasticBumpTexture(maxAnisotropy));
  const brushedBump = track(createBrushedMetalBumpTexture(maxAnisotropy));
  const topPanelTex = track(createTopPanelTexture(maxAnisotropy));
  const powerBtnTex = track(createPowerButtonTexture(maxAnisotropy));
  const frontLogoTex = track(createFrontLogoTexture(maxAnisotropy));
  const backSpecTex = track(createBackSpecPlateTexture(maxAnisotropy));
  const bottomPlateTex = track(createBottomPlateTexture(maxAnisotropy));
  const batteryWrapTex = track(createBatteryWrapTexture(maxAnisotropy));
  let canisterLabelTex = track(createCanisterLabelTexture(initialScent, maxAnisotropy));

  // --- Shared Calibrated PBR Materials ---
  const pearlBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xedeae2,
      roughness: 0.58,
      metalness: 0.02,
      bumpMap: plasticBump,
      bumpScale: 0.0022,
    }),
  );

  const pearlInnerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6e2d8,
      roughness: 0.66,
      metalness: 0.02,
      bumpMap: plasticBump,
      bumpScale: 0.0018,
    }),
  );

  const nylonGearMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f1ea,
      roughness: 0.36,
      metalness: 0.02,
    }),
  );

  const brushedSilverMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc9c5bc,
      metalness: 0.9,
      roughness: 0.24,
      clearcoat: 0.25,
      clearcoatRoughness: 0.25,
      bumpMap: brushedBump,
      bumpScale: 0.0018,
    }),
  );

  const steelMotorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd0d2d4,
      metalness: 0.88,
      roughness: 0.28,
      bumpMap: brushedBump,
      bumpScale: 0.0015,
    }),
  );

  const camMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa2a5a9,
      metalness: 0.84,
      roughness: 0.34,
    }),
  );

  const screwDarkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x45423d,
      metalness: 0.8,
      roughness: 0.35,
    }),
  );

  const springMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbec2c7,
      metalness: 0.92,
      roughness: 0.22,
    }),
  );

  const rubberFootMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8d9094,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const darkRecessMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262523,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );

  const pcbGreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x23593a,
      roughness: 0.45,
      metalness: 0.12,
    }),
  );

  const smokedWindowMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x6f767d,
      metalness: 0.08,
      roughness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.24 : 0.9,
      ior: 1.52,
      thickness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const subtleSeamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb7b2a8,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );

  const canisterBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: canisterLabelTex,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.4,
      clearcoatRoughness: 0.18,
    }),
  );

  const canisterAluminumMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4d4d2,
      metalness: 0.92,
      roughness: 0.26,
      bumpMap: brushedBump,
      bumpScale: 0.0012,
    }),
  );

  const batteryWrapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: batteryWrapTex,
      roughness: 0.28,
      metalness: 0.35,
    }),
  );

  const copperCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcf8959,
      metalness: 0.88,
      roughness: 0.26,
    }),
  );

  const wireRedMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb9352b, roughness: 0.55, metalness: 0.05 }),
  );
  const wireBlackMat = track(
    new THREE.MeshStandardMaterial({ color: 0x222326, roughness: 0.6, metalness: 0.05 }),
  );

  // --- Root Assembly (bottom-center pivot at y = 0) ---
  const root = new THREE.Group();
  root.name = 'AeroFresh_Smart_Dispenser';

  const baseGroup = new THREE.Group();
  baseGroup.name = 'Base_Plinth_Assembly';
  root.add(baseGroup);

  const rearGroup = new THREE.Group();
  rearGroup.name = 'Rear_Chassis_Assembly';
  root.add(rearGroup);

  // Hinge pivot sits precisely at the left vertical seam (x = -0.502, z = 0)
  const hingeX = -halfWidthAtV(0.5);
  const doorPivot = new THREE.Group();
  doorPivot.name = 'Front_Door_Hinge_Pivot';
  doorPivot.position.set(hingeX, 0, 0);
  root.add(doorPivot);

  const topPanelGroup = new THREE.Group();
  topPanelGroup.name = 'Top_Control_Panel_Assembly';
  rearGroup.add(topPanelGroup);

  const actuatorGroup = new THREE.Group();
  actuatorGroup.name = 'Mechanical_Actuator_Assembly';
  rearGroup.add(actuatorGroup);

  const batteryGroup = new THREE.Group();
  batteryGroup.name = 'Battery_Compartment_Assembly';
  rearGroup.add(batteryGroup);

  const canisterGroup = new THREE.Group();
  canisterGroup.name = 'Refill_Canister_Assembly';
  rearGroup.add(canisterGroup);

  const interactables: THREE.Object3D[] = [];

  // =========================================================================
  // 1. BASE PLINTH & UNDERSIDE DETAILS (Image 3)
  // =========================================================================
  {
    const rxBase = halfWidthAtV(0);
    const rzBase = halfDepthAtV(0);
    const baseShape = createSuperellipseShape(rxBase, rzBase, 64);

    const plinthGeo = track(
      new THREE.ExtrudeGeometry(baseShape, {
        depth: 0.115,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 4,
      }),
    );
    plinthGeo.rotateX(Math.PI / 2); // Shape XY -> XZ, depth downward -Y
    const plinthMesh = new THREE.Mesh(plinthGeo, pearlBodyMat);
    plinthMesh.name = 'Base_Plinth';
    plinthMesh.position.y = BASE_Y - 0.005;
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    baseGroup.add(plinthMesh);

    // Subtle horizontal parting groove collar between base plinth and body
    const seamShape = createSuperellipseShape(rxBase - 0.004, rzBase - 0.004, 64);
    const seamGeo = track(
      new THREE.ExtrudeGeometry(seamShape, { depth: 0.014, bevelEnabled: false }),
    );
    seamGeo.rotateX(Math.PI / 2);
    const seamMesh = new THREE.Mesh(seamGeo, subtleSeamMat);
    seamMesh.position.y = BASE_Y + 0.005;
    baseGroup.add(seamMesh);

    // Bottom embossed graphic plate (clipped to oval superellipse with 0..1 UVs)
    const bottomOvalShape = createSuperellipseShape(rxBase * 0.9, rzBase * 0.9, 48);
    const bottomPlaneGeo = track(new THREE.ShapeGeometry(bottomOvalShape, 32));
    const bPos = bottomPlaneGeo.attributes.position;
    const bUv = bottomPlaneGeo.attributes.uv;
    for (let i = 0; i < bPos.count; i++) {
      bUv.setXY(
        i,
        bPos.getX(i) / (rxBase * 1.8) + 0.5,
        0.5 - bPos.getY(i) / (rzBase * 1.8),
      );
    }
    const bottomPlateMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: bottomPlateTex,
        roughness: 0.65,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const bottomPlateMesh = new THREE.Mesh(bottomPlaneGeo, bottomPlateMat);
    bottomPlateMesh.name = 'Bottom_Spec_Plate';
    bottomPlateMesh.rotation.x = Math.PI / 2;
    bottomPlateMesh.position.y = 0.014;
    baseGroup.add(bottomPlateMesh);

    // 4 Raised plastic bosses + 4 Gray Anti-Slip Rubber Feet Pads (touching y = 0.0)
    const footCoords: Array<[number, number]> = [
      [-0.22, -0.21],
      [0.22, -0.21],
      [-0.20, 0.21],
      [0.20, 0.21],
    ];
    const bossGeo = track(new THREE.CylinderGeometry(0.068, 0.074, 0.018, 24));
    const footGeo = track(new THREE.CylinderGeometry(0.056, 0.058, 0.016, 24));

    footCoords.forEach(([fx, fz], idx) => {
      const boss = new THREE.Mesh(bossGeo, pearlInnerMat);
      boss.position.set(fx, 0.018, fz);
      baseGroup.add(boss);

      const foot = new THREE.Mesh(footGeo, rubberFootMat);
      foot.name = `Rubber_Foot_${idx + 1}`;
      foot.position.set(fx, 0.008, fz);
      foot.castShadow = true;
      baseGroup.add(foot);
    });

    // 4 Recessed Phillips Assembly Screws on underside
    const screwCoords: Array<[number, number]> = [
      [0.28, -0.14],
      [-0.31, -0.04],
      [-0.26, 0.17],
      [0.26, 0.17],
    ];
    const screwWellGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 16));
    const screwHeadGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 16));
    const screwSlotGeo = track(new THREE.BoxGeometry(0.022, 0.004, 0.004));

    screwCoords.forEach(([sx, sz], idx) => {
      const well = new THREE.Mesh(screwWellGeo, darkRecessMat);
      well.position.set(sx, 0.018, sz);
      baseGroup.add(well);

      const head = new THREE.Mesh(screwHeadGeo, screwDarkMetalMat);
      head.name = `Bottom_Screw_${idx + 1}`;
      head.position.set(sx, 0.016, sz);
      baseGroup.add(head);

      const slot1 = new THREE.Mesh(screwSlotGeo, darkRecessMat);
      slot1.position.set(sx, 0.011, sz);
      baseGroup.add(slot1);
      const slot2 = new THREE.Mesh(screwSlotGeo, darkRecessMat);
      slot2.rotation.y = Math.PI / 2;
      slot2.position.set(sx, 0.011, sz);
      baseGroup.add(slot2);
    });

    // Bottom release latch tab (matching Image 3)
    const bottomLatchGeo = track(new THREE.BoxGeometry(0.11, 0.014, 0.032));
    const bottomLatch = new THREE.Mesh(bottomLatchGeo, pearlBodyMat);
    bottomLatch.position.set(0, 0.012, 0.185);
    baseGroup.add(bottomLatch);
  }

  // =========================================================================
  // 2. REAR MAIN CHASSIS SHELL & BACK WALL DETAILS (Images 1, 2, 4, 6)
  // =========================================================================
  {
    const rearShellGeo = track(
      buildCurvedHalfShellGeometry({
        thetaStart: Math.PI,
        thetaEnd: Math.PI * 2,
        uSegs: 48,
        vSegs: 40,
      }),
    );
    const rearShellMesh = new THREE.Mesh(rearShellGeo, pearlBodyMat);
    rearShellMesh.name = 'Rear_Main_Housing';
    rearShellMesh.castShadow = true;
    rearShellMesh.receiveShadow = true;
    rearGroup.add(rearShellMesh);

    // Soft shadowed lower interior back liner so the brushed canister pops cleanly through front smoked window
    const lowerChamberLiner = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.32, 0.31, 1.05, 28, 1, true, Math.PI * 0.65, Math.PI * 0.7)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x8f8c85,
          roughness: 0.85,
          metalness: 0.02,
          side: THREE.BackSide,
        }),
      ),
    );
    lowerChamberLiner.position.set(0, 0.76, -0.02);
    rearGroup.add(lowerChamberLiner);

    // --- BACK WALL KEYHOLE WALL-MOUNT SLOT (Image 6) ---
    const keyholeGroup = new THREE.Group();
    keyholeGroup.name = 'Back_Keyhole_Wall_Mount';
    const keyholeY = 1.82;
    const zBackAtKeyhole = -halfDepthAtV((keyholeY - BASE_Y) / (TOP_BACK_Y - BASE_Y));
    keyholeGroup.position.set(0, keyholeY, zBackAtKeyhole - 0.004);

    // Raised oval flange boss
    const bossShape = createRoundedRectShape(0.165, 0.255, 0.082);
    const khBossGeo = track(
      new THREE.ExtrudeGeometry(bossShape, {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 3,
      }),
    );
    const khBoss = new THREE.Mesh(khBossGeo, pearlBodyMat);
    khBoss.position.z = -0.01;
    keyholeGroup.add(khBoss);

    // Dark recessed keyhole slot (upper narrow pill + lower circular entry)
    const upperSlot = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.024, 0.024, 0.036, 16)),
      darkRecessMat,
    );
    upperSlot.rotation.x = Math.PI / 2;
    upperSlot.position.set(0, 0.044, -0.006);
    keyholeGroup.add(upperSlot);

    const midSlot = new THREE.Mesh(track(new THREE.BoxGeometry(0.048, 0.068, 0.036)), darkRecessMat);
    midSlot.position.set(0, 0.01, -0.006);
    keyholeGroup.add(midSlot);

    const lowerHole = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.045, 0.045, 0.038, 20)),
      darkRecessMat,
    );
    lowerHole.rotation.x = Math.PI / 2;
    lowerHole.position.set(0, -0.036, -0.006);
    keyholeGroup.add(lowerHole);
    rearGroup.add(keyholeGroup);

    // --- BACK BATTERY ACCESS COVER WITH GRIP RIBS & LATCH (Image 6) ---
    const backDoorGroup = new THREE.Group();
    backDoorGroup.name = 'Rear_Battery_Access_Door';
    const bdY = 0.84;
    const zBackDoor = -halfDepthAtV((bdY - BASE_Y) / (TOP_BACK_Y - BASE_Y));
    backDoorGroup.position.set(0, bdY, zBackDoor + 0.012);

    // Subtle molded hairline groove (warm gray, not harsh black)
    const bdFrameShape = createRoundedRectShape(0.354, 0.674, 0.026);
    const bdFrameGeo = track(
      new THREE.ExtrudeGeometry(bdFrameShape, { depth: 0.012, bevelEnabled: false }),
    );
    const bdFrame = new THREE.Mesh(bdFrameGeo, subtleSeamMat);
    bdFrame.position.z = -0.013;
    backDoorGroup.add(bdFrame);

    // Flush battery cover door
    const bdPanelShape = createRoundedRectShape(0.342, 0.662, 0.024);
    const bdPanelGeo = track(
      new THREE.ExtrudeGeometry(bdPanelShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      }),
    );
    const bdPanel = new THREE.Mesh(bdPanelGeo, pearlBodyMat);
    bdPanel.position.z = -0.02;
    backDoorGroup.add(bdPanel);

    // Top thumb recess pocket + release tab
    const thumbPocket = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.145, 0.095, 0.02)),
      pearlInnerMat,
    );
    thumbPocket.position.set(0, 0.375, -0.008);
    backDoorGroup.add(thumbPocket);

    const thumbLatch = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.105, 0.026, 0.022)),
      pearlBodyMat,
    );
    thumbLatch.position.set(0, 0.355, -0.018);
    backDoorGroup.add(thumbLatch);

    // 5 Horizontal tactile grip ribs near top of rear cover
    const gripRibGeo = track(new THREE.BoxGeometry(0.12, 0.011, 0.008));
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(gripRibGeo, subtleSeamMat);
      rib.position.set(0, 0.275 - r * 0.022, -0.024);
      backDoorGroup.add(rib);
    }
    rearGroup.add(backDoorGroup);

    // --- BACK LOWER REGULATORY SPEC PLATE (Image 6) ---
    const specPlaneGeo = track(new THREE.PlaneGeometry(0.35, 0.15));
    const specPlateMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: backSpecTex,
        roughness: 0.62,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const backSpecMesh = new THREE.Mesh(specPlaneGeo, specPlateMat);
    backSpecMesh.name = 'Rear_Regulatory_Plate';
    backSpecMesh.rotation.y = Math.PI;
    backSpecMesh.position.set(0, 0.32, -halfDepthAtV(0.08) - 0.006);
    rearGroup.add(backSpecMesh);

    // --- LEFT & RIGHT SIDE FLUSH RELEASE CLASP LATCHES (Images 2 & 4) ---
    const sideLatchShape = createRoundedRectShape(0.155, 0.21, 0.024);
    const sideLatchGeo = track(
      new THREE.ExtrudeGeometry(sideLatchShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2,
      }),
    );

    // Right side interactive release clasp button (opens/closes front door!)
    const rightClaspGroup = new THREE.Group();
    rightClaspGroup.name = 'Right_Side_Release_Latch';
    rightClaspGroup.position.set(halfWidthAtV(0.47) - 0.012, 1.22, -0.075);
    rightClaspGroup.rotation.y = Math.PI / 2;

    const rightClaspRecess = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.19, 0.24, 0.018)),
      subtleSeamMat,
    );
    rightClaspRecess.position.z = -0.002;
    rightClaspGroup.add(rightClaspRecess);

    const rightClaspBtn = new THREE.Mesh(sideLatchGeo, pearlBodyMat);
    rightClaspBtn.name = 'Latch_Button_Right';
    rightClaspBtn.userData = { action: 'toggleDoor', label: 'Kunci Pintu Samping' };
    rightClaspBtn.position.z = 0.002;
    rightClaspGroup.add(rightClaspBtn);
    interactables.push(rightClaspBtn);

    // Subtle thumb lip along front edge of clasp
    const claspLip = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.026, 0.14, 0.018)),
      pearlBodyMat,
    );
    claspLip.position.set(-0.072, 0, 0.02);
    rightClaspGroup.add(claspLip);
    rearGroup.add(rightClaspGroup);

    // Left side integrated twin-barrel door hinge assembly (Images 1 & 4)
    const leftHingeGroup = new THREE.Group();
    leftHingeGroup.name = 'Left_Door_Hinge_Assembly';
    leftHingeGroup.position.set(-halfWidthAtV(0.47) + 0.01, 1.22, -0.075);
    leftHingeGroup.rotation.y = -Math.PI / 2;

    const leftClaspPlate = new THREE.Mesh(sideLatchGeo, pearlBodyMat);
    leftClaspPlate.position.z = 0.001;
    leftHingeGroup.add(leftClaspPlate);

    const hingeBarrelGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.17, 16));
    const hingeBarrel = new THREE.Mesh(hingeBarrelGeo, pearlInnerMat);
    hingeBarrel.position.set(0.074, 0, 0.006);
    leftHingeGroup.add(hingeBarrel);
    rearGroup.add(leftHingeGroup);
  }

  // =========================================================================
  // 3. SLOPED TOP CROWN, BRUSHED SILVER BEZEL & CONTROL PANEL (Images 5 & 7)
  // =========================================================================
  const leds: DispenserModelRig['leds'] = {
    '10': track(new THREE.MeshStandardMaterial({ color: 0x9aa39f, emissive: 0x000000, roughness: 0.25 })),
    '20': track(new THREE.MeshStandardMaterial({ color: 0x9aa39f, emissive: 0x000000, roughness: 0.25 })),
    '40': track(new THREE.MeshStandardMaterial({ color: 0x9aa39f, emissive: 0x000000, roughness: 0.25 })),
    boost: track(new THREE.MeshStandardMaterial({ color: 0x9aa39f, emissive: 0x000000, roughness: 0.25 })),
    power: track(new THREE.MeshStandardMaterial({ color: 0x9aa39f, emissive: 0x000000, roughness: 0.25 })),
    refill: track(new THREE.MeshStandardMaterial({ color: 0x9aa39f, emissive: 0x000000, roughness: 0.25 })),
  };

  let powerButtonMesh!: THREE.Mesh;

  {
    const rxTop = halfWidthAtV(1);
    const rzTop = halfDepthAtV(1);
    const slopeAngle = Math.atan2(TOP_BACK_Y - TOP_FRONT_Y, rzTop * 2);
    const topCenterY = (TOP_BACK_Y + TOP_FRONT_Y) * 0.5;

    const topDeckContainer = new THREE.Group();
    topDeckContainer.name = 'Sloped_Top_Deck';
    topDeckContainer.position.set(0, topCenterY, 0);
    topDeckContainer.rotation.x = slopeAngle; // Slopes downward toward +Z (front)
    topPanelGroup.add(topDeckContainer);

    // Main pearl white sloped top cap plate
    const deckShape = createSuperellipseShape(rxTop - 0.006, rzTop - 0.006, 64);
    const deckGeo = track(
      new THREE.ExtrudeGeometry(deckShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 3,
      }),
    );
    deckGeo.rotateX(Math.PI / 2);
    const deckMesh = new THREE.Mesh(deckGeo, pearlBodyMat);
    deckMesh.name = 'Top_Deck_Plate';
    deckMesh.position.y = 0.006;
    deckMesh.receiveShadow = true;
    topDeckContainer.add(deckMesh);

    // High-res printed control panel clipped cleanly to oval superellipse (zero overhanging square corners!)
    const panelW = rxTop * 1.84;
    const panelH = rzTop * 1.84;
    const panelOvalShape = createSuperellipseShape(rxTop - 0.022, rzTop - 0.022, 64);
    const panelOvalGeo = track(new THREE.ShapeGeometry(panelOvalShape, 48));
    const pPos = panelOvalGeo.attributes.position;
    const pUv = panelOvalGeo.attributes.uv;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const py = pPos.getY(i);
      pUv.setXY(i, px / panelW + 0.5, py / panelH + 0.5);
    }
    const panelFaceMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: topPanelTex,
        roughness: 0.5,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const panelFaceMesh = new THREE.Mesh(panelOvalGeo, panelFaceMat);
    panelFaceMesh.name = 'Top_Control_Graphic';
    panelFaceMesh.rotation.x = -Math.PI / 2;
    panelFaceMesh.position.y = 0.0155;
    topDeckContainer.add(panelFaceMesh);

    // Brushed satin silver metallic top perimeter bezel (rear half on rearGroup)
    const rimPtsRear: THREE.Vector3[] = [];
    const rimSegs = 40;
    for (let i = 0; i <= rimSegs; i++) {
      const theta = THREE.MathUtils.lerp(Math.PI, Math.PI * 2, i / rimSegs);
      const p = superellipsePoint(theta, rxTop - 0.001, rzTop - 0.001);
      rimPtsRear.push(new THREE.Vector3(p.x, 0.011, p.z));
    }
    const rimRearCurve = new THREE.CatmullRomCurve3(rimPtsRear);
    const rimRearGeo = track(new THREE.TubeGeometry(rimRearCurve, 44, 0.0165, 12, false));
    const rimRearMesh = new THREE.Mesh(rimRearGeo, brushedSilverMat);
    rimRearMesh.name = 'Top_Silver_Bezel_Rear';
    rimRearMesh.castShadow = true;
    topDeckContainer.add(rimRearMesh);

    // Tactile Circular Power / Mode Push Button (clickable! Oriented straight up 12 o'clock)
    const btnGeo = track(new THREE.CylinderGeometry(0.062, 0.066, 0.022, 32));
    const btnTopMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: powerBtnTex,
        roughness: 0.45,
        metalness: 0.04,
      }),
    );
    powerButtonMesh = new THREE.Mesh(btnGeo, [pearlInnerMat, btnTopMat, pearlInnerMat]);
    powerButtonMesh.name = 'Top_Power_Mode_Button';
    powerButtonMesh.rotation.y = Math.PI / 2;
    powerButtonMesh.position.set(0, 0.013, 0.148);
    powerButtonMesh.userData = { action: 'cycleMode', label: 'Tombol Power & Mode Interval' };
    topDeckContainer.add(powerButtonMesh);
    interactables.push(powerButtonMesh);

    // 6 Physical Emissive LED Indicator Lenses precisely aligned to topPanelTex labels!
    const texToLocal = (px: number, py: number): [number, number] => [
      (px / 768 - 0.5) * panelW,
      (py / 768 - 0.5) * panelH,
    ];

    const ledGeo = track(new THREE.CylinderGeometry(0.0135, 0.0135, 0.008, 16));
    const ledSpecs: Array<{ key: keyof DispenserModelRig['leds']; px: number; py: number }> = [
      { key: '10', px: 178, py: 232 },
      { key: '20', px: 178, py: 306 },
      { key: '40', px: 178, py: 380 },
      { key: 'boost', px: 178, py: 454 },
      { key: 'power', px: 545, py: 246 },
      { key: 'refill', px: 545, py: 412 },
    ];

    ledSpecs.forEach(({ key, px, py }) => {
      const [lx, lz] = texToLocal(px, py);
      const ledMesh = new THREE.Mesh(ledGeo, leds[key]);
      ledMesh.name = `LED_${key}`;
      ledMesh.position.set(lx, 0.0165, lz);
      topDeckContainer.add(ledMesh);
    });
  }

  // =========================================================================
  // 4. FRONT HINGED DOOR SHELL, SILVER U-BEZEL, NOZZLE BAY & WINDOW (Images 1 & 7)
  // =========================================================================
  const doorContent = new THREE.Group();
  doorContent.name = 'Front_Door_Shell_Assembly';
  // Shift back by -hingeX so local door coordinates stay centered around dispenser origin!
  doorContent.position.set(-hingeX, 0, 0);
  doorPivot.add(doorContent);

  const sprayOriginAnchor = new THREE.Object3D();
  sprayOriginAnchor.name = 'Nozzle_Spray_Origin';
  sprayOriginAnchor.position.set(0, 1.855, halfDepthAtV(0.76) + 0.012);
  doorContent.add(sprayOriginAnchor);

  {
    const frontCutouts: CutoutRect[] = [
      // Smoked viewing window cutout (middle-lower front)
      { xMin: -0.185, xMax: 0.185, yMin: 0.43, yMax: 1.35, cornerR: 0.075 },
      // Upper front spray nozzle vertical oval opening
      { xMin: -0.068, xMax: 0.068, yMin: 1.72, yMax: 1.98, cornerR: 0.055 },
    ];

    const frontShellGeo = track(
      buildCurvedHalfShellGeometry({
        thetaStart: 0,
        thetaEnd: Math.PI,
        uSegs: 64,
        vSegs: 52,
        cutouts: frontCutouts,
      }),
    );
    const frontShellMesh = new THREE.Mesh(frontShellGeo, pearlBodyMat);
    frontShellMesh.name = 'Front_Door_Outer_Shell';
    frontShellMesh.castShadow = true;
    frontShellMesh.receiveShadow = true;
    doorContent.add(frontShellMesh);

    // --- SIGNATURE CONTINUOUS BRUSHED SILVER TOP-TO-FRONT U-BEZEL (Images 5 & 7) ---
    // Sweeps seamlessly from exact rear seam height around top front rim & dips into U-collar
    const rxTop = halfWidthAtV(1);
    const rzTop = halfDepthAtV(1);
    const bezelPts: THREE.Vector3[] = [];
    const pushBezel = (x: number, y: number, z: number) => bezelPts.push(new THREE.Vector3(x, y, z));

    // Right seam -> right front shoulder
    for (let i = 0; i <= 10; i++) {
      const th = THREE.MathUtils.lerp(0, Math.PI * 0.30, i / 10);
      const p = superellipsePoint(th, rxTop - 0.001, rzTop - 0.001);
      pushBezel(p.x, topYAtZ(p.z, rzTop) + 0.006, p.z);
    }
    // Dip down right side of front nozzle U-collar hugging exact barrel curvature
    const uDipSteps = 10;
    for (let i = 1; i <= uDipSteps; i++) {
      const t = i / uDipSteps;
      const y = THREE.MathUtils.lerp(2.26, 1.66, t);
      const v = (y - BASE_Y) / (TOP_FRONT_Y - BASE_Y);
      const rx = halfWidthAtV(THREE.MathUtils.clamp(v, 0, 1));
      const rz = halfDepthAtV(THREE.MathUtils.clamp(v, 0, 1));
      const x = THREE.MathUtils.lerp(0.228, 0.195, t);
      const z = rz * Math.pow(Math.max(0.01, 1 - Math.pow(Math.abs(x / rx), SUPERELLIPSE_N)), 1 / SUPERELLIPSE_N);
      pushBezel(x, y, z + 0.003);
    }
    // Bottom curve of the U-collar under the nozzle bay
    for (let i = 1; i <= 12; i++) {
      const a = THREE.MathUtils.lerp(0, Math.PI, i / 12);
      const x = Math.cos(a) * 0.195;
      const y = 1.66 - Math.sin(a) * 0.115;
      const v = (y - BASE_Y) / (TOP_FRONT_Y - BASE_Y);
      const rx = halfWidthAtV(THREE.MathUtils.clamp(v, 0, 1));
      const rz = halfDepthAtV(THREE.MathUtils.clamp(v, 0, 1));
      const z = rz * Math.pow(Math.max(0.01, 1 - Math.pow(Math.abs(x / rx), SUPERELLIPSE_N)), 1 / SUPERELLIPSE_N);
      pushBezel(x, y, z + 0.003);
    }
    // Rise up left side of front nozzle U-collar
    for (let i = 1; i <= uDipSteps; i++) {
      const t = i / uDipSteps;
      const y = THREE.MathUtils.lerp(1.66, 2.26, t);
      const v = (y - BASE_Y) / (TOP_FRONT_Y - BASE_Y);
      const rx = halfWidthAtV(THREE.MathUtils.clamp(v, 0, 1));
      const rz = halfDepthAtV(THREE.MathUtils.clamp(v, 0, 1));
      const x = THREE.MathUtils.lerp(-0.195, -0.228, t);
      const z = rz * Math.pow(Math.max(0.01, 1 - Math.pow(Math.abs(x / rx), SUPERELLIPSE_N)), 1 / SUPERELLIPSE_N);
      pushBezel(x, y, z + 0.003);
    }
    // Left front shoulder -> left seam
    for (let i = 1; i <= 10; i++) {
      const th = THREE.MathUtils.lerp(Math.PI * 0.70, Math.PI, i / 10);
      const p = superellipsePoint(th, rxTop - 0.001, rzTop - 0.001);
      pushBezel(p.x, topYAtZ(p.z, rzTop) + 0.006, p.z);
    }

    const frontBezelCurve = new THREE.CatmullRomCurve3(bezelPts);
    const frontBezelGeo = track(new THREE.TubeGeometry(frontBezelCurve, 84, 0.0165, 12, false));
    const frontBezelMesh = new THREE.Mesh(frontBezelGeo, brushedSilverMat);
    frontBezelMesh.name = 'Front_Silver_U_Bezel';
    frontBezelMesh.castShadow = true;
    doorContent.add(frontBezelMesh);

    // --- UPPER FRONT CONCAVE NOZZLE BAY & SPRAY NOZZLE TIP (Images 1, 5, 7) ---
    const zNozzleFront = halfDepthAtV(0.76);
    // Dark recessed pill-shaped chamber inside nozzle opening
    const nozzleCavityShape = createRoundedRectShape(0.145, 0.27, 0.072);
    const nozzleCavityGeo = track(
      new THREE.ExtrudeGeometry(nozzleCavityShape, { depth: 0.12, bevelEnabled: false }),
    );
    const nozzleCavity = new THREE.Mesh(nozzleCavityGeo, darkRecessMat);
    nozzleCavity.name = 'Nozzle_Bay_Cavity';
    nozzleCavity.position.set(0, 1.85, zNozzleFront - 0.135);
    doorContent.add(nozzleCavity);

    // Molded sculpted inner surround bezel around pill opening (visible both outside & inside door!)
    const nozzleOuter = createRoundedRectShape(0.21, 0.34, 0.105);
    const nozzleHole = createRoundedRectShape(0.128, 0.245, 0.064);
    nozzleOuter.holes.push(nozzleHole);
    const nozzleSurroundGeo = track(
      new THREE.ExtrudeGeometry(nozzleOuter, {
        depth: 0.068,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 3,
      }),
    );
    const nozzleSurround = new THREE.Mesh(nozzleSurroundGeo, pearlBodyMat);
    nozzleSurround.name = 'Nozzle_Bay_Surround';
    nozzleSurround.position.set(0, 1.85, zNozzleFront - 0.072);
    doorContent.add(nozzleSurround);

    // Upper visible white cylindrical atomizing spray nozzle tip + dark micro-orifice (Image 7)
    const upperNozzleCyl = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.044, 0.046, 0.075, 24)),
      nylonGearMat,
    );
    upperNozzleCyl.name = 'Upper_Spray_Nozzle_Tip';
    upperNozzleCyl.rotation.x = Math.PI / 2 - 0.16; // Slightly angled upward!
    upperNozzleCyl.position.set(0, 1.875, zNozzleFront - 0.042);
    upperNozzleCyl.userData = { action: 'spray', label: 'Nozzle Semprot Otomatis' };
    doorContent.add(upperNozzleCyl);
    interactables.push(upperNozzleCyl);

    const orificeRing = new THREE.Mesh(
      track(new THREE.RingGeometry(0.01, 0.022, 18)),
      pearlInnerMat,
    );
    orificeRing.position.set(0, 1.882, zNozzleFront - 0.002);
    orificeRing.rotation.x = -0.16;
    doorContent.add(orificeRing);

    const orificeDot = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.01, 16)),
      darkRecessMat,
    );
    orificeDot.position.set(0, 1.882, zNozzleFront - 0.001);
    orificeDot.rotation.x = -0.16;
    doorContent.add(orificeDot);

    // --- FRONT VIEWING WINDOW FRAME & CURVED SMOKED POLYCARBONATE GLASS (Images 1 & 7) ---
    const winOuter = createRoundedRectShape(0.425, 0.985, 0.11);
    const winInner = createRoundedRectShape(0.355, 0.905, 0.082);
    winOuter.holes.push(winInner);

    const winFrameGeo = track(
      new THREE.ExtrudeGeometry(winOuter, {
        depth: 0.056,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 3,
      }),
    );
    const winFrameMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd9d5cc,
        roughness: 0.35,
        metalness: 0.08,
      }),
    );
    const winFrameMesh = new THREE.Mesh(winFrameGeo, winFrameMat);
    winFrameMesh.name = 'Viewing_Window_Bezel_Frame';
    winFrameMesh.position.set(0, 0.89, halfDepthAtV(0.34) - 0.068);
    doorContent.add(winFrameMesh);

    // Curved transparent window pane matching front shell curvature
    const winGlassShape = createRoundedRectShape(0.365, 0.915, 0.084);
    const winGlassGeo = track(new THREE.ShapeGeometry(winGlassShape, 24));
    // Curve glass vertices slightly along X to match barrel arc
    const gPos = winGlassGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const gx = gPos.getX(i);
      const gy = gPos.getY(i);
      const curveZ = -Math.pow(gx * 1.45, 2) * 0.12 - Math.pow(gy * 0.45, 2) * 0.05;
      gPos.setZ(i, curveZ);
    }
    winGlassGeo.computeVertexNormals();
    const winGlassMesh = new THREE.Mesh(winGlassGeo, smokedWindowMat);
    winGlassMesh.name = 'Viewing_Window_Glass';
    winGlassMesh.position.set(0, 0.89, halfDepthAtV(0.35) - 0.006);
    winGlassMesh.renderOrder = 3;
    doorContent.add(winGlassMesh);

    // --- FRONT DOOR INTERIOR REINFORCEMENT RIBS & LATCH HOOK (Image 1 Left Half) ---
    const ribMat = pearlInnerMat;
    const hRibYPositions = [0.32, 0.56, 1.46, 1.85];
    hRibYPositions.forEach((ry) => {
      const v = (ry - BASE_Y) / (TOP_FRONT_Y - BASE_Y);
      const rx = halfWidthAtV(v) - WALL_THICKNESS - 0.02;
      const rz = halfDepthAtV(v) - WALL_THICKNESS - 0.02;
      // Split ribs around window if inside window band
      if (ry > 0.42 && ry < 1.38) {
        [-1, 1].forEach((side) => {
          const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.016, 0.05)), ribMat);
          rib.position.set(side * 0.31, ry, rz * 0.45);
          doorContent.add(rib);
        });
      } else {
        const rib = new THREE.Mesh(track(new THREE.BoxGeometry(rx * 1.65, 0.016, 0.04)), ribMat);
        rib.position.set(0, ry, rz * 0.72);
        doorContent.add(rib);
      }
    });

    // Top door alignment lug & screw standoffs inside door ceiling (Image 1)
    const topLug = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.055, 0.045)), ribMat);
    topLug.position.set(0, 2.21, 0.16);
    doorContent.add(topLug);

    [-0.17, 0.17].forEach((sx) => {
      const standoff = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.028, 0.028, 0.08, 16)),
        ribMat,
      );
      standoff.rotation.x = Math.PI / 2;
      standoff.position.set(sx, 2.13, 0.24);
      doorContent.add(standoff);
    });

    // Right-side interior door snap latch hook
    const snapHook = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.16, 0.08)), pearlBodyMat);
    snapHook.position.set(halfWidthAtV(0.48) - 0.035, 1.22, 0.02);
    doorContent.add(snapHook);

    // --- FRONT LOWER BRANDING DECAL ("AEROFRESH") (Image 7) ---
    // Curved slightly around the lower front barrel so it sits flush without Z-fighting
    const logoGeo = track(new THREE.PlaneGeometry(0.56, 0.14, 16, 1));
    const lPos = logoGeo.attributes.position;
    const rxLogo = halfWidthAtV(0.06);
    const rzLogo = halfDepthAtV(0.06);
    for (let i = 0; i < lPos.count; i++) {
      const lx = lPos.getX(i);
      const frac = THREE.MathUtils.clamp(Math.abs(lx / rxLogo), 0, 0.98);
      const lz = rzLogo * Math.pow(1 - Math.pow(frac, SUPERELLIPSE_N), 1 / SUPERELLIPSE_N);
      lPos.setZ(i, lz + 0.004);
    }
    logoGeo.computeVertexNormals();
    const logoMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: frontLogoTex,
        transparent: true,
        roughness: 0.55,
        metalness: 0.02,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const logoMesh = new THREE.Mesh(logoGeo, logoMat);
    logoMesh.name = 'AeroFresh_Front_Logo';
    logoMesh.position.set(0, 0.275, 0);
    doorContent.add(logoMesh);
  }

  // =========================================================================
  // 5. INTERNAL MECHANICAL ACTUATOR ASSEMBLY (Image 1 Upper Right Half)
  // =========================================================================
  let camWheel!: THREE.Group;
  let spurGear!: THREE.Mesh;
  let motorShaft!: THREE.Mesh;
  let rockerArmPivot!: THREE.Group;
  let returnSpring!: THREE.Mesh;

  {
    // Molded ABS internal mechanical bulkhead chassis wall
    const bulkheadGeo = track(new THREE.BoxGeometry(0.76, 0.66, 0.12));
    const bulkhead = new THREE.Mesh(bulkheadGeo, pearlInnerMat);
    bulkhead.name = 'Actuator_Bulkhead_Frame';
    bulkhead.position.set(0, 1.94, -0.17);
    actuatorGroup.add(bulkhead);

    // Molded housing bracket shrouding left side of motor + switch
    const leftBracket = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.32, 0.24, 0.15)),
      pearlBodyMat,
    );
    leftBracket.position.set(-0.2, 1.88, -0.07);
    actuatorGroup.add(leftBracket);

    // --- SILVER CYLINDRICAL DC MICRO-MOTOR (Top-Left, Image 1) ---
    const motorGroup = new THREE.Group();
    motorGroup.name = 'DC_Micro_Motor';
    motorGroup.position.set(-0.14, 2.13, -0.06);

    const motorCan = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.092, 0.092, 0.24, 28)),
      steelMotorMat,
    );
    motorCan.rotation.z = Math.PI / 2;
    motorCan.castShadow = true;
    motorGroup.add(motorCan);

    // Dark plastic endbell on left side of motor
    const motorEndCap = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.088, 0.088, 0.032, 24)),
      darkRecessMat,
    );
    motorEndCap.rotation.z = Math.PI / 2;
    motorEndCap.position.x = -0.132;
    motorGroup.add(motorEndCap);

    // Motor drive shaft + worm gear protruding right
    motorShaft = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 14)),
      springMetalMat,
    );
    motorShaft.rotation.z = Math.PI / 2;
    motorShaft.position.x = 0.18;
    motorGroup.add(motorShaft);

    const wormCoil = new THREE.Mesh(
      track(createHelicalSpringGeometry(0.028, 0.095, 6, 0.0085)),
      camMetalMat,
    );
    wormCoil.rotation.z = Math.PI / 2;
    wormCoil.position.x = 0.2;
    motorGroup.add(wormCoil);

    // Red & Black insulated curved lead wires from motor endbell into chassis (Image 1)
    const redWireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.02, 0.02),
      new THREE.Vector3(-0.21, -0.04, 0.03),
      new THREE.Vector3(-0.22, -0.14, -0.02),
    ]);
    const redWire = new THREE.Mesh(
      track(new THREE.TubeGeometry(redWireCurve, 18, 0.009, 6, false)),
      wireRedMat,
    );
    motorGroup.add(redWire);

    const blackWireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, -0.025, 0.025),
      new THREE.Vector3(-0.195, -0.09, 0.035),
      new THREE.Vector3(-0.2, -0.16, -0.02),
    ]);
    const blackWire = new THREE.Mesh(
      track(new THREE.TubeGeometry(blackWireCurve, 18, 0.009, 6, false)),
      wireBlackMat,
    );
    motorGroup.add(blackWire);
    actuatorGroup.add(motorGroup);

    // --- WHITE NYLON REDUCTION SPUR GEAR (Center-lower behind lever, Image 1) ---
    const spurGeo = track(createGearGeometry(24, 0.135, 0.112, 0.032));
    spurGear = new THREE.Mesh(spurGeo, nylonGearMat);
    spurGear.name = 'Reduction_Spur_Gear';
    spurGear.position.set(0.05, 1.79, -0.04);
    actuatorGroup.add(spurGear);

    // --- BRUSHED STEEL ECCENTRIC CAM FLYWHEEL DISC (Top-Right, Image 1) ---
    camWheel = new THREE.Group();
    camWheel.name = 'Eccentric_Cam_Flywheel';
    camWheel.position.set(0.18, 1.94, -0.025);

    const camDisc = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.135, 0.135, 0.044, 32)),
      camMetalMat,
    );
    camDisc.rotation.x = Math.PI / 2;
    camDisc.castShadow = true;
    camWheel.add(camDisc);

    // Raised stepped boss + eccentric crank pin on cam disc
    const camPin = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 16)),
      steelMotorMat,
    );
    camPin.rotation.x = Math.PI / 2;
    camPin.position.set(-0.065, -0.035, 0.02);
    camWheel.add(camPin);

    const camScrew = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.026, 0.026, 0.015, 16)),
      screwDarkMetalMat,
    );
    camScrew.rotation.x = Math.PI / 2;
    camScrew.position.z = 0.026;
    camWheel.add(camScrew);
    actuatorGroup.add(camWheel);

    // --- PIVOTING WHITE NYLON ROCKER ARM / PRESS LEVER (Center, Image 1) ---
    rockerArmPivot = new THREE.Group();
    rockerArmPivot.name = 'Actuator_Rocker_Lever';
    rockerArmPivot.position.set(-0.04, 1.82, 0.03);

    const armShape = createRoundedRectShape(0.28, 0.072, 0.032);
    const armGeo = track(
      new THREE.ExtrudeGeometry(armShape, {
        depth: 0.032,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.004,
        bevelSegments: 2,
      }),
    );
    armGeo.translate(0.10, 0, -0.016);
    const armMesh = new THREE.Mesh(armGeo, nylonGearMat);
    armMesh.rotation.z = 0.42;
    armMesh.castShadow = true;
    rockerArmPivot.add(armMesh);

    // Downward plunger finger extending toward aerosol nozzle
    const plunger = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.055, 0.16, 0.036)),
      nylonGearMat,
    );
    plunger.position.set(0.02, -0.075, -0.008);
    rockerArmPivot.add(plunger);

    // Pivot hub + screw
    const pivotBoss = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.042, 0.042, 0.042, 20)),
      nylonGearMat,
    );
    pivotBoss.rotation.x = Math.PI / 2;
    rockerArmPivot.add(pivotBoss);

    const leverScrew = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 16)),
      screwDarkMetalMat,
    );
    leverScrew.rotation.x = Math.PI / 2;
    leverScrew.position.set(0.18, 0.08, 0.024);
    rockerArmPivot.add(leverScrew);

    actuatorGroup.add(rockerArmPivot);

    // --- STAINLESS STEEL HELICAL TENSION RETURN SPRING (Image 1) ---
    const springGeo = track(createHelicalSpringGeometry(0.022, 0.165, 9, 0.0055));
    returnSpring = new THREE.Mesh(springGeo, springMetalMat);
    returnSpring.name = 'Actuator_Return_Spring';
    returnSpring.position.set(0.145, 1.72, 0.015);
    actuatorGroup.add(returnSpring);

    // --- SMART IOT GREEN PCB MODULE & OPTICAL SWITCH (Right inner edge, Image 1) ---
    const pcbBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.028, 0.46, 0.14)),
      pcbGreenMat,
    );
    pcbBoard.name = 'Smart_BLE_Controller_PCB';
    pcbBoard.position.set(0.34, 1.74, -0.04);
    actuatorGroup.add(pcbBoard);

    // Metallic BLE/Wi-Fi RF shield chip on PCB
    const rfShield = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.014, 0.12, 0.085)),
      steelMotorMat,
    );
    rfShield.position.set(0.324, 1.84, -0.03);
    actuatorGroup.add(rfShield);

    // Small optical limit switch window on left bulkhead (visible in Image 1)
    const sensorChip = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.042, 0.052, 0.025)),
      pcbGreenMat,
    );
    sensorChip.position.set(-0.14, 1.81, 0.005);
    actuatorGroup.add(sensorChip);

    // Interior assembly screws
    const intScrewGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 16));
    [
      [0.27, 1.76, -0.02],
      [-0.29, 2.02, -0.05],
    ].forEach(([sx, sy, sz]) => {
      const s = new THREE.Mesh(intScrewGeo, screwDarkMetalMat);
      s.rotation.x = Math.PI / 2;
      s.position.set(sx, sy, sz);
      actuatorGroup.add(s);
    });
  }

  // =========================================================================
  // 6. DUAL AA ALKALINE BATTERY COMPARTMENT (Image 1 Middle Right Half)
  // =========================================================================
  {
    // Molded horizontal battery cradle box
    const cradleBack = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.68, 0.36, 0.06)),
      pearlInnerMat,
    );
    cradleBack.position.set(0, 1.46, -0.15);
    batteryGroup.add(cradleBack);

    const shelfGeo = track(new THREE.BoxGeometry(0.68, 0.024, 0.24));
    [1.64, 1.46, 1.28].forEach((sy) => {
      const shelf = new THREE.Mesh(shelfGeo, pearlBodyMat);
      shelf.position.set(0, sy, -0.04);
      batteryGroup.add(shelf);
    });

    const sideWallGeo = track(new THREE.BoxGeometry(0.028, 0.36, 0.24));
    [-0.33, 0.33].forEach((sx) => {
      const wall = new THREE.Mesh(sideWallGeo, pearlBodyMat);
      wall.position.set(sx, 1.46, -0.04);
      batteryGroup.add(wall);
    });

    // Helper to build one realistic AA battery (length 0.56, radius 0.072)
    const buildAABattery = (name: string, y: number, positiveOnLeft: boolean) => {
      const bat = new THREE.Group();
      bat.name = name;
      bat.position.set(0, y, -0.015);

      const bodyGeo = track(new THREE.CylinderGeometry(0.072, 0.072, 0.52, 28));
      const bodyMesh = new THREE.Mesh(bodyGeo, batteryWrapMat);
      // Align texture + top to +Y and orient + / - symbols squarely toward +Z front camera
      bodyMesh.rotation.order = 'ZYX';
      bodyMesh.rotation.z = positiveOnLeft ? Math.PI / 2 : -Math.PI / 2;
      bodyMesh.rotation.y = Math.PI / 2;
      bodyMesh.castShadow = true;
      bat.add(bodyMesh);

      // Positive metallic nub terminal
      const nub = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.024, 0.026, 0.022, 16)),
        steelMotorMat,
      );
      nub.rotation.z = Math.PI / 2;
      nub.position.x = positiveOnLeft ? -0.27 : 0.27;
      bat.add(nub);

      // Copper end rim ring on positive side
      const posRim = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.068, 0.068, 0.01, 24)),
        copperCapMat,
      );
      posRim.rotation.z = Math.PI / 2;
      posRim.position.x = positiveOnLeft ? -0.26 : 0.26;
      bat.add(posRim);

      // Negative metallic base disc
      const negCap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.068, 0.068, 0.01, 24)),
        steelMotorMat,
      );
      negCap.rotation.z = Math.PI / 2;
      negCap.position.x = positiveOnLeft ? 0.26 : -0.26;
      bat.add(negCap);

      // Coiled terminal spring pressing against negative end
      const termSpring = new THREE.Mesh(
        track(createHelicalSpringGeometry(0.032, 0.045, 4, 0.0055)),
        springMetalMat,
      );
      termSpring.rotation.z = Math.PI / 2;
      termSpring.position.x = positiveOnLeft ? 0.292 : -0.292;
      bat.add(termSpring);

      return bat;
    };

    // Exact opposing orientation matching Image 1:
    // Top AA: Copper + on LEFT, Black - on RIGHT
    batteryGroup.add(buildAABattery('AA_Battery_Top', 1.545, true));
    // Bottom AA: Black - on LEFT, Copper + on RIGHT
    batteryGroup.add(buildAABattery('AA_Battery_Bottom', 1.375, false));
  }

  // =========================================================================
  // 7. REMOVABLE AEROSOL REFILL CANISTER & NOZZLE ACTUATOR (Images 1 & 7)
  // =========================================================================
  let canisterNozzleCap!: THREE.Group;

  {
    // Lower chamber cradle fins on rear chassis
    [-0.29, 0.29].forEach((fx) => {
      const fin = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.028, 0.26, 0.22)),
        pearlInnerMat,
      );
      fin.position.set(fx, 0.28, -0.04);
      rearGroup.add(fin);
    });

    // Canister base circular seat platform inside rear chassis
    const seatRing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.255, 0.265, 0.035, 32)),
      pearlInnerMat,
    );
    seatRing.position.set(0, 0.165, 0.0);
    rearGroup.add(seatRing);

    // Aerosol Canister Cylindrical Body (y = 0.18 to 0.94)
    const canBodyGeo = track(new THREE.CylinderGeometry(0.235, 0.235, 0.74, 40, 1, false));
    const canBody = new THREE.Mesh(canBodyGeo, canisterBodyMat);
    canBody.name = 'Aerosol_Canister_Body';
    canBody.position.set(0, 0.56, 0.01);
    canBody.castShadow = true;
    canBody.receiveShadow = true;
    canisterGroup.add(canBody);

    // Rolled metallic bottom rim seam
    const bottomRim = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.232, 0.012, 12, 36)),
      canisterAluminumMat,
    );
    bottomRim.rotation.x = Math.PI / 2;
    bottomRim.position.set(0, 0.195, 0.01);
    canisterGroup.add(bottomRim);

    // Brushed Aluminum Tapered Dome Shoulder + Crimped Valve Mounting Cup (LatheGeometry!)
    const shoulderPts: THREE.Vector2[] = [
      new THREE.Vector2(0.236, 0.0),
      new THREE.Vector2(0.242, 0.014), // Top rolled chime seam
      new THREE.Vector2(0.234, 0.026),
      new THREE.Vector2(0.215, 0.068),
      new THREE.Vector2(0.165, 0.118),
      new THREE.Vector2(0.125, 0.145), // Valve cup shoulder
      new THREE.Vector2(0.128, 0.168), // Crimped valve collar
      new THREE.Vector2(0.112, 0.182),
      new THREE.Vector2(0.052, 0.186),
      new THREE.Vector2(0.044, 0.215), // Inner valve boss
      new THREE.Vector2(0.018, 0.215),
    ];
    const shoulderGeo = track(new THREE.LatheGeometry(shoulderPts, 40));
    const shoulderMesh = new THREE.Mesh(shoulderGeo, canisterAluminumMat);
    shoulderMesh.name = 'Aerosol_Canister_Aluminum_Dome';
    shoulderMesh.position.set(0, 0.925, 0.01);
    shoulderMesh.castShadow = true;
    canisterGroup.add(shoulderMesh);

    // Inner aerosol valve stem
    const valveStem = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.016, 0.016, 0.065, 16)),
      nylonGearMat,
    );
    valveStem.position.set(0, 1.15, 0.01);
    canisterGroup.add(valveStem);

    // White Right-Angle Spray Actuator Nozzle Cap (depresses during spray! Image 1 & 7)
    canisterNozzleCap = new THREE.Group();
    canisterNozzleCap.name = 'Canister_Nozzle_Actuator';
    canisterNozzleCap.position.set(0, 1.185, 0.01);

    const capVertical = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.036, 0.038, 0.09, 20)),
      nylonGearMat,
    );
    canisterNozzleCap.add(capVertical);

    const capSpout = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.026, 0.028, 0.085, 18)),
      nylonGearMat,
    );
    capSpout.rotation.x = Math.PI / 2;
    capSpout.position.set(0, 0.012, 0.042);
    canisterNozzleCap.add(capSpout);

    const spoutHole = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.01, 14)),
      darkRecessMat,
    );
    spoutHole.position.set(0, 0.012, 0.086);
    canisterNozzleCap.add(spoutHole);

    canisterGroup.add(canisterNozzleCap);
  }

  // --- Dynamic Scent & LED Updaters ---
  const updateScentLabel = (scent: ScentProfile) => {
    const nextTex = createCanisterLabelTexture(scent, maxAnisotropy);
    canisterLabelTex.dispose();
    canisterLabelTex = nextTex;
    canisterBodyMat.map = nextTex;
    canisterBodyMat.needsUpdate = true;
  };

  const updateIndicators = ({
    poweredOn,
    interval,
    lowRefill,
    spraying,
  }: {
    poweredOn: boolean;
    interval: SprayInterval;
    lowRefill: boolean;
    spraying: boolean;
  }) => {
    const offColor = 0xa7a39b;
    const activeGreen = 0x26b586;
    const boostCyan = 0x1ea8c7;
    const refillAmber = 0xe66828;

    (['10', '20', '40', 'boost'] as SprayInterval[]).forEach((key) => {
      const mat = leds[key];
      const isActive = poweredOn && interval === key;
      if (isActive) {
        const col = key === 'boost' ? boostCyan : activeGreen;
        mat.color.setHex(col);
        mat.emissive.setHex(col);
        mat.emissiveIntensity = spraying ? 2.4 : 1.5;
      } else {
        mat.color.setHex(offColor);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    });

    if (poweredOn) {
      leds.power.color.setHex(activeGreen);
      leds.power.emissive.setHex(activeGreen);
      leds.power.emissiveIntensity = spraying ? 2.2 : 1.25;
    } else {
      leds.power.color.setHex(offColor);
      leds.power.emissive.setHex(0x000000);
      leds.power.emissiveIntensity = 0;
    }

    if (poweredOn && lowRefill) {
      leds.refill.color.setHex(refillAmber);
      leds.refill.emissive.setHex(refillAmber);
      leds.refill.emissiveIntensity = 1.9;
    } else {
      leds.refill.color.setHex(offColor);
      leds.refill.emissive.setHex(0x000000);
      leds.refill.emissiveIntensity = 0;
    }
  };

  const dispose = () => {
    canisterLabelTex.dispose();
    disposables.forEach((d) => d.dispose());
  };

  return {
    root,
    doorPivot,
    rearGroup,
    topPanelGroup,
    actuatorGroup,
    batteryGroup,
    canisterGroup,
    baseGroup,
    camWheel,
    spurGear,
    motorShaft,
    rockerArmPivot,
    returnSpring,
    canisterNozzleCap,
    powerButtonMesh,
    sprayOriginAnchor,
    leds,
    interactables,
    updateScentLabel,
    updateIndicators,
    dispose,
  };
}
