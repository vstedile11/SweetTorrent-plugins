/* Relatório da biblioteca — plugin do SweetTorrent, nos dois idiomas do app.
   Só usa a API pública de window.sweet (ver PLUGINS.md). */

// se este arquivo e o index.html chegarem desatualizados (cópia parcial da
// pasta), o erro aparece no painel em vez de ficar tudo mudo
function mostrarErro(texto) {
  document.body.insertAdjacentHTML(
    'afterbegin',
    "<div class='empty' style='color:#f87171'>" + texto + '</div>',
  );
}
window.addEventListener('error', function (event) {
  mostrarErro(s('pluginOutdated') + ': ' + (event.message || 'erro'));
});
window.addEventListener('unhandledrejection', function (event) {
  mostrarErro(s('unhandledRejection') + ': ' + (event.reason && event.reason.message || event.reason || 'erro'));
});

const S = {
  en: {
    panelTitle: 'Library Report',
    download: 'Download',
    upload: 'Upload',
    now: 'now',
    peak: 'session peak',
    focusTitle: 'In focus',
    emptyLib: 'Nothing in the library yet',
    menuLabel: 'Highlight in report',
    listFailed: 'torrents.list failed',
    pluginOutdated: 'plugin out of date',
    unhandledRejection: 'unhandled rejection',
    st_downloading: 'Downloading',
    st_seeding: 'Seeding',
    st_paused: 'Paused',
    st_queued: 'Queued',
    st_checking: 'Checking',
    st_error: 'Error',
  },
  'pt-BR': {
    panelTitle: 'Relatório da biblioteca',
    download: 'Download',
    upload: 'Upload',
    now: 'agora',
    peak: 'pico da sessão',
    focusTitle: 'Em foco',
    emptyLib: 'Nada na biblioteca ainda',
    menuLabel: 'Destacar no relatório',
    listFailed: 'list falhou',
    pluginOutdated: 'plugin desatualizado',
    unhandledRejection: 'rejeição não tratada',
    st_downloading: 'Baixando',
    st_seeding: 'Enviando',
    st_paused: 'Pausado',
    st_queued: 'Na fila',
    st_checking: 'Verificando',
    st_error: 'Erro',
  },
};
function s(key) {
  const table = S[sweet.locale] || S.en;
  return table[key] || S.en[key] || key;
}

const $ = (id) => document.getElementById(id);
const cards = {
  downVal: $('downVal'), downUnit: $('downUnit'), downBar: $('downBar'),
  upVal: $('upVal'), upUnit: $('upUnit'), upBar: $('upBar'),
  axisMid: $('axisMid'), focusList: $('focusList'),
  downArea: $('downArea'), downLine: $('downLine'), upLine: $('upLine'),
};

const HISTORY_MAX = 240; // ~4 min a 1 amostra/s
let history = [];
let highlight = null;

function fmtRate(v) {
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
  let value = v || 0;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
  return [value.toFixed(unit === 0 ? 0 : 1), units[unit]];
}

/* curva suave (Catmull-Rom → bezier) sobre a série de velocidades */
function smoothPath(points) {
  if (points.length < 2) return '';
  const n = points.length;
  let d = 'M ' + points[0][0].toFixed(1) + ' ' + points[0][1].toFixed(1);
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ' C ' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
  }
  return d;
}

function drawWaves() {
  const W = 600;
  const H = 150;
  const pad = 8;
  if (history.length < 2) {
    cards.downArea.setAttribute('d', '');
    cards.downLine.setAttribute('d', '');
    cards.upLine.setAttribute('d', '');
    return;
  }
  const peak = Math.max(1, ...history.map((h) => Math.max(h.down, h.up)));
  const x = (i) => (i / (history.length - 1)) * W;
  const y = (v) => H - pad - (v / peak) * (H - pad * 2);
  const down = history.map((h, i) => [x(i), y(h.down)]);
  const up = history.map((h, i) => [x(i), y(h.up)]);
  const downPath = smoothPath(down);
  cards.downLine.setAttribute('d', downPath);
  cards.downArea.setAttribute('d', downPath + ' L ' + W + ' ' + H + ' L 0 ' + H + ' Z');
  cards.upLine.setAttribute('d', smoothPath(up));
}

/* selo de status desenhado em SVG — o mesmo traço dos ícones do app */
const SVG_NS = 'http://www.w3.org/2000/svg';
function statusIcon(status) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = (d) => {
    const el = document.createElementNS(SVG_NS, 'path');
    el.setAttribute('d', d);
    svg.append(el);
  };
  let color = '#7b8494';
  if (status === 'downloading') {
    path('M12 4v13');
    path('m6.5 12 5.5 5.5 5.5-5.5');
    color = '#a78bfa';
  } else if (status === 'seeding') {
    path('M12 20V7');
    path('m6.5 12 5.5-5.5 5.5 5.5');
    color = '#4ade80';
  } else if (status === 'paused') {
    path('M9.5 5v14');
    path('M14.5 5v14');
    color = '#7b8494';
  } else if (status === 'queued') {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '8');
    svg.append(circle);
    path('M12 7.5V12l3 2');
    color = '#6d7686';
  } else if (status === 'checking') {
    path('M20.5 12a8.5 8.5 0 1 1-2.5-6');
    path('M20.5 3.5v5h-5');
    color = '#7db4ff';
  } else {
    path('M10.3 4.3 2.6 17.8a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z');
    path('M12 9.5v4');
    path('M12 17h.01');
    color = '#f87171';
  }
  svg.style.color = color;
  return svg;
}

function render(list) {
  let down = 0;
  let up = 0;
  for (const t of list) { down += t.downloadRate || 0; up += t.uploadRate || 0; }

  const [dv, du] = fmtRate(down);
  const [uv, uu] = fmtRate(up);
  cards.downVal.textContent = dv;
  cards.downUnit.textContent = du;
  cards.upVal.textContent = uv;
  cards.upUnit.textContent = uu;

  const peakDown = Math.max(1, ...history.map((h) => h.down));
  const peakUp = Math.max(1, ...history.map((h) => h.up));
  cards.downBar.style.width = Math.min(100, (down / peakDown) * 100) + '%';
  cards.upBar.style.width = Math.min(100, (up / peakUp) * 100) + '%';

  const pd = Math.max(0, ...history.map((h) => h.down));
  const pu = Math.max(0, ...history.map((h) => h.up));
  cards.axisMid.textContent =
    s('peak') + ' ↓' + fmtRate(pd).join(' ') + ' · ↑' + fmtRate(pu).join(' ');

  drawWaves();

  // em foco: os 3 mais ativos; sem atividade, os 3 com maior progresso
  const focus = [...list].sort((a, b) =>
    (b.downloadRate + b.uploadRate) - (a.downloadRate + a.uploadRate) || b.progress - a.progress
  ).slice(0, 3);
  cards.focusList.replaceChildren();
  if (!focus.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = s('emptyLib');
    cards.focusList.append(empty);
    return;
  }
  for (const t of focus) {
    const row = document.createElement('div');
    row.className = 'frow' + (t.infoHash === highlight ? ' hit' : '');
    const rate = t.downloadRate > 0 ? t.downloadRate : t.uploadRate;
    const isUp = t.downloadRate === 0 && t.uploadRate > 0;

    const mid = document.createElement('div');
    mid.className = 'fmid';
    const line = document.createElement('div');
    line.className = 'fline';
    const name = document.createElement('div');
    name.className = 'fname';
    name.textContent = t.name;
    // selo de status em círculo, à esquerda da linha — como na lista real do app
    const ico = document.createElement('span');
    ico.className = 's-ico';
    const stKey = 'st_' + t.status;
    ico.title = S.en[stKey] ? s(stKey) : t.status;
    ico.append(statusIcon(t.status));
    line.append(name);
    const barWrap = document.createElement('div');
    barWrap.className = 'fbar';
    const bar = document.createElement('i');
    bar.style.width = Math.max(2, Math.round(t.progress * 100)) + '%';
    if (isUp || t.status === 'seeding') bar.className = 'up';
    barWrap.append(bar);
    mid.append(line, barWrap);

    const rateEl = document.createElement('div');
    rateEl.className = 'frate';
    rateEl.textContent = fmtRate(rate).join(' ');

    row.append(ico, mid, rateEl);
    cards.focusList.append(row);
  }
}

async function refresh() {
  let list;
  try {
    list = await sweet.torrents.list();
  } catch (error) {
    sweet.log(s('listFailed') + ': ' + error.message, 'warn');
    mostrarErro(s('listFailed') + ': ' + error.message);
    return;
  }
  let down = 0;
  let up = 0;
  for (const t of list) { down += t.downloadRate || 0; up += t.uploadRate || 0; }
  history.push({ down, up });
  if (history.length > HISTORY_MAX) history.shift();
  render(list);
}

/** Rótulos fixos + entradas registradas no chrome do app (re-registráveis no troca de idioma). */
function renderStatic() {
  document.documentElement.lang = sweet.locale === 'pt-BR' ? 'pt-BR' : 'en';
  document.title = s('panelTitle');
  for (const node of document.querySelectorAll('[data-s]')) node.textContent = s(node.dataset.s);
  sweet.menu.set([{ id: 'destacar', label: s('menuLabel'), openPanel: true }]);
  // botão na barra da lista (slot 'list-toolbar'); registrado antes de qualquer
  // await: um método indisponível no host não pode esconder a entrada do plugin.
  // panel: o relatório quer o popover do tamanho clássico, encostado pela
  // direita no botão — assim o X fica logo abaixo do ícone que o abriu.
  sweet.ui.set([
    { slot: 'list-toolbar', id: 'relatorio', icon: 'book', label: s('panelTitle'), panel: { w: 440, h: 480, align: 'end' } },
  ]);
}

sweet.onAction(function (event) {
  if (event.actionId !== 'destacar' || !event.torrent) return;
  highlight = event.torrent.infoHash;
  void sweet.storage.set('destaque', highlight);
  void refresh();
});

void sweet.storage.get('destaque').then(function (saved) {
  if (typeof saved === 'string') highlight = saved;
});

sweet.onLocale(function () {
  renderStatic();
  void refresh();
});

renderStatic();
void refresh();
setInterval(refresh, 1000);
