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

  function bar(value, className = "") {
    const track = node("span", `absence-track ${className}`.trim());
    track.setAttribute("aria-hidden", "true");
    if (value == null) {
      track.hidden = true;
    } else {
      const fill = node("span", "absence-fill");
      fill.style.width = `${Math.min(100, value)}%`;
      track.appendChild(fill);
    }
    return track;
  }

  function annualProgress(total) {
    const progress = node("div", "annual-progress");
    function row(label, count, limit, value, className) {
      const line = node("div", "absence-headline");
      const title = node("span", "", label);
      title.append(node("small", "", ` · ${formatNumber(count)} de ${formatNumber(limit)}`));
      line.append(title, node("strong", "", percent(value)));
      progress.append(line, bar(value, className));
    }
    const remaining = total.aulasRestantes;
    if (remaining != null) {
      row("Aulas ministradas", total.aulasMinistradas, total.aulasTotal, total.progress, "taught");
    }
    row("Limite de faltas consumido", total.faltas, total.limiteFaltas, total.consumo);
    const status = remaining == null ? "Sem a contagem de aulas ministradas de todas as turmas, não é possível calcular o avanço anual."
      : remaining === 0 ? "Carga anual concluída · 0 aulas restantes"
      : remaining === 1 ? "1 aula restante" : `${formatNumber(remaining)} aulas restantes`;
    progress.append(node("p", "absence-sources", status));
    return progress;
  }

  function signed(n) {
    return n > 0 ? `+${n}` : String(n);
  }

  function latestReading(courses) {
    return courses.map(c => c.attendance?.updatedAt).filter(Boolean).sort().at(-1);
  }

  function summary(container, courses, mode, data, dashboard = false) {
    container.replaceChildren();
    container.hidden = !courses.length;
    if (!courses.length) return;
    const total = model.getGlobalAttendance(courses);
    const { faltas, covered, complete, frequencyCount, courseCount, preservedCount, pendingCount } = total;
    const annual = mode === "annual";
    const block = node("div", `absence-summary ${annual ? total.status : ""}`);
    const compare = dashboard && annual && complete;
    const facts = compare ? node("div", "annual-facts") : block;
    const note = text => facts.append(node("p", "absence-sources", text));
    const line = node("div", "absence-headline");
    const amount = node("span", "absence-count");
    const year = courses.find(c => c.year)?.year || "";
    const unit = faltas === 1 ? "falta" : "faltas";
    const label = !covered ? `${unit} · subtotal` : annual && year ? `${unit} em ${year}` : `${unit} nas chamadas`;
    amount.append(node("strong", "", faltas ?? "—"), node("span", "", label));
    line.append(amount);
    if (!dashboard && annual && complete) {
      const ratio = node("span", "absence-ratio");
      ratio.append(node("strong", "", percent(total.consumo)), node("span", "", "do limite"));
      line.append(ratio);
    }
    facts.append(line);
    if (annual && complete) {
      const estimate = node("div", "absence-estimate");
      estimate.append(node("strong", "", margin(total.margemFaltas)),
        node("span", "", `Limite estimado · ${total.limiteFaltas} aulas`));
      if (!dashboard) facts.append(bar(total.consumo));
      facts.append(estimate);
    } else if (annual) {
      note(!covered ? "Cobertura parcial. Margem anual indisponível."
        : "Limite indisponível. Confira a carga em aulas e as contagens de cada turma.");
    }
    if (annual && covered && data?.annualDelta != null) {
      note(data.annualDelta === 0 ? "Sem mudança desde a última consulta comparável"
        : `${signed(data.annualDelta)} desde a última consulta comparável`);
    }
    const coverage = [`${frequencyCount}/${courseCount} ${courseCount === 1 ? "turma consultada" : "turmas consultadas"}`];
    if (preservedCount) coverage.push(`${preservedCount} ${preservedCount === 1 ? "anterior" : "anteriores"}`);
    if (pendingCount) coverage.push(`${pendingCount} ${pendingCount === 1 ? "pendente" : "pendentes"}`);
    note(coverage.join(" · "));
    if (dashboard) {
      const last = latestReading(courses);
      if (last) note(`Última leitura de Frequência em ${formatDateTime(last)}`);
      note(total.gradesDifference == null ? "Sem comparação completa com Ver Notas."
        : `Ver Notas · ${faltas - total.gradesDifference} faltas · Diferença nas chamadas ${signed(total.gradesDifference)}`);
    }
    if (compare) block.append(facts, annualProgress(total));
    container.append(block);
  }

  function comparison(view, mode) {
    const { attendance: m, course } = view;
    const component = mode === "component";
    const box = node("span", `absence-comparison ${component ? m?.status : ""}`);
    const numbers = node("span", "absence-numbers");
    const change = course.frequencyChange;
    const units = m?.faltas === 1 ? "falta" : "faltas";
    numbers.append(node("strong", "", m?.faltas == null ? "Pendente" : `${m.faltas} ${units}`));
    if (change) numbers.append(node("span", "", signed(change.currentValue - change.previousValue)));
    const info = node("span", "absence-caption");
    const status = course.outsideCurrentList ? "Fora da lista atual" : course.yearUnknown ? "Ano incerto"
      : course.attendanceError ? "Falha na chamada" : "";
    const previous = course.attendanceError && m?.faltas != null
      ? `Anterior · ${formatDateTime(course.attendance.updatedAt) || "sem data"}` : "";
    if (status) info.append(node("span", "absence-warning", [status, previous].filter(Boolean).join(" · ")));
    box.append(numbers);
    if (component) {
      info.append(node("strong", "", margin(m?.margemFaltas)));
      box.append(bar(m?.consumo));
    }
    if (status || component) box.append(info);
    return box;
  }

  function detail(view, mode) {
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
    if (mode === "component" && m?.limiteFaltas != null) fact("Limite estimado (25%)", `${m.limiteFaltas} aulas`);
    if (m?.presencaAtual != null) fact("Presença nas aulas ministradas", percent(m.presencaAtual));
    if (!course.attendanceError && m?.faltas != null && m.aulasTotal && m.percentualFaltas == null) {
      box.append(node("p", "absence-warning", "Contagens incompatíveis. Confira as faltas e as aulas no SIGAA."));
    }
    if (course.attendanceError || course.refreshError || course.error) {
      box.append(node("p", "absence-warning", course.attendanceError || course.refreshError || course.error));
    }
    const entries = model.attendanceTimeline([course]).lessons;
    if (entries.length) {
      const dates = node("details", "absence-dates");
      dates.append(node("summary", "", "Faltas por data"));
      if (entries.some(item => item.unconfirmed)) {
        dates.append(node("p", "absence-warning", "Datas anteriores, não reconfirmadas nesta consulta."));
      }
      for (const item of entries) dates.append(node("p", "", `${item.date} · ${item.faltas} ${item.faltas === 1 ? "falta" : "faltas"}`));
      box.append(dates);
    }
    return box;
  }

  globalThis.InfoSigaaAttendanceUi = { summary, comparison, detail, margin, latestReading };
})();
