(function () {
  "use strict";

  const PORTAL_URL = "https://sig.iffarroupilha.edu.br/sigaa/portais/discente/discente.jsf";
  const attendanceUi = globalThis.InfoSigaaAttendanceUi;
  const model = globalThis.InfoSigaaAcademicModel;
  const uiFormat = globalThis.InfoSigaaUiFormat;
  const uiModel = globalThis.InfoSigaaUiModel;
  const storage = globalThis.InfoSigaaPrivacyStorage;
  const elements = Object.fromEntries([
    "attendance-section", "attendance-overview", "attendance-filter", "course-order", "refresh-attendance", "grades-date",
    "last-attempt", "privacy-mode", "refresh", "cancel-refresh", "open-sigaa", "status",
    "collection-bulletin", "semester-focus", "course-search", "course-count", "focus-column-label", "courses"
  ].map((id) => [id, document.getElementById(id)]));

  let currentData = null;
  let collectionReceipt = null;
  let uiPreferences = { semesterFocusByYear: {} };
  let simulationSettings = { schemaVersion: 1, byYearAndCourse: {} };
  let privacyContext = null;
  let refreshTimer = null;
  let searchQuery = "";
  let expandedCourseId = "";
  let simulatorCourseId = "";
  let simulatorMode = "annual";
  let showAllChanges = false;
  const scenarioDrafts = new Map();

  function create(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== "") node.textContent = text;
    return node;
  }

  function setStatus(message = "", variant = "") {
    elements.status.hidden = !message;
    elements.status.textContent = message;
    elements.status.className = `status${variant ? ` ${variant}` : ""}`;
  }

  function formatNumber(value, digits = 1) {
    return uiFormat.formatNumber(value, digits);
  }

  function formatDate(value) {
    if (!value) return "data não disponível";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "data não disponível";
    return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  }

  function formatDateTime(value) {
    return value ? uiFormat.formatDateTime(value) : "";
  }

  function selectedYear() {
    return uiModel.selectedYear(currentData);
  }

  function focusSemester() {
    return uiModel.normalizeSemesterFocus(elements["semester-focus"].value) || 1;
  }

  function courseKey(course) {
    return uiModel.courseKey(course);
  }

  function getCourse(id) {
    return (currentData?.courses || []).find((course) => courseKey(course) === id) || null;
  }

  function availabilityNode(value, className = "") {
    const text = uiModel.availabilityText(value);
    const available = typeof value === "string" ? Boolean(value) : value?.availability === "available";
    return create("strong", `${className}${available ? "" : " unavailable"}`.trim(), text);
  }

  function changeValue(value) {
    return String(value || "").trim() || "Ainda não informado";
  }

  function renderBulletin() {
    const view = uiModel.getCollectionView(currentData, collectionReceipt);
    const bulletin = elements["collection-bulletin"];
    bulletin.className = `collection-bulletin tone-${view.tone}`;

    const summary = create("div", "bulletin-summary");
    const state = create("div", "bulletin-state");
    state.appendChild(create("span", "state-dot"));
    const stateCopy = create("div");
    stateCopy.append(create("h3", "", view.headline), create("p", "", view.detail));
    state.appendChild(stateCopy);

    const meta = create("div", "bulletin-meta");
    const timestamp = collectionReceipt?.finishedAt || collectionReceipt?.attemptedAt || currentData?.updatedAt;
    meta.append(create("strong", "", collectionReceipt ? "Última tentativa" : "Dados disponíveis"), create("p", "", formatDateTime(timestamp) || "Data não disponível"));
    if (view.comparisonBaseAt) {
      meta.append(create("strong", "", "Comparação"), create("p", "", `Desde ${formatDate(view.comparisonBaseAt)}`));
    }
    summary.append(state);
    if (timestamp) summary.append(meta);
    bulletin.replaceChildren(summary);

    const details = create("div", "bulletin-details");
    if (view.preservedCourses.length) {
      const preserved = create("ul", "preserved-list");
      view.preservedCourses.forEach((course) => {
        const timestamp = course.attendanceError || collectionReceipt?.scope === "attendance" ? course.attendance?.updatedAt : course.updatedAt;
        const date = timestamp ? ` · dados de ${formatDate(timestamp)}` : "";
        preserved.appendChild(create("li", "", `${uiModel.courseName(course)}${date}`));
      });
      details.appendChild(preserved);
    }
    const failedWithoutPreserved = view.failedCourses.filter((failure) =>
      !failure.course || !view.preservedCourses.some((course) => courseKey(course) === failure.courseId)
    );
    if (failedWithoutPreserved.length) {
      const failed = create("ul", "preserved-list");
      failedWithoutPreserved.forEach((failure) => {
        const name = failure.course ? uiModel.courseName(failure.course) : "Coleta";
        failed.appendChild(create("li", "", `${name} · ${failure.message || "atualização falhou"}`));
      });
      details.appendChild(failed);
    }

    const visibleChanges = showAllChanges ? view.changes : view.changes.slice(0, 5);
    if (visibleChanges.length) {
      const list = create("ul", "bulletin-list");
      const groupedChanges = new Map();
      visibleChanges.forEach((item) => {
        if (!groupedChanges.has(item.course)) groupedChanges.set(item.course, []);
        groupedChanges.get(item.course).push(item.change);
      });
      groupedChanges.forEach((changes, course) => {
        const item = create("li");
        const values = create("span", "change-values change-stack");
        changes.forEach((change) => values.appendChild(create("span", "", `${change.label || "Dado"}: ${changeValue(change.previousValue)} → ${changeValue(change.currentValue)}`)));
        item.append(create("strong", "", course), values);
        const button = create("button", "link-button", "Ir à disciplina");
        button.type = "button";
        const matchedCourse = (currentData?.courses || []).find((candidate) => uiModel.courseName(candidate) === course);
        button.dataset.jumpCourse = matchedCourse ? courseKey(matchedCourse) : "";
        item.appendChild(button);
        list.appendChild(item);
      });
      details.appendChild(list);
      if (view.changes.length > 5) {
        const more = create("button", "link-button bulletin-more", showAllChanges ? "Mostrar menos" : `Ver todas as ${view.changes.length} mudanças`);
        more.type = "button";
        more.dataset.toggleChanges = "true";
        details.appendChild(more);
      }
    }
    if (details.childElementCount) bulletin.appendChild(details);
  }

  function rowState(course, view) {
    if (course.attendanceError && !course.error && collectionReceipt?.outcome !== "failed") {
      return { text: course.attendance?.faltas != null ? "Frequência anterior" : "Falha em Frequência", tone: "warning", className: "has-exception" };
    }
    const receiptFailed = collectionReceipt?.outcome === "failed" ||
      (collectionReceipt?.failedCourses || []).some((item) => item.courseId && item.courseId === courseKey(course));
    const preserved = collectionReceipt?.preservedCourseIds?.includes(courseKey(course)) || view.state === "stale";
    if (receiptFailed || view.state === "error") {
      const date = collectionReceipt?.scope === "attendance" ? course.attendance?.updatedAt : course.updatedAt;
      const age = date ? ` · dados de ${formatDate(date)}` : "";
      return { text: `Atualização falhou${age}`, tone: "danger", className: "has-error" };
    }
    if (preserved) return { text: `Dados de ${formatDate(course.updatedAt)}`, tone: "warning", className: "has-exception" };
    if (course.frequencyChange || (collectionReceipt?.scope !== "attendance" && view.hasRecentChange)) return { text: "Mudança", tone: "change", className: "" };
    const situation = uiModel.availabilityText(view.situation);
    if (view.situation?.availability === "available" && !uiModel.isCommonSituation(view.situation)) {
      return { text: situation, tone: "", className: "" };
    }
    return { text: "", tone: "", className: "" };
  }

  function rowMetric(label, value, primary = false) {
    const cell = create("span", `row-value${primary ? " primary" : ""}`);
    cell.append(create("small", "", label), availabilityNode(value));
    cell.setAttribute("aria-label", `${label}: ${uiModel.availabilityText(value)}`);
    return cell;
  }

  function factRow(label, value) {
    const row = create("div", "fact-row");
    row.append(create("span", "", label), availabilityNode(value));
    return row;
  }

  function semesterByNumber(performance, number) {
    return (performance?.semesters || []).find((semester) => Number(semester.number) === Number(number)) || {
      number,
      label: `${number}º semestre`,
      assessments: [],
      result: null
    };
  }

  function renderCourseDetail(course, view, detailId) {
    const detail = create("div", "course-detail");
    detail.id = detailId;
    detail.setAttribute("role", "region");
    detail.setAttribute("aria-label", `Detalhes de ${view.name}`);
    const inner = create("div", "detail-inner");
    const state = rowState(course, view);
    if (!course.attendanceError && (state.tone === "warning" || state.tone === "danger")) {
      const message = state.tone === "danger"
        ? `${state.text}. ${view.stateMessage || "Os dados anteriores foram preservados quando disponíveis."}`
        : `${state.text}. ${view.stateMessage || "Esta disciplina não foi substituída pela coleta mais recente."}`;
      inner.appendChild(create("p", "course-notice", message));
    }

    const attendanceColumn = create("div", "detail-section");
    attendanceColumn.append(create("p", "detail-label", "Faltas por fonte"), attendanceUi.detail(view, simulationSettings.attendanceMode));
    const performance = view.performance;
    const focus = focusSemester();
    const other = focus === 1 ? 2 : 1;
    const focusedSemester = semesterByNumber(performance, focus);
    const otherSemester = semesterByNumber(performance, other);
    const performanceColumn = create("div", "detail-section");
    performanceColumn.appendChild(create("p", "detail-label", `Avaliações do ${focus}º semestre`));
    const assessments = create("div", "assessment-list");
    if (course.gradesPending) {
      assessments.appendChild(create("p", "empty-state", "Use Atualizar tudo para consultar as notas."));
    } else if (!(focusedSemester.assessments || []).length) {
      assessments.appendChild(create("p", "empty-state", "Nenhuma avaliação informada para este semestre."));
    } else {
      focusedSemester.assessments.forEach((assessment) => {
        const row = create("div", "assessment-row");
        row.append(create("span", "", assessment.fullName || assessment.label || "Avaliação"), availabilityNode(assessment));
        assessments.appendChild(row);
      });
    }
    performanceColumn.appendChild(assessments);
    const result = create("div", "focus-result");
    result.appendChild(factRow(`Resultado informado do ${focus}º semestre`, focusedSemester.result));
    performanceColumn.appendChild(result);

    const factsColumn = create("div", "detail-section");
    factsColumn.appendChild(create("p", "detail-label", "Referências do SIGAA"));
    factsColumn.append(
      factRow(`Resultado informado do ${other}º semestre`, otherSemester.result),
      factRow("Média anual no SIGAA", view.annualAverage),
      factRow("Situação no SIGAA", view.situation)
    );
    if (view.exam && view.exam.availability !== "not_exposed") {
      factsColumn.appendChild(factRow("Nota do exame no SIGAA", view.exam));
    }
    const simulate = create("button", "simulate-button", simulatorCourseId === courseKey(course) ? "Fechar simulação" : "Simular");
    simulate.type = "button";
    simulate.dataset.simulateCourse = courseKey(course);
    factsColumn.appendChild(simulate);
    inner.append(attendanceColumn, performanceColumn, factsColumn);
    detail.appendChild(inner);
    if (simulatorCourseId === courseKey(course)) detail.appendChild(renderSimulator(course, view));
    return detail;
  }

  function settingsKey(course) {
    return `${selectedYear()}:${courseKey(course)}`;
  }

  function courseSettings(course) {
    return simulationSettings.byYearAndCourse[settingsKey(course)] || {
      composition: "simple",
      target: 7,
      weightsBySourceKey: {}
    };
  }

  function draftFor(course) {
    const key = courseKey(course);
    if (!scenarioDrafts.has(key)) scenarioDrafts.set(key, { values: {}, hypotheticals: [] });
    return scenarioDrafts.get(key);
  }

  async function saveCourseSettings(course, patch) {
    const key = settingsKey(course);
    simulationSettings = {
      ...simulationSettings,
      byYearAndCourse: {
        ...simulationSettings.byYearAndCourse,
        [key]: { ...courseSettings(course), ...patch }
      }
    };
    const saved = await storage.saveSimulationSettings(privacyContext, simulationSettings);
    if (!saved) throw new Error("Não foi possível salvar a configuração da simulação.");
  }

  function simulatorHeader(course) {
    const header = create("div", "simulator-header");
    const copy = create("div");
    copy.append(create("h3", "", `Simulação · ${uiModel.courseName(course)}`), create("p", "", "Hipóteses não alteram os dados coletados."));
    const modes = create("div", "simulator-modes");
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", "Tipo de simulação");
    [["annual", "Média anual"], ["assessments", "Avaliações"]].forEach(([mode, label]) => {
      const button = create("button", simulatorMode === mode ? "active" : "", label);
      button.type = "button";
      button.dataset.simulatorMode = mode;
      button.setAttribute("aria-pressed", String(simulatorMode === mode));
      modes.appendChild(button);
    });
    header.append(copy, modes);
    return header;
  }

  function parseDecimal(value) {
    const text = String(value || "").trim();
    if (!text) return null;
    const number = Number(text.replace(",", "."));
    return Number.isFinite(number) ? number : null;
  }

  function updateAnnualOutput(root, course) {
    const output = root.querySelector("[data-annual-output]");
    const first = model.getSemesterResult(course, 1)?.numericValue;
    const target = parseDecimal(root.querySelector("[data-simulation-target]")?.value);
    if (first == null) {
      output.textContent = "O SIGAA ainda não informou o resultado do 1º semestre.";
      return;
    }
    if (target == null || target < 0 || target > 10) {
      output.textContent = "Informe uma meta da simulação entre 0 e 10.";
      return;
    }
    const required = model.calculateRequiredSecondSemester(first, target);
    output.textContent = required <= 0
      ? `A meta ${formatNumber(target)} já seria atingida neste cenário com o resultado informado de S1.`
      : required > 10
        ? `Para atingir a meta ${formatNumber(target)} neste cenário, S2 precisaria ser ${formatNumber(required)}, acima de 10.`
        : `Para atingir a meta ${formatNumber(target)} neste cenário, S2 precisaria ser ${formatNumber(required)}.`;
  }

  function renderAnnualSimulator(course) {
    const settings = courseSettings(course);
    const form = create("form", "simulation-form");
    form.dataset.annualForm = courseKey(course);
    const grid = create("div", "simulation-grid");
    const firstLabel = create("label");
    firstLabel.append(create("span", "", "Resultado informado do 1º semestre"), create("small", "source-tag", "Do SIGAA"));
    const firstInput = create("input");
    const first = model.getSemesterResult(course, 1)?.numericValue;
    firstInput.value = first == null ? "" : formatNumber(first);
    firstInput.readOnly = true;
    firstLabel.appendChild(firstInput);
    const targetLabel = create("label");
    targetLabel.appendChild(create("span", "", "Meta da simulação"));
    const targetInput = create("input");
    targetInput.inputMode = "decimal";
    targetInput.value = formatNumber(settings.target);
    targetInput.dataset.simulationTarget = "true";
    targetLabel.appendChild(targetInput);
    grid.append(firstLabel, targetLabel);
    const output = create("output", "simulation-output");
    output.dataset.annualOutput = "true";
    form.append(grid, output, create("p", "simulation-note", "Cálculo do InfoSIGAA: S1 × 40% + S2 × 60%. O resultado informado de S1 pode mudar no SIGAA."));
    queueMicrotask(() => updateAnnualOutput(form, course));
    return form;
  }

  function scenarioEntries(course, view) {
    const semester = semesterByNumber(view.performance, focusSemester());
    const draft = draftFor(course);
    const official = (semester.assessments || []).filter((item) => item.availability === "available").map((item) => ({
      sourceKey: item.sourceKey,
      label: item.fullName || item.label || "Avaliação",
      original: item.numericValue,
      value: Object.prototype.hasOwnProperty.call(draft.values, item.sourceKey) ? draft.values[item.sourceKey] : item.numericValue,
      hypothetical: Object.prototype.hasOwnProperty.call(draft.values, item.sourceKey)
    }));
    return official.concat(draft.hypotheticals.map((item) => ({
      ...item,
      value: Object.prototype.hasOwnProperty.call(draft.values, item.sourceKey) ? draft.values[item.sourceKey] : item.value
    })));
  }

  function calculateScenario(root) {
    const output = root.querySelector("[data-scenario-output]");
    const rows = [...root.querySelectorAll("[data-scenario-row]")];
    const type = root.querySelector("[data-composition]")?.value || "simple";
    const target = parseDecimal(root.querySelector("[data-scenario-target]")?.value);
    const values = rows.map((row) => parseDecimal(row.querySelector("[data-scenario-value]")?.value));
    const weights = rows.map((row) => parseDecimal(row.querySelector("[data-scenario-weight]")?.value));
    const blankIndexes = values.map((value, index) => value == null ? index : -1).filter((index) => index >= 0);
    if (!rows.length) {
      output.textContent = "Adicione uma avaliação para montar o cenário.";
      return;
    }
    if (target == null || target < 0 || target > 10) {
      output.textContent = "Informe uma meta da simulação entre 0 e 10.";
      return;
    }
    if (values.some((value, index) => value == null ? rows[index].querySelector("[data-scenario-value]").value.trim() : value < 0 || value > 10)) {
      output.textContent = "Use valores de avaliação entre 0 e 10.";
      return;
    }
    if (type === "weighted" && (!weights.reduce((sum, weight) => sum + weight, 0) || weights.some((weight) => weight == null || weight < 0))) {
      output.textContent = "Informe pesos válidos para a média ponderada.";
      return;
    }
    if (blankIndexes.length === 1 && target != null) {
      const blank = blankIndexes[0];
      const knownSum = values.reduce((sum, value) => sum + (value ?? 0), 0);
      const weightedKnown = values.reduce((sum, value, index) => sum + (value ?? 0) * weights[index], 0);
      const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
      if (type === "weighted" && !weights[blank]) {
        output.textContent = "Informe um peso maior que zero para a próxima avaliação.";
        return;
      }
      const required = type === "sum"
        ? target - knownSum
        : type === "weighted"
          ? (target * weightTotal - weightedKnown) / weights[blank]
          : target * values.length - knownSum;
      output.textContent = required <= 0
        ? "A meta já seria atingida com zero na avaliação em branco."
        : `Para atingir a meta ${formatNumber(target)} neste cenário, a avaliação em branco precisaria ser ${formatNumber(required, 2)}${required > 10 ? ", acima de 10" : ""}.`;
      return;
    }
    if (blankIndexes.length) {
      output.textContent = "Preencha os valores do cenário para calcular o resultado.";
      return;
    }
    const sum = values.reduce((total, value) => total + value, 0);
    const result = type === "sum"
      ? sum
      : type === "weighted"
        ? values.reduce((total, value, index) => total + value * weights[index], 0) / weights.reduce((total, weight) => total + weight, 0)
        : sum / values.length;
    output.textContent = `Cálculo do InfoSIGAA neste cenário: ${formatNumber(result, 2)}.`;
  }

  function renderAssessmentSimulator(course, view) {
    const settings = courseSettings(course);
    const form = create("form", "simulation-form");
    form.dataset.scenarioForm = courseKey(course);
    const controls = create("div", "simulation-grid");
    const compositionLabel = create("label");
    compositionLabel.appendChild(create("span", "", "Composição usada neste cenário"));
    const composition = create("select");
    composition.dataset.composition = "true";
    [["simple", "Média simples"], ["weighted", "Média ponderada"], ["sum", "Soma"]].forEach(([value, label]) => composition.appendChild(new Option(label, value)));
    composition.value = settings.composition;
    compositionLabel.appendChild(composition);
    const targetLabel = create("label");
    targetLabel.appendChild(create("span", "", "Meta da simulação"));
    const target = create("input");
    target.inputMode = "decimal";
    target.value = formatNumber(settings.target);
    target.dataset.scenarioTarget = "true";
    targetLabel.appendChild(target);
    controls.append(compositionLabel, targetLabel);
    form.appendChild(controls);

    const list = create("div", "scenario-assessments");
    scenarioEntries(course, view).forEach((entry) => {
      const row = create("div", "scenario-row");
      row.dataset.scenarioRow = entry.sourceKey;
      const name = create("div");
      name.append(create("strong", "", entry.label), create("div", `source-tag${entry.hypothetical ? " hypothesis" : ""}`, entry.hypothetical ? "Hipótese neste cenário" : "Do SIGAA"));
      const valueLabel = create("label");
      valueLabel.appendChild(create("span", "", "Valor"));
      const input = create("input");
      input.inputMode = "decimal";
      input.value = entry.value == null ? "" : String(entry.value).replace(".", ",");
      input.dataset.scenarioValue = entry.sourceKey;
      input.dataset.originalValue = entry.original == null ? "" : String(entry.original);
      valueLabel.appendChild(input);
      const weightLabel = create("label", "weight-field");
      weightLabel.hidden = settings.composition !== "weighted";
      weightLabel.appendChild(create("span", "", "Peso"));
      const weight = create("input");
      weight.inputMode = "decimal";
      weight.value = String(settings.weightsBySourceKey[entry.sourceKey] ?? 1).replace(".", ",");
      weight.dataset.scenarioWeight = entry.sourceKey;
      weightLabel.appendChild(weight);
      row.append(name, valueLabel, weightLabel);
      list.appendChild(row);
    });
    form.appendChild(list);
    const reset = create("button", "secondary-button", "Descartar hipóteses");
    reset.type = "button";
    reset.dataset.resetScenario = courseKey(course);
    const add = create("button", "secondary-button", "Adicionar próxima avaliação");
    add.type = "button";
    add.dataset.addHypothetical = courseKey(course);
    const output = create("output", "simulation-output");
    output.dataset.scenarioOutput = "true";
    form.append(add, reset, output, create("p", "simulation-note", `Composição usada neste cenário: ${composition.options[composition.selectedIndex].text.toLocaleLowerCase("pt-BR")}. O InfoSIGAA não obteve essa fórmula do SIGAA.`));
    queueMicrotask(() => calculateScenario(form));
    return form;
  }

  function renderSimulator(course, view) {
    const simulator = create("section", "simulator");
    simulator.dataset.simulator = courseKey(course);
    simulator.appendChild(simulatorHeader(course));
    const body = create("div", "simulator-body");
    body.appendChild(simulatorMode === "annual" ? renderAnnualSimulator(course) : renderAssessmentSimulator(course, view));
    simulator.appendChild(body);
    return simulator;
  }

  function renderCourses() {
    const courses = currentData?.courses || [];
    const filtered = uiModel.filterCourses(courses, {
      query: searchQuery, filter: elements["attendance-filter"].value, order: elements["course-order"].value
    });
    elements["course-count"].textContent = filtered.length === courses.length
      ? `${courses.length} ${courses.length === 1 ? "disciplina" : "disciplinas"}`
      : `${filtered.length} de ${courses.length}`;
    elements["focus-column-label"].textContent = `Resultado S${focusSemester()}`;
    const fragment = document.createDocumentFragment();
    filtered.forEach((course, index) => {
      const id = courseKey(course);
      const view = uiModel.getCourseView(course, focusSemester());
      const state = rowState(course, view);
      const item = create("article", `course-item ${state.className}`.trim());
      item.dataset.courseId = id;
      const detailId = `course-detail-${index}`;
      const row = create("button", "course-row");
      row.type = "button";
      row.dataset.toggleCourse = id;
      row.setAttribute("aria-expanded", String(expandedCourseId === id));
      row.setAttribute("aria-controls", detailId);
      const name = create("span", "course-name");
      name.append(create("strong", "", view.name));
      if (course.code) name.appendChild(create("span", "course-code", String(course.code)));
      row.append(
        name,
        attendanceUi.comparison(view, simulationSettings.attendanceMode),
        rowMetric(`Resultado S${focusSemester()}`, view.focusResult, true),
        rowMetric("Média anual no SIGAA", view.annualAverage),
        create("span", `row-state ${state.tone}`.trim(), state.text)
      );
      const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      chevron.setAttribute("viewBox", "0 0 24 24");
      chevron.setAttribute("aria-hidden", "true");
      chevron.setAttribute("class", "chevron");
      chevron.innerHTML = '<path fill="currentColor" d="m7.4 8.6 4.6 4.6 4.6-4.6L18 10l-6 6-6-6 1.4-1.4Z"/>';
      row.appendChild(chevron);
      item.appendChild(row);
      if (expandedCourseId === id) item.appendChild(renderCourseDetail(course, view, detailId));
      fragment.appendChild(item);
    });
    elements.courses.replaceChildren(fragment);
    if (courses.length && !filtered.length) {
      const empty = create("div", "empty-state");
      empty.append(create("strong", "", "Nenhuma disciplina encontrada"), create("span", "", "Tente outro nome, código ou filtro."));
      elements.courses.appendChild(empty);
    }
  }

  function renderAttendanceHistory(courses, total, annual) {
    const content = document.getElementById("history-content");
    content.replaceChildren();
    if (!courses.length) return;
    const { lessons, observations, cumulative } = model.attendanceTimeline(courses);
    const note = text => content.append(create("p", "", text));
    if (annual && total.consumo != null && total.progress != null) {
      note(`Aulas ministradas · ${formatNumber(total.progress)}% da carga anual. Faltas · ${formatNumber(total.consumo)}% do limite.`);
    }
    if (lessons.length) {
      content.append(create("h3", "", "Por data da aula"));
      note(`Acumulado de ${cumulative} faltas com data informada. O total da chamada pode incluir outras faltas.`);
      const list = create("ol");
      for (const entry of lessons) {
        const detected = entry.detectedAt ? ` · Detecção em ${formatDateTime(entry.detectedAt)}` : "";
        const status = entry.unconfirmed ? " · Data anterior, não reconfirmada" : "";
        const row = create("li");
        row.append(create("strong", "", `${entry.date} · ${uiModel.courseName(entry.course)}`),
          create("span", "", `+${entry.faltas} · Acumulado ${entry.cumulative}${detected}${status}`));
        list.append(row);
      }
      content.append(list);
    } else {
      note("A chamada não informou datas de faltas.");
    }
    content.append(create("h3", "", "Mudanças por data de detecção"));
    note("Diferenças entre consultas. Não são faltas adicionais nem indicam o dia da aula.");
    const list = create("ol");
    function addChange(change, name) {
      const row = create("li");
      const delta = change.after - change.before;
      row.append(create("strong", "", `${formatDateTime(change.detectedAt)} · ${name}`),
        create("span", "", `${change.before} → ${change.after} (${delta > 0 ? "+" : ""}${delta})`));
      list.append(row);
    }
    if (annual) {
      for (const item of currentData.annualHistory || []) addChange(item, "Total anual");
    }
    for (const item of observations) addChange(item, uiModel.courseName(item.course));
    if (list.childElementCount) content.append(list);
    else note("Ainda não há mudanças entre consultas comparáveis.");
  }

  function renderAll() {
    const focus = uiModel.resolveSemesterFocus(uiPreferences, selectedYear(), currentData?.courses || []);
    elements["semester-focus"].value = String(focus);
    const attemptAt = collectionReceipt?.attemptedAt || currentData?.updatedAt;
    const formattedAttempt = formatDateTime(attemptAt);
    elements["last-attempt"].textContent = formattedAttempt
      ? `${collectionReceipt ? "Tentativa" : "Dados"} em ${formattedAttempt}`
      : "Nenhuma coleta";
    const courses = currentData?.courses || [];
    document.querySelector(".courses-section").hidden = !courses.length;
    elements["attendance-section"].hidden = !courses.length;
    const mode = simulationSettings.attendanceMode;
    const component = mode === "component";
    document.getElementById("absence-column").textContent = component ? "Faltas · margem estimada" : "Faltas na chamada";
    for (const option of document.querySelectorAll('option[value="margin"], option[value="limit"]')) {
      option.hidden = option.disabled = !component;
      if (!component && option.selected) option.parentElement.selectedIndex = 0;
    }
    attendanceUi.summary(elements["attendance-overview"], courses, mode, currentData, true);
    const total = model.getGlobalAttendance(courses);
    renderAttendanceHistory(courses, total, mode === "annual");
    const input = document.getElementById("extra-absences");
    const output = document.getElementById("projection-result");
    document.getElementById("absence-projection").hidden = mode !== "annual" || !total.complete;
    const maxExtra = total.aulasRestantes ?? (total.aulasTotal - total.faltas);
    input.max = total.complete ? String(maxExtra) : "";
    input.value = "0";
    input.oninput = () => {
      const extra = input.valueAsNumber;
      if (!Number.isSafeInteger(extra) || extra < 0 || extra > maxExtra) {
        output.textContent = maxExtra === 0 ? "Não restam aulas para simular."
          : `Informe um número inteiro de 0 a ${maxExtra}.`;
        return;
      }
      output.textContent = `Projeção de ${total.faltas + extra} faltas · ${attendanceUi.margin(total.margemFaltas - extra)}`;
    };
    if (mode === "annual" && total.complete) input.oninput();
    else output.textContent = "";
    const gradesAt = currentData?.gradesUpdatedAt ?? currentData?.updatedAt;
    elements["grades-date"].textContent = gradesAt ? `Última consulta de notas em ${formatDateTime(gradesAt)}` : "Notas não consultadas";
    renderBulletin();
    renderCourses();
    if (currentData?.needsAcademicModelRefresh) setStatus("Atualize os dados para organizar avaliações e resultados semestrais.", "warning");
  }

  async function loadData() {
    const previous = currentData;
    [currentData, uiPreferences, collectionReceipt, simulationSettings] = await Promise.all([
      storage.loadData(privacyContext),
      storage.getUiPreferences(),
      storage.loadCollectionReceipt(privacyContext),
      storage.loadSimulationSettings(privacyContext)
    ]);
    if (currentData) currentData.courses = model.annualCourses(currentData.courses);
    if (previous && (!currentData || uiModel.selectedYear(previous) !== selectedYear() || storage.extractOwner(previous)?.enrollment !== storage.extractOwner(currentData)?.enrollment)) {
      expandedCourseId = "";
      simulatorCourseId = "";
      scenarioDrafts.clear();
      elements["course-search"].value = searchQuery = "";
      elements["attendance-filter"].value = "all";
    }
    renderAll();
  }

  async function syncRefresh() {
    const refreshStatus = await chrome.runtime.sendMessage({ type: "getRefreshStatus", consumer: "dashboard" });
    elements.refresh.disabled = elements["refresh-attendance"].disabled = Boolean(refreshStatus?.running);
    elements["cancel-refresh"].hidden = !refreshStatus?.running;
    if (refreshStatus?.running) {
      const progress = refreshStatus.totalCourses ? `${refreshStatus.completedCourses} de ${refreshStatus.totalCourses}` : "";
      const task = refreshStatus.scope === "attendance" ? "Atualizando faltas" : "Atualizando dados";
      setStatus([task, refreshStatus.currentCourseName, progress].filter(Boolean).join(" · "));
      return;
    }
    clearInterval(refreshTimer);
    refreshTimer = null;
    await loadData();
    if (refreshStatus?.response?.error) {
      setStatus(refreshStatus.response.error, "warning");
    } else if (refreshStatus?.response?.data && !refreshStatus.response.data.ok) {
      setStatus(refreshStatus.response.data.message || "Não foi possível atualizar os dados.", "warning");
    } else if (!currentData?.needsAcademicModelRefresh) {
      setStatus();
    }
    if (refreshStatus?.response) chrome.runtime.sendMessage({ type: "acknowledgeRefreshResult", consumer: "dashboard" }).catch(() => {});
  }

  function startPolling() {
    if (!refreshTimer) refreshTimer = setInterval(() => syncRefresh().catch(() => {}), 750);
    syncRefresh().catch(() => {});
  }

  async function jumpToCourse(id) {
    if (!id) return;
    searchQuery = "";
    elements["course-search"].value = "";
    elements["attendance-filter"].value = "all";
    scenarioDrafts.clear();
    expandedCourseId = id;
    simulatorCourseId = "";
    renderCourses();
    requestAnimationFrame(() => {
      const item = [...elements.courses.querySelectorAll(".course-item")].find((node) => node.dataset.courseId === id);
      const reduceMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      item?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      item?.querySelector(".course-row")?.focus({ preventScroll: true });
    });
  }

  function focusRenderedCourse(id, selector = ".course-row") {
    requestAnimationFrame(() => {
      const item = [...elements.courses.querySelectorAll(".course-item")].find((node) => node.dataset.courseId === id);
      item?.querySelector(selector)?.focus({ preventScroll: true });
    });
  }

  elements["collection-bulletin"].addEventListener("click", (event) => {
    const jump = event.target.closest("[data-jump-course]");
    if (jump) jumpToCourse(jump.dataset.jumpCourse);
    if (event.target.closest("[data-toggle-changes]")) {
      showAllChanges = !showAllChanges;
      renderBulletin();
    }
  });

  elements.courses.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-toggle-course]");
    if (toggle) {
      const id = toggle.dataset.toggleCourse;
      scenarioDrafts.clear();
      if (expandedCourseId === id) {
        expandedCourseId = "";
        simulatorCourseId = "";
      } else {
        expandedCourseId = id;
        simulatorCourseId = "";
      }
      renderCourses();
      focusRenderedCourse(id);
      return;
    }
    const simulate = event.target.closest("[data-simulate-course]");
    if (simulate) {
      simulatorCourseId = simulatorCourseId === simulate.dataset.simulateCourse ? "" : simulate.dataset.simulateCourse;
      if (!simulatorCourseId) scenarioDrafts.clear();
      simulatorMode = "annual";
      renderCourses();
      focusRenderedCourse(simulate.dataset.simulateCourse, "[data-simulate-course]");
      if (simulatorCourseId) elements.courses.querySelector(".simulator")?.scrollIntoView({ block: "nearest" });
      return;
    }
    const mode = event.target.closest("[data-simulator-mode]");
    if (mode) {
      simulatorMode = mode.dataset.simulatorMode;
      renderCourses();
      focusRenderedCourse(simulatorCourseId, `[data-simulator-mode="${simulatorMode}"]`);
      return;
    }
    const reset = event.target.closest("[data-reset-scenario]");
    if (reset) {
      scenarioDrafts.delete(reset.dataset.resetScenario);
      renderCourses();
      focusRenderedCourse(reset.dataset.resetScenario, "[data-reset-scenario]");
      return;
    }
    const add = event.target.closest("[data-add-hypothetical]");
    if (add) {
      const course = getCourse(add.dataset.addHypothetical);
      const draft = draftFor(course);
      const index = draft.hypotheticals.length + 1;
      draft.hypotheticals.push({ sourceKey: `hypothetical:${index}`, label: index === 1 ? "Próxima avaliação" : `Avaliação hipotética ${index}`, original: null, value: null, hypothetical: true });
      renderCourses();
      focusRenderedCourse(add.dataset.addHypothetical, "[data-add-hypothetical]");
    }
  });

  elements.courses.addEventListener("submit", (event) => event.preventDefault());
  elements.courses.addEventListener("input", (event) => {
    const simulator = event.target.closest("[data-simulator]");
    if (!simulator) return;
    const course = getCourse(simulator.dataset.simulator);
    if (event.target.matches("[data-simulation-target]")) {
      const value = parseDecimal(event.target.value);
      if (value != null && value >= 0 && value <= 10) saveCourseSettings(course, { target: value }).catch((error) => setStatus(error.message, "warning"));
      updateAnnualOutput(simulator, course);
      return;
    }
    if (event.target.matches("[data-scenario-target]")) {
      const value = parseDecimal(event.target.value);
      if (value != null && value >= 0 && value <= 10) saveCourseSettings(course, { target: value }).catch((error) => setStatus(error.message, "warning"));
      calculateScenario(simulator);
      return;
    }
    if (event.target.matches("[data-scenario-value]")) {
      const draft = draftFor(course);
      const sourceKey = event.target.dataset.scenarioValue;
      const value = parseDecimal(event.target.value);
      const original = parseDecimal(event.target.dataset.originalValue);
      const isHypothetical = sourceKey.startsWith("hypothetical:");
      if (!isHypothetical && value === original) delete draft.values[sourceKey];
      else draft.values[sourceKey] = value;
      const tag = event.target.closest("[data-scenario-row]")?.querySelector(".source-tag");
      if (tag) {
        const hypothetical = isHypothetical || Object.prototype.hasOwnProperty.call(draft.values, sourceKey);
        tag.textContent = hypothetical ? "Hipótese neste cenário" : "Do SIGAA";
        tag.classList.toggle("hypothesis", hypothetical);
      }
      calculateScenario(simulator);
      return;
    }
    if (event.target.matches("[data-scenario-weight]")) {
      const settings = courseSettings(course);
      const weightsBySourceKey = { ...settings.weightsBySourceKey, [event.target.dataset.scenarioWeight]: parseDecimal(event.target.value) ?? 0 };
      saveCourseSettings(course, { weightsBySourceKey }).catch((error) => setStatus(error.message, "warning"));
      calculateScenario(simulator);
    }
  });

  elements.courses.addEventListener("change", (event) => {
    if (!event.target.matches("[data-composition]")) return;
    const simulator = event.target.closest("[data-simulator]");
    const course = getCourse(simulator.dataset.simulator);
    saveCourseSettings(course, { composition: event.target.value })
      .then(renderCourses)
      .catch((error) => setStatus(error.message, "warning"));
  });

  elements["course-search"].addEventListener("input", (event) => {
    searchQuery = event.target.value || "";
    renderCourses();
  });

  elements["semester-focus"].addEventListener("change", () => {
    storage.setSemesterFocus(selectedYear(), focusSemester()).then((preferences) => {
      uiPreferences = preferences;
      simulatorCourseId = "";
      scenarioDrafts.clear();
      renderAll();
    }).catch(() => setStatus("Não foi possível salvar o semestre em foco.", "warning"));
  });

  elements["attendance-filter"].addEventListener("change", renderCourses);
  elements["course-order"].addEventListener("change", renderCourses);
  function refresh(options) {
    elements.refresh.disabled = elements["refresh-attendance"].disabled = true;
    chrome.runtime.sendMessage({ type: "startRefresh", ...options }).catch((error) => {
      elements.refresh.disabled = elements["refresh-attendance"].disabled = false;
      setStatus(error.message, "warning");
    });
    startPolling();
  }
  elements.refresh.addEventListener("click", () => refresh({ scope: "all" }));
  elements["refresh-attendance"].addEventListener("click", () => refresh({ scope: "attendance" }));
  elements["cancel-refresh"].addEventListener("click", () => chrome.runtime.sendMessage({ type: "cancelRefresh" }).catch(() => {}));
  elements["open-sigaa"].addEventListener("click", () => chrome.tabs.create({ url: PORTAL_URL }));

  async function readPrivacyContext() {
    privacyContext = await storage.getContext({ incognito: Boolean(chrome.extension?.inIncognitoContext) });
    elements["privacy-mode"].textContent = privacyContext.mode === storage.PUBLIC_MODE ? "Modo compartilhado" : "Modo pessoal";
  }

  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (changes[storage.PRIVACY_KEY]) {
      readPrivacyContext().then(loadData).catch((error) => setStatus(error.message, "warning"));
      return;
    }
    const modeChanged = Object.entries(changes).some(([key, change]) =>
      (key === storage.SIMULATION_SETTINGS_KEY || key.startsWith(storage.SESSION_SIMULATION_SETTINGS_PREFIX)) &&
      change.newValue?.attendanceMode !== change.oldValue?.attendanceMode);
    const relevant = modeChanged || changes[storage.UI_PREFERENCES_KEY] ||
      changes[storage.DATA_KEY] ||
      Object.keys(changes).some((key) => key.startsWith(storage.SESSION_DATA_PREFIX)) ||
      changes[storage.COLLECTION_RECEIPT_KEY] ||
      Object.keys(changes).some((key) => key.startsWith(storage.SESSION_COLLECTION_RECEIPT_PREFIX));
    if (!relevant || !["local", "session"].includes(areaName)) return;
    loadData().catch(() => {});
  });

  chrome.runtime.onMessage?.addListener((message) => {
    if (message?.type !== "refreshStatusChanged") return false;
    startPolling();
    return false;
  });

  (async () => {
    await readPrivacyContext();
    await loadData();
    startPolling();
  })().catch((error) => setStatus(error.message || "Não foi possível abrir o dashboard.", "warning"));
})();
