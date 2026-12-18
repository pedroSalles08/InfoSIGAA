(function () {
  "use strict";

  const BASE_URL = "https://sig.iffarroupilha.edu.br/sigaa/ava/index.jsf";
  const privacyStorage = globalThis.InfoSigaaPrivacyStorage || (
    typeof require === "function" ? require("./privacy-storage.js") : null
  );
  const STORAGE_KEY = privacyStorage?.DATA_KEY || "sigaa-grade-monitor:data:v4";
  const PORTAL_URL = "https://sig.iffarroupilha.edu.br/sigaa/portais/discente/discente.jsf";
  const MAX_COURSES = 30;
  const FREQUENCY_TIMEOUT_MS = 20_000;
  const SESSION_EXPIRED_CODE = "SIGAA_SESSION_EXPIRED";

  class SigaaSessionExpiredError extends Error {
    constructor() {
      super("A sessão do SIGAA expirou.");
      this.name = "SigaaSessionExpiredError";
      this.code = SESSION_EXPIRED_CODE;
    }
  }

  function isSessionExpiredError(error) {
    return error?.code === SESSION_EXPIRED_CODE;
  }

  function isAbortError(error) {
    return error?.name === "AbortError" || error?.code === "INFO_SIGAA_ABORTED";
  }

  function throwIfAborted(signal) {
    if (signal?.aborted) {
      const error = new Error("Atualização cancelada. Os dados anteriores foram preservados.");
      error.name = "AbortError";
      error.code = "INFO_SIGAA_ABORTED";
      throw error;
    }
  }

  function absoluteSigaaUrl(action) {
    const url = new URL(action || BASE_URL, BASE_URL);
    if (url.origin !== new URL(BASE_URL).origin || !url.pathname.startsWith("/sigaa/")) {
      throw new Error("Endereço inválido no formulário do SIGAA.");
    }
    return url.href;
  }

  function normalizeCourseText(value) {
    return globalThis.SigaaParser.normalizeText(value)
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getActivePageHtml(activePage) {
    const parts = [
      activePage?.html,
      ...(activePage?.frames || []).map((frame) => frame.html)
    ].filter(Boolean);

    return [...new Set(parts)].join("\n");
  }

  function courseMatchesIdentity(course, identity) {
    if (!course || !identity) {
      return false;
    }

    if (course.year && identity.year && course.year !== identity.year) return false;
    if (identity.code && course.code && identity.code !== course.code) return false;
    const courseName = normalizeCourseText(course.name);
    const identityName = normalizeCourseText(identity.name);
    if (courseName && identityName) return courseName === identityName;
    return Boolean(course.code && course.code === identity.code);
  }

  function mergeActiveAttendance(course, attendance, activeAttendance, activeCourse) {
    if (attendance || !activeAttendance || !courseMatchesIdentity(course, activeCourse)) {
      return attendance || null;
    }

    return activeAttendance;
  }

  async function fetchHtml(url, options) {
    const response = await fetch(url, {
      credentials: "include",
      cache: "no-store",
      redirect: "follow",
      ...options,
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        ...(options?.headers || {})
      }
    });

    const charset = response.headers?.get?.("content-type")?.match(/charset=["']?([\w-]+)/i)?.[1];
    const html = charset && /^(?:iso-8859-1|windows-1252)$/i.test(charset)
      ? new TextDecoder(charset).decode(await response.arrayBuffer())
      : await response.text();
    throwIfAborted(options?.signal);

    if (globalThis.SigaaParser.isAuthenticationPage(html, response.url, response.status)) {
      throw new SigaaSessionExpiredError();
    }

    if (!response.ok) {
      throw new Error(`SIGAA respondeu HTTP ${response.status}`);
    }

    return html;
  }

  function encodePayload(payload) {
    const body = new URLSearchParams();

    Object.entries(payload || {}).forEach(([key, value]) => {
      body.set(key, value == null ? "" : String(value));
    });

    return body;
  }

  async function submitForm(form, params, signal) {
    throwIfAborted(signal);
    if (!form) throw new Error("Formulário do SIGAA sem estado válido.");
    const { action, inputs } = form;
    const payload = { ...inputs, ...params };
    return fetchHtml(absoluteSigaaUrl(action), {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
      },
      body: encodePayload(payload),
      signal
    });
  }

  function postJsf(html, action, signal) {
    const form = globalThis.SigaaParser.extractJsfForm(html, action.formId);
    return submitForm(form, action.params, signal);
  }

  function normalizePrivacyContext(context) {
    return {
      incognito: Boolean(context?.incognito),
      mode: context?.incognito || context?.mode === privacyStorage.PUBLIC_MODE
        ? privacyStorage.PUBLIC_MODE
        : privacyStorage.PERSONAL_MODE
    };
  }

  async function loadStoredGrades(privacyContext) {
    return privacyStorage.loadData(normalizePrivacyContext(privacyContext));
  }

  async function saveStoredGrades(data, privacyContext, previousData) {
    return privacyStorage.saveData(normalizePrivacyContext(privacyContext), data, previousData);
  }

  function getCachedData(previousData) {
    return previousData?.ok && Array.isArray(previousData.courses) ? previousData : null;
  }

  function buildAuthenticationResult(previousData, attemptedAt) {
    const cachedData = getCachedData(previousData);

    return {
      ok: false,
      status: cachedData ? "session_expired" : "not_logged_in",
      attemptedAt,
      cachedData,
      message: cachedData
        ? "Sua sessão do SIGAA expirou. Faça login novamente para atualizar."
        : "Entre no SIGAA no navegador para atualizar os dados."
    };
  }

  function buildRefreshFailure(previousData, attemptedAt, status, message) {
    return {
      ok: false,
      status,
      attemptedAt,
      cachedData: getCachedData(previousData),
      message
    };
  }

  async function persistSuccessfulData(data, privacyContext, previousData) {
    const ownedData = privacyStorage.attachOwner(data);

    if (!privacyStorage.extractOwner(ownedData)) {
      throw new Error("Não foi possível confirmar a matrícula. Os dados anteriores foram preservados.");
    }

    const saved = await saveStoredGrades(ownedData, privacyContext, previousData);

    if (!saved) {
      throw new Error("Não foi possível salvar os dados atualizados.");
    }

    return ownedData;
  }

  function courseId(course) {
    return String(course?.courseId || course?.code || course?.name || course?.rawTitle || "").trim();
  }

  function collectionReceipt({
    attemptedAt,
    finishedAt = new Date().toISOString(),
    outcome,
    scope = "all",
    snapshotAt = "",
    comparisonBaseAt = "",
    updatedCourseIds = [],
    preservedCourseIds = [],
    comparableCourseIds = [],
    failedCourses = []
  }) {
    return {
      schemaVersion: 1,
      attemptedAt,
      finishedAt,
      outcome,
      scope,
      snapshotAt,
      comparisonBaseAt,
      updatedCourseIds,
      preservedCourseIds,
      comparableCourseIds,
      failedCourses
    };
  }

  function withCollectionReceipt(data, receipt) {
    return { ...data, collectionReceipt: receipt };
  }

  // Os campos JSF só vivem nesta navegação. O snapshot recebe exclusivamente courseFields.
  function prepareNavigation(parser, html, avaOnly = false) {
    const portal = avaOnly ? [] : parser.extractPortalCourses(html);
    const courses = portal.length ? portal : parser.extractCourses(html);
    const forms = new Map();
    for (const { formId } of courses) {
      if (!forms.has(formId)) forms.set(formId, parser.extractJsfForm(html, formId));
    }
    return {
      courses, forms, isPortal: Boolean(portal.length),
      usable: courses.length > 0 && [...forms.values()].every(Boolean)
    };
  }

  function courseFields(course, identity) {
    return {
      courseId: course.courseId,
      code: course.code || identity?.code || "",
      name: course.name || identity?.name || "",
      rawTitle: course.rawTitle || identity?.rawTitle || "",
      year: course.year || identity?.year || ""
    };
  }

  function verifyCourse(html, course, courses) {
    const identity = globalThis.SigaaParser.extractCurrentCourse(html);
    if (!courseMatchesIdentity(course, identity) ||
        courses.filter((item) => courseMatchesIdentity(item, identity)).length !== 1) {
      throw new Error("Não foi possível confirmar a turma retornada pelo SIGAA.");
    }
    return identity;
  }

  async function readFrequency(html, course, courses, signal, remember) {
    const parser = globalThis.SigaaParser;
    const action = parser.extractFrequencyAction(html);
    if (!action) throw new Error("O SIGAA não exibiu a opção Frequência.");
    // Uma aba lenta não deve consumir o prazo inteiro nem impedir a consulta a Ver Notas.
    const timeout = AbortSignal.timeout(FREQUENCY_TIMEOUT_MS);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const page = await postJsf(html, action, requestSignal);
      verifyCourse(page, course, courses);
      remember(parser.extractEnrollment(page));
      return { page, frequency: parser.parseFrequencyPage(page) };
    } catch (error) {
      throwIfAborted(signal);
      if (timeout.aborted) throw new Error("O SIGAA demorou para responder em Frequência.");
      throw error;
    }
  }

  async function readGrades(courseHtml, latestHtml, fields, courses, signal) {
    const parser = globalThis.SigaaParser;
    let menu = latestHtml;
    let action = parser.extractVerNotasAction(menu);
    if (!action && menu !== courseHtml) {
      menu = courseHtml;
      action = parser.extractVerNotasAction(menu);
    }
    if (!action) throw new Error("O SIGAA não exibiu a opção Ver Notas nesta disciplina.");
    const gradesHtml = await postJsf(menu, action, signal);
    verifyCourse(gradesHtml, fields, courses);
    const grades = parser.parseGradesPage(gradesHtml, fields);
    if (!grades.tableFound && !/sem notas|nenhuma nota|notas ainda n[ãa]o/i.test(parser.stripTags(gradesHtml))) {
      throw new Error("Não foi possível identificar a tabela de notas da turma.");
    }
    if (!courseMatchesIdentity(fields, grades.course)) throw new Error("As notas pertencem a outra turma.");
    const result = {
      ...grades.course,
      studentName: grades.studentName,
      enrollment: grades.enrollment,
      periods: grades.periods,
      performance: grades.performance || null,
      summary: grades.summary,
      updatedAt: new Date().toISOString()
    };
    if (!grades.hasGrades) {
      result.noGrades = true;
      result.noGradesReason = grades.tableFound ? "empty_table" : "missing_table";
      result.message = "Ainda não há notas lançadas para esta matéria.";
    }
    return { gradesHtml, result };
  }

  async function refreshAllGrades(activePage, requestedPrivacyContext, options = {}) {
    const parser = globalThis.SigaaParser;
    const signal = options.signal;
    const onProgress = typeof options.onProgress === "function" ? options.onProgress : () => {};
    const privacyContext = normalizePrivacyContext(requestedPrivacyContext);
    const previousData = await loadStoredGrades(privacyContext);
    const startedAt = new Date().toISOString();
    const requestedScope = ["all", "attendance"].includes(options.scope) ? options.scope : "auto";
    const quick = requestedScope === "attendance";
    const scope = quick ? "attendance" : "all";

    try {
      throwIfAborted(signal);
      onProgress({ phase: "verifying_session", completedCourses: 0, totalCourses: 0, currentCourseName: "" });
      const hasActiveSigaaPage =
        activePage?.html &&
        /^https:\/\/sig\.iffarroupilha\.edu\.br\/sigaa\//.test(activePage.url || "");

      if (hasActiveSigaaPage && parser.isAuthenticationPage(activePage.html, activePage.url, 200)) {
        return withCollectionReceipt(
          buildAuthenticationResult(previousData, startedAt),
          collectionReceipt({
            attemptedAt: startedAt,
            outcome: "failed", scope,
            snapshotAt: previousData?.updatedAt || "",
            failedCourses: [{ courseId: "", message: "A sessão do SIGAA expirou." }]
          })
        );
      }

      const activeHtml = hasActiveSigaaPage ? getActivePageHtml(activePage) : "";
      const activeGrades = requestedScope === "auto" && hasActiveSigaaPage
        ? parser.parseGradesPage(activePage.html, parser.extractCurrentCourse(activePage.html) || { rawTitle: activePage.title })
        : null;
      const activeAttendance = activeHtml ? parser.extractAttendance(activeHtml) : null;
      const activeCourse = activeHtml ? parser.extractCurrentCourse(activeHtml) : null;
      let indexHtml = hasActiveSigaaPage ? activePage.html : "";
      let initial = prepareNavigation(parser, indexHtml);
      if (!initial.usable) {
        const authenticated = await fetchHtml(BASE_URL, { signal });
        if (!activeGrades?.hasGrades) {
          indexHtml = authenticated;
          initial = prepareNavigation(parser, indexHtml);
        }
      }

      if (activeGrades?.hasGrades) {
        const updatedAt = new Date().toISOString();
        const currentCourse = {
          ...activeGrades.course,
          studentName: activeGrades.studentName,
          enrollment: activeGrades.enrollment,
          periods: activeGrades.periods,
          performance: activeGrades.performance,
          summary: activeGrades.summary,
          attendance: activeAttendance,
          updatedAt
        };
        const matchingPrevious = privacyStorage.getMatchingPrevious(previousData, { courses: [currentCourse] });
        const data = globalThis.SigaaSnapshot.mergeActiveCourse(
          matchingPrevious,
          currentCourse,
          updatedAt
        );

        throwIfAborted(signal);
        const savedData = await persistSuccessfulData(data, privacyContext, previousData);
        const savedIndex = globalThis.SigaaSnapshot.findCourseIndex?.(savedData.courses || [], currentCourse) ?? -1;
        const updatedId = courseId(savedData.courses?.[savedIndex] || currentCourse);
        const previousIndex = globalThis.SigaaSnapshot.findCourseIndex?.(matchingPrevious?.courses || [], currentCourse) ?? -1;
        const previousMatch = previousIndex >= 0 ? matchingPrevious.courses[previousIndex] : null;
        return withCollectionReceipt(savedData, collectionReceipt({
          attemptedAt: startedAt,
          finishedAt: updatedAt,
          outcome: matchingPrevious?.courses?.length > 1 ? "partial" : "complete",
          scope: "single_course",
          snapshotAt: savedData.updatedAt,
          comparisonBaseAt: matchingPrevious?.updatedAt || "",
          updatedCourseIds: updatedId ? [updatedId] : [],
          preservedCourseIds: (savedData.courses || []).map(courseId).filter((id) => id && id !== updatedId),
          comparableCourseIds: previousMatch && updatedId ? [updatedId] : []
        }));
      }

      const initialCourses = initial.courses;
      onProgress({
        phase: "collecting_courses",
        completedCourses: 0,
        totalCourses: Math.min(initialCourses.length, MAX_COURSES),
        currentCourseName: ""
      });

      if (initialCourses.length === 0 || initialCourses.length > MAX_COURSES) {
        const message = initialCourses.length > MAX_COURSES
          ? "A lista excede o limite da coleta. Abra as turmas do período atual no Portal do Discente."
          : "Não foi possível encontrar a lista de disciplinas. Abra o Portal do Discente e tente novamente.";
        return withCollectionReceipt(
          buildRefreshFailure(
            previousData,
            startedAt,
            "refresh_failed",
            message
          ),
          collectionReceipt({
            attemptedAt: startedAt,
            outcome: "failed", scope,
            snapshotAt: previousData?.updatedAt || "",
            failedCourses: [{ courseId: "", message }]
          })
        );
      }

      const results = [];
      const enrollments = new Set();
      const remember = (id) => { if (id) enrollments.add(id); };
      const activeEnrollment = parser.extractEnrollment(indexHtml);
      let needsFinalCheck = false;
      let navigation = initial;

      for (const initialCourse of initialCourses) {
        throwIfAborted(signal);
        if (enrollments.size > 1 || (activeEnrollment && enrollments.size && !enrollments.has(activeEnrollment))) break;
        onProgress({
          phase: "collecting_course",
          completedCourses: results.length,
          totalCourses: initialCourses.length,
          currentCourseName: initialCourse.name || initialCourse.rawTitle || "Disciplina"
        });
        try {
          const course = navigation.courses.find((item) => item.courseId === initialCourse.courseId);
          if (!course) throw new Error("Turma ausente na lista atual do SIGAA.");
          const courseHtml = await submitForm(navigation.forms.get(course.formId), course.params, signal);
          const identity = verifyCourse(courseHtml, course, initialCourses);
          remember(parser.extractEnrollment(courseHtml));
          const fields = courseFields(course, identity);
          let latestHtml = courseHtml;
          let attendance = mergeActiveAttendance(course, parser.extractAttendance(courseHtml), activeAttendance, activeCourse);
          let attendanceError = "";
          try {
            const { page, frequency } = await readFrequency(courseHtml, fields, initialCourses, signal, remember);
            latestHtml = page;
            if (frequency.faltas == null) throw new Error("Frequência sem total de faltas reconhecível.");
            attendance = { ...attendance, ...frequency, updatedAt: new Date().toISOString() };
          } catch (error) {
            if (quick || isSessionExpiredError(error) || isAbortError(error)) throw error;
            attendanceError = error.message;
          }

          if (quick) {
            if (!enrollments.size && !activeEnrollment && results.length < initialCourses.length - 1) {
              // No AVA pode não haver matrícula. Confirmar a sessão antes das demais turmas e no fim.
              const enrollment = parser.extractEnrollment(await fetchHtml(PORTAL_URL, { signal }));
              if (!enrollment) throw new Error("O portal não confirmou a matrícula.");
              remember(enrollment);
              needsFinalCheck = true;
            }
            results.push({ ...fields, attendance });
          } else {
            const { gradesHtml, result } = await readGrades(courseHtml, latestHtml, fields, initialCourses, signal);
            remember(result.enrollment);
            if (gradesHtml.includes("linkTurma")) latestHtml = gradesHtml;
            results.push({ ...result, attendance, ...(attendanceError ? { attendanceError } : {}) });
          }
          // O Portal tem um formulário por turma. No AVA o formTurma muda com a navegação.
          if (!initial.isPortal && results.length < initialCourses.length) {
            const next = prepareNavigation(parser, latestHtml, true);
            if (next.usable) navigation = next;
            else if (latestHtml !== courseHtml) navigation = prepareNavigation(parser, courseHtml, true);
          }
        } catch (error) {
          if (isSessionExpiredError(error) || isAbortError(error)) throw error;
          results.push({ ...courseFields(initialCourse), periods: [], summary: {}, error: error.message });
        }
      }

      throwIfAborted(signal);
      if (results.some((item) => !item.error) && (!enrollments.size || needsFinalCheck)) {
        // Uma aba aberta pode ser de outra sessão. Nunca deduzir a matrícula a partir do cache.
        const portal = await fetchHtml(PORTAL_URL, { signal });
        const finalEnrollment = parser.extractEnrollment(portal);
        if (!finalEnrollment) enrollments.clear();
        else remember(finalEnrollment);
      }
      if (results.every((item) => item.error) || enrollments.size !== 1 ||
          (activeEnrollment && !enrollments.has(activeEnrollment))) {
        const failed = results.every((item) => item.error);
        const message = !failed
          ? "Não foi possível confirmar uma única matrícula. Reabra o Portal do Discente e tente novamente."
          : quick
            ? "Não foi possível ler Frequência. Tente Atualizar tudo para consultar Ver Notas."
            : "Não foi possível atualizar nenhuma disciplina. Os dados anteriores foram preservados.";
        return withCollectionReceipt(
          buildRefreshFailure(previousData, startedAt, "refresh_failed", message),
          collectionReceipt({
            attemptedAt: startedAt, scope, outcome: "failed", snapshotAt: previousData?.updatedAt || "",
            failedCourses: results.map((course) => ({ courseId: courseId(course), message: course.error || message }))
          })
        );
      }

      const [enrollment] = enrollments;
      for (const course of results) course.enrollment = enrollment;
      const matchingPrevious = privacyStorage.getMatchingPrevious(previousData, { courses: results });
      const previousCourses = matchingPrevious?.courses || [];
      const updatedAt = new Date().toISOString();
      const courses = quick ? null : results.map((course) => {
        if (!course.error) return course;
        const previous = previousCourses.find((item) => item.courseId === course.courseId);
        return previous ? { ...previous, stale: true, refreshError: course.error } : course;
      });
      const data = quick
        ? globalThis.SigaaSnapshot.mergeAttendance(matchingPrevious, results, updatedAt)
        : globalThis.SigaaSnapshot.annotateChanges({
            ok: true, status: "ok", schemaVersion: 4, needsAcademicModelRefresh: false,
            updatedAt, courses, preferences: matchingPrevious?.preferences || {},
            errors: courses.filter((course) => course.error || course.refreshError || course.attendanceError).length,
            noGrades: courses.filter((course) => course.noGrades).length
          }, matchingPrevious);

      onProgress({
        phase: "saving", completedCourses: initialCourses.length,
        totalCourses: initialCourses.length, currentCourseName: ""
      });
      throwIfAborted(signal);
      const savedData = await persistSuccessfulData(data, privacyContext, previousData);
      const failedCourses = savedData.courses.filter((course) => course.attendanceError || (!quick && (course.error || course.refreshError)))
        .map((course) => ({ courseId: courseId(course), message: course.attendanceError || course.error || course.refreshError }));
      const updatedCourseIds = results.filter((course) => !course.error).map(courseId);
      const previousIds = new Set(previousCourses.map(courseId));
      return withCollectionReceipt(savedData, collectionReceipt({
        attemptedAt: startedAt, outcome: failedCourses.length ? "partial" : "complete", scope,
        snapshotAt: updatedAt, comparisonBaseAt: matchingPrevious?.updatedAt || "",
        updatedCourseIds,
        preservedCourseIds: previousCourses.map(courseId).filter((id) => !updatedCourseIds.includes(id)),
        comparableCourseIds: updatedCourseIds.filter((id) => previousIds.has(id)),
        failedCourses
      }));
    } catch (error) {
      if (isSessionExpiredError(error)) {
        return withCollectionReceipt(
          buildAuthenticationResult(previousData, startedAt),
          collectionReceipt({
            attemptedAt: startedAt,
            outcome: "failed", scope,
            snapshotAt: previousData?.updatedAt || "",
            failedCourses: [{ courseId: "", message: "A sessão do SIGAA expirou." }]
          })
        );
      }

      throw error;
    }
  }

  globalThis.SigaaFetcher = {
    BASE_URL,
    STORAGE_KEY,
    loadStoredGrades,
    refreshAllGrades,
    saveStoredGrades
  };
})();
