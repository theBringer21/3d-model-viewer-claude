// The stage: shows one model on a turntable. Everything about three.js lives here.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createGlowRenderer } from "./glow.js";
import { loadModel } from "./formats.js";

const MODEL_SIZE = 2;        // every model is scaled so its longest side is this
const FRONT = new THREE.Vector3(0.28, 0.14, 1).normalize();

function dispose(root) {
  root.traverse((node) => {
    node.geometry?.dispose();
    for (const material of [node.material ?? []].flat()) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
}

function makeTurntable() {
  const radius = MODEL_SIZE * 0.62;
  const group = new THREE.Group();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(radius * 3, 64), new THREE.ShadowMaterial({ opacity: 0.32 }));
  shadow.receiveShadow = true;
  const ticks = [];
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2, inner = radius * (i % 6 ? 0.965 : 0.92);
    ticks.push(Math.cos(angle) * inner, Math.sin(angle) * inner, 0.002, Math.cos(angle) * radius, Math.sin(angle) * radius, 0.002);
  }
  const marks = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(ticks, 3)),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 }),
  );
  group.add(shadow, marks);
  group.rotation.x = -Math.PI / 2;
  return group;
}

// Keeps blacks deep (like the neutral setting) without turning gold and red lights pink.
const PLAIN_TONE = "vec3 CustomToneMapping( vec3 color ) { return color; }";
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(PLAIN_TONE, `
  vec3 CustomToneMapping( vec3 color ) {
    color *= toneMappingExposure;
    float darkest = min( color.r, min( color.g, color.b ) );
    float haze = darkest < 0.08 ? darkest - 6.25 * darkest * darkest : 0.04;
    return clamp( color - haze, 0.0, 1.0 );
  }`);

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight(0xfff4e2, 1.5);
  key.position.set(2.2, 4, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.6, bottom: -2.4, near: 0.5, far: 12 });
  const rim = new THREE.DirectionalLight(0xbfd0ff, 0.9);
  rim.position.set(-3, 2.5, -3);
  const turntable = new THREE.Group();
  const floor = makeTurntable();
  turntable.add(floor);
  scene.add(key, rim, turntable);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.zoomToCursor = true;
  controls.minDistance = 0.08;
  controls.maxDistance = 25;

  const picture = createGlowRenderer(renderer, scene, camera, floor);

  let current = null;         // { root, clips, mixer, size }
  let spinSpeed = 0;          // degrees per second
  let latestLoad = 0;
  let dirty = true;
  const redraw = () => { dirty = true; };
  controls.addEventListener("change", redraw);

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    picture.setSize(w, h, ratio);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    redraw();
  }).observe(canvas);

  const timer = new THREE.Timer();
  renderer.setAnimationLoop(() => {
    timer.update();
    const seconds = Math.min(timer.getDelta(), 0.1);
    controls.update();
    if (spinSpeed) { turntable.rotation.y += THREE.MathUtils.degToRad(spinSpeed) * seconds; redraw(); }
    if (current?.mixer) { current.mixer.update(seconds); redraw(); }
    if (!dirty) return;         // nothing moved: let the graphics card rest
    dirty = false;
    picture.render();
  });

  function resetView() {
    const size = current?.size ?? new THREE.Vector3(1, MODEL_SIZE, 1);
    const halfAngle = THREE.MathUtils.degToRad(camera.fov / 2);
    const height = size.y / 2, width = Math.hypot(size.x, size.z) / 2;
    const distance = Math.max(height / Math.tan(halfAngle), width / (Math.tan(halfAngle) * camera.aspect)) * 1.28 + size.z / 2;
    controls.target.set(0, height * 0.94, 0);
    camera.position.copy(controls.target).addScaledVector(FRONT, distance);
    turntable.rotation.y = 0;
    controls.update();
    redraw();
  }

  /** Tips the model by quarter turns, then centers it on the turntable at a standard size. */
  function place(root, quarterTurns) {
    const tipped = new THREE.Group();
    tipped.rotation.x = -quarterTurns * Math.PI / 2;
    tipped.add(root);
    tipped.updateMatrixWorld(true); // rigged models are only measured right once their bones are in place
    tipped.traverse((node) => node.skeleton?.update());
    const box = new THREE.Box3().setFromObject(tipped, true);
    if (box.isEmpty()) throw new Error("NOTHING_TO_SHOW");
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    const scale = MODEL_SIZE / Math.max(size.x, size.y, size.z, 1e-6);
    tipped.position.set(-center.x, -box.min.y, -center.z);
    const holder = new THREE.Group();
    holder.scale.setScalar(scale);
    holder.add(tipped);
    return { root: holder, size: size.multiplyScalar(scale) };
  }

  function castShadows(root) {
    root.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = [node.material].flat().some((m) => !m.transparent);
      node.receiveShadow = true;
      node.frustumCulled = !node.isSkinnedMesh; // animated parts can move outside their resting box
    });
  }

  return {
    /** Shows a model. Returns its animation names, or null if a newer request replaced this one. */
    async show(url, { keepView = false, quarterTurns = 0 } = {}) {
      const request = ++latestLoad;
      const { root, clips } = await loadModel(url);
      if (request !== latestLoad) { dispose(root); return null; }
      const placed = place(root, quarterTurns);
      if (current) { turntable.remove(current.root); dispose(current.root); }
      castShadows(root);
      current = { ...placed, clips, mixer: null };
      turntable.add(current.root);
      picture.setModel(current.root);
      redraw();
      if (!keepView) resetView();
      return clips.map((clip, i) => clip.name || `Animation ${i + 1}`);
    },
    /** Plays the animation at this index, or the still pose for -1. */
    play(index) {
      current.mixer?.stopAllAction();
      current.mixer = null;
      const clip = current.clips[index];
      if (clip) {
        current.mixer = new THREE.AnimationMixer(current.root);
        current.mixer.clipAction(clip).play();
      }
      redraw();
    },
    resetView,
    setSpin(speed) { spinSpeed = speed; },
    setGlow(on) { picture.setOn(on); redraw(); },
    setPaper(color) { scene.background = new THREE.Color(color); redraw(); },
    /** The current view as a picture, optionally cropped to a small square. */
    snapshot(squareSize) {
      picture.render();
      if (!squareSize) return canvas.toDataURL("image/png");
      const side = Math.min(canvas.width, canvas.height);
      const small = Object.assign(document.createElement("canvas"), { width: squareSize, height: squareSize });
      small.getContext("2d").drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, squareSize, squareSize);
      return small.toDataURL("image/jpeg", 0.8);
    },
  };
}
