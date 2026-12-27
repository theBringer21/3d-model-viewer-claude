// The model library: every 3D model under one folder.
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { MODEL_TYPES, COMPANION_TYPES, typeOf } from "./model-types.js";

const SKIPPED_FOLDERS = new Set(["node_modules", ".git"]);
// Names starting with "_" are work-in-progress files, not finished models.
const isModel = (name) => MODEL_TYPES.includes(typeOf(name)) && !name.startsWith("_");
const isCompanion = (name) => COMPANION_TYPES.includes(typeOf(name));

async function findModelPaths(folder) {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : findModelPaths(full);
      return entry.isFile() && isModel(entry.name) ? [full] : [];
    }),
  );
  return nested.flat();
}

export function createLibrary(root) {
  async function describe(file) {
    const info = await stat(file).catch(() => null); // removed since it was listed
    if (!info) return [];
    const id = path.relative(root, file).split(path.sep).join("/");
    return [{
      id,
      name: path.parse(file).name,
      type: typeOf(file),
      folder: path.posix.dirname(id) === "." ? "" : path.posix.dirname(id),
      size: info.size,
      modified: Math.round(info.mtimeMs),
    }];
  }

  async function list() {
    const files = await findModelPaths(root);
    const models = (await Promise.all(files.map(describe))).flat();
    return models.sort((a, b) => b.modified - a.modified);
  }

  /** File for a model id, or for a picture or color file a model uses. Null for anything else. */
  function fileFor(id) {
    const file = path.resolve(root, id);
    const inside = file.startsWith(path.resolve(root) + path.sep);
    const name = path.basename(file);
    return inside && (isModel(name) || isCompanion(name)) ? file : null;
  }

  /** Best matches for a name someone typed: exact name first, then partial. */
  async function search(text) {
    const trimmed = text.trim().toLowerCase();
    const wanted = MODEL_TYPES.includes(typeOf(trimmed)) ? path.parse(trimmed).name : trimmed;
    const models = await list();
    const exact = models.filter((m) => m.name.toLowerCase() === wanted);
    return exact.length ? exact : models.filter((m) => m.name.toLowerCase().includes(wanted));
  }

  return { root, list, fileFor, search };
}
