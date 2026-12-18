(function () {
  "use strict";

  const PLACEHOLDERS = new Set(["", "-", "--"]);

  function normalizeText(value) {
    return String(value ?? "").replace(/\s+/g, " ").trim();
  }

  function normalizeKey(value) {
    return normalizeText(value)
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function parseNumber(value) {
    const text = normalizeText(value);
    if (PLACEHOLDERS.has(text)) {
      return null;
    }

    const match = text.match(/-?\d+(?:[,.]\d+)?/);
    if (!match) {
      return null;
    }

    const number = Number(match[0].replace(",", "."));
    return Number.isFinite(number) ? number : null;
  }

  function getAvailability(rawValue, columnExists = true) {
    if (!columnExists) {
      return "not_exposed";
    }

    return PLACEHOLDERS.has(normalizeText(rawValue)) ? "not_informed" : "available";
  }

  function createValue({
    sourceKey,
    role,
    label,
    fullName = "",
    value = "",
    rawValue = value,
    evidence = "",
    columnExists = true,
    finality = "unknown"
  }) {
    const availability = getAvailability(rawValue, columnExists);
    const displayValue = availability === "available" ? normalizeText(value || rawValue) : "";

    return {
      sourceKey,
      role,
      label: normalizeText(label),
      fullName: normalizeText(fullName),
      value: displayValue,
      numericValue: parseNumber(displayValue),
      rawValue: normalizeText(rawValue),
      availability,
      evidence,
      finality
    };
  }

  function getSemester(performance, number) {
    return (performance?.semesters || []).find((semester) => semester.number === Number(number)) || null;
  }

  function getCoursePerformance(course) {
    if (course?.performance) {
      return course.performance;
    }

    return {
      semesters: [],
      annual: {
        average: createValue({
          sourceKey: "annual:average",
          role: "annual_average",
          label: "Média anual",
          value: course?.summary?.mediaAnual || "",
          rawValue: course?.summary?.mediaAnual || "",
          evidence: "legacy-summary"
        }),
        result: createValue({
          sourceKey: "annual:result",
          role: "annual_result",
          label: "Resultado",
          value: course?.summary?.resultado || "",
          rawValue: course?.summary?.resultado || "",
          columnExists: Object.prototype.hasOwnProperty.call(course?.summary || {}, "resultado"),
          evidence: "legacy-summary"
        }),
        situation: createValue({
          sourceKey: "annual:situation",
          role: "annual_situation",
          label: "Situação",
          value: course?.summary?.situacao || "",
          rawValue: course?.summary?.situacao || "",
          columnExists: Object.prototype.hasOwnProperty.call(course?.summary || {}, "situacao"),
          evidence: "legacy-summary"
        })
      },
      exam: createValue({
        sourceKey: "exam:result",
        role: "exam_result",
        label: "Exame",
        columnExists: false,
        evidence: "legacy-model"
      }),
      unclassified: [],
      needsRefresh: true
    };
  }

  function getSemesterResult(course, number) {
    return getSemester(getCoursePerformance(course), number)?.result || null;
  }

  function getSemesterAssessments(course, number) {
    return getSemester(getCoursePerformance(course), number)?.assessments || [];
  }

  function getAnnualAverage(course) {
    return getCoursePerformance(course)?.annual?.average || null;
  }

  function finiteInput(value) {
    if (value == null || normalizeText(value) === "") {
      return null;
    }

    const number = typeof value === "string" ? parseNumber(value) : Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function clampPercent(value) {
    return Math.min(100, Math.max(0, value));
  }

  function count(value) {
    const text = normalizeText(value);
    return /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : null;
  }

  function absenceEstimate(faltas, aulasTotal, consistent) {
    const limiteFaltas = aulasTotal ? Math.floor(aulasTotal / 4) : null;
    const margemFaltas = consistent && limiteFaltas != null ? limiteFaltas - faltas : null;
    return {
      limiteFaltas,
      margemFaltas,
      percentualFaltas: margemFaltas == null ? null : faltas / aulasTotal * 100,
      status: margemFaltas == null ? "unknown"
        : margemFaltas < 0 ? "critical" : margemFaltas === 0 ? "warning" : "ok"
    };
  }

  function getAttendanceMetrics(course) {
    const attendance = course?.attendance || {};
    const aulasMinistradas = count(attendance.aulasMinistradas);
    const aulasTotal = count(attendance.aulasTotal) || null;
    const faltasFrequencia = count(attendance.faltas);
    const faltasRegistradas = count(course?.summary?.faltas);
    const faltas = faltasFrequencia ?? faltasRegistradas;
    if (aulasTotal == null && faltas == null) return null;

    const validTaught = aulasTotal != null && aulasMinistradas != null && aulasMinistradas <= aulasTotal;
    const consistent = faltas != null && aulasTotal != null && faltas <= aulasTotal &&
      (aulasMinistradas == null || (validTaught && faltas <= aulasMinistradas));
    const reported = finiteInput(attendance.percentualCargaMinistrada);
    return {
      aulasMinistradas: validTaught ? aulasMinistradas : null,
      aulasTotal,
      faltas,
      faltasFrequencia,
      faltasRegistradas,
      source: faltasFrequencia != null ? "frequency" : faltasRegistradas != null ? "grades" : "",
      percentualCargaMinistrada: validTaught ? clampPercent(reported ?? aulasMinistradas / aulasTotal * 100) : null,
      presencaAtual: consistent && aulasMinistradas > 0 ? (aulasMinistradas - faltas) / aulasMinistradas * 100 : null,
      presencaFinalMaxima: consistent ? (aulasTotal - faltas) / aulasTotal * 100 : null,
      ...absenceEstimate(faltas, aulasTotal, consistent)
    };
  }

  function getGlobalAttendance(courses = []) {
    const metrics = courses.map((course) => course.outsideCurrentList ? null : getAttendanceMetrics(course));
    const known = metrics.filter((item) => item?.faltas != null);
    const totals = metrics.filter((item) => item?.aulasTotal != null);
    const faltas = known.length ? known.reduce((sum, item) => sum + item.faltas, 0) : null;
    const aulasTotal = totals.length ? totals.reduce((sum, item) => sum + item.aulasTotal, 0) : null;
    // Uma carga ou contagem ausente não pode reduzir artificialmente o percentual.
    const complete = courses.length > 0 && metrics.every((item) => item?.percentualFaltas != null);
    return {
      faltas, aulasTotal, complete,
      courseCount: courses.length,
      reportedCount: known.length,
      totalCount: totals.length,
      frequencyCount: known.filter((item) => item.source === "frequency").length,
      ...absenceEstimate(faltas, complete ? aulasTotal : null, complete)
    };
  }

  function calculateAnnual(firstSemester, secondSemester) {
    const first = finiteInput(firstSemester);
    const second = finiteInput(secondSemester);
    return first != null && second != null ? first * 0.4 + second * 0.6 : null;
  }

  function calculateRequiredSecondSemester(firstSemester, target = 7) {
    const first = finiteInput(firstSemester);
    const desired = finiteInput(target);
    return first != null && desired != null ? (desired - first * 0.4) / 0.6 : null;
  }

  const api = {
    calculateAnnual,
    calculateRequiredSecondSemester,
    createValue,
    getAnnualAverage,
    getAvailability,
    getCoursePerformance,
    getAttendanceMetrics,
    getGlobalAttendance,
    getSemester,
    getSemesterAssessments,
    getSemesterResult,
    normalizeKey,
    normalizeText,
    parseNumber
  };

  globalThis.InfoSigaaAcademicModel = api;

  if (typeof module !== "undefined") {
    module.exports = api;
  }
})();
