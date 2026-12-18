(function () {
  "use strict";

  const model = globalThis.InfoSigaaAcademicModel;
  const { formatNumber, formatDateTime } = globalThis.InfoSigaaUiFormat;

  function node(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function percent(value) {
    return value == null ? "—" : `${formatNumber(value, 2)}%`;
  }

  function margin(value) {
    if (value == null) return "Sem estimativa";
    const units = Math.abs(value) === 1 ? "aula" : "aulas";
    if (value < 0) return `${Math.abs(value)} ${units} acima`;
    if (value === 0) return "No limite";
    return `${value} ${units} de margem`;
  }

  function bar(metrics) {
    const track = node("span", "absence-track");
    track.setAttribute("aria-hidden", "true");
    if (metrics?.margemFaltas != null) {
      const fill = node("span", "absence-fill");
      const ratio = metrics.limiteFaltas ? metrics.faltas / metrics.limiteFaltas : Number(metrics.faltas > 0);
      fill.style.width = `${Math.min(100, ratio * 100)}%`;
      track.appendChild(fill);
    } else {
      track.hidden = true;
    }
    return track;
  }

  function summary(container, courses) {
    container.replaceChildren();
    container.hidden = !courses.length;
    if (!courses.length) return;
    const overall = model.getGlobalAttendance(courses);
    const { faltas, aulasTotal, complete, reportedCount, totalCount, frequencyCount } = overall;
    const block = node("div", `absence-summary ${overall.status}`);
    const line = node("div", "absence-headline");
    const amount = node("span", "absence-count");
    amount.append(node("strong", "", faltas ?? "—"), node("span", "", faltas === 1 ? "falta" : "faltas"));
    const ratio = node("span", "absence-ratio");
    ratio.append(node("strong", "", complete ? percent(overall.percentualFaltas) : ""),
      node("span", "", aulasTotal == null ? "Carga não informada" :
        `${complete ? "de " : ""}${formatNumber(aulasTotal)} aulas ${totalCount === courses.length ? "previstas" : "conhecidas"}`));
    line.append(amount, ratio);
    block.append(line, bar(overall));
    const estimate = node("div", "absence-estimate");
    if (complete) {
      estimate.append(node("strong", "", margin(overall.margemFaltas)),
        node("span", "", `Limite estimado de 25% · ${overall.limiteFaltas} aulas`));
    } else {
      estimate.append(node("strong", "", "Dados parciais"),
        node("span", "", `Faltas em ${reportedCount}/${courses.length} · Carga em ${totalCount}/${courses.length}`));
    }
    const sources = [];
    const countLabel = (count) => `${count} ${count === 1 ? "disciplina" : "disciplinas"}`;
    if (frequencyCount) sources.push(`Frequência em ${countLabel(frequencyCount)}`);
    if (reportedCount > frequencyCount) sources.push(`Ver Notas em ${countLabel(reportedCount - frequencyCount)}`);
    const preserved = courses.filter((course) => course.stale || course.attendanceError || course.error).length;
    if (preserved) sources.push(`${preserved} com falha`);
    block.append(estimate);
    if (sources.length) block.append(node("p", "absence-sources", sources.join(" · ")));
    container.append(block);
  }

  function comparison(view) {
    const m = view.attendance;
    const box = node("span", `absence-comparison ${m?.status || "unknown"}`);
    const numbers = node("span", "absence-numbers");
    const units = m?.faltas === 1 ? "falta" : "faltas";
    numbers.append(node("strong", "", m?.faltas == null ? "Não informado" : `${m.faltas} ${units}`),
      node("span", "", m?.percentualFaltas == null ? "" : `${percent(m.percentualFaltas)} de ${m.aulasTotal} aulas`));
    const source = m?.source === "frequency" ? "Frequência" : m?.source === "grades" ? "Ver Notas" : "";
    const info = node("span", "absence-caption");
    const status = view.course.outsideCurrentList ? "Fora da lista atual"
      : view.course.attendanceError || view.course.stale || view.course.error
      ? [source, view.course.stale ? "Anterior" : "Falha"].filter(Boolean).join(" · ") : source;
    info.append(node("span", "", status), node("strong", "", margin(m?.margemFaltas)));
    box.append(numbers, bar(m), info);
    return box;
  }

  function detail(view) {
    const { attendance: m, course } = view;
    const box = node("section", "absence-detail");
    function fact(label, value, date) {
      const item = node("div", "absence-fact");
      const description = node("span", "", label);
      if (date) description.append(node("small", "", formatDateTime(date)));
      item.append(description, node("strong", "", value ?? "Não informado"));
      box.append(item);
    }
    fact("Frequência", m?.faltasFrequencia, course.attendance?.updatedAt);
    fact("Ver Notas", m?.faltasRegistradas, course.updatedAt);
    fact("Aulas ministradas / previstas", `${m?.aulasMinistradas ?? "—"} / ${m?.aulasTotal ?? "—"}`);
    if (m?.limiteFaltas != null) fact("Limite estimado (25%)", `${m.limiteFaltas} aulas`);
    if (m?.presencaAtual != null) fact("Presença calculada", percent(m.presencaAtual));
    if (m?.faltas != null && m.aulasTotal && m.percentualFaltas == null) {
      box.append(node("p", "absence-warning", "Contagens incompatíveis. Confira as faltas e as aulas no SIGAA."));
    }
    if (course.attendanceError || course.refreshError || course.error) {
      box.append(node("p", "absence-warning", course.attendanceError || course.refreshError || course.error));
    }
    const entries = course.attendance?.details || [];
    if (entries.length) {
      const dates = node("details", "absence-dates");
      dates.append(node("summary", "", "Faltas por data"));
      for (const item of entries) dates.append(node("p", "", `${item.date} · ${item.faltas} ${item.faltas === 1 ? "falta" : "faltas"}`));
      box.append(dates);
    }
    return box;
  }

  globalThis.InfoSigaaAttendanceUi = { summary, comparison, detail };
})();
