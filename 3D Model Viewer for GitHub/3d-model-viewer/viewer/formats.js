// Turns any supported file into the same thing: { root, clips }, standing upright.
import * as THREE from "three";
import { typeOf } from "../server/model-types.js";

const manager = new THREE.LoadingManager();
// Some files remember where a picture was on the maker's own drive. Look next to the model instead.
manager.setURLModifier((url) => url.replace(/\/[a-z]:[\\/].*[\\/]/i, "/"));

// Settles once every picture a model asked for has arrived (or turned out to be missing).
let picturesReady = Promise.resolve();
manager.onStart = () => { picturesReady = new Promise((resolve) => { manager.onLoad = resolve; }); };

const POINT_SIZE = 0.012; // for scans made of dots; the stage shows every model 2 units tall
const SHARED_SETTINGS = [
  "name", "color", "map", "normalMap", "normalScale", "bumpMap", "bumpScale", "aoMap", "alphaMap", "alphaTest",
  "emissive", "emissiveMap", "emissiveIntensity", "opacity", "transparent", "depthWrite", "side", "vertexColors", "flatShading",
];

// A picture that never arrived would paint its part solid black, so leave it off.
function dropMissingPictures(material) {
  for (const [key, value] of Object.entries(material)) {
    if (value?.isTexture && !value.isDataTexture && !value.image) material[key] = null;
  }
}

// Older file types use older materials, which the stage lighting leaves nearly black.
function modernMaterial(old) {
  if (!old.isMeshPhongMaterial && !old.isMeshLambertMaterial) return old;
  const settings = Object.fromEntries(SHARED_SETTINGS.filter((key) => old[key] != null).map((key) => [key, old[key]]));
  return new THREE.MeshStandardMaterial({ ...settings, roughness: Math.sqrt(2 / ((old.shininess ?? 10) + 2)) });
}

function suitStage(root) {
  const converted = new Map(); // parts that share a material keep sharing it
  const convert = (old) => {
    if (!converted.has(old)) {
      dropMissingPictures(old);
      converted.set(old, modernMaterial(old));
    }
    return converted.get(old);
  };
  root.traverse((node) => {
    if (node.isLight) node.intensity = 0; // the stage has its own lights
    if (node.isPoints) node.material.size = POINT_SIZE;
    if (node.isMesh) node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material);
  });
}

const plainMaterial = (options) => new THREE.MeshStandardMaterial({ color: 0xd3cede, roughness: 0.6, ...options });

function fromGeometry(geometry) {
  const colored = geometry.hasAttribute("color");
  const color = colored ? 0xffffff : 0xd3cede;
  if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, plainMaterial({ color, vertexColors: colored, side: THREE.DoubleSide }));
}

function standUp(root) { // for file types whose "up" is Z
  const upright = new THREE.Group();
  root.rotation.x -= Math.PI / 2;
  return upright.add(root);
}

// OBJ files do not say which way is up. Flat on its back and long from front to back means lying down.
function standUpIfLying(root) {
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  return size.y < size.x && size.z > size.x && size.z > size.y * 3 ? standUp(root) : root;
}

async function usePictureLoaders() {
  const [{ TGALoader }, { DDSLoader }] = await Promise.all([
    import("three/addons/loaders/TGALoader.js"), import("three/addons/loaders/DDSLoader.js"),
  ]);
  manager.addHandler(/\.tga$/i, new TGALoader(manager));
  manager.addHandler(/\.dds$/i, new DDSLoader(manager));
}

let gltfLoader; // kept, because it holds decoders that are slow to start
async function gltf(url) {
  if (!gltfLoader) {
    const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all([
      import("three/addons/loaders/GLTFLoader.js"), import("three/addons/loaders/DRACOLoader.js"),
      import("three/addons/libs/meshopt_decoder.module.js"),
    ]);
    gltfLoader = new GLTFLoader(manager)
      .setDRACOLoader(new DRACOLoader().setDecoderPath("/draco/"))
      .setMeshoptDecoder(MeshoptDecoder);
  }
  const { scene, animations } = await gltfLoader.loadAsync(url);
  return { root: scene, clips: animations };
}

async function fbx(url) {
  await usePictureLoaders();
  const { FBXLoader } = await import("three/addons/loaders/FBXLoader.js");
  const root = await new FBXLoader(manager).loadAsync(url);
  return { root, clips: root.animations };
}

async function obj(url) {
  await usePictureLoaders();
  const [{ OBJLoader }, { MTLLoader }] = await Promise.all([
    import("three/addons/loaders/OBJLoader.js"), import("three/addons/loaders/MTLLoader.js"),
  ]);
  const text = await new THREE.FileLoader(manager).loadAsync(url);
  const loader = new OBJLoader(manager);
  const colorFile = text.match(/^mtllib\s+(.+?)\s*$/m)?.[1];
  const folder = THREE.LoaderUtils.extractUrlBase(url);
  const colors = colorFile && (await new MTLLoader(manager).setPath(folder).loadAsync(colorFile).catch(() => null));
  if (colors) loader.setMaterials(colors);
  const root = loader.parse(text);
  if (!colors) root.traverse((node) => { if (node.isMesh) node.material = plainMaterial({ vertexColors: node.geometry.hasAttribute("color"), side: THREE.DoubleSide }); });
  return { root: standUpIfLying(root) };
}

async function stl(url) {
  const { STLLoader } = await import("three/addons/loaders/STLLoader.js");
  return { root: standUp(fromGeometry(await new STLLoader(manager).loadAsync(url))) };
}

async function ply(url) {
  const { PLYLoader } = await import("three/addons/loaders/PLYLoader.js");
  const geometry = await new PLYLoader(manager).loadAsync(url);
  if (geometry.index) return { root: fromGeometry(geometry) };
  return { root: new THREE.Points(geometry, new THREE.PointsMaterial({ vertexColors: geometry.hasAttribute("color") })) };
}

async function threeMf(url) {
  const { ThreeMFLoader } = await import("three/addons/loaders/3MFLoader.js");
  return { root: standUp(await new ThreeMFLoader(manager).loadAsync(url)) };
}

async function amf(url) {
  const { AMFLoader } = await import("three/addons/loaders/AMFLoader.js");
  return { root: standUp(await new AMFLoader(manager).loadAsync(url)) };
}

async function tds(url) {
  await usePictureLoaders();
  const { TDSLoader } = await import("three/addons/loaders/TDSLoader.js");
  return { root: standUp(await new TDSLoader(manager).loadAsync(url)) };
}

async function dae(url) {
  await usePictureLoaders();
  const { ColladaLoader } = await import("three/addons/loaders/ColladaLoader.js");
  const { scene, animations } = await new ColladaLoader(manager).loadAsync(url);
  return { root: scene, clips: animations };
}

async function kmz(url) {
  const { KMZLoader } = await import("three/addons/loaders/KMZLoader.js");
  return { root: (await new KMZLoader(manager).loadAsync(url)).scene };
}

async function usd(url) {
  const { USDLoader } = await import("three/addons/loaders/USDLoader.js");
  const root = await new USDLoader(manager).loadAsync(url);
  return { root, clips: root.animations };
}

async function vox(url) {
  const { VOXLoader } = await import("three/addons/loaders/VOXLoader.js");
  return { root: (await new VOXLoader(manager).loadAsync(url)).scene };
}

async function wrl(url) {
  const { VRMLLoader } = await import("three/addons/loaders/VRMLLoader.js");
  const root = await new VRMLLoader(manager).loadAsync(url);
  const skies = [];
  root.traverse((node) => { if (node.renderOrder === -Infinity) skies.push(node); });
  for (const sky of skies) sky.removeFromParent();
  return { root };
}

async function pcd(url) {
  const { PCDLoader } = await import("three/addons/loaders/PCDLoader.js");
  return { root: await new PCDLoader(manager).loadAsync(url) };
}

const LOADERS = {
  glb: gltf, gltf, vrm: gltf, fbx, obj, stl, ply, "3mf": threeMf, dae, "3ds": tds,
  usdz: usd, usd, usda: usd, usdc: usd, amf, vox, kmz, wrl, pcd,
};

export async function loadModel(url) {
  const { root, clips = [] } = await LOADERS[typeOf(url.split("?")[0])](url);
  await picturesReady;
  suitStage(root);
  return { root, clips };
}
