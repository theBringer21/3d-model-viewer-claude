// Builds 3D-Model-Viewer.mcpb, the file people install. Run: npm install, then npm run build
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { zipSync } from "three/addons/libs/fflate.module.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const draco = path.join(path.dirname(fileURLToPath(import.meta.resolve("three/addons/libs/fflate.module.js"))), "draco", "gltf");
const read = (...parts) => readFileSync(path.join(root, ...parts));

const page = await build({
  absWorkingDir: root,
  entryPoints: ["viewer/main.js"],
  outdir: "page",
  bundle: true, splitting: true, minify: true, format: "esm", target: "chrome110",
  write: false,
  logOverride: { "direct-eval": "silent" }, // inside a bundled library
});

// Everything in the extension, by its path inside the file.
const files = {
  "manifest.json": read("manifest.json"),
  "package.json": Buffer.from(JSON.stringify({ name: "3d-model-viewer", private: true, type: "module" })),
  "icon.png": read("icon.png"),
  "LICENSE.txt": read("LICENSE"),
  "THIRD-PARTY-LICENSES.txt": read("THIRD-PARTY-LICENSES.txt"),
  "page/icon.png": read("icon.png"),
};
for (const name of readdirSync(path.join(root, "server"))) files[`server/${name}`] = read("server", name);
for (const name of ["index.html", "style.css", "app.webmanifest"]) files[`page/${name}`] = read("viewer", name);
for (const name of ["draco_wasm_wrapper.js", "draco_decoder.wasm"]) files[`page/draco/${name}`] = readFileSync(path.join(draco, name));
for (const { path: file, contents } of page.outputFiles) files[`page/${path.basename(file)}`] = contents;

const output = path.join(root, "3D-Model-Viewer.mcpb");
writeFileSync(output, zipSync(files));
console.log(`Built ${output} with ${Object.keys(files).length} files`);
