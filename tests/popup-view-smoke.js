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
  focus() {}
  querySelectorAll() { return []; }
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
setImmediate(async () => {
  const list = byId("courses");
  assert.equal(list.children.length, 6);
  assert.equal(list.children[0].className, "absence-course");
  assert.match(list.textContent, /10 faltas/);
  assert.doesNotMatch(list.textContent, /Média anual|margem|No limite/);
  assert.equal(byId("focus-control").hidden, true);
  assert.equal(byId("course-list-heading").hidden, true);
  assert.match(list.children[0].children[0].className, /compact/);
  views[1].click();
  assert.equal(byId("refresh-attendance").hidden, true);
  assert.equal(byId("refresh-button").hidden, false);
  assert.equal(byId("course-list-heading").hidden, false);
  assert.equal(views[0].attributes["aria-pressed"], "false");
  assert.equal(views[1].attributes["aria-pressed"], "true");
  assert.match(list.textContent, /Média anual/);
  assert.match(list.textContent, /6,5 → 8,5/);
  assert.equal(byId("focus-control").hidden, false);
  views[0].click();
  assert.equal(byId("refresh-attendance").hidden, false);
  assert.equal(views[0].attributes["aria-pressed"], "true");
  assert.equal(list.children[0].className, "absence-course");
  assert.equal(byId("course-filters").hidden, true);
  assert.equal(byId("attendance-setup").hidden, true);
  assert.equal(byId("attendance-mode").value, "annual");

  // O mesmo resumo ganha duas escalas apenas no dashboard anual.
  const overview = new Element();
  const annual = [{ year: "2026", attendance: { faltas: 184, aulasTotal: 1280, aulasMinistradas: 840 } }];
  const renderSummary = (mode = "annual", dashboard = true) =>
    context.InfoSigaaAttendanceUi.summary(overview, annual, mode, {}, dashboard);
  renderSummary();
  for (const text of ["840 de 1.280", "65,63%", "184 de 320", "57,5%", "440 aulas restantes"]) {
    assert.ok(overview.textContent.includes(text), text);
  }
  assert.match(overview.textContent, /136 aulas de margem/);
  assert.doesNotMatch(overview.textContent, /0 anteriores|0 pendentes/);
  renderSummary("component");
  assert.doesNotMatch(overview.textContent, /consumido|restantes/);
  renderSummary("annual", false);
  assert.doesNotMatch(overview.textContent, /Aulas ministradas/);
  annual[0].attendance.aulasMinistradas = 1280;
  renderSummary();
  assert.match(overview.textContent, /Carga anual concluída/);
  delete annual[0].attendance.aulasMinistradas;
  renderSummary();
  assert.match(overview.textContent, /57,5%.*não é possível calcular o avanço/);
  annual[0].attendanceError = "Falha";
  renderSummary();
  assert.match(overview.textContent, /Cobertura parcial/);
  assert.match(overview.textContent, /1 anterior/);
  assert.doesNotMatch(overview.textContent, /consumido|restantes|aulas de margem/);

  data.courses = [{ courseId: "A", name: "Física", gradesPending: true, attendance: { faltas: 0 } }];
  views[1].click();
  assert.match(byId("overview").textContent, /Atualizar tudo/);
  assert.doesNotMatch(list.textContent, /Atualizar tudo/);
  views[0].click();

  const storage = context.InfoSigaaPrivacyStorage;
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const clickChoice = (id, dataset) => byId(id).listeners.click({ target: { closest: () => ({ dataset }) } });
  for (const choice of ["annual", "component", ""]) {
    elements.clear();
    let settings = { attendanceMode: "", byYearAndCourse: { A: { target: 8 } } };
    let writes = 0;
    storage.getPrivacyState = async () => ({ deviceMode: "" });
    storage.setDeviceMode = async () => {};
    storage.loadSimulationSettings = async () => settings;
    storage.saveSimulationSettings = async (_, next) => {
      writes++;
      settings = next;
      return true;
    };
    vm.runInContext(fs.readFileSync("popup.js", "utf8"), context);
    await tick();
    assert.equal(byId("privacy-setup").hidden, false);
    clickChoice("privacy-setup", { setupMode: "personal" });
    await tick();
    assert.equal(byId("privacy-setup").hidden, true);
    assert.equal(byId("attendance-setup").hidden, false);
    assert.equal(byId("dashboard").hidden, true);
    await clickChoice("attendance-setup", { setupAttendance: choice });
    assert.equal(byId("dashboard").hidden, false);
    assert.equal(settings.attendanceMode, choice);
    assert.equal(byId("bar-note").hidden, Boolean(choice));
    assert.equal(writes, choice ? 1 : 0);
    const mode = byId("attendance-mode");
    mode.value = choice === "annual" ? "component" : "annual";
    await mode.listeners.change();
    assert.equal(settings.attendanceMode, mode.value);
    assert.equal(settings.byYearAndCourse.A.target, 8);
  }
  console.log("popup-view-smoke-ok");
});
