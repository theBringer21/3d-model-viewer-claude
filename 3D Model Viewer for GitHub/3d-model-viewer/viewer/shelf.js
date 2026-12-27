// The list of models: search, small pictures, and which one is chosen.
import { recall, remember } from "./remember.js";

const thumbKey = (model) => `thumb:${model.id}`;

export function createShelf({ list, search, note, hiddenToggle, onChoose }) {
  let models = null; // not known yet
  let hidden = new Set(recall("hidden", []));
  let showHidden = false;
  let chosenId = null;

  function row(model) {
    const thumb = Object.assign(document.createElement("span"), { className: "thumb" });
    const saved = recall(thumbKey(model));
    if (saved?.modified === model.modified) thumb.style.backgroundImage = `url(${saved.picture})`;
    const label = Object.assign(document.createElement("span"), { className: "label", textContent: model.name });
    const details = model.type.toUpperCase() + (model.folder ? `, ${model.folder}` : "");
    label.append(Object.assign(document.createElement("small"), { textContent: details }));
    const button = document.createElement("button");
    button.append(thumb, label);
    button.setAttribute("aria-current", model.id === chosenId);
    button.onclick = () => onChoose(model);
    const item = document.createElement("li");
    item.append(button);
    return item;
  }

  function visible() {
    const text = search.value.trim().toLowerCase();
    return (models ?? []).filter((m) => hidden.has(m.id) === showHidden && m.id.toLowerCase().includes(text));
  }

  function draw() {
    const shown = visible();
    const scroll = list.scrollTop, hadFocus = list.contains(document.activeElement);
    list.replaceChildren(...shown.map(row));
    list.scrollTop = scroll;
    if (hadFocus) list.querySelector("[aria-current=true]")?.focus({ preventScroll: true });
    const hiddenCount = (models ?? []).filter((m) => hidden.has(m.id)).length;
    hiddenToggle.hidden = hiddenCount === 0 && !showHidden;
    hiddenToggle.textContent = showHidden ? "Back to all models" : `Show hidden (${hiddenCount})`;
    note.hidden = shown.length > 0;
    note.textContent = models?.length ? (showHidden ? "Nothing is hidden." : "No model has that name. Try a shorter search.") : "This folder has no 3D models yet. Save one there and it will show up here.";
  }
  search.addEventListener("input", draw);
  hiddenToggle.onclick = () => { showHidden = !showHidden; draw(); };

  return {
    setModels(next) {
      if (JSON.stringify(next) === JSON.stringify(models)) return;
      models = next;
      draw();
    },
    choose(model) {
      chosenId = model.id;
      draw();
      list.querySelector("[aria-current=true]")?.scrollIntoView({ block: "nearest" });
    },
    setThumb(model, picture) { remember(thumbKey(model), { modified: model.modified, picture }); draw(); },
    isHidden: (model) => hidden.has(model.id),
    /** Hides a model from the list, or brings it back. The file itself is not touched. */
    toggleHidden(model) {
      if (!hidden.delete(model.id)) hidden.add(model.id);
      remember("hidden", [...hidden]);
      draw();
    },
    /** The first model that is not hidden. */
    first: () => models?.find((m) => !hidden.has(m.id)),
    /** The model a number of places after the chosen one. */
    neighbour(step) {
      const shown = visible();
      return shown[shown.findIndex((m) => m.id === chosenId) + step];
    },
  };
}
