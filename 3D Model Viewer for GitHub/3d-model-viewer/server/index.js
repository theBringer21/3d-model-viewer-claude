import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLibrary } from "./library.js";
import { createWebServer, isViewerRunning, viewerUrl } from "./web.js";
import { openWindow } from "./window.js";
import { serveTools } from "./mcp.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const library = createLibrary(process.argv[2]);
createWebServer(library, path.join(here, "..", "page"));

async function openViewer({ model }) {
  if (!(await isViewerRunning())) throw new Error("The viewer could not start: another program is using its address. Restarting the computer usually clears it.");
  if (!model) {
    await openWindow(viewerUrl());
    return "Viewer opened.";
  }
  const [best, ...others] = await library.search(model);
  if (!best) return `No model called "${model}" in ${library.root}.`;
  await openWindow(viewerUrl(best.id));
  const alsoFound = others.slice(0, 5).map((m) => m.name).join(", ");
  return `Opened ${best.name}.` + (alsoFound ? ` Also matches: ${alsoFound}.` : "");
}

serveTools({
  name: "3d-model-viewer",
  version: "1.2.0",
  tools: [{
    name: "open_viewer",
    description: "Open the user's 3D model viewer window (spin, zoom, all 3D models in their folder). Use instead of building a viewer page.",
    inputSchema: { type: "object", properties: { model: { type: "string", description: "Model name to show" } } },
    annotations: { title: "Open 3D viewer", readOnlyHint: true, openWorldHint: false },
    run: openViewer,
  }],
});
