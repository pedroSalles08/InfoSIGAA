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
      consumo: margemFaltas == null || !limiteFaltas ? null : 100 * faltas / limiteFaltas,
      percentualFaltas: margemFaltas == null ? null : faltas / aulasTotal * 100,
      status: margemFaltas == null ? "unknown"
        : margemFaltas < 0 ? "critical" : margemFaltas === 0 ? "warning" : "ok"
    };
  }

  function getAttendanceMetrics(course) {
    const attendance = course?.attendance || {};
    const aulasMinistradas = count(attendance.aulasMinistradas);
    const aulasTotal = (attendance.unit == null || attendance.unit === "aulas")
      ? count(attendance.aulasTotal) || null : null;
    const faltasFrequencia = count(attendance.faltas);
    const faltasRegistradas = count(course?.summary?.faltas);
    const faltas = faltasFrequencia;
    if (aulasTotal == null && faltas == null && faltasRegistradas == null) return null;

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
      source: faltasFrequencia != null ? "frequency" : "",
      percentualCargaMinistrada: validTaught ? clampPercent(reported ?? aulasMinistradas / aulasTotal * 100) : null,
      presencaAtual: consistent && aulasMinistradas > 0 ? (aulasMinistradas - faltas) / aulasMinistradas * 100 : null,
      presencaFinalMaxima: consistent ? (aulasTotal - faltas) / aulasTotal * 100 : null,
      ...absenceEstimate(faltas, course.attendanceError || course.outsideCurrentList ? null : aulasTotal, consistent)
    };
  }

  function annualCourses(courses = []) {
    const year = Math.max(0, ...courses.map(c => Number(c.year) || 0));
    const unique = new Map();
    for (const course of courses) {
      if (course.year && Number(course.year) !== year) continue;
      const id = course.courseId || course;
      if (!unique.has(id) || unique.get(id).outsideCurrentList) unique.set(id, course);
    }
    return [...unique.values()];
  }

  function getGlobalAttendance(input = []) {
    const courses = annualCourses(input);
    const hasYear = courses.some(c => c.year);
    // Uma leitura sem ano continua visível na turma, fora do subtotal de um ano confirmado.
    const metrics = courses.map(c => hasYear && !c.year ? null : getAttendanceMetrics(c));
    const known = metrics.filter((item) => item?.faltas != null);
    const totals = metrics.filter((item) => item?.aulasTotal != null);
    const faltas = known.length ? known.reduce((sum, item) => sum + item.faltas, 0) : null;
    const aulasTotal = totals.length ? totals.reduce((sum, item) => sum + item.aulasTotal, 0) : null;
    // Uma carga ou contagem ausente não pode reduzir artificialmente o percentual.
    const frequencyCount = courses.filter((c, i) => metrics[i]?.faltas != null &&
      !c.attendanceError && !c.outsideCurrentList && !c.error).length;
    const covered = courses.length > 0 && frequencyCount === courses.length &&
      courses.every(c => !c.yearUnknown && !c.partialList);
    const comparable = covered && courses.every(c => !c.gradesPending && !c.refreshError) && metrics.every(m => m.faltasRegistradas != null);
    const complete = covered && metrics.every((item) => item?.percentualFaltas != null);
    const taught = complete && metrics.every(m => m.aulasMinistradas != null)
      ? metrics.reduce((sum, m) => sum + m.aulasMinistradas, 0) : null;
    return {
      faltas, aulasTotal, complete,
      aulasMinistradas: taught,
      aulasRestantes: taught == null ? null : aulasTotal - taught,
      progress: taught == null ? null : 100 * taught / aulasTotal,
      courseCount: courses.length,
      reportedCount: known.length,
      totalCount: totals.length,
      frequencyCount, covered,
      preservedCount: known.length - frequencyCount,
      pendingCount: courses.length - known.length,
      gradesDifference: comparable ? faltas - metrics.reduce((sum, m) => sum + m.faltasRegistradas, 0) : null,
      ...absenceEstimate(faltas, complete ? aulasTotal : null, complete)
    };
  }

  function attendanceDetails(details, faltas, year) {
    if (!Number.isSafeInteger(faltas) || faltas <= 0) return [];
    const unique = new Map();
    for (const item of details || []) {
      if (typeof item?.date !== "string" || !Number.isSafeInteger(item.faltas) || item.faltas <= 0) continue;
      const key = item.date.split("/").reverse().join("-");
      const date = new Date(key);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== key ||
          (year && !key.startsWith(year + "-"))) continue;
      // Sem identificador da chamada, só distinguimos linhas pela data e pela quantidade.
      unique.set(key + ":" + item.faltas, item);
    }
    const entries = [...unique.values()];
    return entries.reduce((sum, item) => sum + item.faltas, 0) <= faltas ? entries : [];
  }

  function attendanceTimeline(courses) {
    const lessons = [];
    const observations = [];
    const current = annualCourses(courses);
    const hasYear = current.some(c => c.year);
    for (const course of current) {
      if (hasYear && !course.year) continue;
      for (const item of course.attendanceHistory || []) observations.push({ ...item, course });
      const attendance = course.attendance;
      const unconfirmed = Boolean(attendance?.detailsUnconfirmed || course.attendanceError);
      for (const item of attendanceDetails(attendance?.details, attendance?.faltas, course.year)) {
        const key = item.date.split("/").reverse().join("-");
        lessons.push({ ...item, key, course, unconfirmed });
      }
    }
    lessons.sort((a, b) => a.key.localeCompare(b.key));
    observations.sort((a, b) => a.detectedAt.localeCompare(b.detectedAt));
    let cumulative = 0;
    for (const item of lessons) {
      cumulative += item.faltas;
      item.cumulative = cumulative;
    }
    return { lessons, observations, cumulative };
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
    annualCourses,
    attendanceDetails,
    attendanceTimeline,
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
