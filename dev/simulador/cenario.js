"use strict";

function exemplos() {
  return [
    { nome: "Física", p1: 8, t1: 7, p2: 6, t2: 9, total: 80, dadas: 64, faltas: 6,
      details: [{ date: "08/04/" + new Date().getFullYear(), faltas: 2 }] },
    { nome: "Matemática", p1: 4, t1: 6, p2: 5, t2: null, total: 120, dadas: 90, faltas: 30 },
    { nome: "Química", p1: null, t1: null, p2: null, t2: null, total: 60, dadas: 0, faltas: 0 }
  ];
}

function nota(valor, label, sourceKey, role = "assessment") {
  const value = valor == null ? "" : String(valor).replace(".", ",");
  return InfoSigaaAcademicModel.createValue({ label, fullName: label, sourceKey, role, value, evidence: "preview" });
}

function media(a, b) {
  return a == null || b == null ? null : Math.round((a + b) * 5) / 10;
}

function disciplina(item, index) {
  const { nome, total, dadas, faltas, boletim, exame } = item;
  if (dadas > total || faltas > dadas) throw new Error("Confira as faltas e as aulas de " + nome + ".");
  const semesters = [1, 2].map((number) => {
    const prova = item["p" + number];
    const trabalho = item["t" + number];
    const resultado = item["r" + number] ?? media(prova, trabalho);
    const prefix = "semester:" + number + ":";
    return {
      number, label: number + "º semestre",
      assessments: [nota(prova, "Prova", prefix + "prova"), nota(trabalho, "Trabalho", prefix + "trabalho")],
      result: nota(resultado, "Resultado", prefix + "result", "semester_result")
    };
  });
  const projetada = InfoSigaaAcademicModel.calculateAnnual(...semesters.map((s) => s.result.numericValue));
  const anual = item.anual ?? (projetada == null ? null : Math.round(projetada * 100) / 100);
  const average = nota(anual, "Média anual", "annual:average", "annual_average");
  const situacao = item.situacao || "Cursando";
  return {
    courseId: "local-" + index, year: item.semAno ? "" : String(new Date().getFullYear()), name: nome,
    teachers: ["Docente de teste"],
    summary: { faltas: String(boletim ?? ""), mediaAnual: average.value, situacao },
    attendance: { faltas, aulasMinistradas: dadas, aulasTotal: total,
      details: (item.details || []).filter(entry => entry.faltas <= faltas) },
    performance: {
      semesters,
      annual: {
        average,
        result: nota(null, "Resultado", "annual:result", "annual_result"),
        situation: nota(situacao, "Situação", "annual:situation", "annual_situation")
      },
      exam: nota(exame, "Exame", "exam:result", "exam_result"),
      unclassified: []
    }
  };
}

// Cada cenário começa do zero. As etapas anteriores existem apenas para a comparação.
function etapas(id) {
  const anual = Array.from({ length: 14 }, (_, i) => ({
    nome: "Disciplina " + (i + 1), total: i ? 91 : 97, dadas: 60,
    faltas: i ? 13 : 15, boletim: i ? 10 : 12
  }));
  const atual = structuredClone(anual);
  switch (id) {
    case "annual": return [anual];
    case "inicio": return [anual.map(item => ({ ...item, dadas: 0, faltas: 0, boletim: null }))];
    case "parcial":
      atual[12].faltas = atual[13].faltas = null;
      return [anual.slice(0, 13), atual];
    case "sem-ano":
      atual[13].semAno = true;
      return [atual];
    case "correcao":
      atual[0].faltas = 13;
      return [anual, atual];
    case "chamadas": {
      const date = "08/04/" + new Date().getFullYear();
      atual[0].details = [2, 3, 2].map(faltas => ({ date, faltas }));
      return [atual];
    }
    case "entrada":
      atual[0].faltas = 13;
      return [anual.slice(0, 13), atual.slice(0, 13), atual];
    case "limite": return [anual.slice(0, 12).map(item => ({ ...item, total: 100, faltas: 25, boletim: 25 }))];
    case "fim": return [anual.map(item => ({ ...item, dadas: item.total }))];
    default: throw new Error("Cenário desconhecido.");
  }
}

function simular(steps, previous = null, now = Date.now()) {
  let data;
  for (const [index, items] of steps.entries()) {
    const updatedAt = new Date(now - (steps.length - index - 1) * 3600000).toISOString();
    const courses = items.map(disciplina).map(course => ({
      ...course, updatedAt, attendance: { ...course.attendance, updatedAt },
      attendanceError: course.attendance.faltas == null ? "Chamada pendente." : ""
    }));
    if (index) previous = data;
    data = SigaaSnapshot.mergeCollection(previous, courses, updatedAt, false);
  }
  data.owner = { enrollment: "0000000000", studentName: "ALUNO TESTE" };
  const updated = data.courses.filter(c => !c.yearUnknown && !c.attendanceError).map(c => c.courseId);
  const failed = data.courses.filter(c => c.yearUnknown || c.attendanceError);
  const previousIds = new Set(previous?.courses.filter(c => c.year && c.attendance?.faltas != null).map(c => c.courseId));
  const receipt = {
    schemaVersion: 1, attemptedAt: data.updatedAt, finishedAt: data.updatedAt, snapshotAt: data.updatedAt,
    outcome: failed.length ? "partial" : "complete", scope: "all", comparisonBaseAt: previous?.updatedAt || "",
    failedCourses: failed.map(c => ({ courseId: c.courseId, message: c.attendanceError || "Ano não confirmado." })),
    preservedCourseIds: failed.filter(c => c.attendanceError && c.attendance.faltas != null).map(c => c.courseId),
    updatedCourseIds: updated, comparableCourseIds: updated.filter(id => previousIds.has(id))
  };
  return { data, receipt };
}

if (typeof module !== "undefined") module.exports = { exemplos, disciplina, etapas, simular };
