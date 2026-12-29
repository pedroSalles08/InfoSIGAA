const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const build = require("../scripts/build-debug.js");
const model = require("../src/academic-model.js");
const snapshot = require("../src/snapshot.js");
const { exemplos, disciplina } = require("../dev/simulador/cenario.js");

const items = exemplos();
const previous = { courses: items.map(disciplina) };
assert.equal(model.getAttendanceMetrics(previous.courses[1]).margemFaltas, 0);
assert.equal(model.getAnnualAverage(previous.courses[2]).numericValue, null);
Object.assign(items[0], { p1: 0, t1: 10, p2: 10, t2: 10, faltas: 21, boletim: 7 });
const current = snapshot.annotateChanges({ courses: items.map(disciplina) }, previous);
const correction = snapshot.annotateChanges({ courses: items.map(disciplina) }, current);
assert.equal(correction.annualDelta, 0);
const corrected = structuredClone(items);
corrected[0].faltas -= 2;
assert.equal(snapshot.annotateChanges({ courses: corrected.map(disciplina) }, current).annualDelta, -2);
const course = current.courses[0];
assert.equal(model.getAnnualAverage(course).numericValue, 8);
assert.equal(model.getAttendanceMetrics(course).margemFaltas, -1);
assert.equal(course.frequencyChange.previousValue, "6");
assert.ok(course.changes.some((c) => c.label === "Prova" && c.currentValue === "0"));
Object.assign(items[0], { faltas: null, anual: 0, r1: 4 });
const manual = disciplina(items[0], 0);
assert.equal(model.getAnnualAverage(manual).numericValue, 0);
assert.equal(model.getAttendanceMetrics(manual).faltas, null);
assert.throws(() => disciplina({ ...items[0], faltas: 65 }, 0), /faltas/);

const dir = build();
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json")));
assert.deepEqual(manifest.permissions, ["storage"]);
assert.ok(!manifest.host_permissions && !manifest.content_scripts);
assert.equal(manifest.background.service_worker, "debug-worker.js");
for (const page of [manifest.action.default_popup, manifest.options_page, "dashboard.html"]) {
  const html = fs.readFileSync(path.join(dir, page), "utf8");
  for (const [, file] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    assert.ok(fs.existsSync(path.join(dir, file)), file);
  }
}
const packaging = fs.readFileSync(path.resolve(__dirname, "../scripts/package-extension.ps1"), "utf8");
assert.doesNotMatch(packaging, /debug|simulador|painel\.|cenario\.|build\/|dev\//i);
console.log("debug-smoke-ok");
