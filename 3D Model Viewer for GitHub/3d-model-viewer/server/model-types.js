// The one list of file types, shared by the server (what to offer) and the page (how to load it).
export const MODEL_TYPES = [
  "glb", "gltf", "vrm", "fbx", "obj", "stl", "ply", "3mf", "dae", "3ds",
  "usdz", "usd", "usda", "usdc", "amf", "vox", "kmz", "wrl", "pcd",
];
// Files that models point to: colors, pictures and shape data kept next to them.
export const COMPANION_TYPES = ["bin", "mtl", "png", "jpg", "jpeg", "webp", "gif", "bmp", "tga", "dds"];

export const typeOf = (file) => file.slice(file.lastIndexOf(".") + 1).toLowerCase();
