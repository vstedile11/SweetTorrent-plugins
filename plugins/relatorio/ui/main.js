/* Relatório da biblioteca — plugin de exemplo do SweetTorrent.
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
  mostrarErro('plugin desatualizado: ' + (event.message || 'erro'));
});
window.addEventListener('unhandledrejection', function (event) {
  mostrarErro('rejeição não tratada: ' + (event.reason && event.reason.message || event.reason || 'erro'));
});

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

function fmtEta(seconds) {
  if (!seconds && seconds !== 0) return null;
  const s = Math.round(seconds);
  if (s < 60) return '~' + s + 's';
  if (s < 3600) return '~' + Math.floor(s / 60) + 'm' + String(s % 60).padStart(2, '0') + 's';
  return '~' + Math.floor(s / 3600) + 'h' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm';
}

/* curva suave (Catmull-Rom → bezier) sobre a série de velocidades */
function smoothPath(points, height) {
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
  const downPath = smoothPath(down, H);
  cards.downLine.setAttribute('d', downPath);
  cards.downArea.setAttribute('d', downPath + ' L ' + W + ' ' + H + ' L 0 ' + H + ' Z');
  cards.upLine.setAttribute('d', smoothPath(up, H));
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
    'pico da sessão ↓' + fmtRate(pd).join(' ') + ' · ↑' + fmtRate(pu).join(' ');

  drawWaves();

  // em foco: os 3 mais ativos; sem atividade, os 3 com maior progresso
  const focus = [...list].sort((a, b) =>
    (b.downloadRate + b.uploadRate) - (a.downloadRate + a.uploadRate) || b.progress - a.progress
  ).slice(0, 3);
  cards.focusList.innerHTML = '';
  if (!focus.length) {
    cards.focusList.innerHTML = "<div class='empty'>Nada na biblioteca ainda</div>";
    return;
  }
  for (const t of focus) {
    const row = document.createElement('div');
    row.className = 'frow' + (t.infoHash === highlight ? ' hit' : '');
    const rate = t.downloadRate > 0 ? t.downloadRate : t.uploadRate;
    const isUp = t.downloadRate === 0 && t.uploadRate > 0;
    const meta = t.status === 'seeding'
      ? 'ratio ' + (t.ratio || 0).toFixed(1)
      : t.status === 'downloading'
        ? (fmtEta(t.etaSeconds) || '—') + ' · ' + Math.round(t.progress * 100) + '%'
        : t.status + ' · ' + Math.round(t.progress * 100) + '%';

    const rateEl = document.createElement('div');
    rateEl.className = 'frate';
    rateEl.textContent = fmtRate(rate).join(' ');

    const mid = document.createElement('div');
    mid.className = 'fmid';
    const name = document.createElement('div');
    name.className = 'fname';
    name.textContent = t.name;
    const barWrap = document.createElement('div');
    barWrap.className = 'fbar';
    const bar = document.createElement('i');
    bar.style.width = Math.max(2, Math.round(t.progress * 100)) + '%';
    if (isUp || t.status === 'seeding') bar.className = 'up';
    barWrap.append(bar);
    mid.append(name, barWrap);

    const metaEl = document.createElement('div');
    metaEl.className = 'fmeta';
    metaEl.textContent = meta;

    row.append(rateEl, mid, metaEl);
    cards.focusList.append(row);
  }
}

async function refresh() {
  let list;
  try {
    list = await sweet.torrents.list();
  } catch (error) {
    sweet.log('list falhou: ' + error.message, 'warn');
    mostrarErro('list falhou: ' + error.message);
    return;
  }
  let down = 0;
  let up = 0;
  for (const t of list) { down += t.downloadRate || 0; up += t.uploadRate || 0; }
  history.push({ down, up });
  if (history.length > HISTORY_MAX) history.shift();
  render(list);
}

sweet.menu.set([{ id: 'destacar', label: 'Destacar no relatório', openPanel: true }]);

// botão na barra da lista (slot 'list-toolbar'), à esquerda da contagem de
// torrents; clicar abre o painel num popover que desliza abaixo do botão.
// Registrado antes de qualquer await: um método indisponível no host não pode
// esconder a entrada do plugin.
sweet.ui.set([{ slot: 'list-toolbar', id: 'relatorio', icon: 'book', label: 'Relatório da biblioteca' }]);

sweet.onAction(function (event) {
  if (event.actionId !== 'destacar' || !event.torrent) return;
  highlight = event.torrent.infoHash;
  void sweet.storage.set('destaque', highlight);
  void refresh();
});

void sweet.storage.get('destaque').then(function (saved) {
  if (typeof saved === 'string') highlight = saved;
});

void refresh();
setInterval(refresh, 1000);
