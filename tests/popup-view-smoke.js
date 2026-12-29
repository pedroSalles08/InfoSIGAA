const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { buildCourses } = require("./popup-preview-server.js");

// DOM mínimo para exercitar o fluxo real do popup sem depender de Chrome no CI.
class Element {
  constructor() {
    this.listeners = {};
    this.dataset = {};
    this.attributes = {};
    this.children = [];
    this.style = {};
    this.classList = { contains: (name) => this.className?.split(" ").includes(name) };
  }
  set textContent(value) { this.children = []; this.text = value; }
  get textContent() { return [this.text, ...this.children.map((el) => el.textContent)].join(""); }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...items) { this.children.push(...items); }
  appendChild(item) { this.append(item); return item; }
  replaceChildren(...items) { this.children = items; }
  get childElementCount() { return this.children.length; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  click() { this.listeners.click(); }
}
const elements = new Map();
const views = ["attendance", "grades"].map((view) => Object.assign(new Element(), { dataset: { view } }));
function byId(id) {
  if (!elements.has(id)) elements.set(id, new Element());
  return elements.get(id);
}
const data = { ok: true, courses: buildCourses(), updatedAt: new Date().toISOString() };
const document = {
  getElementById: byId,
  querySelectorAll: (selector) => selector === "[data-view]" ? views : [],
  createElement: () => new Element(),
  createElementNS: () => new Element(),
  createDocumentFragment: () => new Element(),
  createTextNode: (text) => Object.assign(new Element(), { text })
};
const context = vm.createContext({
  document, console,
  chrome: {
    runtime: { sendMessage: async () => ({ running: false }) },
    tabs: { query: async () => [{ incognito: false }] }
  },
  InfoSigaaPrivacyStorage: {
    getPrivacyState: async () => ({ deviceMode: "personal" }),
    getEffectiveMode: () => "personal",
    loadData: async () => data,
    loadSimulationSettings: async () => ({ attendanceMode: "annual" }),
    getUiPreferences: async () => ({})
  }
});
for (const file of ["src/academic-model.js", "src/ui-format.js", "src/ui-model.js", "src/attendance-ui.js", "popup.js"]) {
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
}
setImmediate(() => {
  const list = byId("courses");
  assert.equal(list.children.length, 6);
  assert.equal(list.children[0].className, "absence-course");
  assert.match(list.textContent, /10 faltas/);
  assert.doesNotMatch(list.textContent, /Média anual|margem|No limite/);
  assert.equal(byId("focus-control").hidden, true);
  views[1].click();
  assert.equal(views[0].attributes["aria-pressed"], "false");
  assert.equal(views[1].attributes["aria-pressed"], "true");
  assert.match(list.textContent, /Média anual/);
  assert.match(list.textContent, /6,5 → 8,5/);
  assert.equal(byId("focus-control").hidden, false);
  views[0].click();
  assert.equal(views[0].attributes["aria-pressed"], "true");
  assert.equal(list.children[0].className, "absence-course");
  assert.equal(byId("course-filters").hidden, true);
  console.log("popup-view-smoke-ok");
});
