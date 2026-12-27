import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  Shape,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

export type StudioObjectId = "work" | "about" | "nibie" | "lab" | "contact";
export type StudioChapterId = "idle" | StudioObjectId;

export interface HotspotProjection {
  x: number;
  y: number;
  visible: boolean;
}

export interface StudioSceneOptions {
  container: HTMLElement;
  onSelect: (id: StudioObjectId) => void;
  onHoverChange: (id: StudioObjectId | null) => void;
  onProjectHotspots: (coords: Record<StudioObjectId, HotspotProjection>) => void;
  onContextLost: () => void;
}

export interface StudioSceneHandle {
  setScrollProgress(progress: number): void;
  focus(target: StudioObjectId | null): void;
  setPaused(paused: boolean): void;
  dispose(): void;
}

interface CameraPreset {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

const CHAPTER_ORDER: StudioChapterId[] = ["idle", "work", "about", "nibie", "lab", "contact"];

const DESKTOP_PRESETS: Record<StudioChapterId, CameraPreset> = {
  idle: { pos: [-1.15, 2.35, 7.35], target: [-0.72, 0.72, -0.05], fov: 38 },
  work: { pos: [-0.15, 1.48, 3.55], target: [0.68, 1.04, -0.62], fov: 36 },
  about: { pos: [-1.72, 1.88, 2.95], target: [-0.82, 0.16, 0.45], fov: 36 },
  nibie: { pos: [1.38, 1.5, 2.6], target: [2.22, 0.94, -0.55], fov: 35 },
  lab: { pos: [1.46, 1.24, 3.25], target: [2.42, 0.45, 0.56], fov: 36 },
  contact: { pos: [0.22, 1.72, 2.75], target: [0.95, 0.15, 0.56], fov: 35 },
};

const PORTRAIT_PRESETS: Record<StudioChapterId, CameraPreset> = {
  idle: { pos: [-0.05, 3.5, 13.4], target: [-0.05, 2.78, -0.05], fov: 49 },
  work: { pos: [-0.1, 1.52, 5.2], target: [-0.1, 0.28, -0.62], fov: 46 },
  about: { pos: [-1.58, 1.92, 3.55], target: [-1.58, -0.55, 0.52], fov: 45 },
  nibie: { pos: [1.78, 1.58, 3.95], target: [1.78, 0.12, -0.55], fov: 45 },
  lab: { pos: [1.86, 1.26, 4.15], target: [1.86, -0.35, 0.58], fov: 45 },
  contact: { pos: [0.25, 1.85, 3.5], target: [0.25, -0.52, 0.58], fov: 45 },
};

function getPresetFor(id: StudioChapterId, width: number, height: number): CameraPreset {
  const isPortrait = height > width;
  if (!isPortrait) return DESKTOP_PRESETS[id];
  if (id !== "idle") return PORTRAIT_PRESETS[id];
  if (width >= 700) {
    return { pos: [-0.05, 3.05, 9.5], target: [-0.05, 2.22, -0.05], fov: 47 };
  }
  const aspect = width / Math.max(height, 1);
  const clamped = Math.min(Math.max((aspect - 0.45) / 0.25, 0), 1);
  return {
    pos: [-0.05, 3.5 + clamped * 0.28, 13.4 - clamped * 2.1],
    target: [-0.05, 2.78 + clamped * 0.9, -0.05],
    fov: 49,
  };
}

function lerpPreset(a: CameraPreset, b: CameraPreset, t: number): CameraPreset {
  const s = t * t * (3 - 2 * t);
  return {
    pos: [
      a.pos[0] + (b.pos[0] - a.pos[0]) * s,
      a.pos[1] + (b.pos[1] - a.pos[1]) * s,
      a.pos[2] + (b.pos[2] - a.pos[2]) * s,
    ],
    target: [
      a.target[0] + (b.target[0] - a.target[0]) * s,
      a.target[1] + (b.target[1] - a.target[1]) * s,
      a.target[2] + (b.target[2] - a.target[2]) * s,
    ],
    fov: a.fov + (b.fov - a.fov) * s,
  };
}

const HOTSPOT_ANCHORS: Record<StudioObjectId, Vector3> = {
  work: new Vector3(-0.1, 0.08, -0.35),
  about: new Vector3(-1.58, 0.02, 0.92),
  nibie: new Vector3(1.78, 0.62, -0.25),
  lab: new Vector3(1.88, 0.04, 0.94),
  contact: new Vector3(0.25, 0.02, 0.95),
};

const PORTRAIT_HOTSPOT_ANCHORS: Record<StudioObjectId, Vector3> = {
  work: new Vector3(-0.1, 1.08, -0.55),
  about: new Vector3(-1.58, 0.02, 0.92),
  nibie: new Vector3(1.78, 1.22, -0.25),
  lab: new Vector3(1.9, 0.04, 0.96),
  contact: new Vector3(0.52, 0.02, 0.96),
};

const OBJECT_IDS: StudioObjectId[] = ["work", "about", "nibie", "lab", "contact"];

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function createWalnutTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = "#1d1613";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    const y = (i / 120) * 512;
    const tone = 22 + Math.round(Math.sin(i * 0.41) * 7 + (i % 7));
    ctx.strokeStyle = `rgba(${tone + 14}, ${tone + 6}, ${tone + 2}, 0.28)`;
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + Math.sin(i) * 6, 340, y - Math.cos(i) * 5, 512, y);
    ctx.stroke();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createScreenTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 640);
  const bg = ctx.createLinearGradient(0, 0, 1024, 640);
  bg.addColorStop(0, "#242030");
  bg.addColorStop(0.55, "#191722");
  bg.addColorStop(1, "#111018");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 640);

  // Subtle top nav chrome
  ctx.fillStyle = "#b0a3d5";
  ctx.fillRect(56, 52, 220, 16);
  ctx.fillStyle = "rgba(238, 237, 233, 0.34)";
  ctx.fillRect(838, 52, 130, 16);

  // Featured case study card
  ctx.fillStyle = "#2b273a";
  ctx.strokeStyle = "#5c5275";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(56, 108, 558, 356, 14);
  ctx.fill();
  ctx.stroke();

  const previewGrad = ctx.createLinearGradient(88, 140, 582, 348);
  previewGrad.addColorStop(0, "#373248");
  previewGrad.addColorStop(1, "#221e2b");
  ctx.fillStyle = previewGrad;
  ctx.beginPath();
  ctx.roundRect(88, 140, 494, 212, 8);
  ctx.fill();

  ctx.fillStyle = "rgba(238, 237, 233, 0.92)";
  ctx.fillRect(88, 378, 260, 22);
  ctx.fillStyle = "rgba(181, 179, 174, 0.52)";
  ctx.fillRect(88, 416, 404, 12);

  // Two secondary case cards
  const drawSideCard = (y: number, accent: string) => {
    ctx.fillStyle = "#24212f";
    ctx.strokeStyle = "#433d54";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(646, y, 322, 166, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(678, y + 34, 140, 16);
    ctx.fillStyle = "rgba(238, 237, 233, 0.36)";
    ctx.fillRect(678, y + 74, 240, 12);
    ctx.fillRect(678, y + 102, 188, 12);
  };
  drawSideCard(108, "#f0cfa6");
  drawSideCard(298, "#b0a3d5");

  // Bottom action strip
  ctx.fillStyle = "#1d1b26";
  ctx.beginPath();
  ctx.roundRect(56, 498, 912, 90, 12);
  ctx.fill();
  ctx.fillStyle = "#b0a3d5";
  ctx.beginPath();
  ctx.arc(106, 543, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(238, 237, 233, 0.62)";
  ctx.fillRect(142, 535, 250, 16);
  ctx.fillStyle = "#eeede9";
  ctx.beginPath();
  ctx.roundRect(796, 521, 144, 44, 6);
  ctx.fill();

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createNotebookPageTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, "#ede0ca");
  g.addColorStop(1, "#cec0aa");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "rgba(110, 96, 82, 0.38)";
  ctx.lineWidth = 2;
  for (let y = 72; y <= 440; y += 36) {
    ctx.beginPath();
    ctx.moveTo(42, y);
    ctx.lineTo(470, y);
    ctx.stroke();
  }
  // Subtle handwritten ink marks
  ctx.strokeStyle = "rgba(48, 42, 58, 0.5)";
  ctx.lineWidth = 3;
  const rows = [108, 144, 180, 252, 288];
  const widths = [280, 210, 310, 240, 190];
  rows.forEach((y, idx) => {
    ctx.beginPath();
    ctx.moveTo(56, y - 6);
    ctx.lineTo(56 + widths[idx], y - 6);
    ctx.stroke();
  });
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createServerFaceTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = "#14141a";
  ctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 4; row++) {
    const y = 20 + row * 122;
    ctx.fillStyle = "#1c1c24";
    ctx.strokeStyle = "#32303e";
    ctx.lineWidth = 3;
    ctx.fillRect(18, y, 476, 102);
    ctx.strokeRect(18, y, 476, 102);
    ctx.fillStyle = "#0b0b10";
    for (let x = 44; x < 330; x += 26) {
      ctx.fillRect(x, y + 28, 16, 46);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createPhoneTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = "#111017";
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = "#262333";
  ctx.strokeStyle = "#52496a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(26, 76, 204, 112, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#b0a3d5";
  ctx.beginPath();
  ctx.arc(62, 132, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(238, 237, 233, 0.78)";
  ctx.fillRect(92, 118, 108, 14);
  ctx.fillStyle = "rgba(181, 179, 174, 0.45)";
  ctx.fillRect(92, 142, 76, 10);
  ctx.fillStyle = "rgba(230, 176, 114, 0.5)";
  ctx.beginPath();
  ctx.roundRect(26, 412, 204, 34, 8);
  ctx.fill();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createLampConeTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "rgba(255, 212, 148, 0.75)");
  grad.addColorStop(0.35, "rgba(227, 157, 82, 0.25)");
  grad.addColorStop(1, "rgba(227, 157, 82, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  return new CanvasTexture(canvas);
}

function tagInteractive(group: Group, id: StudioObjectId) {
  group.userData.studioId = id;
  group.traverse((obj) => {
    obj.userData.studioId = id;
  });
}

function createLeafShape(): Shape {
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.08, 0.28, 0.14, 0.58, 0.04, 0.94);
  s.bezierCurveTo(-0.08, 0.62, -0.09, 0.26, 0, 0);
  return s;
}

function createPetalShape(width: number, length: number): Shape {
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width, length * 0.34, width * 0.65, length * 0.76, 0, length);
  s.bezierCurveTo(-width * 0.65, length * 0.76, -width, length * 0.34, 0, 0);
  return s;
}

export function mountStudioScene(options: StudioSceneOptions): StudioSceneHandle | null {
  const { container, onSelect, onHoverChange, onProjectHotspots, onContextLost } = options;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  } catch {
    return null;
  }

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.touchAction = "pan-y";
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  const fog = new FogExp2(0x08080a, 0.032);
  scene.background = fog.color;
  scene.fog = fog;

  const startPreset = getPresetFor("idle", width, height);
  const camera = new PerspectiveCamera(startPreset.fov, width / height, 0.1, 40);
  const currentPos = new Vector3(...startPreset.pos);
  const currentTarget = new Vector3(...startPreset.target);
  const goalPos = currentPos.clone();
  const goalTarget = currentTarget.clone();
  let goalFov = startPreset.fov;
  camera.position.copy(currentPos);
  camera.lookAt(currentTarget);

  // Lighting
  const hemi = new HemisphereLight(0x4b4263, 0x100e14, 0.95);
  scene.add(hemi);

  const wallBounce = new PointLight(0x6e5f80, 3.8, 12, 1.5);
  wallBounce.position.set(-0.2, 2.65, -0.4);
  scene.add(wallBounce);

  const lampSpot = new SpotLight(0xffbd73, 30, 16, Math.PI / 2.7, 0.72, 1.2);
  lampSpot.position.set(-1.72, 1.82, -0.34);
  lampSpot.target.position.set(-1.12, 0.0, 0.36);
  lampSpot.castShadow = true;
  lampSpot.shadow.mapSize.set(1024, 1024);
  lampSpot.shadow.bias = -0.0006;
  scene.add(lampSpot);
  scene.add(lampSpot.target);

  const lampRim = new PointLight(0xffd296, 1.9, 4.0, 1.6);
  lampRim.position.set(-1.52, 2.02, 0.38);
  scene.add(lampRim);

  const screenLight = new PointLight(0xd2c7f0, 1.9, 6.2, 1.7);
  screenLight.position.set(-0.1, 0.52, 0.35);
  scene.add(screenLight);

  const flowerLight = new PointLight(0xd5caf2, 2.4, 4.6, 1.6);
  flowerLight.position.set(1.78, 1.48, 0.28);
  scene.add(flowerLight);

  const rackLight = new PointLight(0xc2b6e3, 1.7, 3.2, 1.7);
  rackLight.position.set(1.88, 0.68, 1.55);
  scene.add(rackLight);

  // Shared materials
  const walnutTex = createWalnutTexture();
  const deskMat = new MeshStandardMaterial({ map: walnutTex, roughness: 0.62, metalness: 0.08 });
  const darkMetal = new MeshStandardMaterial({ color: 0x16161c, roughness: 0.48, metalness: 0.62 });
  const wallMat = new MeshStandardMaterial({ color: 0x121115, roughness: 0.94, metalness: 0.04 });
  const slatMat = new MeshStandardMaterial({ color: 0x1a171c, roughness: 0.9, metalness: 0.05 });
  const feltMat = new MeshStandardMaterial({ color: 0x101014, roughness: 0.96, metalness: 0.02 });
  const brassMat = new MeshStandardMaterial({ color: 0x8b6c48, roughness: 0.36, metalness: 0.72 });
  const accentLedMat = new MeshStandardMaterial({ color: 0xb0a3d5, emissive: 0xb0a3d5, emissiveIntensity: 1.5, roughness: 0.2 });
  const amberLedMat = new MeshStandardMaterial({ color: 0xe6a65d, emissive: 0xe6a65d, emissiveIntensity: 1.3, roughness: 0.2 });

  // Architectural room & desk
  const backWall = new Mesh(new PlaneGeometry(20, 10), wallMat);
  backWall.position.set(0, 3.6, -1.65);
  backWall.receiveShadow = true;
  scene.add(backWall);

  for (const x of [-3.1, -1.55, 0, 1.55, 3.1]) {
    const slat = new Mesh(new BoxGeometry(0.04, 7.6, 0.05), slatMat);
    slat.position.set(x, 3.6, -1.62);
    scene.add(slat);
  }

  const shelf = new Mesh(new BoxGeometry(2.3, 0.07, 0.34), darkMetal);
  shelf.position.set(-0.65, 2.55, -1.46);
  scene.add(shelf);

  const bookColors = [0x26212c, 0x312a36, 0x1e1b20];
  [0.42, 0.34, 0.48].forEach((h, idx) => {
    const book = new Mesh(
      new BoxGeometry(0.11, h, 0.24),
      new MeshStandardMaterial({ color: bookColors[idx], roughness: 0.85 }),
    );
    book.position.set(-1.55 + idx * 0.14, 2.59 + h / 2, -1.46);
    scene.add(book);
  });

  const deskTop = new Mesh(new BoxGeometry(6.1, 0.14, 2.6), deskMat);
  deskTop.position.set(0, -0.07, 0.05);
  deskTop.receiveShadow = true;
  deskTop.castShadow = true;
  scene.add(deskTop);

  const deskLip = new Mesh(new BoxGeometry(6.12, 0.04, 0.04), brassMat);
  deskLip.position.set(0, -0.01, 1.35);
  scene.add(deskLip);

  const deskMatPad = new Mesh(new BoxGeometry(2.75, 0.014, 1.25), feltMat);
  deskMatPad.position.set(0.05, 0.007, 0.45);
  deskMatPad.receiveShadow = true;
  scene.add(deskMatPad);

  for (const lx of [-2.8, 2.8]) {
    const leg = new Mesh(new BoxGeometry(0.12, 2.4, 0.12), darkMetal);
    leg.position.set(lx, -1.32, 0.9);
    scene.add(leg);
  }

  // Warm architect desk lamp
  const lampMetal = new MeshStandardMaterial({ color: 0x3b332d, roughness: 0.42, metalness: 0.52 });
  const lampGroup = new Group();
  const lampBase = new Mesh(new CylinderGeometry(0.32, 0.36, 0.08, 32), lampMetal);
  lampBase.position.set(-2.08, 0.04, -0.42);
  lampBase.castShadow = true;
  lampGroup.add(lampBase);

  const armCurve = new CatmullRomCurve3([
    new Vector3(-2.08, 0.08, -0.42),
    new Vector3(-2.28, 1.12, -0.46),
    new Vector3(-1.74, 1.98, -0.34),
  ]);
  const lampArm = new Mesh(new TubeGeometry(armCurve, 20, 0.036, 10, false), lampMetal);
  lampArm.castShadow = true;
  lampGroup.add(lampArm);

  const joint = new Mesh(new CylinderGeometry(0.064, 0.064, 0.13, 16), brassMat);
  joint.rotation.x = Math.PI / 2;
  joint.position.set(-2.27, 1.1, -0.46);
  lampGroup.add(joint);

  const shade = new Mesh(
    new ConeGeometry(0.35, 0.44, 28, 1, true),
    new MeshStandardMaterial({ color: 0x433830, roughness: 0.4, metalness: 0.48, side: DoubleSide }),
  );
  shade.position.set(-1.68, 1.88, -0.32);
  shade.rotation.z = -0.38;
  shade.castShadow = true;
  lampGroup.add(shade);

  const bulb = new Mesh(new SphereGeometry(0.115, 16, 16), new MeshBasicMaterial({ color: 0xfff0cc }));
  bulb.position.set(-1.72, 1.76, -0.33);
  lampGroup.add(bulb);

  const coneTex = createLampConeTexture();
  const coneMat = new MeshBasicMaterial({
    map: coneTex,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const cone = new Mesh(new ConeGeometry(1.42, 2.15, 28, 1, true), coneMat);
  cone.position.set(-1.38, 0.88, -0.05);
  cone.rotation.z = 0.34;
  cone.rotation.x = -0.26;
  lampGroup.add(cone);
  scene.add(lampGroup);

  // Interactive object map for hover highlights
  const interactiveGroups = new Map<StudioObjectId, { group: Group; baseY: number; highlightMat?: MeshStandardMaterial }>();

  // 1. MAIN SCREEN (work)
  const workGroup = new Group();
  const standFoot = new Mesh(new BoxGeometry(0.86, 0.04, 0.46), darkMetal);
  standFoot.position.set(-0.1, 0.02, -0.68);
  standFoot.castShadow = true;
  workGroup.add(standFoot);

  const standNeck = new Mesh(new BoxGeometry(0.18, 0.58, 0.1), darkMetal);
  standNeck.position.set(-0.1, 0.31, -0.78);
  standNeck.castShadow = true;
  workGroup.add(standNeck);

  const bezelMat = new MeshStandardMaterial({ color: 0x16151c, roughness: 0.42, metalness: 0.45 });
  const bezel = new Mesh(new BoxGeometry(2.5, 1.56, 0.09), bezelMat);
  bezel.position.set(-0.1, 1.08, -0.64);
  bezel.castShadow = true;
  workGroup.add(bezel);

  const screenTex = createScreenTexture();
  const screenMat = new MeshBasicMaterial({ map: screenTex });
  const display = new Mesh(new PlaneGeometry(2.36, 1.42), screenMat);
  display.position.set(-0.1, 1.08, -0.592);
  workGroup.add(display);

  const monitorLed = new Mesh(new SphereGeometry(0.022, 10, 10), accentLedMat);
  monitorLed.position.set(-0.1, 0.34, -0.59);
  workGroup.add(monitorLed);

  tagInteractive(workGroup, "work");
  scene.add(workGroup);
  interactiveGroups.set("work", { group: workGroup, baseY: 0, highlightMat: bezelMat });

  // 2. OPEN NOTEBOOK & PEN (about)
  const aboutGroup = new Group();
  aboutGroup.position.set(-1.58, 0, 0.52);
  aboutGroup.rotation.y = 0.22;

  const coverMat = new MeshStandardMaterial({ color: 0x261d18, roughness: 0.78 });
  const cover = new Mesh(new BoxGeometry(1.18, 0.04, 0.78), coverMat);
  cover.position.y = 0.02;
  cover.castShadow = true;
  cover.receiveShadow = true;
  aboutGroup.add(cover);

  const pageTex = createNotebookPageTexture();
  const pageMat = new MeshStandardMaterial({ map: pageTex, roughness: 0.9 });
  const leftPage = new Mesh(new BoxGeometry(0.54, 0.036, 0.7), pageMat);
  leftPage.position.set(-0.28, 0.056, 0);
  leftPage.rotation.z = 0.04;
  leftPage.receiveShadow = true;
  aboutGroup.add(leftPage);

  const rightPage = new Mesh(new BoxGeometry(0.54, 0.036, 0.7), pageMat);
  rightPage.position.set(0.28, 0.056, 0);
  rightPage.rotation.z = -0.04;
  rightPage.receiveShadow = true;
  aboutGroup.add(rightPage);

  const ribbon = new Mesh(new BoxGeometry(0.05, 0.01, 0.24), accentLedMat);
  ribbon.position.set(0, 0.046, 0.42);
  aboutGroup.add(ribbon);

  const pen = new Mesh(new CylinderGeometry(0.022, 0.022, 0.62, 12), brassMat);
  pen.rotation.x = Math.PI / 2;
  pen.rotation.z = 0.35;
  pen.position.set(0.32, 0.095, 0.05);
  pen.castShadow = true;
  aboutGroup.add(pen);

  tagInteractive(aboutGroup, "about");
  scene.add(aboutGroup);
  interactiveGroups.set("about", { group: aboutGroup, baseY: 0, highlightMat: coverMat });

  // 3. WIJAYAKUSUMA NIGHT FLOWER (nibie)
  const nibieGroup = new Group();
  nibieGroup.position.set(1.78, 0, -0.58);

  const potMat = new MeshStandardMaterial({ color: 0x201e26, roughness: 0.68, metalness: 0.14 });
  const pot = new Mesh(new CylinderGeometry(0.34, 0.25, 0.56, 28), potMat);
  pot.position.y = 0.28;
  pot.castShadow = true;
  nibieGroup.add(pot);

  const soil = new Mesh(new CylinderGeometry(0.31, 0.31, 0.04, 24), new MeshStandardMaterial({ color: 0x110f10, roughness: 1 }));
  soil.position.y = 0.55;
  nibieGroup.add(soil);

  const leafShape = createLeafShape();
  const leafGeo = new ExtrudeGeometry(leafShape, { depth: 0.025, bevelEnabled: false });
  const leafMat = new MeshStandardMaterial({ color: 0x25382c, roughness: 0.66 });
  [
    { rotY: -0.65, rotZ: 0.42, scale: 1.0 },
    { rotY: 0.72, rotZ: -0.38, scale: 0.96 },
    { rotY: 0.1, rotZ: 0.12, scale: 1.15 },
    { rotY: 2.3, rotZ: -0.22, scale: 0.9 },
  ].forEach(({ rotY, rotZ, scale }) => {
    const leaf = new Mesh(leafGeo, leafMat);
    leaf.position.set(0, 0.52, 0);
    leaf.rotation.set(0.18, rotY, rotZ);
    leaf.scale.setScalar(scale);
    leaf.castShadow = true;
    nibieGroup.add(leaf);
  });

  const bloom = new Group();
  bloom.position.set(0, 1.32, 0.12);
  bloom.rotation.x = 0.36;

  const outerPetalGeo = new ExtrudeGeometry(createPetalShape(0.085, 0.46), { depth: 0.012, bevelEnabled: false });
  const outerPetalMat = new MeshStandardMaterial({ color: 0xcbc2e4, emissive: 0x3b3354, emissiveIntensity: 0.45, roughness: 0.42 });
  for (let i = 0; i < 8; i++) {
    const p = new Mesh(outerPetalGeo, outerPetalMat);
    p.rotation.z = (i / 8) * Math.PI * 2;
    p.rotation.x = 0.25;
    bloom.add(p);
  }

  const innerPetalGeo = new ExtrudeGeometry(createPetalShape(0.11, 0.34), { depth: 0.016, bevelEnabled: false });
  const innerPetalMat = new MeshStandardMaterial({ color: 0xf4eee6, emissive: 0x4f4758, emissiveIntensity: 0.4, roughness: 0.35 });
  for (let i = 0; i < 6; i++) {
    const p = new Mesh(innerPetalGeo, innerPetalMat);
    p.rotation.z = (i / 6) * Math.PI * 2 + 0.25;
    p.rotation.x = 0.45;
    p.position.z = 0.03;
    bloom.add(p);
  }

  const center = new Mesh(new SphereGeometry(0.075, 16, 16), new MeshStandardMaterial({ color: 0xfbe0aa, emissive: 0xefb96b, emissiveIntensity: 0.75 }));
  center.position.z = 0.06;
  bloom.add(center);
  nibieGroup.add(bloom);

  tagInteractive(nibieGroup, "nibie");
  scene.add(nibieGroup);
  interactiveGroups.set("nibie", { group: nibieGroup, baseY: 0, highlightMat: potMat });

  // 4. COMPACT 4U SERVER RACK (lab)
  const labGroup = new Group();
  labGroup.position.set(1.86, 0, 0.62);
  labGroup.rotation.y = -0.18;

  const rackMat = new MeshStandardMaterial({ color: 0x1e1d27, roughness: 0.44, metalness: 0.56 });
  const rackBody = new Mesh(new BoxGeometry(0.8, 0.82, 0.62), rackMat);
  rackBody.position.y = 0.41;
  rackBody.castShadow = true;
  rackBody.receiveShadow = true;
  labGroup.add(rackBody);

  const rackFaceTex = createServerFaceTexture();
  const rackFace = new Mesh(
    new PlaneGeometry(0.72, 0.74),
    new MeshStandardMaterial({
      map: rackFaceTex,
      emissive: 0xffffff,
      emissiveMap: rackFaceTex,
      emissiveIntensity: 0.55,
      roughness: 0.48,
      metalness: 0.3,
    }),
  );
  rackFace.position.set(0, 0.41, 0.312);
  labGroup.add(rackFace);

  const ledMaterials: MeshStandardMaterial[] = [];
  const ledSpecs: Array<[number, number, boolean]> = [
    [0.2, 0.68, true],
    [0.26, 0.68, false],
    [0.2, 0.49, true],
    [0.2, 0.31, false],
    [0.26, 0.31, true],
  ];
  ledSpecs.forEach(([x, y, isLavender]) => {
    const m = (isLavender ? accentLedMat : amberLedMat).clone();
    ledMaterials.push(m);
    const led = new Mesh(new SphereGeometry(0.019, 10, 10), m);
    led.position.set(x, y, 0.32);
    labGroup.add(led);
  });

  const cableCurve = new CatmullRomCurve3([
    new Vector3(-0.4, 0.48, 0.08),
    new Vector3(-0.54, 0.28, 0.16),
    new Vector3(-0.5, 0.04, 0.26),
  ]);
  const cable = new Mesh(new TubeGeometry(cableCurve, 14, 0.016, 8, false), darkMetal);
  labGroup.add(cable);

  tagInteractive(labGroup, "lab");
  scene.add(labGroup);
  interactiveGroups.set("lab", { group: labGroup, baseY: 0, highlightMat: rackMat });

  // 5. PHONE & ENVELOPE (contact)
  const contactGroup = new Group();
  contactGroup.position.set(0.25, 0, 0.58);

  const phoneBodyMat = new MeshStandardMaterial({ color: 0x1a1922, roughness: 0.38, metalness: 0.65 });
  const phoneBody = new Mesh(new BoxGeometry(0.36, 0.04, 0.72), phoneBodyMat);
  phoneBody.position.set(-0.28, 0.025, 0.02);
  phoneBody.rotation.y = 0.2;
  phoneBody.castShadow = true;
  contactGroup.add(phoneBody);

  const phoneTex = createPhoneTexture();
  const phoneScreen = new Mesh(new PlaneGeometry(0.31, 0.64), new MeshBasicMaterial({ map: phoneTex }));
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.rotation.z = 0.2;
  phoneScreen.position.set(-0.28, 0.047, 0.02);
  contactGroup.add(phoneScreen);

  const envMat = new MeshStandardMaterial({ color: 0xddd2c3, roughness: 0.85 });
  const envelope = new Mesh(new BoxGeometry(0.84, 0.028, 0.52), envMat);
  envelope.position.set(0.32, 0.02, 0.06);
  envelope.rotation.y = -0.14;
  envelope.castShadow = true;
  envelope.receiveShadow = true;
  contactGroup.add(envelope);

  const seal = new Mesh(new CylinderGeometry(0.055, 0.055, 0.015, 20), accentLedMat);
  seal.position.set(0.32, 0.04, 0.06);
  contactGroup.add(seal);

  tagInteractive(contactGroup, "contact");
  scene.add(contactGroup);
  interactiveGroups.set("contact", { group: contactGroup, baseY: 0, highlightMat: phoneBodyMat });

  // State
  let scrollProgress = 0;
  let hoveredId: StudioObjectId | null = null;
  let paused = false;
  let disposed = false;
  let rafId = 0;
  let lastTime = performance.now();
  let pointerDownPos: { x: number; y: number } | null = null;
  let dragging = false;
  let orbitTargetX = 0;
  let orbitTargetY = 0;
  let orbitX = 0;
  let orbitY = 0;
  const pointerParallax = new Vector2(0, 0);
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const projVec = new Vector3();

  const applyProgress = (progress: number, instant = false) => {
    const clamped = Math.min(Math.max(progress, 0), CHAPTER_ORDER.length - 1);
    scrollProgress = clamped;
    const idx = Math.min(Math.floor(clamped), CHAPTER_ORDER.length - 2);
    const localT = clamped - idx;
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    const blended = lerpPreset(
      getPresetFor(CHAPTER_ORDER[idx], w, h),
      getPresetFor(CHAPTER_ORDER[idx + 1], w, h),
      localT,
    );
    goalPos.set(...blended.pos);
    goalTarget.set(...blended.target);
    goalFov = blended.fov;
    if (instant) {
      currentPos.copy(goalPos);
      currentTarget.copy(goalTarget);
      camera.fov = goalFov;
      camera.updateProjectionMatrix();
      camera.position.copy(currentPos);
      camera.lookAt(currentTarget);
    }
  };

  const applyPreset = (id: StudioObjectId | null, instant = false) => {
    const idx = CHAPTER_ORDER.indexOf(id ?? "idle");
    applyProgress(idx >= 0 ? idx : 0, instant);
  };

  const emitHotspots = () => {
    const anchors = container.clientHeight > container.clientWidth ? PORTRAIT_HOTSPOT_ANCHORS : HOTSPOT_ANCHORS;
    const coords = {} as Record<StudioObjectId, HotspotProjection>;
    for (const id of OBJECT_IDS) {
      projVec.copy(anchors[id]).project(camera);
      const visible = projVec.z >= -1 && projVec.z <= 1 && projVec.x >= -1.05 && projVec.x <= 1.05 && projVec.y >= -1.05 && projVec.y <= 1.05;
      coords[id] = {
        x: (projVec.x * 0.5 + 0.5) * 100,
        y: (-projVec.y * 0.5 + 0.5) * 100,
        visible,
      };
    }
    onProjectHotspots(coords);
  };

  const setHovered = (id: StudioObjectId | null) => {
    if (id === hoveredId) return;
    hoveredId = id;
    renderer.domElement.style.cursor = dragging ? "grabbing" : id ? "pointer" : "grab";
    interactiveGroups.forEach(({ highlightMat }, key) => {
      if (!highlightMat) return;
      if (key === id) {
        highlightMat.emissive.setHex(0x3a324d);
        highlightMat.emissiveIntensity = 0.7;
      } else {
        highlightMat.emissive.setHex(0x000000);
        highlightMat.emissiveIntensity = 0;
      }
    });
    onHoverChange(id);
  };

  const pickAt = (clientX: number, clientY: number): StudioObjectId | null => {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const roots = [...interactiveGroups.values()].map((entry) => entry.group);
    const hits = raycaster.intersectObjects(roots, true);
    const hit = hits.find((h) => h.object.userData?.studioId);
    return (hit?.object.userData?.studioId as StudioObjectId | undefined) ?? null;
  };

  const onPointerMove = (ev: PointerEvent) => {
    if (paused || disposed) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerParallax.x = ((ev.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
    pointerParallax.y = ((ev.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;

    if (pointerDownPos) {
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (ev.pointerType === "mouse" || Math.abs(dx) > Math.abs(dy)) {
        if (Math.hypot(dx, dy) > 6) {
          dragging = true;
          renderer.domElement.style.cursor = "grabbing";
          orbitTargetX = Math.min(Math.max(-dx * 0.0045, -0.55), 0.55);
          orbitTargetY = Math.min(Math.max(dy * 0.0024, -0.25), 0.25);
        }
      }
      return;
    }

    if (ev.pointerType === "mouse") {
      setHovered(pickAt(ev.clientX, ev.clientY));
    }
  };

  const onPointerDown = (ev: PointerEvent) => {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    pointerDownPos = { x: ev.clientX, y: ev.clientY };
    dragging = false;
  };

  const onPointerUp = (ev: PointerEvent) => {
    if (!pointerDownPos || paused || disposed) return;
    const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
    const wasDragging = dragging;
    pointerDownPos = null;
    dragging = false;
    orbitTargetX = 0;
    orbitTargetY = 0;
    renderer.domElement.style.cursor = hoveredId ? "pointer" : "grab";
    if (wasDragging || dist > 6) return;
    const id = pickAt(ev.clientX, ev.clientY);
    if (id) onSelect(id);
  };

  const onPointerCancel = () => {
    pointerDownPos = null;
    dragging = false;
    orbitTargetX = 0;
    orbitTargetY = 0;
    renderer.domElement.style.cursor = "grab";
  };

  const onResize = () => {
    if (disposed) return;
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    applyProgress(scrollProgress, true);
    renderer.render(scene, camera);
    emitHotspots();
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!paused && !disposed && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };

  const onWebGLContextLost = (ev: Event) => {
    ev.preventDefault();
    cancelAnimationFrame(rafId);
    rafId = 0;
    onContextLost();
  };

  const tick = (now: number) => {
    if (disposed || paused || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const k = 1 - Math.exp(-6.5 * dt);

    const isWide = container.clientWidth >= container.clientHeight;
    const px = isWide && scrollProgress < 0.35 ? pointerParallax.x * 0.14 : 0;
    const py = isWide && scrollProgress < 0.35 ? -pointerParallax.y * 0.06 : 0;

    orbitX += (orbitTargetX - orbitX) * (dragging ? Math.min(1, dt * 14) : 1 - Math.exp(-4 * dt));
    orbitY += (orbitTargetY - orbitY) * (dragging ? Math.min(1, dt * 14) : 1 - Math.exp(-4 * dt));

    currentPos.x += (goalPos.x + px + orbitX - currentPos.x) * k;
    currentPos.y += (goalPos.y + py + orbitY - currentPos.y) * k;
    currentPos.z += (goalPos.z - currentPos.z) * k;
    currentTarget.lerp(goalTarget, k);

    if (Math.abs(camera.fov - goalFov) > 0.01) {
      camera.fov += (goalFov - camera.fov) * k;
      camera.updateProjectionMatrix();
    }

    camera.position.copy(currentPos);
    camera.lookAt(currentTarget);

    // Calm ambient shimmer on server rack LEDs & gentle bloom sway
    const t = now * 0.001;
    bloom.rotation.z = Math.sin(t * 0.65) * 0.02;
    ledMaterials.forEach((m, idx) => {
      m.emissiveIntensity = 1.05 + 0.45 * Math.sin(t * 1.4 + idx * 1.3);
    });

    renderer.render(scene, camera);
    emitHotspots();
    rafId = requestAnimationFrame(tick);
  };

  renderer.domElement.style.cursor = "grab";
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointercancel", onPointerCancel);
  renderer.domElement.addEventListener("pointerleave", onPointerCancel);
  renderer.domElement.addEventListener("webglcontextlost", onWebGLContextLost, false);
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibilityChange);

  renderer.render(scene, camera);
  emitHotspots();
  rafId = requestAnimationFrame(tick);

  return {
    setScrollProgress(progress: number) {
      orbitTargetX = 0;
      orbitTargetY = 0;
      applyProgress(progress, paused);
      if (paused) {
        renderer.render(scene, camera);
        emitHotspots();
      }
    },
    focus(target: StudioObjectId | null) {
      applyPreset(target, paused);
      if (paused) {
        renderer.render(scene, camera);
        emitHotspots();
      }
    },
    setPaused(nextPaused: boolean) {
      paused = nextPaused;
      if (paused) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!disposed && !document.hidden && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      rafId = 0;
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerCancel);
      renderer.domElement.removeEventListener("pointerleave", onPointerCancel);
      renderer.domElement.removeEventListener("webglcontextlost", onWebGLContextLost);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);

      scene.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((mat) => {
            if ("map" in mat && mat.map) mat.map.dispose();
            if ("emissiveMap" in mat && mat.emissiveMap) mat.emissiveMap.dispose();
            mat.dispose();
          });
        }
      });
      coneTex.dispose();
      walnutTex.dispose();
      screenTex.dispose();
      pageTex.dispose();
      rackFaceTex.dispose();
      phoneTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
