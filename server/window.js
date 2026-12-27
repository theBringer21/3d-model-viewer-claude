// Opens the viewer in its own window (Edge app window on Windows, else the default browser).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

function windowsCommand(url) {
  const edge = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles]
    .filter(Boolean)
    .map((base) => path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"))
    .find(existsSync);
  return edge ? [edge, `--app=${url}`] : ["rundll32", "url.dll,FileProtocolHandler", url];
}

export function openWindow(url) {
  const [command, ...args] =
    process.platform === "win32" ? windowsCommand(url)
    : process.platform === "darwin" ? ["open", url]
    : ["xdg-open", url];
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    child.once("error", reject);
    child.once("spawn", () => { child.unref(); resolve(); });
  });
}
