const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (file) => fs.readFileSync("fixtures/" + file + ".html", "utf8");
const allRooms = read("turma-virtual-fisica");
const room = allRooms.replace(/^.*class="linkTurma".*TEST_TURMA_[23].*$/gm, "");
const frequency = read("frequencia");
const grades = read("ver-notas-fisica");
const portal = read("portal-discente");
const first = portal.slice(0, portal.indexOf('<form id="form_acessarTurmaVirtualj_id_1"'));
const url = "https://sig.iffarroupilha.edu.br/sigaa/portais/discente/discente.jsf";
const timestamp = "2026-04-04T00:00:00Z";
const enrollment = "0000000000";
const old = {
  ok: true, schemaVersion: 4, updatedAt: timestamp, owner: { enrollment },
  courses: [{
    courseId: "TEST_TURMA_1", year: "2026", enrollment, name: "FÍSICA", updatedAt: timestamp,
    performance: { semesters: [{ number: 1, assessments: [{ value: "8,3", changed: true }] }] },
    periods: [{ name: "1º Semestre", grades: [{ label: "AV", value: "8,3" }] }],
    summary: { faltas: "4", mediaAnual: "7,5" }, attendance: { faltas: 5, aulasTotal: 120 },
    changes: [{ field: "prova", currentValue: "8,3" }]
  }]
};

function area() {
  return {
    values: {}, writes: 0,
    get(_keys, done) { done(this.values); },
    set(data, done) { this.writes++; Object.assign(this.values, data); done(); },
    remove(keys, done) { for (const key of [keys].flat()) delete this.values[key]; done(); }
  };
}
const local = area();
const session = area();
global.chrome = { storage: { local, session }, runtime: {} };
const storage = require("../src/privacy-storage.js");
const parser = require("../src/sigaa-parser.js");
const ui = require("../src/ui-model.js");
require("../src/snapshot.js");
require("../src/sigaa-fetcher.js");
const fetcher = global.SigaaFetcher;
let calls, active = false, gradeParses = 0, portalParses = 0;
const parseGrades = parser.parseGradesPage;
const parsePortal = parser.extractPortalCourses;
parser.parseGradesPage = (...args) => { gradeParses++; return parseGrades(...args); };
parser.extractPortalCourses = (...args) => { portalParses++; return parsePortal(...args); };

async function run(responses, { scope = "attendance", html = first, context = { mode: "personal" }, signal, onProgress } = {}) {
  calls = [];
  let overlap = false;
  global.fetch = async (target, options) => {
    if (active) overlap = true;
    active = true;
    calls.push({ target, method: options.method, body: options.body });
    const response = responses.shift();
    await new Promise((resolve) => setImmediate(resolve));
    active = false;
    return { status: 200, ok: true, url: target, text: async () => response || "" };
  };
  const result = await fetcher.refreshAllGrades({ url, html }, context, { scope, signal, onProgress });
  assert.equal(overlap, false);
  assert.equal(responses.length, 0);
  return result;
}

(async () => {
  const blankTable = grades.replace(/<td>\d,\d<\/td>/g, "<td>--</td>");
  const blank = parseGrades(blankTable);
  const zero = parseGrades(blankTable.replace("<td>--</td>", "<td>0</td>"));
  assert.deepEqual(ui.filterCourses([blank, zero], { filter: "no-grades" }), [blank]);
  assert.equal(ui.courseHasGrades(zero), true);
  local.values[storage.DATA_KEY] = structuredClone(old);
  const data = await run([room, frequency]);
  assert.equal(data.collectionReceipt.scope, "attendance");
  assert.equal(storage.normalizeCollectionReceipt(data.collectionReceipt).scope, "attendance");
  assert.equal(data.collectionReceipt.outcome, "complete");
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.method === "POST" && !call.body.has("formMenu:verNotas")));
  assert.ok(calls[1].body.has("formMenu:frequencia"));
  assert.equal(gradeParses, 0);
  assert.equal(portalParses, 1);
  assert.equal(data.gradesUpdatedAt, timestamp);
  for (const field of ["performance", "periods", "summary", "changes", "updatedAt"]) {
    assert.deepEqual(data.courses[0][field], old.courses[0][field]);
  }
  assert.equal(data.courses[0].attendance.faltas, 6);
  const timeline = global.InfoSigaaAcademicModel.attendanceTimeline;
  assert.deepEqual(timeline(data.courses).lessons.map(item => item.cumulative), [2, 6]);
  assert.equal(timeline(data.courses).observations.length, 1);
  assert.equal(timeline(data.courses).lessons[0].detectedAt, data.updatedAt);
  const bulletin = ui.getCollectionView(data, data.collectionReceipt);
  assert.deepEqual(bulletin.changes.map((entry) => entry.change.field), ["attendance:faltas"]);
  assert.doesNotMatch(JSON.stringify(data), /javax.faces|TEST_VIEW_STATE|formMenu|<html/);

  const writes = local.writes;
  const wrong = frequency.replace("99990001", "99990002");
  for (const responses of [
    [room, wrong], [room.replace('>FÍSICA<', '>HISTÓRIA<')],
    [room, "<p>Total de faltas: 5</p>"], [room, frequency.replace("6</p>", "--</p>")],
    [room, frequency.replace(enrollment, ""), "<p>Portal sem matrícula</p>"],
    [room, "<p>Sessão expirada</p>"]
  ]) {
    const failure = await run(responses);
    assert.equal(failure.ok, false);
    assert.equal(local.writes, writes);
    assert.equal(local.values[storage.DATA_KEY].courses[0].attendance.faltas, 6);
  }
  const controller = new AbortController();
  await assert.rejects(run([room, frequency], { signal: controller.signal, onProgress(progress) {
    if (progress.phase === "saving") controller.abort();
  } }), { name: "AbortError" });
  assert.equal(local.writes, writes);
  const mixed = await run([room, frequency.replace(enrollment, "00000000")], {
    html: first + "<p>Matrícula: 0000000000</p>"
  });
  assert.equal(mixed.ok, false);
  assert.equal(local.writes, writes);

  const noId = frequency.replace(enrollment, "");
  const checked = await run([room, noId, "<p>Matrícula: 0000000000</p>"]);
  assert.equal(checked.ok, true);
  assert.equal(timeline(checked.courses).observations.length, 1);
  assert.equal(timeline(checked.courses).lessons[0].detectedAt, data.updatedAt);
  assert.equal(calls.at(-1).target, url);
  const sameDate = frequency.replace("22/04", "08/04");
  const twice = await run([room, sameDate]);
  assert.deepEqual(timeline(twice.courses).lessons.map(item => item.cumulative), [2, 6]);
  const repeated = await run([room, sameDate.replace("</table>",
    "<tr><td>08/04/2026</td><td>2</td><td>2</td></tr></table>")]);
  assert.deepEqual(repeated.courses[0].attendance.details, twice.courses[0].attendance.details);
  const justTotal = frequency.replace(/<table>[\s\S]*?<\/table>/, "");
  for (const count of [6, 8]) {
    const saved = await run([room, justTotal.replace("6</p>", count + "</p>")]);
    const history = timeline(saved.courses);
    assert.equal(history.cumulative, 6);
    assert.ok(history.lessons.every(item => item.unconfirmed));
    assert.deepEqual(saved.courses[0].attendance.details, twice.courses[0].attendance.details);
    assert.equal(saved.courses[0].attendance.faltas, count);
  }
  const reconfirmed = await run([room, sameDate]);
  assert.ok(timeline(reconfirmed.courses).lessons.every(item => !item.unconfirmed));
  assert.deepEqual(reconfirmed.courses[0].attendance.details, twice.courses[0].attendance.details);
  const partial = await run([room, wrong, room.replaceAll("FÍSICA", "PROGRAMAÇÃO WEB II").replaceAll("99990001", "99990002"),
    frequency.replaceAll("FÍSICA", "PROGRAMAÇÃO WEB II").replaceAll("99990001", "99990002"), "<p>erro</p>"], { html: portal });
  assert.equal(partial.collectionReceipt.outcome, "partial");
  assert.equal(partial.courses[0].attendanceError.length > 0, true);
  assert.equal(partial.courses[0].attendance.faltas, 6);
  assert.deepEqual(partial.courses[0].performance, old.courses[0].performance);
  assert.equal(partial.courses[1].gradesPending, true);
  assert.equal(gradeParses, 0);

  await storage.saveSimulationSettings({ mode: "personal" }, {
    byYearAndCourse: { "2026:TEST_TURMA_1": { composition: "sum", target: 8 } }
  });
  const changed = await run([room, frequency.replace(enrollment, "00000000")]);
  assert.equal(changed.owner.enrollment, "00000000");
  assert.equal(changed.courses.length, 1);
  assert.equal(timeline(changed.courses).observations.length, 0);
  assert.deepEqual(changed.courses[0].summary, {});
  assert.equal(changed.courses[0].performance, null);
  assert.equal(changed.gradesUpdatedAt, "");
  assert.deepEqual((await storage.loadSimulationSettings({ mode: "personal" })).byYearAndCourse, {});
  assert.equal(storage.extractOwner({ owner: { enrollment }, courses: [{ enrollment: "00000000" }] }), null);
  const before = local.writes;
  for (const incognito of [false, true]) {
    await run([room, frequency], { context: { mode: incognito ? "personal" : "public", incognito } });
    const key = storage.SESSION_DATA_PREFIX + (incognito ? "incognito" : "regular");
    assert.equal(session.values[key].owner.enrollment, enrollment);
    assert.equal(local.writes, before);
  }

  // Mesmo formulário do AVA com novos ViewStates e comandos a cada navegação.
  const nextRoom = allRooms.replaceAll("TEST_VIEW_STATE", "TEST_VIEW_STATE_2")
    .replaceAll("entrar2", "novaAcao");
  const secondRoom = allRooms.replace(">FÍSICA<", ">PROGRAMAÇÃO WEB II<")
    .replace(">99990001<", ">99990002<").replaceAll("TEST_VIEW_STATE", "TEST_VIEW_STATE_3");
  const thirdRoom = allRooms.replace(">FÍSICA<", ">LÍNGUA PORTUGUESA E LITERATURA<").replace(">99990001<", ">99990003<");
  const secondFrequency = frequency.replace("FÍSICA", "PROGRAMAÇÃO WEB II").replace("99990001", "99990002");
  const thirdFrequency = frequency.replace("FÍSICA", "LÍNGUA PORTUGUESA E LITERATURA").replace("99990001", "99990003");
  const ava = await run([nextRoom, frequency, secondRoom, secondFrequency, thirdRoom, thirdFrequency], { html: allRooms });
  assert.equal(ava.collectionReceipt.outcome, "complete");
  assert.equal(calls.length, 6);
  assert.equal(calls[2].body.get("javax.faces.ViewState"), "TEST_VIEW_STATE_2");
  assert.equal(calls[2].body.get("formTurma:novaAcao"), "formTurma:novaAcao");
  assert.equal(calls[4].body.get("javax.faces.ViewState"), "TEST_VIEW_STATE_3");
  assert.equal(gradeParses, 0);

  const full = await run([room, frequency, grades], { scope: "all" });
  assert.equal(full.courses[0].summary.faltas, "4");
  assert.equal(full.courses[0].attendance.faltas, 6);
  assert.equal(full.collectionReceipt.outcome, "partial");
  assert.equal(full.courses.length, 3);
  assert.equal(full.courses[1].outsideCurrentList, true);
  assert.equal(ui.getOverview(full.courses).attendance.margemFaltas, null);
  assert.equal(gradeParses, 1);
  const fallback = await run([room, frequency.replace("6</p>", "--</p>"), grades], { scope: "all" });
  assert.equal(fallback.collectionReceipt.outcome, "partial");
  assert.equal(ui.getCourseView(fallback.courses[0]).attendance.source, "frequency");
  assert.equal(fallback.courses[0].attendance.faltas, 6);
  assert.equal(fallback.courses[0].attendance.updatedAt, full.courses[0].attendance.updatedAt);
  assert.deepEqual(fallback.collectionReceipt.updatedCourseIds, []);
  assert.equal(fallback.courses[0].summary.faltas, "4");
  const rejected = await run([room, frequency, grades.replace("99990001", "99990002")], { scope: "all" });
  assert.equal(rejected.collectionReceipt.outcome, "partial");
  assert.equal(rejected.courses[0].updatedAt, fallback.courses[0].updatedAt);
  const unknown = await run([room, frequency.replace("6</p>", "0</p>"),
    grades.replace(/<table>[\s\S]*?<\/table>/, "<table><th>Alunos Matriculados</th></table>")], { scope: "all" });
  assert.equal(unknown.courses[0].attendance.faltas, 0);
  assert.equal(unknown.courses[0].frequencyChange.previousValue, "6");
  assert.equal(unknown.courses[0].updatedAt, fallback.courses[0].updatedAt);
  const truncated = grades.replace(/<td>7,5<\/td>[\s\S]*?<\/tr>/, "</tr>");
  const malformed = await run([room, frequency, truncated], { scope: "all" });
  assert.equal(malformed.courses[0].attendance.faltas, 6);
  assert.equal(malformed.collectionReceipt.outcome, "partial");
  assert.ok(malformed.courses[0].stale);
  assert.match(malformed.courses[0].refreshError, /cabeçalho/);
  for (const key of ["performance", "periods", "summary", "updatedAt"]) {
    assert.deepEqual(malformed.courses[0][key], unknown.courses[0][key]);
  }
  assert.equal(malformed.gradesUpdatedAt, unknown.gradesUpdatedAt);
  assert.equal(parseGrades(truncated).hasGrades, false);
  assert.equal(parseGrades(grades.replace("<td>9,0</td>", "")).hasGrades, false);
  assert.equal(parseGrades(grades.replace("<td>9,0</td>", "<td>9,0</td><td>0</td>")).hasGrades, false);
  const next = await run([room.replaceAll("2026", "2027"), frequency.replaceAll("2026", "2027")]);
  assert.equal(next.courses.length, 1);
  assert.equal(next.courses[0].frequencyChange, null);
  assert.deepEqual(next.courses[0].summary, {});
  assert.equal(next.gradesUpdatedAt, "");
  assert.equal(timeline(next.courses).observations.length, 0);
  assert.equal(next.annualHistory.length, 0);
  const totalsOnly = frequency.replaceAll("2026", "2027").replace(/<table>[\s\S]*?<\/table>/, "");
  const reduced = await run([room.replaceAll("2026", "2027"), totalsOnly.replace("6</p>", "4</p>")]);
  assert.equal(timeline(reduced.courses).lessons.length, 0);
  assert.equal(timeline(reduced.courses).observations[0].before, 6);
  assert.equal(reduced.annualHistory[0].after, 4);
  assert.equal(reduced.annualDelta, -2);
  const twoForms = portal.slice(0, portal.indexOf('<form id="form_acessarTurmaVirtualj_id_2"'));
  const addedRoom = room.replaceAll("TEST_TURMA_1", "TEST_TURMA_2")
    .replaceAll("FÍSICA", "PROGRAMAÇÃO WEB II").replaceAll("99990001", "99990002");
  const expandedYear = (count) => run([
    room.replaceAll("2026", "2027"), totalsOnly.replace("6</p>", "4</p>"),
    addedRoom.replaceAll("2026", "2027"),
    secondFrequency.replaceAll("2026", "2027").replace("6</p>", count + "</p>")
  ], { html: twoForms });
  const expanded = await expandedYear(6);
  assert.equal(expanded.collectionReceipt.outcome, "complete");
  assert.equal(expanded.annualDelta, null);
  assert.deepEqual(expanded.annualHistory, reduced.annualHistory);
  const resumed = await expandedYear(7);
  assert.equal(resumed.annualDelta, 1);
  assert.deepEqual(resumed.annualHistory.map(item => [item.before, item.after]), [[6, 4], [10, 11]]);
  // A única chamada legível perdeu o ano e não pode substituir uma leitura confirmada.
  const writesBeforeFailure = local.writes;
  const noUsableUpdate = await run([
    room.replaceAll("2026", "2027"), "<p>Erro</p>",
    addedRoom.replace("(2026)", ""),
    secondFrequency
  ], { html: twoForms });
  assert.equal(noUsableUpdate.ok, false);
  assert.equal(local.writes, writesBeforeFailure);
  const obsolete = await run([room, frequency]);
  assert.equal(obsolete.ok, false);
  assert.equal(obsolete.cachedData.courses[0].year, "2027");
  const noCourses = await run([], { html: "<p>Nenhuma turma encontrada</p>" });
  assert.match(noCourses.message, /não há turmas/);
  const noCalls = await run([room, frequency.replace("Total de faltas:", "Sem lançamentos")]);
  assert.match(noCalls.message, /Ainda não há lançamentos/);
  const unexpected = await run(["<p>Outro formato</p>"], { html: "<p>Portal</p>" });
  assert.match(unexpected.message, /encontrar a lista/);
  await storage.clearAcademicData();
  assert.equal(await storage.loadData({ mode: "personal" }), null);
  const divergent = await run([allRooms, frequency]);
  assert.equal(divergent.collectionReceipt.outcome, "partial");
  assert.equal(divergent.courses.length, 3);
  assert.equal(ui.getOverview(divergent.courses).attendance.pendingCount, 2);
  assert.equal(ui.getOverview(divergent.courses).attendance.margemFaltas, null);
  // Coleta completa com 14 formulários do Portal e totais independentes.
  await storage.clearAcademicData();
  const form = first.match(/<form id="form_acessarTurmaVirtual[\s\S]*?<\/form>/)[0];
  const synthetic = Array.from({ length: 14 }, (_, i) => {
    const customize = html => html.replaceAll("FÍSICA", "TURMA " + i)
      .replaceAll("99990001", String(99000000 + i)).replaceAll("TEST_TURMA_1", "SYN_" + i);
    return {
      form: customize(form).replaceAll("form_acessarTurmaVirtual", "form_acessarTurmaVirtual" + i),
      room: customize(room).replace("61 / 120", i ? "61 / 91" : "61 / 97"),
      call: customize(frequency).replace("6</p>", i ? "13</p>" : "15</p>"),
      grades: customize(grades).replace("<td>4</td>", i ? "<td>10</td>" : "<td>12</td>")
    };
  });
  const html = synthetic.map(c => c.form).join("") + synthetic[0].form;
  const annual = await run(synthetic.flatMap(c => [c.room, c.call, c.grades]), { html, scope: "all" });
  assert.equal(annual.collectionReceipt.outcome, "complete");
  const totals = ui.getOverview(annual.courses).attendance;
  assert.equal(totals.faltas, 184);
  assert.equal(totals.margemFaltas, 136);
  assert.equal(totals.gradesDifference, 42);
  const incomplete = await run(synthetic.flatMap((c, i) => [c.room, i < 2 ? "<p>Erro</p>" : c.call]), { html });
  assert.equal(incomplete.collectionReceipt.updatedCourseIds.length, 12);
  assert.equal(incomplete.collectionReceipt.preservedCourseIds.length, 2);
  assert.equal(ui.getOverview(incomplete.courses).attendance.margemFaltas, null);
  const correction = await run(synthetic.flatMap(c => [c.room, c.call.replace("15</p>", "13</p>")]), { html });
  assert.equal(correction.annualDelta, -2);
  assert.equal(correction.annualHistory.length, 1);

  const uncertain = synthetic.map((c, i) => i === 13 ? { ...c, room: c.room.replace("(2026)", "") } : c);
  const collectPartial = () => run(uncertain.flatMap(c => [c.room, c.call]), { html });
  const lostYear = await collectPartial();
  assert.equal(lostYear.collectionReceipt.outcome, "partial");
  assert.deepEqual(lostYear.collectionReceipt.preservedCourseIds, ["SYN_13"]);
  assert.equal(ui.getOverview(lostYear.courses).attendance.margemFaltas, null);

  await storage.clearAcademicData();
  const pending = await collectPartial();
  assert.equal(ui.getOverview(pending.courses).attendance.faltas, 171);
  uncertain[0].call = uncertain[0].call.replace("15</p>", "13</p>");
  const corrected = await collectPartial();
  assert.equal(corrected.collectionReceipt.outcome, "partial");
  assert.equal(corrected.collectionReceipt.updatedCourseIds.length, 13);
  assert.equal(corrected.collectionReceipt.comparableCourseIds.length, 13);
  const subtotal = ui.getOverview(local.values[storage.DATA_KEY].courses).attendance;
  assert.equal(subtotal.faltas, 169);
  assert.equal(subtotal.pendingCount, 1);
  assert.equal(subtotal.margemFaltas, null);
  assert.equal(corrected.annualDelta, null);
  assert.equal(corrected.courses[0].attendanceHistory[0].after, 13);
  assert.equal(corrected.courses[13].yearUnknown, true);
  console.log("attendance-fetch-smoke-ok");
})().catch((error) => { console.error(error); process.exitCode = 1; });
