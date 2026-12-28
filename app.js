/* ==========================================================================
   Dashboard Analítico de Convênios MG — Demo Pública (Dados 100% Fictícios)
   Sem módulos internos de atendimento / sem links ou dados institucionais reais.
   ========================================================================== */
(function (global) {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const fmtR = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const fmtN = (v) => (v || 0).toLocaleString('pt-BR');
  const fmtD = (d) => (d ? d.toLocaleDateString('pt-BR') : '—');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const norm = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  function num(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return v;
    let s = String(v).replace(/R\$|\s/g, '');
    if (s === 'NULL') return 0;
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  function toDate(v) {
    if (v == null || v === '' || v === 'NULL') return null;
    if (v instanceof Date) return isNaN(v) ? null : v;
    if (typeof v === 'number') {
      const d = new Date(Math.round((v - 25569) * 864e5));
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return new Date(+m[3], m[2] - 1, +m[1]);
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], m[2] - 1, +m[3]);
    return null;
  }

  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 3) return 99;
    const d = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      let p = d[0];
      d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const t = d[j];
        d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1));
        p = t;
      }
    }
    return d[b.length];
  }

  function formatPrazoHumano(dias) {
    if (dias == null) return 'Sem data';
    if (dias < 0) return `Vencido (${Math.abs(dias)}d)`;
    if (dias <= 90) return `${dias} dias`;
    if (dias < 365) return '> 90 dias';
    const anos = dias / 365;
    return `${anos.toFixed(1).replace('.', ',')} ${anos < 1.05 ? 'ano' : 'anos'}`;
  }

  const GEO = global.MG_GEO || { features: [] };
  const RPM_MUN = global.MG_RPM_MUN || {};
  const MUN = {};
  const MUN_BY_NAME = {};

  GEO.features.forEach((f) => {
    const p = f.properties;
    const c6 = String(p.CD_MUN).slice(0, 6);
    MUN[c6] = { cod7: String(p.CD_MUN), nome: p.NM_MUN, rgi: p.NM_RGI };
    MUN_BY_NAME[norm(p.NM_MUN)] = c6;
  });

  $('#dlMun').innerHTML = Object.entries(MUN)
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome))
    .map(([c, m]) => `<option value="${esc(m.nome)} | ${c}">`)
    .join('');

  const PRIV_RX = /\b(LTDA|S A|SA|EIRELI|ME|EPP|CIA|COMPANHIA|COMERCIO|INDUSTRIA|CONSORCIO|ASSOCIACAO|COOPERATIVA|COOP|FUNDACAO|INSTITUTO|EMPRESA|HOSPITAL|SOCIEDADE)\b/;
  const PUB_PREFIX = /^(PREFEITURA MUNICIPAL DE|PREFEITURA MUNICIPAL DO|PREFEITURA MUNICIPAL DA|PREFEITURA DE|PREFEITURA DO|PREFEITURA DA|PREFEITURA|MUNICIPIO DE|PM)\s+/;

  function autoClassify(raw) {
    const n = norm(raw);
    const hasPrefix = PUB_PREFIX.test(n);
    const core = n.replace(PUB_PREFIX, '').replace(PUB_PREFIX, '').trim();
    if (MUN_BY_NAME[core] && !(!hasPrefix && PRIV_RX.test(n))) {
      return { tipo: 'PÚBLICO', cod: MUN_BY_NAME[core], status: hasPrefix ? 'AUTO' : 'SEM_PREFIXO', motivo: 'Match exato' };
    }
    if (PRIV_RX.test(n) && !/^(PREFEITURA|MUNICIPIO)/.test(n)) {
      return { tipo: 'PRIVADO', cod: null, status: 'PRIVADO', motivo: 'Entidade privada / parceira' };
    }
    if (hasPrefix) {
      let best = null, bd = 99;
      for (const k in MUN_BY_NAME) {
        const d = lev(core, k);
        if (d < bd) { bd = d; best = k; }
      }
      if (best && bd <= 2) return { tipo: 'PÚBLICO', cod: MUN_BY_NAME[best], status: 'FUZZY', motivo: `Similar a ${MUN[MUN_BY_NAME[best]].nome}` };
    }
    return { tipo: 'NÃO IDENTIFICADO', cod: null, status: 'SEM_MATCH', motivo: 'Não identificado' };
  }

  let RAW = [];
  let DATA = [];
  let FILT = [];
  let CONC = {};
  const LS_KEY = 'mg_conv_demo_norm_v1';
  let MANUAL = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  const saveManual = () => localStorage.setItem(LS_KEY, JSON.stringify(MANUAL));

  const TODAY = new Date();
  TODAY.setHours(0, 0, 0, 0);
  const SIT = ['Vencido', '≤ 30 dias', '31–60 dias', '61–90 dias', '91–180 dias', '> 180 dias', 'Sem data'];
  const SITCOL = ['#f85149', '#ff7b39', '#d29922', '#e3b341', '#388bfd', '#2ea043', '#8b9bab'];
  const sitOf = (dias) => (dias == null ? 6 : dias < 0 ? 0 : dias <= 30 ? 1 : dias <= 60 ? 2 : dias <= 90 ? 3 : dias <= 180 ? 4 : 5);
  const normReg = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  function resolve(key) {
    const c = CONC[key];
    const m = MANUAL[key];
    return m ? { ...c.auto, ...m, status: 'MANUAL' } : c.auto;
  }

  function isDiv(key) {
    const r = resolve(key);
    const c = CONC[key];
    return r.tipo === 'PÚBLICO' && r.cod && [...c.unis].some((u) => u !== r.cod);
  }

  function computeScore(d) {
    const ptsFin = d._est <= 0 ? 0 : Math.min(50, Math.round((d._exe / d._est) * 5000) / 100);
    const ptsPrz = d._dias == null || d._dias < 0 ? 0 : d._dias <= 60 ? 15 : d._dias <= 120 ? 35 : 50;
    const ptsTec = d.NOTA_ANALISTA_DEMO != null ? Math.max(0, Math.min(50, Number(d.NOTA_ANALISTA_DEMO))) : 50;
    const scoreFinal = Math.max(0, Math.min(100, Math.round(((ptsFin + ptsPrz + ptsTec) / 150) * 100)));
    return { ptsFin, ptsPrz, ptsTec, scoreFinal };
  }

  function loadRecords(arr, label) {
    RAW = (arr || []).map((o) => {
      const n = {};
      for (const k in o) n[String(k).trim().toUpperCase()] = o[k];
      n._id = n.ID == null ? '' : String(n.ID).trim();
      return n;
    });
    if (label) $('#base-status-subtitle').textContent = `${fmtN(RAW.length)} convênios • ${label}`;
    build();
  }

  function build() {
    CONC = {};
    RAW.forEach((r) => {
      const raw = String(r.CONCEDENTE || '').trim();
      const k = norm(raw);
      if (!CONC[k]) CONC[k] = { raw, auto: autoClassify(raw), qtd: 0, valor: 0, unis: new Set() };
      CONC[k].qtd++;
      CONC[k].valor += num(r.VALOR_ESTIMADO);
      CONC[k].unis.add(String(r.UNI_COD_MUNICIPIO || '').slice(0, 6));
    });

    DATA = RAW.map((r) => {
      const k = norm(r.CONCEDENTE);
      const res = resolve(k);
      const codUni = String(r.UNI_COD_MUNICIPIO || '').replace(/\D/g, '').slice(0, 6);
      const codMun = res.tipo === 'PÚBLICO' && res.cod ? res.cod : MUN[codUni] ? codUni : null;
      const fim = toDate(r.DT_VIGENCIA_FINAL);
      const ini = toDate(r.DT_VIGENCIA_INICIAL);
      const dias = fim ? Math.round((fim - TODAY) / 864e5) : null;
      const est = num(r.VALOR_ESTIMADO);
      const exe = num(r.VALOR_EXECUTADO);
      const saldo = r.VALOR_SALDO == null || r.VALOR_SALDO === 'NULL' ? est - exe : num(r.VALOR_SALDO);
      const durTot = ini && fim ? (fim - ini) / 864e5 : null;
      const decorr = ini ? (TODAY - ini) / 864e5 : null;
      const pctTempo = durTot > 0 ? Math.max(0, Math.min(1, decorr / durTot)) : null;

      const d = {
        ...r,
        _k: k,
        _conc: CONC[k].raw,
        _tipo: res.tipo,
        _status: res.status,
        _cod: codMun,
        _mun: codMun ? MUN[codMun].nome : '(sem município)',
        _origemMun: res.tipo === 'PÚBLICO' && res.cod ? 'Concedente' : 'Unidade',
        _codUni: MUN[codUni] ? codUni : null,
        _munUni: MUN[codUni] ? MUN[codUni].nome : '(cód. ' + codUni + ')',
        _diverg: res.tipo === 'PÚBLICO' && res.cod && res.cod !== codUni ? 'SIM' : 'NÃO',
        _ini: ini,
        _fim: fim,
        _dias: dias,
        _sit: sitOf(dias),
        _est: est,
        _exe: exe,
        _saldo: saldo,
        _pct: est > 0 ? exe / est : 0,
        _pctTempo: pctTempo,
        _reg: normReg(r.UNI_NOME_REGIAO),
        _uni: String(r.UNI_NOME_PRINCIPAL || '').trim(),
        _anoF: fim ? fim.getFullYear() : r.ANO_VIGENCIA_FINAL || ''
      };
      d._sc = computeScore(d);
      d._score = d._sc.scoreFinal;
      return d;
    });

    fillFilters();
    updateNormCount();
    apply();
  }

  function fillFilters() {
    const opt = (arr, lbl) =>
      `<option value="">${lbl}</option>` +
      [...new Set(arr)]
        .filter((x) => x !== '')
        .sort((a, b) => String(a).localeCompare(String(b), 'pt', { numeric: true }))
        .map((v) => `<option>${esc(v)}</option>`)
        .join('');
    $('#fReg').innerHTML = opt(DATA.map((d) => d._reg), 'Todas');
    $('#fUni').innerHTML = opt(DATA.map((d) => d._uni), 'Todas');
    $('#fAno').innerHTML = opt(DATA.map((d) => d._anoF), 'Todos');
    $('#fSit').innerHTML = '<option value="">Todas</option>' + SIT.map((s, i) => `<option value="${i}">${s}</option>`).join('');
    const allRegs = [...new Set(DATA.map((d) => d._reg))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
    $('#radarRefReg').innerHTML = '<option value="">Auto (RPM da seleção)</option>' + allRegs.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
  }

  function clearAllFilters() {
    ['#fReg', '#fUni', '#fTipo', '#fVig', '#fSit', '#fAno', '#fBusca', '#fDiv'].forEach((s) => { $(s).value = ''; });
    $('#mGeo').classList.remove('on');
    GEO_MODAL_STATE = null;
    apply();
  }

  ['#fReg', '#fUni', '#fTipo', '#fVig', '#fSit', '#fAno', '#fDiv'].forEach((s) => { $(s).onchange = apply; });
  $('#fBusca').oninput = apply;
  $('#bLimpar').onclick = clearAllFilters;
  $('#bMapLimpar').onclick = clearAllFilters;

  function apply() {
    const reg = $('#fReg').value;
    const uni = $('#fUni').value;
    const tipo = $('#fTipo').value;
    const vig = $('#fVig').value;
    const sit = $('#fSit').value;
    const ano = $('#fAno').value;
    const dv = $('#fDiv').value;
    const q = norm($('#fBusca').value);

    FILT = DATA.filter(
      (d) =>
        (!reg || d._reg === reg) &&
        (!uni || d._uni === uni) &&
        (!tipo || d._tipo === tipo) &&
        (!vig ||
          (vig === 'vigentes' && d._dias != null && d._dias >= 0) ||
          (vig === 'vencidos' && d._dias != null && d._dias < 0) ||
          (vig === 'sem_data' && d._dias == null)) &&
        (sit === '' || d._sit == sit) &&
        (!ano || String(d._anoF) === ano) &&
        (!dv || d._diverg === dv) &&
        (!q || norm(`${d._id} ${d._conc} ${d.NUMERO_FACE} ${d._mun} ${d._munUni} ${d._uni} ${d.CAMPO_REFERENCIA}`).includes(q))
    );

    const hasFilter = Boolean(reg || uni || tipo || vig || sit !== '' || ano || dv || q);
    $('#bMapLimpar').style.display = hasFilter ? 'inline-flex' : 'none';

    drawKpis();
    drawCharts();
    drawMap();
    drawTables();
  }

  function aggregateScores(list) {
    if (!list.length) return { n: 0, fin: 0, prz: 0, tec: 0, score: 0, ok: 0, warn: 0, crit: 0 };
    let sf = 0, sp = 0, st = 0, ss = 0, ok = 0, warn = 0, crit = 0;
    list.forEach((d) => {
      sf += d._sc.ptsFin;
      sp += d._sc.ptsPrz;
      st += d._sc.ptsTec;
      ss += d._sc.scoreFinal;
      if (d._sc.scoreFinal >= 80) ok++;
      else if (d._sc.scoreFinal >= 50) warn++;
      else crit++;
    });
    const n = list.length;
    return { n, fin: +(sf / n).toFixed(1), prz: +(sp / n).toFixed(1), tec: +(st / n).toFixed(1), score: Math.round(ss / n), ok, warn, crit };
  }

  function drawKpis() {
    const s = (f) => FILT.reduce((a, d) => a + f(d), 0);
    const est = s((d) => d._est);
    const exe = s((d) => d._exe);
    const sal = s((d) => d._saldo);
    const venc = FILT.filter((d) => d._sit === 0).length;
    const v90 = FILT.filter((d) => d._sit >= 1 && d._sit <= 3);
    const priv = FILT.filter((d) => d._tipo !== 'PÚBLICO').length;
    const agg = aggregateScores(FILT);
    const scColor = agg.score >= 80 ? '#2ea043' : agg.score >= 50 ? '#d29922' : '#f85149';
    const scLabel = FILT.length ? (agg.score >= 80 ? 'Saudável' : agg.score >= 50 ? 'Atenção' : 'Crítico') : 'Sem dados';

    const k = (l, v, sub, c) => `<div class="kpi" style="border-left-color:${c || 'var(--ac)'}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${sub || ''}</div></div>`;
    $('#kpis').innerHTML =
      k('Score Geral', `${agg.score} / 100`, `${scLabel} • média dos 3 pilares`, scColor) +
      k('Convênios', fmtN(FILT.length), `${new Set(FILT.map((d) => d._cod).filter(Boolean)).size} municípios`) +
      k('Valor estimado', fmtR(est)) +
      k('Valor executado', fmtR(exe), `${est ? ((exe / est) * 100).toFixed(1) : 0}% do estimado`, '#2ea043') +
      k('Saldo', fmtR(sal), '', '#388bfd') +
      k('Vencidos', fmtN(venc), 'vigência final < hoje', '#f85149') +
      k('Vencem ≤ 90 dias', fmtN(v90.length), fmtR(v90.reduce((a, d) => a + d._saldo, 0)) + ' de saldo', '#d29922') +
      k('Privados / parceiros', fmtN(priv), 'entidades não municipais', '#a371f7');
  }

  // ---------- Gráficos ----------
  const CH = {};
  let RADAR_COMPARE = 'geral';
  $('#radarCompare').querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      RADAR_COMPARE = b.dataset.v;
      $('#radarCompare').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      $('#radarRefReg').style.display = RADAR_COMPARE === 'regiao' ? 'inline-block' : 'none';
      drawRadar();
    };
  });
  $('#radarRefReg').onchange = () => drawRadar();

  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('mg_demo_theme', t);
    if (global.Chart) {
      global.Chart.defaults.color = t === 'light' ? '#5c6b7a' : '#9fb0c0';
      global.Chart.defaults.borderColor = t === 'light' ? '#d8dee6' : '#26333f';
    }
    $('#bTheme').textContent = t === 'light' ? '🌙 Tema escuro' : '☀️ Tema claro';
    if (DATA.length) { drawCharts(); drawMap(); }
  }
  $('#bTheme').onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  setTheme(localStorage.getItem('mg_demo_theme') || 'dark');

  function mk(id, cfg) {
    if (!global.Chart) return;
    CH[id]?.destroy();
    CH[id] = new global.Chart($('#' + id), cfg);
  }

  function drawRadar() {
    if (!FILT.length) {
      $('#radarHero').innerHTML = '<div style="color:var(--mu);font-size:12px;">Sem convênios nos filtros atuais.</div>';
      $('#radarPillars').innerHTML = '';
      CH.cRadar?.destroy();
      return;
    }

    const cur = aggregateScores(FILT);
    let refList = DATA;
    let refLabel = 'Média Geral (MG)';
    if (RADAR_COMPARE === 'regiao') {
      const manual = $('#radarRefReg').value;
      if (manual) {
        refList = DATA.filter((d) => d._reg === manual);
        refLabel = `Média ${manual}`;
      } else {
        const regsSel = [...new Set(FILT.map((d) => d._reg).filter(Boolean))];
        if (regsSel.length === 1) {
          refList = DATA.filter((d) => d._reg === regsSel[0]);
          refLabel = `Média ${regsSel[0]}`;
        }
      }
    }
    const ref = aggregateScores(refList);
    const scColor = cur.score >= 80 ? '#2ea043' : cur.score >= 50 ? '#d29922' : '#f85149';
    const scLabel = cur.score >= 80 ? 'Saudável' : cur.score >= 50 ? 'Atenção' : 'Crítico';
    const diff = cur.score - ref.score;
    const diffBadge = diff === 0 ? `<span class="badge b-mu">Igual à ref. (${ref.score})</span>` : diff > 0 ? `<span class="badge b-ok">+${diff} pts vs ref. (${ref.score})</span>` : `<span class="badge b-er">${diff} pts vs ref. (${ref.score})</span>`;

    $('#radarHero').innerHTML = `
      <div class="radar-score-ring" style="border-color:${scColor}"><strong>${cur.score}</strong><span>/ 100</span></div>
      <div>
        <div style="font-weight:700;font-size:13px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span>Atual: <span style="color:${scColor}">${scLabel}</span></span>${diffBadge}
        </div>
        <div class="radar-faixas">
          <span class="badge b-ok">≥80: ${fmtN(cur.ok)}</span>
          <span class="badge b-wa">50–79: ${fmtN(cur.warn)}</span>
          <span class="badge b-er">&lt;50: ${fmtN(cur.crit)}</span>
          <span class="badge b-in">Ref.: ${esc(refLabel)}</span>
        </div>
      </div>`;

    const fmtDelta = (a, b) => { const d = +(a - b).toFixed(1); return d === 0 ? `= ref. (${b})` : `${d > 0 ? '+' : ''}${d} vs ref. (${b})`; };
    const colD = (a, b) => (a >= b ? '#56d364' : '#ff7b72');

    $('#radarPillars').innerHTML = `
      <div class="radar-pillar-box"><span class="pl">Financeiro</span><span class="pv">${cur.fin}<span style="font-size:11px;color:var(--mu)">/50</span></span><span class="ps" style="color:${colD(cur.fin, ref.fin)}">${fmtDelta(cur.fin, ref.fin)}</span></div>
      <div class="radar-pillar-box"><span class="pl">Prazo</span><span class="pv">${cur.prz}<span style="font-size:11px;color:var(--mu)">/50</span></span><span class="ps" style="color:${colD(cur.prz, ref.prz)}">${fmtDelta(cur.prz, ref.prz)}</span></div>
      <div class="radar-pillar-box"><span class="pl">Aval. Técnica</span><span class="pv">${cur.tec}<span style="font-size:11px;color:var(--mu)">/50</span></span><span class="ps" style="color:${colD(cur.tec, ref.tec)}">${fmtDelta(cur.tec, ref.tec)}</span></div>`;

    const isLight = document.documentElement.dataset.theme === 'light';
    const gridCol = isLight ? 'rgba(92,107,122,0.25)' : 'rgba(159,176,192,0.22)';
    const lblCol = isLight ? '#1f2933' : '#e6edf3';

    mk('cRadar', {
      type: 'radar',
      data: {
        labels: ['Financeiro', 'Prazo', 'Avaliação Técnica'],
        datasets: [
          { label: `Score Atual (${fmtN(cur.n)})`, data: [cur.fin, cur.prz, cur.tec], backgroundColor: 'rgba(201,162,39,0.28)', borderColor: '#c9a227', borderWidth: 2.5, pointBackgroundColor: '#c9a227', pointBorderColor: '#fff', pointRadius: 4.5 },
          { label: `${refLabel} (${fmtN(ref.n)})`, data: [ref.fin, ref.prz, ref.tec], backgroundColor: 'rgba(56,139,253,0.14)', borderColor: '#388bfd', borderDash: [5, 4], borderWidth: 2, pointBackgroundColor: '#388bfd', pointBorderColor: '#fff', pointRadius: 3.5 }
        ]
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: true, position: 'bottom', labels: { color: lblCol, boxWidth: 12 } } },
        scales: { r: { min: 0, max: 50, ticks: { stepSize: 10, backdropColor: 'transparent', color: isLight ? '#5c6b7a' : '#9fb0c0' }, grid: { color: gridCol }, angleLines: { color: gridCol }, pointLabels: { color: lblCol, font: { size: 12, weight: '700' } } } }
      }
    });
  }

  function drawCharts() {
    const sc = SIT.map((_, i) => FILT.filter((d) => d._sit === i).length);
    mk('cSit', { type: 'bar', data: { labels: SIT, datasets: [{ data: sc, backgroundColor: SITCOL }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, onClick: (e, el) => { if (el[0]) { $('#fSit').value = el[0].index; apply(); } } } });

    const meses = [];
    for (let i = 0; i < 24; i++) meses.push(new Date(TODAY.getFullYear(), TODAY.getMonth() + i, 1));
    const key = (d) => d.getFullYear() * 12 + d.getMonth();
    const qm = meses.map((m) => FILT.filter((d) => d._fim && key(d._fim) === key(m)));
    const lbl = meses.map((m) => m.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }));
    mk('cMes', {
      data: { labels: lbl, datasets: [{ type: 'bar', label: 'Qtd', data: qm.map((a) => a.length), backgroundColor: '#c9a227', yAxisID: 'y' }, { type: 'line', label: 'Saldo (R$)', data: qm.map((a) => a.reduce((s, d) => s + d._saldo, 0)), borderColor: '#388bfd', yAxisID: 'y1', tension: 0.3 }] },
      options: { maintainAspectRatio: false, scales: { y1: { position: 'right', grid: { display: false }, ticks: { callback: (v) => 'R$' + (v / 1e3).toFixed(0) + 'k' } } } }
    });

    const allRegsCount = [...new Set(DATA.map((d) => d._reg))].filter(Boolean).length || 19;
    const regs = [...new Set(FILT.map((d) => d._reg))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
    $('#cRegWrap').style.height = Math.max(520, allRegsCount * 28 + 64) + 'px';
    mk('cReg', {
      type: 'bar',
      data: {
        labels: regs,
        datasets: [
          { label: 'Estimado', data: regs.map((r) => FILT.filter((d) => d._reg === r).reduce((a, d) => a + d._est, 0)), backgroundColor: '#c9a227', maxBarThickness: 12 },
          { label: 'Executado', data: regs.map((r) => FILT.filter((d) => d._reg === r).reduce((a, d) => a + d._exe, 0)), backgroundColor: '#2ea043', maxBarThickness: 12 }
        ]
      },
      options: {
        maintainAspectRatio: false,
        indexAxis: 'y',
        onClick: (e, el) => {
          if (!el[0]) return;
          const r = regs[el[0].index];
          const opt = [...$('#fReg').options].find((o) => o.value === r);
          if (opt && $('#fReg').value === r) { $('#fReg').value = ''; apply(); }
          else { if (opt) $('#fReg').value = r; apply(); openRegionModal(r); }
        },
        scales: { x: { ticks: { callback: (v) => 'R$ ' + (v / 1e6).toFixed(1) + 'M' } }, y: { ticks: { autoSkip: false, font: { size: 12, weight: '600' } } } }
      }
    });

    const fx = ['0%', '1–25%', '26–50%', '51–75%', '76–99%', '100%+'];
    const fb = (p) => (p <= 0 ? 0 : p <= 0.25 ? 1 : p <= 0.5 ? 2 : p <= 0.75 ? 3 : p < 1 ? 4 : 5);
    mk('cExec', { type: 'bar', data: { labels: fx, datasets: [{ data: fx.map((_, i) => FILT.filter((d) => fb(d._pct) === i).length), backgroundColor: ['#f85149', '#ff7b39', '#d29922', '#e3b341', '#388bfd', '#2ea043'] }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } } } });

    const tp = ['PÚBLICO', 'PRIVADO', 'NÃO IDENTIFICADO'];
    mk('cTipo', { type: 'doughnut', data: { labels: tp, datasets: [{ data: tp.map((t) => FILT.filter((d) => d._tipo === t).length), backgroundColor: ['#388bfd', '#a371f7', '#f85149'], borderWidth: 0 }] }, options: { maintainAspectRatio: false, onClick: (e, el) => { if (el[0]) { $('#fTipo').value = tp[el[0].index]; apply(); } } } });

    drawRadar();
  }

  // ---------- Mapa SVG de Minas Gerais ----------
  const MAPST = { camada: 'rpm', cor: 'valor' };
  let SVG_BUILT = false;

  function buildSvg() {
    const rings = (g) => (!g ? [] : g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    GEO.features.forEach((f) => rings(f.geometry).forEach((r) => r.forEach((p) => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; })));
    const k = Math.cos(((y0 + y1) / 2) * (Math.PI / 180));
    const W = 640, sc = W / ((x1 - x0) * k), H = Math.ceil((y1 - y0) * sc);
    const P = (p) => ((p[0] - x0) * k * sc).toFixed(1) + ' ' + ((y1 - p[1]) * sc).toFixed(1);
    const paths = GEO.features.map((f) => {
      const pr = f.properties;
      const d = rings(f.geometry).map((r) => 'M' + r.map(P).join('L') + 'Z').join('');
      return `<path d="${d}" fill="var(--empty)" data-cod="${pr.CD_MUN}"><title>${esc(pr.NM_MUN)}</title></path>`;
    }).join('');
    $('#map').innerHTML = `<svg class="mg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa de Minas Gerais">${paths}</svg>`;
    $('#map').querySelector('svg').addEventListener('click', (e) => {
      const p = e.target.closest('path');
      if (!p) return;
      const c6 = p.dataset.cod.slice(0, 6);
      if (MAPST.camada === 'rpm') {
        const r = RPM_MUN[c6];
        if (!r) return;
        const opt = [...$('#fReg').options].find((o) => o.value === r);
        if (opt && $('#fReg').value === r) { $('#fReg').value = ''; $('#mGeo').classList.remove('on'); GEO_MODAL_STATE = null; apply(); }
        else { if (opt) $('#fReg').value = r; apply(); openRegionModal(r); }
      } else {
        const m = MUN[c6];
        if (!m) return;
        if (norm($('#fBusca').value) === norm(m.nome)) { $('#fBusca').value = ''; $('#mGeo').classList.remove('on'); GEO_MODAL_STATE = null; apply(); }
        else { $('#fBusca').value = m.nome; apply(); openCityModal(c6); }
      }
    });
    ['camada', 'cor'].forEach((id) => $('#' + id).querySelectorAll('button').forEach((b) => {
      b.onclick = () => { MAPST[id] = b.dataset.v; $('#' + id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); drawMap(); };
    }));
    SVG_BUILT = true;
  }

  function drawMap() {
    if (!SVG_BUILT) buildSvg();
    const byMun = MAPST.camada === 'mun';
    const agg = {};
    FILT.forEach((d) => {
      const key = byMun ? d._cod : d._reg;
      if (!key) return;
      const a = (agg[key] ??= { valor: 0, exec: 0, qtd: 0 });
      a.valor += d._est; a.exec += d._exe; a.qtd++;
    });
    const val = (a) => (!a ? null : MAPST.cor === 'valor' ? a.valor : a.valor > 0 ? a.exec / a.valor : 0);
    const vals = Object.values(agg).map(val).filter((v) => v != null).sort((a, b) => a - b);
    const q = [0.2, 0.4, 0.6, 0.8].map((p) => (vals.length ? vals[Math.floor(p * (vals.length - 1))] : 0));
    const cols = MAPST.cor === 'valor' ? ['#fff3b0', '#f6c85f', '#e8913a', '#d1572b', '#9e2a2b'] : ['#f85149', '#f0883e', '#e3b341', '#7ee787', '#2ea043'];
    const color = (v) => (v == null ? 'var(--empty)' : v <= q[0] ? cols[0] : v <= q[1] ? cols[1] : v <= q[2] ? cols[2] : v <= q[3] ? cols[3] : cols[4]);
    const selReg = $('#fReg').value, selMun = norm($('#fBusca').value);

    $('#map').querySelectorAll('path').forEach((p) => {
      const c7 = p.dataset.cod, c6 = c7.slice(0, 6), m = MUN[c6];
      const reg = RPM_MUN[c6] || '(sem RPM)', key = byMun ? c6 : reg, a = agg[key], v = val(a);
      p.setAttribute('fill', color(v));
      p.classList.toggle('sel', byMun ? selMun && norm(m.nome) === selMun : selReg && reg === selReg);
      const head = byMun ? `${m.nome} · IBGE ${c7}` : `${reg} — ${m.nome}`;
      p.firstChild.textContent = head + '\n' + (a ? `${a.qtd} convênio(s)\nEstimado: ${fmtR(a.valor)}\nExecutado: ${fmtR(a.exec)} (${a.valor ? ((a.exec / a.valor) * 100).toFixed(1) : 0}%)` : 'sem convênios');
    });

    const f = (v) => (MAPST.cor === 'valor' ? fmtR(v) : (v * 100).toFixed(0) + '%');
    $('#mapLeg').innerHTML = `<span><i style="background:var(--empty)"></i>Sem convênios</span>` +
      cols.map((c, i) => `<span><i style="background:${c}"></i>${i === 0 ? '≤ ' + f(q[0]) : i === 4 ? '> ' + f(q[3]) : f(q[i - 1]) + ' – ' + f(q[i])}</span>`).join('') +
      `<span style="margin-left:auto">${byMun ? 'Clique no município para filtrar e abrir detalhes' : 'Clique na região para filtrar e abrir detalhes'}</span>`;
  }

  // ---------- Tabelas ----------
  let sortK = '_dias', sortDir = 1;
  const tipoBadge = (t) => `<span class="badge ${t === 'PÚBLICO' ? 'b-in' : t === 'PRIVADO' ? 'b-wa' : 'b-er'}">${t}</span>`;
  const sitBadge = (i) => `<span class="badge" style="background:${SITCOL[i]}33;color:${SITCOL[i]}">${SIT[i]}</span>`;
  const bar = (p) => `<div style="display:flex;gap:6px;align-items:center"><div class="bar"><i style="width:${Math.min(100, p * 100)}%;background:${p >= 0.75 ? '#2ea043' : p >= 0.25 ? '#d29922' : '#f85149'}"></i></div>${(p * 100).toFixed(0)}%</div>`;

  const COLS = [
    ['_id', 'ID Demo'], ['NUMERO_FACE', 'Nº'], ['_conc', 'Concedente'], ['_tipo', 'Tipo'],
    ['_mun', 'Mun. concedente'], ['_munUni', 'Mun. unidade'], ['_uni', 'Unidade'], ['_reg', 'RPM'],
    ['_ini', 'Início'], ['_fim', 'Fim'], ['_dias', 'Prazo'], ['_sit', 'Situação'],
    ['_est', 'Estimado'], ['_exe', 'Executado'], ['_saldo', 'Saldo'], ['_pct', '% Exec.'], ['_score', 'Score']
  ];

  function row(d) {
    return `<tr>
      <td class="mono">${esc(d._id)}</td><td>${esc(d.NUMERO_FACE)}</td><td>${esc(d._conc)}</td><td>${tipoBadge(d._tipo)}</td>
      <td>${esc(d._mun)}</td><td>${esc(d._munUni)}${d._diverg === 'SIM' ? ' <span class="badge b-er">≠</span>' : ''}</td>
      <td>${esc(d._uni)}</td><td>${esc(d._reg)}</td><td>${fmtD(d._ini)}</td><td>${fmtD(d._fim)}</td>
      <td class="num" title="${d._dias != null ? d._dias + ' dias' : ''}">${formatPrazoHumano(d._dias)}</td><td>${sitBadge(d._sit)}</td>
      <td class="num">${fmtR(d._est)}</td><td class="num">${fmtR(d._exe)}</td><td class="num">${fmtR(d._saldo)}</td>
      <td>${bar(d._pct)}</td><td class="num"><b>${d._score}</b></td>
    </tr>`;
  }

  const head = (id) => '<thead><tr>' + COLS.map(([k, l]) => `<th data-k="${k}" data-t="${id}">${l}${sortK === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr></thead>';
  const cmp = (a, b) => {
    let x = a[sortK], y = b[sortK];
    if (x instanceof Date) x = +x;
    if (y instanceof Date) y = +y;
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'pt', { numeric: true })) * sortDir;
  };

  function drawTables() {
    const rows = [...FILT].sort(cmp);
    $('#nRows').textContent = rows.length;
    $('#tMain').innerHTML = head('m') + '<tbody>' + rows.map(row).join('') + '</tbody>';
    const al = FILT.filter((d) => d._dias != null && d._dias >= 0 && d._dias <= 90 && d._pct < 0.5).sort(cmp);
    $('#tAlert').innerHTML = head('a') + '<tbody>' + (al.map(row).join('') || '<tr><td colspan="17">Nenhum alerta.</td></tr>') + '</tbody>';
    document.querySelectorAll('th[data-k]').forEach((th) => {
      th.onclick = () => { const k = th.dataset.k; sortDir = sortK === k ? -sortDir : 1; sortK = k; drawTables(); };
    });
  }

  // ---------- Modais de Cidade & Região ----------
  let GEO_MODAL_STATE = null;

  function summarize(list) {
    let est = 0, exe = 0, sal = 0, venc = 0, v30 = 0, v60 = 0, v90 = 0, vGt90U1 = 0, v1Y = 0;
    let salVenc = 0, sal30 = 0, sal60 = 0, sal90 = 0;
    list.forEach((d) => {
      est += d._est; exe += d._exe; sal += d._saldo;
      if (d._dias == null) return;
      if (d._dias < 0) { venc++; salVenc += d._saldo; }
      else if (d._dias <= 30) { v30++; sal30 += d._saldo; }
      else if (d._dias <= 60) { v60++; sal60 += d._saldo; }
      else if (d._dias <= 90) { v90++; sal90 += d._saldo; }
      else if (d._dias < 365) { vGt90U1++; }
      else { v1Y++; }
    });
    return { qtd: list.length, est, exe, sal, pctExec: est > 0 ? (exe / est) * 100 : 0, venc, v30, v60, v90, vAte90: v30 + v60 + v90, vGt90U1, v1Y, vGt90Tot: vGt90U1 + v1Y, salVenc, sal30, sal60, sal90 };
  }

  function prevHtml(s) {
    const b = (l, v, sub, c) => `<div class="prev-box" style="border-top-color:${c}"><span class="pl">${l}</span><strong class="pv">${v}</strong><span class="ps">${sub}</span></div>`;
    return `<div class="geo-prev-wrap"><div class="geo-prev-title">📅 Previsão de Vencimento</div><div class="geo-prev-grid">
      ${b('Vencidos', fmtN(s.venc), fmtR(s.salVenc), '#f85149')}
      ${b('Próximos 30 dias', fmtN(s.v30), fmtR(s.sal30), '#ff7b39')}
      ${b('31 a 60 dias', fmtN(s.v60), fmtR(s.sal60), '#d29922')}
      ${b('61 a 90 dias', fmtN(s.v90), fmtR(s.sal90), '#e3b341')}
      ${b('> 90 dias (e anos)', fmtN(s.vGt90Tot), `${s.vGt90U1} (>90d) • ${s.v1Y} (≥1 ano)`, '#2ea043')}
    </div></div>`;
  }

  function openCityModal(c6) {
    GEO_MODAL_STATE = { type: 'city', key: c6 };
    const mun = MUN[c6] || { nome: c6, cod7: c6 };
    const list = FILT.filter((d) => d._cod === c6).sort((a, b) => (a._dias ?? 99999) - (b._dias ?? 99999));
    const s = summarize(list);
    const agg = aggregateScores(list);
    $('#gTitle').textContent = `🏙️ ${mun.nome} (MG)`;
    $('#gSub').textContent = `IBGE ${mun.cod7} • ${RPM_MUN[c6] || ''} • ${s.qtd} convênio(s) — fechar no ✕ mantém o filtro`;
    $('#gFilter').onclick = clearAllFilters;
    const kpi = (l, v, sub, c) => `<div class="geo-kpi" style="border-left-color:${c || 'var(--ac)'}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${sub || ''}</div></div>`;
    $('#gBody').innerHTML = `<div class="geo-kpis">
      ${kpi('Score Médio', `${agg.score} / 100`, `Fin ${agg.fin} | Prz ${agg.prz} | Tec ${agg.tec}`)}
      ${kpi('Convênios', fmtN(s.qtd), `${s.venc} vencido(s) • ${s.vAte90} ≤ 90d`)}
      ${kpi('Valor Estimado', fmtR(s.est), 'Total no município')}
      ${kpi('Valor Executado', fmtR(s.exe), `${s.pctExec.toFixed(1)}% de execução`, '#2ea043')}
      ${kpi('Saldo', fmtR(s.sal), '', '#388bfd')}
    </div>${prevHtml(s)}` +
      (list.length
        ? list.map((d) => `<div class="geo-conv-card">
            <div class="geo-conv-head">
              <div><span class="mono" style="color:var(--ac)">ID ${esc(d._id)}</span> <span class="badge b-mu">Face ${esc(d.NUMERO_FACE)}</span> ${tipoBadge(d._tipo)} ${sitBadge(d._sit)}
              <div style="font-weight:700;margin-top:4px">${esc(d._conc)}</div><div style="font-size:12px;color:var(--mu)">${esc(d._uni)} • ${esc(d._reg)}</div></div>
              <span class="badge b-in">Score: ${d._score}/100</span>
            </div>
            <div class="geo-conv-meta">
              <div><span class="ml">Vigência</span><b>${fmtD(d._ini)} a ${fmtD(d._fim)}</b></div>
              <div><span class="ml">Prazo</span><b>${formatPrazoHumano(d._dias)}</b></div>
              <div><span class="ml">Estimado</span><b>${fmtR(d._est)}</b></div>
              <div><span class="ml">Executado</span><b>${fmtR(d._exe)}</b>${bar(d._pct)}</div>
              <div><span class="ml">Saldo</span><b>${fmtR(d._saldo)}</b></div>
            </div>
          </div>`).join('')
        : '<div class="dm-empty">Nenhum convênio encontrado neste município nos filtros atuais.</div>');
    $('#mGeo').classList.add('on');
  }

  function openRegionModal(rpm) {
    GEO_MODAL_STATE = { type: 'region', key: rpm, tab: 'uni' };
    renderRegionModal();
    $('#mGeo').classList.add('on');
  }

  function renderRegionModal() {
    const rpm = GEO_MODAL_STATE.key;
    const list = FILT.filter((d) => d._reg === rpm).sort((a, b) => (a._dias ?? 99999) - (b._dias ?? 99999));
    const s = summarize(list);
    const agg = aggregateScores(list);
    const uniMap = {};
    list.forEach((d) => {
      const u = d._uni || '(Sem unidade)';
      if (!uniMap[u]) uniMap[u] = { uni: u, qtd: 0, est: 0, exe: 0, sal: 0, venc: 0 };
      uniMap[u].qtd++; uniMap[u].est += d._est; uniMap[u].exe += d._exe; uniMap[u].sal += d._saldo;
      if (d._sit === 0) uniMap[u].venc++;
    });
    const uniRows = Object.values(uniMap).sort((a, b) => b.est - a.est);
    const tab = GEO_MODAL_STATE.tab || 'uni';

    $('#gTitle').textContent = `🗺️ Região: ${rpm}`;
    $('#gSub').textContent = `${s.qtd} convênio(s) • ${uniRows.length} unidade(s) — fechar no ✕ mantém o filtro`;
    $('#gFilter').onclick = clearAllFilters;
    const kpi = (l, v, sub, c) => `<div class="geo-kpi" style="border-left-color:${c || 'var(--ac)'}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${sub || ''}</div></div>`;
    const body = tab === 'uni'
      ? `<div class="tw"><table><thead><tr><th>Unidade</th><th class="num">Convênios</th><th class="num">Estimado</th><th class="num">Executado</th><th>% Execução</th><th class="num">Saldo</th><th class="num">Vencidos</th></tr></thead><tbody>` +
        uniRows.map((u) => `<tr><td><b>${esc(u.uni)}</b></td><td class="num">${fmtN(u.qtd)}</td><td class="num">${fmtR(u.est)}</td><td class="num">${fmtR(u.exe)}</td><td>${bar(u.est > 0 ? u.exe / u.est : 0)}</td><td class="num">${fmtR(u.sal)}</td><td class="num">${u.venc}</td></tr>`).join('') + '</tbody></table></div>'
      : `<div class="tw"><table>${head('gr')}<tbody>${list.map(row).join('')}</tbody></table></div>`;

    $('#gBody').innerHTML = `<div class="geo-kpis">
      ${kpi('Score Médio', `${agg.score} / 100`, `Fin ${agg.fin} | Prz ${agg.prz} | Tec ${agg.tec}`)}
      ${kpi('Qtd. Convênios', fmtN(s.qtd), `${uniRows.length} unidades`)}
      ${kpi('Valor Estimado', fmtR(s.est), 'Total da região')}
      ${kpi('Valor Executado', fmtR(s.exe), `${s.pctExec.toFixed(1)}% executado`, '#2ea043')}
      ${kpi('Saldo', fmtR(s.sal), '', '#388bfd')}
    </div>${prevHtml(s)}
    <div class="dm-tabs"><button class="${tab === 'uni' ? 'on' : ''}" data-t="uni">Por Unidade (${uniRows.length})</button><button class="${tab === 'conv' ? 'on' : ''}" data-t="conv">Convênios (${s.qtd})</button></div>${body}`;
    $('#gBody').querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { GEO_MODAL_STATE.tab = b.dataset.t; renderRegionModal(); }; });
  }

  $('#gClose').onclick = () => { $('#mGeo').classList.remove('on'); GEO_MODAL_STATE = null; };
  $('#mGeo').addEventListener('click', (e) => { if (e.target.id === 'mGeo') { $('#mGeo').classList.remove('on'); GEO_MODAL_STATE = null; } });

  // ---------- Normalização ----------
  const NSTAT = { PEND: 'Pendentes', AUTO: 'Automáticos OK', MANUAL: 'Manuais', ALL: 'Todos' };
  let nTab = 'PEND';
  const isPend = (st) => ['FUZZY', 'SEM_PREFIXO', 'PRIVADO', 'SEM_MATCH'].includes(st);
  const matchN = (k, s) => { const st = resolve(k).status; return s === 'ALL' || (s === 'PEND' ? isPend(st) : st === s); };
  function updateNormCount() {
    const n = Object.keys(CONC).filter((k) => isPend(resolve(k).status)).length;
    $('#normCount').textContent = n;
    $('#normCount').className = 'badge ' + (n ? 'b-er' : 'b-ok');
  }
  $('#bNorm').onclick = () => { $('#mNorm').classList.add('on'); drawNorm(); };
  $('#nClose').onclick = () => { $('#mNorm').classList.remove('on'); build(); };
  $('#nBusca').oninput = drawNorm;
  function drawNorm() {
    const keys = Object.keys(CONC);
    $('#nTabs').innerHTML = Object.entries(NSTAT).map(([s, l]) => `<button class="${s === nTab ? 'on' : ''}" data-s="${s}">${l} (${keys.filter((k) => matchN(k, s)).length})</button>`).join('');
    $('#nTabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { nTab = b.dataset.s; drawNorm(); }; });
    const q = norm($('#nBusca').value);
    const list = keys.filter((k) => matchN(k, nTab) && (!q || k.includes(q))).sort((a, b) => CONC[b].qtd - CONC[a].qtd);
    $('#tNorm').innerHTML = `<thead><tr><th>Concedente</th><th>Qtd</th><th>Valor</th><th>Tipo</th><th>Município</th><th></th></tr></thead><tbody>` +
      list.map((k) => {
        const c = CONC[k], r = resolve(k);
        const munVal = r.cod && MUN[r.cod] ? `${MUN[r.cod].nome} | ${r.cod}` : '';
        return `<tr data-k="${esc(k)}"><td><b>${esc(c.raw)}</b></td><td class="num">${c.qtd}</td><td class="num">${fmtR(c.valor)}</td>
          <td><select class="nt"><option ${r.tipo === 'PÚBLICO' ? 'selected' : ''}>PÚBLICO</option><option ${r.tipo === 'PRIVADO' ? 'selected' : ''}>PRIVADO</option><option ${r.tipo === 'NÃO IDENTIFICADO' ? 'selected' : ''}>NÃO IDENTIFICADO</option></select></td>
          <td><input class="nm" list="dlMun" value="${esc(munVal)}" style="width:220px"></td><td><button class="dm-btn sm nok">✔</button></td></tr>`;
      }).join('') + '</tbody>';
    $('#tNorm').querySelectorAll('tr[data-k]').forEach((tr) => {
      tr.querySelector('.nok').onclick = () => {
        const k = tr.dataset.k, tipo = tr.querySelector('.nt').value, mv = tr.querySelector('.nm').value;
        const cod = (mv.match(/\|\s*(\d{6})/) || [])[1] || MUN_BY_NAME[norm(mv)] || null;
        MANUAL[k] = { tipo, cod: tipo === 'PÚBLICO' ? cod : null };
        saveManual(); updateNormCount(); drawNorm();
      };
    });
  }
  $('#nExp').onclick = () => { const b = new Blob([JSON.stringify({ manual: MANUAL }, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'normalizacao_demo.json'; a.click(); };
  $('#nImp').onchange = (e) => { const r = new FileReader(); r.onload = (ev) => { Object.assign(MANUAL, JSON.parse(ev.target.result).manual || {}); saveManual(); updateNormCount(); drawNorm(); }; r.readAsText(e.target.files[0]); };
  $('#nReset').onclick = () => { MANUAL = {}; saveManual(); updateNormCount(); drawNorm(); };

  // ---------- Carregar dados externos (.json / .xlsx), Exportar Excel e Imprimir PDF A4 ----------
  $('#fData').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.name.toLowerCase().endsWith('.json')) {
      const parsed = JSON.parse(await f.text());
      loadRecords(Array.isArray(parsed) ? parsed : parsed.data || [], f.name);
    } else if (global.XLSX) {
      const buf = await f.arrayBuffer();
      const wb = global.XLSX.read(buf, { type: 'array', cellDates: false });
      loadRecords(global.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null, raw: true }), f.name);
    }
  };

  $('#bExport').onclick = () => {
    if (!FILT.length || !global.XLSX) return;
    const rows = FILT.map((d) => ({ ID: d._id, NUMERO_FACE: d.NUMERO_FACE, CONCEDENTE: d._conc, TIPO: d._tipo, MUNICIPIO: d._mun, UNIDADE: d._uni, RPM: d._reg, INICIO: d._ini, FIM: d._fim, PRAZO: formatPrazoHumano(d._dias), ESTIMADO: d._est, EXECUTADO: d._exe, SALDO: d._saldo, PCT_EXEC: +(d._pct * 100).toFixed(2), SCORE: d._score }));
    const wb = global.XLSX.utils.book_new();
    global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(rows), 'Convenios_Demo');
    global.XLSX.writeFile(wb, 'convenios_mg_demo.xlsx');
  };

  $('#bPrintA4').onclick = () => {
    const s = summarize(FILT), cur = aggregateScores(FILT), ref = aggregateScores(DATA);
    const radarImg = $('#cRadar')?.toDataURL('image/png') || '';
    const regImg = $('#cReg')?.toDataURL('image/png') || '';
    const mapSvg = $('#map')?.innerHTML || '';
    const rowsHtml = [...FILT].sort(cmp).map((d) => `<tr><td style="font-family:monospace">${esc(d._id)}</td><td>${esc(d.NUMERO_FACE)}</td><td><b>${esc(d._conc)}</b><br><small>${esc(d._mun)}</small></td><td>${esc(d._uni)} / ${esc(d._reg)}</td><td>${fmtD(d._fim)}<br><small>${formatPrazoHumano(d._dias)}</small></td><td style="text-align:right">${fmtR(d._est)}</td><td style="text-align:right">${fmtR(d._exe)}</td><td style="text-align:right">${fmtR(d._saldo)}</td><td style="text-align:right"><b>${d._score}</b></td></tr>`).join('');
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Relatório A4 — Demo Convênios MG</title><style>@page{size:A4 portrait;margin:10mm}body{font-family:Segoe UI,Arial,sans-serif;font-size:10px;color:#0f172a;margin:0}h1{margin:0;font-size:15px}table{width:100%;border-collapse:collapse;font-size:8.5px;margin-top:8px}thead{display:table-header-group}th,td{border:1px solid #cbd5e1;padding:4px}th{background:#e2e8f0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0}.box{border:1px solid #cbd5e1;border-radius:6px;padding:8px}.box img,.box svg{width:100%;max-height:220px;object-fit:contain;display:block}.box img{background:#0f1720;border-radius:4px}</style></head><body><h1>Relatório Gerencial A4 — Convênios MG (Dados Fictícios)</h1><p>Score Geral: <b>${cur.score}/100</b> (Ref. MG: ${ref.score}) • Convênios: <b>${fmtN(s.qtd)}</b> • Estimado: <b>${fmtR(s.est)}</b> • Executado: <b>${fmtR(s.exe)} (${s.pctExec.toFixed(1)}%)</b> • Saldo: <b>${fmtR(s.sal)}</b></p><div class="grid"><div class="box">${mapSvg}</div><div class="box">${radarImg ? `<img src="${radarImg}">` : ''}</div></div>${regImg ? `<div class="box" style="margin-bottom:10px"><img src="${regImg}" style="max-height:280px"></div>` : ''}<table><thead><tr><th>ID</th><th>Nº</th><th>Concedente</th><th>Unidade/RPM</th><th>Fim/Prazo</th><th>Estimado</th><th>Executado</th><th>Saldo</th><th>Score</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
    const win = global.open('', '_blank', 'width=960,height=800');
    if (win) { win.document.open(); win.document.write(html); win.document.close(); } else global.print();
  };

  // Carga inicial com dados 100% fictícios
  loadRecords(global.CONVENIOS_DEMO || [], 'Dados 100% Fictícios (Demo)');
})(window);
