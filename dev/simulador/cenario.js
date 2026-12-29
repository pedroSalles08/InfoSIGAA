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
    courseId: "local-" + index, year: String(new Date().getFullYear()), name: nome,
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

if (typeof module !== "undefined") module.exports = { exemplos, disciplina };
