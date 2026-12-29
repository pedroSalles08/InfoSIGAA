(function () {
  "use strict";

  const academicModel = globalThis.InfoSigaaAcademicModel || (
    typeof require === "function" ? require("./academic-model.js") : null
  );
  const VALID_SEMESTER_FOCUS = new Set([0, 1, 2]);

  function normalizeText(value) {
    return String(value ?? "").replace(/\s+/g, " ").trim();
  }

  function normalizeSearchText(value) {
    return normalizeText(value)
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function normalizeSemesterFocus(value) {
    const focus = Number(value) || 0;
    return VALID_SEMESTER_FOCUS.has(focus) ? focus : 0;
  }

  function selectedYear(data) {
    return normalizeText(academicModel.annualCourses(data?.courses).map((course) => course?.year).find(Boolean)) ||
      String(new Date().getFullYear());
  }

  function semesterFocus(preferences, year) {
    return normalizeSemesterFocus(preferences?.semesterFocusByYear?.[year]);
  }

  function originalCourseTitle(course) {
    return normalizeText(
      course?.rawTitle ||
      [course?.code, course?.name].filter(Boolean).join(" - ") ||
      "Matéria"
    );
  }

  function toTitleCase(value) {
    const lowercaseWords = new Set(["a", "as", "com", "da", "das", "de", "do", "dos", "e", "em", "no", "nos"]);
    const romanNumeralPattern = /^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i;

    return normalizeText(value)
      .toLocaleLowerCase("pt-BR")
      .split(" ")
      .map((word, index) => {
        if (romanNumeralPattern.test(word)) return word.toLocaleUpperCase("pt-BR");
        if (index > 0 && lowercaseWords.has(word)) return word;
        return word.charAt(0).toLocaleUpperCase("pt-BR") + word.slice(1);
      })
      .join(" ");
  }

  function courseName(course) {
    const originalTitle = originalCourseTitle(course);
    const cleaned = originalTitle
      .replace(/^\s*\d{5,}\s*-\s*/, "")
      .replace(/\s*\(\s*\d+\s*h\s*\)\s*/gi, " ")
      .replace(/\s*-\s*Turma\s*:\s*.*$/i, "")
      .replace(/\s*\[[^\]]+\]\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const fallback = normalizeText(course?.name) || originalTitle;
    return toTitleCase(cleaned.length >= 2 ? cleaned : fallback);
  }

  function hasRecentChange(course) {
    return ["new", "changed", "removed"].includes(course?.recentChangeStatus || course?.changeStatus) ||
      Boolean(course?.changes?.length);
  }

  function hasAvailableValue(value) {
    return value?.availability === "available";
  }

  function availabilityText(value) {
    if (typeof value === "string") return normalizeText(value) || "Ainda não informado";
    if (value?.availability === "available") return normalizeText(value.value || value.rawValue);
    if (value?.availability === "not_exposed") return "Não disponível";
    return "Ainda não informado";
  }

  function isCommonSituation(value) {
    const normalized = normalizeSearchText(typeof value === "string" ? value : value?.value || value?.rawValue);
    return normalized === "cursando" || normalized === "matriculado";
  }

  function legacyGradeValue(grade) {
    return normalizeText(grade?.value || grade?.valor);
  }

  function legacyPeriodKey(period) {
    return normalizeSearchText(period?.name);
  }

  function legacyAssessments(course, semesterNumber) {
    const semesterKey = String(semesterNumber);
    return (course?.periods || [])
      .filter((period) => {
        const key = legacyPeriodKey(period);
        return key.includes(semesterKey) && key.includes("semestre");
      })
      .flatMap((period) => (period.grades || []).map((grade, index) => ({
        ...grade,
        sourceKey: grade.sourceKey || `legacy:${semesterNumber}:${index}`,
        label: normalizeText(grade.label || grade.sigla || "Nota"),
        fullName: normalizeText(grade.fullName || grade.nomeCompleto),
        value: legacyGradeValue(grade),
        availability: legacyGradeValue(grade) && !["-", "--"].includes(legacyGradeValue(grade))
          ? "available"
          : "not_informed",
        semesterNumber: Number(semesterNumber),
        semesterLabel: `${semesterNumber}º semestre`,
        sourceOrder: index
      })));
  }

  function legacyExam(course) {
    const grade = (course?.periods || [])
      .find((period) => legacyPeriodKey(period).includes("exame"))
      ?.grades?.find((item) => legacyGradeValue(item) && !["-", "--"].includes(legacyGradeValue(item)));
    if (!grade) return null;
    return {
      ...grade,
      sourceKey: grade.sourceKey || "legacy:exam",
      label: normalizeText(grade.label || grade.sigla || "Exame"),
      fullName: normalizeText(grade.fullName || grade.nomeCompleto),
      value: legacyGradeValue(grade),
      availability: "available"
    };
  }

  function resolveSemesterFocus(preferences, year, courses = []) {
    const preferred = semesterFocus(preferences, year);
    if (preferred) return preferred;
    const hasSecondSemesterData = academicModel.annualCourses(courses).some((course) => {
      const performance = academicModel.getCoursePerformance(course);
      const second = (performance.semesters || []).find((item) => Number(item.number) === 2);
      return hasAvailableValue(second?.result) || (second?.assessments || []).some(hasAvailableValue) ||
        legacyAssessments(course, 2).some(hasAvailableValue);
    });
    return hasSecondSemesterData ? 2 : 1;
  }

  function courseHasGrades(course) {
    if (course?.error || course?.noGrades) return false;
    const performance = academicModel.getCoursePerformance(course);
    return (performance.semesters || []).some((semester) =>
      hasAvailableValue(semester.result) || (semester.assessments || []).some(hasAvailableValue)
    ) || hasAvailableValue(performance.annual?.average) || hasAvailableValue(performance.exam) ||
      [1, 2].some((semesterNumber) => legacyAssessments(course, semesterNumber).some(hasAvailableValue));
  }

  function getFocusedAssessments(course, focus, limit = 5) {
    const normalizedFocus = normalizeSemesterFocus(focus);
    const semesters = [...(academicModel.getCoursePerformance(course).semesters || [])];
    const availableFrom = (semester) => (semester?.assessments || [])
      .filter(hasAvailableValue)
      .map((assessment, index) => ({
        ...assessment,
        semesterNumber: semester.number,
        semesterLabel: semester.label || `${semester.number}º semestre`,
        sourceOrder: index
      }));

    if (normalizedFocus) {
      const semester = semesters.find((item) => Number(item.number) === normalizedFocus);
      const assessments = availableFrom(semester);
      return (assessments.length ? assessments : legacyAssessments(course, normalizedFocus).filter(hasAvailableValue)).slice(0, limit);
    }

    const annualAssessments = semesters
      .sort((left, right) => Number(right.number) - Number(left.number))
      .flatMap((semester) => availableFrom(semester).reverse())
      .slice(0, limit);
    if (annualAssessments.length) return annualAssessments;
    return [2, 1]
      .flatMap((semesterNumber) => legacyAssessments(course, semesterNumber).filter(hasAvailableValue).reverse())
      .slice(0, limit);
  }

  function getCourseView(course, focus = 0) {
    const normalizedFocus = normalizeSemesterFocus(focus);
    const performance = academicModel.getCoursePerformance(course);
    const attendance = academicModel.getAttendanceMetrics(course);
    const state = course?.error
      ? "error"
      : course?.refreshError || course?.stale
        ? "stale"
        : course?.noGrades
          ? "no_grades"
          : "ok";

    return {
      course,
      name: courseName(course),
      originalTitle: originalCourseTitle(course),
      state,
      stateMessage: course?.refreshError || course?.error || course?.message || "",
      hasGrades: courseHasGrades(course),
      hasRecentChange: hasRecentChange(course),
      performance,
      attendance,
      focus: normalizedFocus,
      focusResult: normalizedFocus ? academicModel.getSemesterResult(course, normalizedFocus) : null,
      focusedAssessments: getFocusedAssessments(course, normalizedFocus),
      annualAverage: performance.annual?.average || null,
      annualResult: performance.annual?.result || null,
      situation: performance.annual?.situation || null,
      exam: hasAvailableValue(performance.exam) ? performance.exam : legacyExam(course) || performance.exam || null,
      unclassified: performance.unclassified || [],
      changes: course?.changes || []
    };
  }

  function courseMatchesFilter(view, filter) {
    if (filter === "with-absences") return view.attendance?.faltas > 0;
    if (filter === "limit") return view.attendance?.margemFaltas != null && view.attendance.margemFaltas <= 0;
    if (filter === "incomplete") return view.attendance?.percentualFaltas == null || Boolean(view.course.attendanceError);
    if (filter === "with-grades") return view.hasGrades;
    if (filter === "no-grades") return view.state === "no_grades" || (view.state === "ok" && !view.hasGrades && !view.course.gradesPending);
    if (filter === "changed") return view.hasRecentChange;
    if (filter === "errors") return Boolean(view.course.attendanceError) || view.state === "error" || view.state === "stale";
    return true;
  }

  function courseMatchesSearch(view, query) {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return true;
    const haystack = normalizeSearchText([
      view.name,
      view.originalTitle,
      view.course?.name,
      view.course?.code
    ].filter(Boolean).join(" "));
    return haystack.includes(normalizedQuery);
  }

  function filterCourses(courses, { filter = "all", query = "", order = "sigaa" } = {}) {
    const views = (courses || []).map((course) => getCourseView(course))
      .filter((view) => courseMatchesFilter(view, filter) && courseMatchesSearch(view, query));
    if (order === "absences" || order === "margin") {
      const key = order === "margin" ? "margemFaltas" : "faltas";
      views.sort((a, b) => {
        const left = a.attendance?.[key];
        const right = b.attendance?.[key];
        if (left == null || right == null) return Number(left == null) - Number(right == null);
        return order === "margin" ? left - right : right - left;
      });
    }
    return views.map((view) => view.course);
  }

  function attendanceOverview(courses, views) {
    const attendance = academicModel.getGlobalAttendance(courses || []);
    return {
      attendance,
      reportedAbsenceCourses: attendance.reportedCount,
      totalAbsences: attendance.faltas,
      calculableMargins: views.filter((view) => view.attendance?.margemFaltas != null).length
    };
  }

  function getOverview(courses, focus = 0) {
    const views = (courses || []).map((course) => getCourseView(course, focus));
    return {
      courses: views.length,
      withGrades: views.filter((view) => view.hasGrades).length,
      noGrades: views.filter((view) => view.state === "no_grades").length,
      errors: views.filter((view) => view.state === "error" || view.state === "stale").length,
      changes: views.filter((view) => view.hasRecentChange).length,
      changeItems: views.reduce((total, view) => total + view.changes.length, 0),
      annualAverages: views.filter((view) => hasAvailableValue(view.annualAverage)).length,
      semesterResults: focus
        ? views.filter((view) => hasAvailableValue(view.focusResult)).length
        : 0,
      ...attendanceOverview(courses, views)
    };
  }

  function collectChanges(courses, attendanceOnly = false) {
    const items = [];
    const seen = new Set();
    (courses || []).forEach((course) => {
      const changes = attendanceOnly ? [] : [...(course.changes || [])];
      if (course.frequencyChange) changes.push(course.frequencyChange);
      changes.forEach((change) => {
        const key = `${course.courseId || courseName(course)}:${change.field}:${change.currentValue}`;
        if (seen.has(key)) return;
        seen.add(key);
        items.push({ course: courseName(course), change });
      });
    });
    return items;
  }

  function courseKey(course) {
    return normalizeText(course?.courseId || course?.code || course?.name || course?.rawTitle);
  }

  function getCollectionView(data, receipt) {
    const courses = data?.courses || [];
    const attendanceOnly = receipt?.scope === "attendance";
    const changes = collectChanges(courses, attendanceOnly);
    if (!data) {
      if (receipt?.outcome === "failed" || receipt?.outcome === "cancelled") {
        return {
          state: receipt.outcome,
          tone: receipt.outcome === "failed" ? "danger" : "warning",
          headline: receipt.outcome === "failed" ? "A atualização falhou" : "A atualização foi cancelada",
          detail: "Primeira coleta necessária — nenhum snapshot acadêmico foi salvo.",
          changes: [],
          preservedCourses: [],
          failedCourses: receipt.failedCourses || []
        };
      }
      return {
        state: "empty",
        tone: "neutral",
        headline: "Primeira coleta necessária",
        detail: "Entre no SIGAA e atualize para carregar seus dados acadêmicos.",
        changes: [],
        preservedCourses: [],
        failedCourses: []
      };
    }

    if (!receipt) {
      return {
        state: "legacy",
        tone: "neutral",
        headline: "Dados anteriores disponíveis",
        detail: "Atualize para verificar a integridade da coleta e comparar mudanças.",
        changes,
        preservedCourses: [],
        failedCourses: []
      };
    }

    const updatedIds = new Set(receipt.updatedCourseIds || []);
    const preservedIds = new Set(receipt.preservedCourseIds || []);
    const preservedCourses = courses.filter((course) => preservedIds.has(courseKey(course)));
    const failedCourses = (receipt.failedCourses || []).map((failure) => ({
      ...failure,
      course: courses.find((course) => courseKey(course) === failure.courseId) || null
    }));
    const firstCollection = !receipt.comparisonBaseAt && !["failed", "cancelled"].includes(receipt.outcome);

    if (receipt.outcome === "failed" || receipt.outcome === "cancelled") {
      return {
        state: receipt.outcome,
        tone: receipt.outcome === "failed" ? "danger" : "warning",
        headline: receipt.outcome === "failed" ? "A atualização falhou" : "A atualização foi cancelada",
        detail: data.updatedAt
          ? "Os dados anteriores foram preservados e continuam identificados pela data."
          : "Nenhum dado acadêmico foi substituído.",
        changes: [],
        preservedCourses: courses,
        failedCourses
      };
    }

    const updatedCount = updatedIds.size;
    const total = courses.length;
    const partial = receipt.outcome === "partial" || (receipt.scope === "single_course" && updatedCount < total);
    const remainingAfterSingle = Math.max(0, total - updatedCount);
    const partialTail = receipt.scope === "single_course" && remainingAfterSingle > 0
      ? `${remainingAfterSingle} ${remainingAfterSingle === 1 ? "permanece com a coleta anterior" : "permanecem com a coleta anterior"}`
      : preservedCourses.length
      ? `${preservedCourses.length} ${preservedCourses.length === 1 ? "exibe dado anterior" : "exibem dados anteriores"}`
      : `${failedCourses.length} ${failedCourses.length === 1 ? "não pôde ser atualizada" : "não puderam ser atualizadas"}`;
    const unit = total === 1 ? "disciplina" : "disciplinas";
    const headline = partial && receipt.scope === "all" && courses.some(c => c.attendanceError || c.refreshError || c.yearUnknown)
      ? `Coleta parcial · Frequência em ${updatedCount} de ${total} · Confira as pendências abaixo.`
      : attendanceOnly
      ? `Frequência atualizada em ${updatedCount} de ${total} ${unit}.`
      : partial && updatedCount === total
      ? `Notas coletadas em ${total} ${unit}. Frequência indisponível em ${failedCourses.length}.`
      : partial
      ? `${updatedCount} ${updatedCount === 1 ? "disciplina atualizada" : "disciplinas atualizadas"}; ${partialTail}.`
      : total === 0
        ? "Coleta concluída, sem disciplinas disponíveis."
      : total === 1 ? "Uma disciplina foi atualizada." : `Todas as ${total} disciplinas foram atualizadas.`;
    const changedCourseCount = new Set(changes.map((item) => item.course)).size;
    const detail = firstCollection
      ? "Primeira coleta concluída — ainda não há comparação."
      : changes.length
        ? `${changes.length} ${changes.length === 1 ? "mudança" : "mudanças"} em ${changedCourseCount} ${changedCourseCount === 1 ? "disciplina" : "disciplinas"}.`
        : "Nenhuma mudança desde a coleta anterior.";
    return {
      state: receipt.outcome,
      tone: partial ? "warning" : "ok",
      headline,
      detail: attendanceOnly
        ? `Notas não consultadas. ${firstCollection || changes.length ? detail : "Sem novas diferenças confirmadas em Frequência."}`
        : detail,
      changes: firstCollection ? [] : changes,
      preservedCourses,
      failedCourses,
      comparisonBaseAt: receipt.comparisonBaseAt || ""
    };
  }

  const api = {
    availabilityText,
    collectChanges,
    courseHasGrades,
    courseKey,
    courseName,
    filterCourses,
    getCollectionView,
    getCourseView,
    getFocusedAssessments,
    getOverview,
    hasRecentChange,
    isCommonSituation,
    normalizeSearchText,
    normalizeSemesterFocus,
    originalCourseTitle,
    resolveSemesterFocus,
    selectedYear,
    semesterFocus
  };

  globalThis.InfoSigaaUiModel = api;
  if (typeof module !== "undefined") module.exports = api;
})();
