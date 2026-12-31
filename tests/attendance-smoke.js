const assert = require("node:assert/strict");
const fs = require("node:fs");
const model = require("../src/academic-model.js");
const ui = require("../src/ui-model.js");
const parser = require("../src/sigaa-parser.js");
const frequency = fs.readFileSync("fixtures/frequencia.html", "utf8");
const room = fs.readFileSync("fixtures/turma-virtual-fisica.html", "utf8");

for (const label of ["Frequência", "Frequ&#234;ncia", "Frequ&ecirc;ncia", "FREQUENCIA"]) {
  const action = parser.extractFrequencyAction(room.replace("Frequ&#234;ncia", label));
  assert.equal(action.formId, "formMenu");
  assert.equal(action.params["formMenu:frequencia"], "formMenu:frequencia");
}
assert.equal(parser.extractFrequencyAction(room.replaceAll("formMenu", "outro")), null);
assert.equal(parser.extractFrequencyAction(room.replace("Frequ&#234;ncia", "Lançar frequência")), null);
assert.equal(parser.extractEnrollment("<td>Matr&#237;cula:</td><td>00000000</td>"), "00000000");
assert.equal(parser.extractEnrollment("<strong>Matrícula:</strong><em></em><br/>"), "");
assert.deepEqual(parser.parseFrequencyPage(frequency), {
  faltas: 6,
  details: [{ date: "08/04/2026", faltas: 2 }, { date: "22/04/2026", faltas: 4 }]
});
for (const invalid of ["", "--", "-1", "0,5", "10%", "08/03/2026"]) {
  assert.equal(parser.parseFrequencyPage(frequency.replace("</strong> 6", "</strong> " + invalid)).faltas, null);
}
assert.equal(parser.parseFrequencyPage("<p>Total de faltas: 0</p>").faltas, 0);
assert.equal(parser.parseFrequencyPage(frequency + "<script>Total de faltas: 3</script>").faltas, 6);
assert.equal(parser.parseFrequencyPage(frequency + "<span hidden>Total de faltas: 3</span>").faltas, 6);
assert.equal(parser.parseFrequencyPage(frequency + "<p>Total de faltas: 3</p>").faltas, null);
assert.equal(parser.parseFrequencyPage(fs.readFileSync("fixtures/ver-notas-fisica.html", "utf8")).faltas, null);

const footer = frequency.replace("<p><strong>Total de faltas:</strong> 6</p>", "")
  .replace("</table>", "<tr><th>Total</th><td>10</td><td>6</td></tr></table>");
assert.equal(parser.parseFrequencyPage(footer).faltas, 6);
assert.deepEqual(parser.parseFrequencyPage(frequency.replace("6</p>", "0</p>")).details, []);
assert.equal(parser.parseFrequencyPage("<p>Total de faltas permitidas: 30</p>").faltas, null);

assert.equal(parser.extractAttendance("<p>Materiais disponíveis: 4 / 20</p>"), null);
const courses = [
  { courseId: "A", attendance: { faltas: 0, aulasTotal: 41 }, summary: { faltas: "8" } },
  { courseId: "B", attendance: { aulasTotal: 39 }, summary: { faltas: "10" } },
  { courseId: "C", attendance: { faltas: 12, aulasTotal: 120 }, summary: { faltas: "4" } }
];
assert.equal(model.getAttendanceMetrics(courses[0]).faltas, 0);
assert.equal(model.getAttendanceMetrics(courses[0]).faltasRegistradas, 8);
assert.equal(model.getAttendanceMetrics(courses[1]).faltas, null);
assert.equal(model.getGlobalAttendance(courses).faltas, 12);
assert.equal(model.getGlobalAttendance(courses).margemFaltas, null);
courses[1].attendance.faltas = 10;
assert.equal(model.getAttendanceMetrics(courses[2]).percentualFaltas, 10);
const total = model.getGlobalAttendance(courses);
assert.deepEqual(ui.getOverview(courses).attendance, total);
assert.equal(total.aulasTotal, 200);
assert.equal(total.faltas, 22);
assert.equal(total.limiteFaltas, 50);
assert.equal(total.margemFaltas, 28);
assert.equal(total.percentualFaltas, 11);
assert.equal(total.frequencyCount, 3);
assert.equal(model.getGlobalAttendance([]).faltas, null);
for (const missing of [{}, { summary: { faltas: "2" } }, { attendance: { aulasTotal: 30, faltas: "--" } }]) {
  const partial = model.getGlobalAttendance([...courses, missing]);
  assert.equal(partial.complete, false);
  assert.equal(partial.percentualFaltas, null);
  assert.equal(partial.margemFaltas, null);
}
const ids = (options) => ui.filterCourses([...courses, { courseId: "D" }], options).map((item) => item.courseId);
assert.deepEqual(ids({ order: "margin" }), ["B", "A", "C", "D"]);
assert.deepEqual(ids({ order: "absences" }), ["C", "B", "A", "D"]);
assert.deepEqual(ids({ filter: "limit" }), ["B"]);
assert.deepEqual(ids({ filter: "incomplete" }), ["D"]);
assert.deepEqual(ids({ filter: "with-absences" }), ["B", "C"]);
const annual = Array.from({ length: 14 }, (_, i) => ({
  courseId: String(i), year: "2026",
  attendance: { faltas: i ? 13 : 15, aulasTotal: i ? 91 : 97 },
  summary: { faltas: i ? 10 : 12 }
}));
const result = model.getGlobalAttendance([{ ...annual[0], year: "2025" }, ...annual, annual[0]]);
assert.equal(result.courseCount, 14);
assert.equal(result.faltas, 184);
assert.equal(result.aulasTotal, 1280);
assert.equal(result.limiteFaltas, 320);
assert.equal(result.margemFaltas, 136);
assert.equal(result.consumo, 57.5);
assert.equal(result.gradesDifference, 42);
assert.equal(result.aulasRestantes, null);
const scheduled = annual.map(course => ({
  ...course, attendance: { ...course.attendance, aulasMinistradas: 60 }
}));
const confirmed = model.getGlobalAttendance(scheduled);
assert.equal(confirmed.aulasRestantes, 440);
assert.equal(confirmed.progress, 100 * 840 / 1280);
for (const course of scheduled) course.attendance.aulasMinistradas = course.attendance.aulasTotal;
assert.equal(model.getGlobalAttendance(scheduled).aulasRestantes, 0);
scheduled[0].attendance.aulasMinistradas++;
assert.equal(model.getGlobalAttendance(scheduled).aulasRestantes, null);
delete scheduled[0].attendance.aulasMinistradas;
assert.equal(model.getGlobalAttendance(scheduled).aulasRestantes, null);
const mixed = model.getGlobalAttendance([...annual, { courseId: "?", attendance: { faltas: 20, aulasTotal: 80 } }]);
assert.equal(mixed.faltas, 184);
assert.equal(mixed.pendingCount, 1);
assert.equal(mixed.margemFaltas, null);
assert.equal(mixed.aulasRestantes, null);
annual[0].attendanceError = "Falha";
annual[1].attendance = null;
const partial = model.getGlobalAttendance(annual);
assert.equal(partial.frequencyCount, 12);
assert.equal(partial.pendingCount, 1);
assert.equal(partial.preservedCount, 1);
assert.equal(partial.gradesDifference, null);
assert.equal(partial.margemFaltas, null);
for (const faltas of [300, 301]) {
  const attendance = { faltas, aulasTotal: 1200 };
  assert.equal(model.getGlobalAttendance([{ attendance }]).margemFaltas, 300 - faltas);
  attendance.unit = "horas";
  assert.equal(model.getGlobalAttendance([{ attendance }]).limiteFaltas, null);
}
console.log("attendance-smoke-ok");
