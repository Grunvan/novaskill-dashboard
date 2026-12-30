(function () {
  "use strict";

  // Исходные данные задания
  var MONTHS = {
    jun: { name: "Июнь", prep: "июня", warm: 92, hot: 9 },
    jul: { name: "Июль", prep: "июля", warm: 127, hot: 14 },
    aug: { name: "Август", prep: "августа", warm: 176, hot: 18 }
  };
  var ORDER = ["jun", "jul", "aug"];
  var FUNNELS = {
    warm: {
      caption: "Из 100 тёплых контактов",
      stages: [["Начали диалог", 64], ["Оформили заказ или внесли деньги", 18], ["Полностью оплатили за 14 дней", 7]],
      insight: "Из 100 тёплых контактов до полной оплаты за 14 дней доходят 7. Большая часть отсеивается ещё до диалога: его начинают только 64."
    },
    hot: {
      caption: "Из 100 горячих заявок",
      stages: [["Начали диалог", 82], ["Оформили заказ или внесли деньги", 61], ["Полностью оплатили за 14 дней", 43]],
      insight: "Из 100 горячих заявок до полной оплаты за 14 дней доходят 43, это в 6 раз больше, чем у тёплых контактов. Поэтому горячие заявки стоит обрабатывать первыми."
    }
  };
  var HOURS_PER_SHIFT = 7;      // допущение задания: около 7 полезных часов за смену
  var CURRENT_HOURS = 48;       // текущий поток: около 48 часов полезной работы в день
  var BASE_WARM = MONTHS.aug.warm; // текущий поток привязан к августу (последний месяц наблюдения)
  var BALANCE_LIMIT = 1.15;     // допущение: запас мощности до 15% считаем балансом

  var state = { period: "aug", funnel: "warm", managers: 9.2 };

  function fmt(n, d) {
    return n.toLocaleString("ru-RU", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function pct(n) { return (n > 0 ? "+" : "") + fmt(n, 0) + "%"; }
  function $(id) { return document.getElementById(id); }

  // ---------- Период: KPI и график ----------
  function renderPeriod() {
    var i = ORDER.indexOf(state.period);
    var m = MONTHS[state.period];
    var prev = i > 0 ? MONTHS[ORDER[i - 1]] : null;
    var jun = MONTHS.jun;

    $("kpi-warm").textContent = fmt(m.warm);
    $("kpi-hot").textContent = fmt(m.hot);
    $("kpi-ratio").textContent = fmt(m.warm / m.hot, 1);

    if (prev) {
      $("kpi-warm-delta").innerHTML = '<span class="up">' + pct((m.warm / prev.warm - 1) * 100) + "</span> к " + MONTHS[ORDER[i - 1]].prep +
        (i > 1 ? ", " + pct((m.warm / jun.warm - 1) * 100) + " к июню" : "");
      $("kpi-hot-delta").innerHTML = '<span class="up">' + pct((m.hot / prev.hot - 1) * 100) + "</span> к " + MONTHS[ORDER[i - 1]].prep +
        (i > 1 ? ", " + pct((m.hot / jun.hot - 1) * 100) + " к июню" : "");
    } else {
      $("kpi-warm-delta").textContent = "начало периода наблюдения";
      $("kpi-hot-delta").textContent = "начало периода наблюдения";
    }
    $("kpi-ratio-note").textContent = state.period === "aug"
      ? "в августе по данным задания примерно 9,8"
      : "расчёт: " + m.warm + " / " + m.hot;

    document.querySelectorAll("[data-period]").forEach(function (b) {
      var on = b.getAttribute("data-period") === state.period;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    renderChart();
  }

  function renderChart() {
    var narrow = window.innerWidth < 600;
    var W = narrow ? 340 : 640, H = narrow ? 250 : 300;
    var padL = 36, padR = 30, padT = 26, padB = 36;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var maxWarm = 200;
    var maxHot = 40;
    var groupW = plotW / 3;
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" xmlns="http://www.w3.org/2000/svg" font-family="Manrope, sans-serif">';

    [0, 50, 100, 150, 200].forEach(function (v) {
      var y = padT + plotH - (v / maxWarm) * plotH;
      s += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y + '" y2="' + y + '" stroke="#ece8de"/>';
      s += '<text x="' + (padL - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#7a847f">' + v + "</text>";
    });

    var linePts = [];
    ORDER.forEach(function (key, i) {
      var m = MONTHS[key];
      var sel = key === state.period;
      var cx = padL + groupW * i + groupW / 2;
      if (sel) {
        s += '<rect x="' + (padL + groupW * i + 4) + '" y="' + (padT - 14) + '" width="' + (groupW - 8) + '" height="' + (plotH + 14) + '" rx="12" fill="#f3f7f4" stroke="#cfe0d8"/>';
      }
      var bw = narrow ? 30 : 52;
      var bh = (m.warm / maxWarm) * plotH;
      var bx = cx - bw / 2 - (narrow ? 8 : 12);
      s += '<rect x="' + bx + '" y="' + (padT + plotH - bh) + '" width="' + bw + '" height="' + bh + '" rx="6" fill="#1f6b57" opacity="' + (sel ? 1 : 0.45) + '"/>';
      s += '<text x="' + (bx + bw / 2) + '" y="' + (padT + plotH - bh - 7) + '" text-anchor="middle" font-size="' + (narrow ? 13 : 15) + '" font-weight="800" fill="#14493b">' + m.warm + "</text>";
      var hy = padT + plotH - (m.hot / maxHot) * plotH;
      linePts.push([cx + (narrow ? 16 : 26), hy, m.hot, sel]);
      s += '<text x="' + cx + '" y="' + (H - 12) + '" text-anchor="middle" font-size="' + (narrow ? 13 : 14) + '" font-weight="' + (sel ? 800 : 600) + '" fill="' + (sel ? "#17211f" : "#4b5652") + '">' + m.name + "</text>";
    });

    s += '<polyline points="' + linePts.map(function (p) { return p[0] + "," + p[1]; }).join(" ") + '" fill="none" stroke="#d98b2b" stroke-width="2.5" stroke-linejoin="round"/>';
    linePts.forEach(function (p) {
      s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (p[3] ? 6 : 4.5) + '" fill="#fff" stroke="#d98b2b" stroke-width="2.5"/>';
      s += '<text x="' + p[0] + '" y="' + (p[1] - 11) + '" text-anchor="middle" font-size="' + (narrow ? 12 : 14) + '" font-weight="800" fill="#9a5a10">' + p[2] + "</text>";
    });
    s += "</svg>";
    $("trend-chart").innerHTML = s;
  }

  // ---------- Воронка ----------
  function renderFunnel() {
    var f = FUNNELS[state.funnel];
    var color = state.funnel === "warm" ? "#1f6b57" : "#d98b2b";
    var html = "";
    f.stages.forEach(function (st, i) {
      html += '<div class="fstage"><div class="fstage__top"><span>' + st[0] + "</span><b>" + st[1] + "</b></div>" +
        '<div class="fstage__track"><div class="fstage__bar" style="width:' + st[1] + "%;background:" + color + '"></div></div>' +
        (i > 0 ? '<div class="fstage__drop">осталось ' + fmt((st[1] / f.stages[i - 1][1]) * 100) + "% от предыдущего этапа</div>" : '<div class="fstage__drop">из 100 на старте</div>') +
        "</div>";
    });
    $("funnel-bars").innerHTML = html;
    $("funnel-caption").textContent = f.caption;
    $("funnel-insight").textContent = f.insight;
    document.querySelectorAll("[data-funnel]").forEach(function (b) {
      var on = b.getAttribute("data-funnel") === state.funnel;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  // ---------- Нагрузка и штат ----------
  function needHours() {
    return CURRENT_HOURS * MONTHS[state.period].warm / BASE_WARM;
  }

  function renderLoad() {
    var need = needHours();
    var n = state.managers;
    var cap = n * HOURS_PER_SHIFT;
    var per = need / n;
    var util = need / cap;
    var status, text;
    if (cap < need - 1e-9) {
      status = "deficit";
      text = "Дефицит: смена даёт на " + fmt(need - cap, 1) + " ч меньше, чем нужно. Часть обращений останется без своевременного ответа.";
    } else if (cap < need * BALANCE_LIMIT) {
      status = "balance";
      text = "Баланс: смена покрывает потребность с запасом " + fmt(cap - need, 1) + " ч (меньше 15%).";
    } else {
      status = "reserve";
      text = "Резерв: смена даёт на " + fmt(cap - need, 1) + " ч больше потребности. Если при этом ответы медленные, причина в графике и приоритетах, а не в числе людей.";
    }
    var box = $("load-result");
    box.classList.remove("is-deficit", "is-balance", "is-reserve");
    box.classList.add("is-" + status);
    box.setAttribute("data-status", status);
    $("load-status-text").textContent = { deficit: "Дефицит", balance: "Баланс", reserve: "Резерв" }[status];
    $("load-need").textContent = fmt(need, 1) + " ч";
    $("load-cap").textContent = fmt(cap, 1) + " ч";
    $("load-per").textContent = fmt(per, 1) + " ч";
    $("load-util").textContent = fmt(util * 100) + "%";
    $("load-text").textContent = text;

    var scale = Math.max(cap, need) * 1.1;
    $("load-meter").style.width = Math.min(100, (cap / scale) * 100) + "%";
    $("load-meter-mark").style.left = Math.min(100, (need / scale) * 100) + "%";

    var m = MONTHS[state.period];
    $("load-basis").textContent = state.period === "aug"
      ? "Август принят за текущий поток: около 48 ч полезной работы в день, 7 полезных часов на менеджера за смену (данные задания). Балансом считаем запас мощности до 15% (допущение)."
      : "Оценка: для " + m.prep + " нагрузка пересчитана пропорционально тёплым контактам (" + m.warm + " против 176 в августе). Балансом считаем запас мощности до 15% (допущение).";

    var slider = $("mgr-slider");
    slider.value = n;
    slider.style.setProperty("--p", ((n - 1) / 15) * 100 + "%");
    slider.setAttribute("aria-valuetext", fmt(n, 1) + " менеджеров в смене");
    $("mgr-out").textContent = fmt(n, 1);
    document.querySelectorAll("[data-preset]").forEach(function (b) {
      b.classList.toggle("is-active", Math.abs(parseFloat(b.getAttribute("data-preset")) - n) < 0.001);
    });
  }

  function setManagers(v) {
    v = Math.round(v * 10) / 10;
    state.managers = Math.min(16, Math.max(1, v));
    renderLoad();
  }

  // ---------- Модальное окно ----------
  var modal = $("reco-modal");
  var lastFocus = null;
  function openReco() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    modal.querySelector(".modal__dialog").focus();
  }
  function closeReco() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // ---------- События ----------
  document.querySelectorAll("[data-period]").forEach(function (b) {
    b.addEventListener("click", function () {
      state.period = b.getAttribute("data-period");
      renderPeriod();
      renderLoad();
    });
  });
  document.querySelectorAll("[data-funnel]").forEach(function (b) {
    b.addEventListener("click", function () {
      state.funnel = b.getAttribute("data-funnel");
      renderFunnel();
    });
  });
  $("mgr-slider").addEventListener("input", function (e) { setManagers(parseFloat(e.target.value)); });
  $("mgr-minus").addEventListener("click", function () { setManagers(state.managers - 1); });
  $("mgr-plus").addEventListener("click", function () { setManagers(state.managers + 1); });
  document.querySelectorAll("[data-preset]").forEach(function (b) {
    b.addEventListener("click", function () { setManagers(parseFloat(b.getAttribute("data-preset"))); });
  });
  document.querySelectorAll("[data-open-reco]").forEach(function (b) { b.addEventListener("click", openReco); });
  document.querySelectorAll("[data-close-reco]").forEach(function (b) { b.addEventListener("click", closeReco); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeReco();
    if (e.key === "Tab" && !modal.hidden) {
      var f = modal.querySelectorAll("button, a[href]");
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  var rt;
  window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(renderChart, 120); });

  renderPeriod();
  renderFunnel();
  renderLoad();
})();
