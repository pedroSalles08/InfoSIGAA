"use strict";

const form = document.querySelector("form");
const fields = form.elements;
const curso = document.querySelector("#curso");
const output = document.querySelector("output");
const margem = document.querySelector("#margem");
const { DATA_KEY, PRIVACY_KEY, COLLECTION_RECEIPT_KEY } = InfoSigaaPrivacyStorage;
const scenarioKey = "debug:cenario:v1";
let items;

for (const [name, title] of Object.entries({
  p1: "Prova · 1º", t1: "Trabalho · 1º", r1: "Resultado · 1º",
  p2: "Prova · 2º", t2: "Trabalho · 2º", r2: "Resultado · 2º",
  anual: "Média anual", exame: "Exame"
})) {
  const label = document.createElement("label");
  label.textContent = title;
  const input = document.createElement("input");
  Object.assign(input, {
    name, type: "number", min: 0, max: 10, step: 0.1,
    placeholder: ["r1", "r2", "anual"].includes(name) ? "Auto" : "Pendente"
  });
  label.append(input);
  document.querySelector("#notas").append(label);
}

function preview() {
  const { total, dadas, faltas, boletim } = fields;
  dadas.max = total.value;
  faltas.max = dadas.value;
  boletim.max = total.value;
  const metrics = InfoSigaaAcademicModel.getAttendanceMetrics({
    attendance: { aulasTotal: total.value, aulasMinistradas: dadas.value, faltas: faltas.value },
    summary: { faltas: boletim.value }
  });
  margem.dataset.status = metrics?.status || "";
  margem.textContent = metrics?.margemFaltas == null ? "Margem indisponível"
    : "Limite de " + metrics.limiteFaltas + " faltas · Margem de " + metrics.margemFaltas;
}

function showCourse() {
  const item = items[curso.selectedIndex];
  for (const input of form.querySelectorAll("[name]")) {
    input.value = item[input.name] ?? (input.name === "situacao" ? "Cursando" : "");
  }
  preview();
}

async function apply(next, reset = false) {
  const previous = reset ? null : (await chrome.storage.local.get(DATA_KEY))[DATA_KEY];
  const updatedAt = new Date().toISOString();
  const data = SigaaSnapshot.annotateChanges({
    ok: true, status: "ok", schemaVersion: 4, updatedAt, gradesUpdatedAt: updatedAt,
    owner: { enrollment: "0000000000", studentName: "ALUNO TESTE" },
    courses: next.map(disciplina).map(course => ({
      ...course, updatedAt, attendance: { ...course.attendance, updatedAt }
    }))
  }, previous);
  const ids = data.courses.filter(c => c.attendance.faltas != null).map(c => c.courseId);
  await chrome.storage.local.set({
    [scenarioKey]: next,
    [PRIVACY_KEY]: { deviceMode: "personal", onboardingVersion: 1 },
    [DATA_KEY]: data,
    [COLLECTION_RECEIPT_KEY]: {
      schemaVersion: 1, attemptedAt: updatedAt, finishedAt: updatedAt, snapshotAt: updatedAt,
      outcome: ids.length === next.length ? "complete" : "partial", scope: "all", comparisonBaseAt: previous?.updatedAt || "",
      failedCourses: data.courses.filter(c => c.attendance.faltas == null)
        .map(c => ({ courseId: c.courseId, message: "Chamada pendente." })),
      updatedCourseIds: ids, comparableCourseIds: previous ? ids : []
    }
  });
  items = next;
  const frame = document.querySelector("iframe");
  const grades = Boolean(frame.contentDocument.querySelector('[data-view="grades"][aria-pressed="true"]'));
  frame.onload = () => {
    if (grades) frame.contentDocument.querySelector('[data-view="grades"]')?.click();
  };
  frame.src = "popup.html";
  output.textContent = reset ? "Exemplos carregados." : "Simulação aplicada em " + curso.value + ".";
}

function report(error) {
  output.textContent = error.message;
}

form.addEventListener("input", () => {
  output.textContent = "Aplique antes de trocar de disciplina.";
  preview();
});
curso.addEventListener("change", () => {
  showCourse();
  output.textContent = "";
});
for (const id of ["zero", "limite", "acima"]) {
  document.getElementById(id).onclick = () => {
    const limite = Math.floor(fields.total.valueAsNumber / 4);
    const faltas = id === "zero" ? 0 : limite + Number(id === "acima");
    fields.faltas.value = faltas;
    fields.dadas.value = Math.max(Number(fields.dadas.value), faltas);
    fields.faltas.dispatchEvent(new Event("input", { bubbles: true }));
  };
}
form.onsubmit = (event) => {
  event.preventDefault();
  const next = structuredClone(items);
  for (const input of form.querySelectorAll("[name]")) {
    next[curso.selectedIndex][input.name] = input.type === "number"
      ? (input.value ? input.valueAsNumber : null) : input.value;
  }
  apply(next).catch(report);
};
function loadOptions() {
  curso.replaceChildren();
  for (const item of items) curso.add(new Option(item.nome));
  showCourse();
}

document.querySelector("#annual").onclick = async () => {
  const annual = Array.from({ length: 14 }, (_, i) => ({
    nome: "Disciplina " + (i + 1), total: i ? 91 : 97, dadas: 60,
    faltas: i ? 13 : 15, boletim: i ? 10 : 12
  }));
  try {
    await apply(annual, true);
    loadOptions();
  } catch (error) { report(error); }
};

document.querySelector("#reset").onclick = async () => {
  if (!confirm("Restaurar as três disciplinas de exemplo?")) return;
  try {
    await apply(exemplos(), true);
    loadOptions();
  } catch (error) { report(error); }
};

async function init() {
  const stored = await chrome.storage.local.get([scenarioKey, DATA_KEY]);
  items = stored[scenarioKey] || exemplos();
  loadOptions();
  if (!stored[DATA_KEY]) await apply(items, true);
  else document.querySelector("iframe").src = "popup.html";
  form.querySelector("[type=submit]").disabled = false;
}

init().catch(report);
