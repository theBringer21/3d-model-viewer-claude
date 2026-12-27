import { createStage } from "./stage.js";
import { createShelf } from "./shelf.js";
import { recall, remember } from "./remember.js";

const REFRESH_MS = 8000;
const PAPERS = { Slate: "#727c93", Fog: "#d5d8df", Plum: "#4c3a5e", Moss: "#5d6f5c", Black: "#000000" };
const PROBLEMS = { NOTHING_TO_SHOW: "This file opened, but it has no visible shape in it. It may hold only an animation." };
const $ = (id) => document.getElementById(id);

const stage = createStage($("stage"));
const shelf = createShelf({ list: $("models"), search: $("search"), note: $("shelf-note"), hiddenToggle: $("hidden-toggle"), onChoose: open });
let chosen = null;     // the model picked in the list
let onStage = false;   // whether it finished loading

// ---- showing models
const turnsKey = (model) => `turns:${model.id}`;

async function open(model, { keepView = false } = {}) {
  chosen = model;
  onStage = false;
  shelf.choose(model);
  $("title").textContent = model.name;
  labelHide();
  $("status").textContent = "Loading";
  history.replaceState(null, "", "#" + encodeURIComponent(model.id));
  const path = model.id.split("/").map(encodeURIComponent).join("/");
  try {
    const clips = await stage.show(`/models/${path}?v=${model.modified}`, { keepView, quarterTurns: recall(turnsKey(model), 0) });
    if (!clips) return; // another model was picked while this one loaded
    onStage = true;
    $("status").textContent = "";
    offerAnimations(clips);
    if (!keepView) shelf.setThumb(model, stage.snapshot(112));
  } catch (error) {
    if (model !== chosen) return;
    console.error(error);
    $("status").textContent = PROBLEMS[error.message] ?? "This file did not open. If it is still being saved, it will appear when that finishes. If not, the file is damaged.";
  }
}

const labelHide = () => { $("hide").textContent = shelf.isHidden(chosen) ? "Put back in list" : "Hide from list"; };

function offerAnimations(names) {
  $("motion").hidden = names.length === 0;
  $("clips").replaceChildren(new Option("Still", -1), ...names.map((name, i) => new Option(name, i)));
}

async function refresh() {
  const models = await fetch("/api/models").then((r) => r.json()).catch(() => null);
  $("offline").hidden = models !== null;
  if (!models) return;
  shelf.setModels(models);
  if (!chosen) return openFromAddress(models);
  const changed = models.find((m) => m.id === chosen.id && m.modified !== chosen.modified);
  if (changed) await open(changed, { keepView: onStage });
}

function openFromAddress(models) {
  const wanted = decodeURIComponent(location.hash.slice(1));
  const model = models.find((m) => m.id === wanted) ?? shelf.first();
  if (model) return open(model);
}

// ---- controls
function toggle(button, key, apply) {
  const set = (on) => { button.setAttribute("aria-pressed", on); remember(key, on); apply(on); };
  button.onclick = () => set(button.getAttribute("aria-pressed") !== "true");
  return set;
}
const applySpin = () => stage.setSpin($("spin").getAttribute("aria-pressed") === "true" ? Number($("speed").value) : 0);
$("speed").value = recall("speed", 20);
$("speed").oninput = () => { remember("speed", $("speed").value); applySpin(); };
toggle($("spin"), "spin", applySpin)(recall("spin", !matchMedia("(prefers-reduced-motion: reduce)").matches));
toggle($("glow"), "glow", stage.setGlow)(recall("glow", true));

function choosePaper(name) {
  stage.setPaper(PAPERS[name]);
  remember("paper", name);
  for (const button of $("papers").children) button.setAttribute("aria-pressed", button.title === name);
}
for (const [name, color] of Object.entries(PAPERS)) {
  const button = Object.assign(document.createElement("button"), { title: name, onclick: () => choosePaper(name) });
  button.setAttribute("aria-label", name);
  button.style.setProperty("--paper", color);
  $("papers").append(button);
}
choosePaper(recall("paper", "Slate"));

$("clips").onchange = () => stage.play(Number($("clips").value));
$("upright").onclick = () => {
  if (!onStage) return;
  remember(turnsKey(chosen), (recall(turnsKey(chosen), 0) + 1) % 4);
  open(chosen);
};
$("hide").onclick = () => {
  if (!chosen) return;
  const next = shelf.neighbour(1) ?? shelf.neighbour(-1);
  shelf.toggleHidden(chosen);
  if (next) open(next);
  else labelHide();
};
$("reset").onclick = stage.resetView;
$("save").onclick = () => onStage && Object.assign(document.createElement("a"), { href: stage.snapshot(), download: `${chosen.name}.png` }).click();
$("toggle-shelf").onclick = () => {
  const hidden = document.body.classList.toggle("wide");
  $("toggle-shelf").textContent = hidden ? "Show list" : "Hide list";
  $("toggle-shelf").setAttribute("aria-expanded", !hidden);
};

const KEYS = {
  ArrowDown: () => { const next = shelf.neighbour(1); if (next) open(next); },
  ArrowUp: () => { const previous = shelf.neighbour(-1); if (previous) open(previous); },
};
addEventListener("keydown", (event) => {
  if (!KEYS[event.key] || event.target.matches("select, input[type=range]")) return;
  event.preventDefault();
  KEYS[event.key]();
});

addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  $("install").hidden = false;
  $("install").onclick = () => { event.prompt(); $("install").hidden = true; };
});

// ---- start
await refresh();
setInterval(() => document.hidden || refresh(), REFRESH_MS);
