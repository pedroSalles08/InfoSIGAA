(function () {
  "use strict";

  function normalizeIdentityText(value) {
    return String(value || "")
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeGradeValue(value) {
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    return text === "--" || text === "-" ? "" : text;
  }

  function getGradeChangeType(previousValue, currentValue) {
    const previous = normalizeGradeValue(previousValue);
    const current = normalizeGradeValue(currentValue);

    if (!previous && current) {
      return "new";
    }

    if (previous && current && previous !== current) {
      return "changed";
    }

    if (previous && !current) {
      return "removed";
    }

    return "";
  }

  function flatGradeMap(course) {
    const map = new Map();

    function addAcademicValue(value) {
      if (value?.sourceKey) {
        map.set(`Academic:${value.sourceKey}`, normalizeGradeValue(value.value || value.rawValue || ""));
      }
    }

    (course?.performance?.semesters || []).forEach((semester) => {
      (semester.assessments || []).forEach(addAcademicValue);
      addAcademicValue(semester.result);
    });
    addAcademicValue(course?.performance?.annual?.average);
    addAcademicValue(course?.performance?.annual?.result);
    addAcademicValue(course?.performance?.annual?.situation);
    addAcademicValue(course?.performance?.exam);
    (course?.performance?.unclassified || []).forEach(addAcademicValue);

    (course?.periods || []).forEach((period) => {
      (period.grades || []).forEach((grade) => {
        map.set(`${period.name}:${grade.label}`, normalizeGradeValue(grade.value || grade.valor || ""));
      });
    });

    Object.entries(course?.summary || {}).forEach(([key, value]) => {
      map.set(`Resumo:${key}`, normalizeGradeValue(value));
    });

    return map;
  }

  function annotateCourseChanges(course, previousCourse, detectedAt) {
    if (!previousCourse || course.error || course.noGrades) {
      return {
        ...course,
        changeStatus: "unchanged",
        recentChangeStatus: "unchanged",
        changes: []
      };
    }

    const previousGrades = flatGradeMap(previousCourse);
    const changes = [];
    let courseChangeStatus = "unchanged";
    const recordLegacyChanges = !course.performance || !previousCourse.performance;
    function annotateAcademicValue(value, trackChange = true) {
      if (!value?.sourceKey) {
        return value;
      }

      const previousValue = previousGrades.get(`Academic:${value.sourceKey}`);
      const currentValue = normalizeGradeValue(value.value || value.rawValue || "");
      const changeType = trackChange && previousValue != null
        ? getGradeChangeType(previousValue, currentValue)
        : "";

      if (changeType) {
        changes.push({
          type: changeType,
          field: value.sourceKey,
          period: "",
          label: value.label,
          previousValue: normalizeGradeValue(previousValue),
          currentValue,
          detectedAt
        });

        if (changeType === "changed" || courseChangeStatus === "unchanged") {
          courseChangeStatus = changeType;
        }
      }

      return {
        ...value,
        changed: Boolean(changeType),
        changeType,
        previousValue: changeType ? normalizeGradeValue(previousValue) : "",
        changedAt: changeType ? detectedAt : ""
      };
    }

    const periods = (course.periods || []).map((period) => ({
      ...period,
      grades: (period.grades || []).map((grade) => {
        const key = `${period.name}:${grade.label}`;
        const previousValue = previousGrades.get(key);
        const currentValue = normalizeGradeValue(grade.value || grade.valor || "");
        const changeType = getGradeChangeType(previousValue, currentValue);

        const periodKey = normalizeIdentityText(period.name);
        if (changeType && recordLegacyChanges && periodKey.includes("semestre")) {
          changes.push({
            type: changeType,
            field: key,
            period: period.name,
            label: grade.label,
            previousValue: normalizeGradeValue(previousValue),
            currentValue,
            detectedAt
          });

          if (changeType === "changed" || courseChangeStatus === "unchanged") {
            courseChangeStatus = changeType;
          }
        }

        return {
          ...grade,
          changed: Boolean(changeType),
          changeType,
          previousValue: changeType ? normalizeGradeValue(previousValue) : "",
          changedAt: changeType ? detectedAt : ""
        };
      })
    }));
    const summary = { ...(course.summary || {}) };
    const summaryChanges = {};

    Object.entries(summary).forEach(([key, value]) => {
      const previousValue = previousGrades.get(`Resumo:${key}`);
      const currentValue = normalizeGradeValue(value);

      if (previousValue != null && normalizeGradeValue(previousValue) !== currentValue) {
        summaryChanges[key] = normalizeGradeValue(previousValue);
      }
    });

    const previousAbsences = previousGrades.get("Resumo:faltas");
    const currentAbsences = normalizeGradeValue(summary.faltas);
    const absenceChangeType = previousAbsences == null
      ? ""
      : getGradeChangeType(previousAbsences, currentAbsences);
    if (absenceChangeType) {
      changes.push({
        type: absenceChangeType,
        field: "summary:faltas",
        period: "",
        label: "Faltas em Ver Notas",
        previousValue: normalizeGradeValue(previousAbsences),
        currentValue: currentAbsences,
        detectedAt
      });
      if (absenceChangeType === "changed" || courseChangeStatus === "unchanged") {
        courseChangeStatus = absenceChangeType;
      }
    }

    const performance = course.performance ? {
      ...course.performance,
      semesters: (course.performance.semesters || []).map((semester) => ({
        ...semester,
        assessments: (semester.assessments || []).map((value) => annotateAcademicValue(value, true)),
        result: annotateAcademicValue(semester.result, true)
      })),
      annual: {
        ...(course.performance.annual || {}),
        average: annotateAcademicValue(course.performance.annual?.average, true),
        result: annotateAcademicValue(course.performance.annual?.result, false),
        situation: annotateAcademicValue(course.performance.annual?.situation, true)
      },
      exam: annotateAcademicValue(course.performance.exam, false),
      unclassified: (course.performance.unclassified || []).map((value) => annotateAcademicValue(value, false))
    } : course.performance;

    return {
      ...course,
      periods,
      performance,
      summary,
      summaryChanges,
      changes,
      changeStatus: courseChangeStatus,
      recentChangeStatus: courseChangeStatus,
      recentChangedAt: changes.length > 0 ? detectedAt : ""
    };
  }

  const model = globalThis.InfoSigaaAcademicModel || require("./academic-model.js");

  function compareAnnual(data, previous) {
    const total = model.getGlobalAttendance(data.courses);
    const year = data.courses.find(c => c.year)?.year;
    const sameYear = year && previous?.courses?.some(c => c.year === year);
    const baseline = sameYear ? previous.annualBaseline : null;
    const ids = JSON.stringify(data.courses.map(c => [c.year, c.courseId]).sort());
    const comparable = total.covered && baseline?.ids === ids;
    // Uma nova composição muda a base de comparação, mas mantém as mudanças já observadas.
    const annualHistory = sameYear ? [...(previous.annualHistory || [])] : [];
    if (comparable && baseline.faltas !== total.faltas) {
      annualHistory.push({ detectedAt: data.updatedAt, before: baseline.faltas, after: total.faltas });
    }
    return {
      ...data,
      annualHistory,
      annualDelta: comparable ? total.faltas - baseline.faltas : null,
      annualBaseline: total.covered ? { ids, faltas: total.faltas, at: data.updatedAt } : baseline
    };
  }

  function trackAttendance(course, previous, detectedAt) {
    const history = [...(previous?.attendanceHistory || [])];
    const change = course.frequencyChange;
    if (change) {
      history.push({ detectedAt, before: Number(change.previousValue), after: Number(change.currentValue) });
    }
    const attendance = course.attendance;
    if (course.attendanceError || attendance?.faltas == null) return { ...course, attendanceHistory: history };

    // As datas descrevem o total atual. Uma correção substitui a linha anterior.
    const old = previous?.attendance?.details || [];
    const current = model.attendanceDetails(attendance.details, attendance.faltas, course.year);
    if (!current.length) {
      const details = model.attendanceDetails(old, attendance.faltas, course.year);
      return { ...course, attendance: { ...attendance, details, detailsUnconfirmed: details.length > 0 },
        attendanceHistory: history };
    }
    const details = current.map(entry => {
      const match = old.find(item => item.date === entry.date && item.faltas === entry.faltas);
      return { ...entry, detectedAt: match?.detectedAt || (match && previous.attendance.updatedAt) || detectedAt };
    });
    return { ...course, attendance: { ...attendance, details }, attendanceHistory: history };
  }

  function frequencyChange(course, previous, detectedAt) {
    const before = previous?.attendance?.faltas;
    const after = course.attendance?.faltas;
    if (!Number.isFinite(before) || !Number.isFinite(after) || before === after) return null;
    return {
      type: "changed", field: "attendance:faltas", label: "Faltas em Frequência",
      previousValue: String(before), currentValue: String(after), detectedAt
    };
  }

  // Cada fonte tem sua própria data e pode falhar independentemente.
  function mergeCollection(previousData, results, updatedAt, quick) {
    const previous = indexPreviousCourses(previousData);
    const courses = results.map(result => {
      const candidate = previous.get(result.courseId);
      const old = candidate?.year === result.year ? candidate : null;
      previous.delete(result.courseId);
      const failed = result.error || result.attendanceError;
      const gradesFailed = result.error || result.gradesError;
      const base = quick || gradesFailed
        ? old || { ...result, periods: [], summary: {}, performance: null, gradesPending: true }
        : annotateCourseChanges(result, old, updatedAt);
      const next = { ...base, enrollment: result.enrollment, year: result.year,
        yearUnknown: !result.year, attendance: failed ? old?.attendance || result.attendance : result.attendance,
        frequencyChange: failed ? null : frequencyChange(result, old, updatedAt) };
      if (result.outsideCurrentList) next.outsideCurrentList = true;
      else delete next.outsideCurrentList;
      delete next.partialList;
      if (failed) next.attendanceError = failed;
      else delete next.attendanceError;
      if (!quick && gradesFailed) {
        next.refreshError = gradesFailed;
        next.stale = Boolean(old);
        next.changes = [];
        next.changeStatus = next.recentChangeStatus = "unchanged";
      }
      if ((quick || gradesFailed) && old?.error && !failed) {
        delete next.error;
        next.gradesPending = true;
      }
      return trackAttendance(next, old, updatedAt);
    });
    for (const course of previous.values()) {
      courses.push({ ...course, outsideCurrentList: true, frequencyChange: null,
        changes: quick ? course.changes : [], attendanceError: "Turma ausente na lista atual." });
    }
    const gradesRead = !quick && results.some(c => !c.error && !c.gradesError);
    return compareAnnual({
      ok: true, status: "ok", schemaVersion: 4, updatedAt,
      preferences: previousData?.preferences || {},
      source: quick ? "attendance" : "all",
      gradesUpdatedAt: gradesRead ? updatedAt : previousData?.gradesUpdatedAt ?? previousData?.updatedAt ?? "",
      needsAcademicModelRefresh: Boolean(!gradesRead && previousData?.needsAcademicModelRefresh),
      courses,
      errors: courses.filter(c => c.error || c.refreshError || c.attendanceError).length,
      noGrades: courses.filter(c => c.noGrades).length
    }, previousData);
  }

  function indexPreviousCourses(previousData) {
    const map = new Map();

    (previousData?.courses || []).forEach((course) => {
      map.set(course.courseId, course);
    });

    return map;
  }

  function annotateChanges(currentData, previousData) {
    const previousCourses = indexPreviousCourses(previousData);
    const detectedAt = currentData.updatedAt || new Date().toISOString();

    return compareAnnual({
      ...currentData,
      courses: (currentData.courses || []).map((course) => {
        const candidate = previousCourses.get(course.courseId);
        const previous = candidate?.year === course.year ? candidate : null;
        if (course.stale) return { ...course, frequencyChange: null, changes: [], changeStatus: "unchanged", recentChangeStatus: "unchanged" };
        const annotated = annotateCourseChanges(course, previous, detectedAt);
        return trackAttendance({ ...annotated, frequencyChange: frequencyChange(course, previous, detectedAt) },
          previous, detectedAt);
      })
    }, previousData);
  }

  function findUniqueMatchIndex(courses, predicate) {
    const matches = [];

    courses.forEach((course, index) => {
      if (predicate(course)) {
        matches.push(index);
      }
    });

    return matches.length === 1 ? matches[0] : -1;
  }

  function findCourseIndex(courses, currentCourse) {
    if (currentCourse?.courseId) {
      const exactIndex = courses.findIndex((course) => course.courseId === currentCourse.courseId && course.year === currentCourse.year);

      if (exactIndex >= 0) {
        return exactIndex;
      }
    }

    const code = normalizeIdentityText(currentCourse?.code);
    const year = normalizeIdentityText(currentCourse?.year);

    if (code && year) {
      const codeIndex = findUniqueMatchIndex(
        courses,
        (course) => normalizeIdentityText(course.code) === code && normalizeIdentityText(course.year) === year
      );

      if (codeIndex >= 0) {
        return codeIndex;
      }
    }

    const name = normalizeIdentityText(currentCourse?.name);

    if (name && year) {
      return findUniqueMatchIndex(
        courses,
        (course) => normalizeIdentityText(course.name) === name && normalizeIdentityText(course.year) === year
      );
    }

    return -1;
  }

  function mergeActiveCourse(previousData, currentCourse, updatedAt) {
    const detectedAt = updatedAt || new Date().toISOString();
    const hasPreviousSnapshot = Boolean(previousData?.ok && Array.isArray(previousData.courses));
    const previousCourses = hasPreviousSnapshot ? previousData.courses : [];
    const matchIndex = findCourseIndex(previousCourses, currentCourse);
    const courses = previousCourses.map((course) => ({
      ...course,
      frequencyChange: null,
      changes: [],
      changeStatus: "unchanged",
      recentChangeStatus: "unchanged",
      recentChangedAt: ""
    }));

    if (matchIndex >= 0) {
      const previousCourse = previousCourses[matchIndex];
      const stableCurrentCourse = {
        ...currentCourse,
        attendanceHistory: previousCourse.attendanceHistory,
        attendanceError: previousCourse.attendanceError,
        outsideCurrentList: previousCourse.outsideCurrentList,
        courseId: previousCourse.courseId || currentCourse.courseId,
        attendance: previousCourse.attendance?.faltas != null
          ? { ...previousCourse.attendance, ...currentCourse.attendance }
          : currentCourse.attendance
      };
      courses[matchIndex] = annotateCourseChanges(stableCurrentCourse, previousCourse, detectedAt);
    } else {
      courses.push({ ...annotateCourseChanges(currentCourse, null, detectedAt), partialList: true });
    }

    return {
      ...(hasPreviousSnapshot ? previousData : {}),
      ok: true,
      status: "ok",
      schemaVersion: 4,
      needsAcademicModelRefresh: false,
      updatedAt: detectedAt,
      source: "active-page",
      gradesUpdatedAt: detectedAt,
      courses,
      errors: courses.filter((course) => course.error).length,
      noGrades: courses.filter((course) => course.noGrades).length
    };
  }

  const api = {
    annotateChanges,
    findCourseIndex,
    mergeActiveCourse,
    mergeCollection,
    mergeAttendance: (previous, results, at) => mergeCollection(previous, results, at, true),
    normalizeGradeValue
  };

  globalThis.SigaaSnapshot = api;

  if (typeof module !== "undefined") {
    module.exports = api;
  }
})();
