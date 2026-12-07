/* IP Guardian — interface completa.
   O plugin é o dono da configuração: interface protegida, modo, recursos e
   automação. O Rust só executa o mecanismo (bind + kill-switch) e guarda o
   estado em disco, para a proteção não depender deste iframe estar vivo. */

const $ = (id) => document.getElementById(id);

const ui = {
  badge: $('badge'),
  title: $('stateTitle'),
  sub: $('stateSub'),
  power: $('power'),
  ifaces: $('ifaces'),
  ifaceHint: $('ifaceHint'),
  refresh: $('refresh'),
  autoOn: $('autoOn'),
  autoOff: $('autoOff'),
  events: $('events'),
  notice: $('notice'),
};

const MODES = Array.from(document.querySelectorAll('input[name="mode"]'));
const RESOURCES = {
  disableUpnp: $('disableUpnp'),
  disableLsd: $('disableLsd'),
  disableDht: $('disableDht'),
};

let cfg = null;          // configuração efetiva do mecanismo
let st = null;           // status (up/ip/pausedCount/events)
let ifaces = [];         // interfaces de rede disponíveis
let ifaceKey = '';       // evita remontar os chips a cada tick
let rules = { autoOn: false, autoOff: false };
let busy = false;
let tickCount = 0;
let noticeTimer = 0;

function flash(text) {
  ui.notice.textContent = text;
  ui.notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { ui.notice.hidden = true; }, 5000);
}

function say(id, text) {
  const node = $(id);
  if (node && node.textContent !== text) node.textContent = text;
}

async function loadRules() {
  try {
    const saved = await sweet.storage.get('regras');
    if (saved && typeof saved === 'object') rules = Object.assign(rules, saved);
  } catch (error) {
    sweet.log('regras: ' + error.message, 'warn');
  }
}

async function saveRules() {
  try {
    await sweet.storage.set('regras', rules);
  } catch (error) {
    sweet.log('não consegui guardar as regras: ' + error.message, 'warn');
  }
}

/** Contribuição de interface: o escudo na barra de busca é deste plugin. */
function contribute() {
  const state = !cfg ? '' : !cfg.enabled ? '' : st && st.up ? 'active' : 'alert';
  sweet.ui.set([{ slot: 'search-toolbar', id: 'guardian', icon: 'shield', label: 'IP Guardian', state }]);
}

function renderIfaces() {
  const key = JSON.stringify(ifaces) + '|' + (cfg ? cfg.device : '');
  if (key === ifaceKey) return;
  ifaceKey = key;

  ui.ifaces.replaceChildren();
  if (ifaces.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'empty';
    empty.textContent = 'nenhuma interface com IPv4';
    ui.ifaces.append(empty);
    return;
  }

  for (const iface of ifaces) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip' + (cfg && cfg.device === iface.name ? ' on' : '');
    chip.append(document.createTextNode(iface.name));
    const ip = document.createElement('span');
    ip.textContent = iface.ip;
    chip.append(ip);
    chip.addEventListener('click', () => void apply({ device: iface.name }));
    ui.ifaces.append(chip);
  }
}

function renderEvents() {
  const events = st ? st.events : [];
  ui.events.replaceChildren();
  if (events.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'nenhum ainda';
    ui.events.append(empty);
    return;
  }
  for (const event of [...events].reverse()) {
    const item = document.createElement('li');
    item.className = 'event ' + (event.level === 'warn' ? 'warn' : event.level === 'ok' ? 'ok' : '');
    const at = document.createElement('span');
    at.className = 'at';
    at.textContent = new Date(event.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    item.append(at, document.createTextNode(event.text));
    ui.events.append(item);
  }
}

function render() {
  if (!cfg || !st) return;

  const on = cfg.enabled;
  const up = st.up;
  ui.power.classList.toggle('on', on);
  ui.power.setAttribute('aria-checked', String(on));
  ui.badge.dataset.tone = !on ? 'off' : up ? 'ok' : 'warn';

  say('stateTitle', !on ? 'IP Guardian desligado' : up ? 'Protegido' : 'Túnel fora do ar');
  say(
    'stateSub',
    !on
      ? 'o motor usa a rota padrão'
      : up
        ? (cfg.device || 'sem interface') + ' · ' + (st.ip || '—')
        : (cfg.device || 'sem interface') + (cfg.mode === 'strict' ? ' · tráfego pausado' : ' · modo alerta'),
  );

  say(
    'ifaceHint',
    cfg.device
      ? on
        ? 'As conexões do motor são amarradas a esta interface. Se ela cair, nada passa pela rede comum.'
        : 'Interface escolhida. Ligue a guarda para amarrar o motor a ela.'
      : 'Escolha o adaptador ou túnel (ex.: Cloudflare WARP) que o motor deve usar.',
  );

  for (const input of MODES) input.checked = cfg.mode === input.value;
  for (const [key, input] of Object.entries(RESOURCES)) input.checked = Boolean(cfg[key]);
  ui.autoOn.checked = rules.autoOn;
  ui.autoOff.checked = rules.autoOff;

  renderIfaces();
  renderEvents();
  contribute();
}

async function apply(patch) {
  if (!cfg || busy) return;
  if (patch.enabled === true && !cfg.device) {
    flash('Escolha a interface protegida antes de ligar a guarda.');
    return;
  }
  busy = true;
  document.body.classList.add('busy');
  try {
    const current = await sweet.guardian.get();
    cfg = await sweet.guardian.set(Object.assign({}, current, patch));
    st = await sweet.guardian.status();
    if (!cfg.enabled) ifaceKey = '';
    render();
  } catch (error) {
    flash(error.message);
  } finally {
    busy = false;
    document.body.classList.remove('busy');
  }
}

/** Um passo de leitura: status do mecanismo + lista de torrents + interfaces. */
async function refresh(withIfaces) {
  const [status, list] = await Promise.all([sweet.guardian.status(), sweet.torrents.list()]);
  st = status;
  cfg = status.config;
  if (withIfaces) ifaces = await sweet.guardian.interfaces();
  return list;
}

/**
 * Automação. Só age com o túnel no ar e sem torrents pausados pela guarda:
 * desligar a guarda nessa situação retomaria downloads pela rede comum.
 */
async function automate(list) {
  if (!cfg || !st || busy) return;
  const downloading = list.some((t) => t.status === 'downloading');
  const libraryBusy = list.some(
    (t) => t.status === 'downloading' || t.status === 'seeding' || t.status === 'checking',
  );
  const idle = !libraryBusy && st.pausedCount === 0;

  let next = null;
  if (rules.autoOn && downloading && !cfg.enabled && cfg.device && st.up) {
    next = true;
  } else if (rules.autoOff && idle && cfg.enabled && st.up) {
    next = false;
  }
  if (next === null) return;

  try {
    cfg = await sweet.guardian.set(Object.assign({}, cfg, { enabled: next }));
    st = await sweet.guardian.status();
    sweet.log(next ? 'regra: guarda ligada por download ativo' : 'regra: guarda liberada, biblioteca ociosa');
  } catch (error) {
    flash('automação: ' + error.message);
  }
}

async function tick() {
  if (busy) return;
  try {
    // a lista de interfaces muda quando a VPN conecta/desconecta
    const list = await refresh(tickCount++ % 4 === 0);
    render();
    await automate(list);
    render();
  } catch (error) {
    say('stateSub', 'sem acesso ao mecanismo: ' + error.message);
  }
}

ui.power.addEventListener('click', () => {
  if (cfg) void apply({ enabled: !cfg.enabled });
});

ui.refresh.addEventListener('click', () => {
  void sweet.guardian
    .interfaces()
    .then((next) => {
      ifaces = next;
      ifaceKey = '';
      render();
    })
    .catch((error) => flash(error.message));
});

ui.autoOn.addEventListener('change', () => {
  rules.autoOn = ui.autoOn.checked;
  void saveRules();
});
ui.autoOff.addEventListener('change', () => {
  rules.autoOff = ui.autoOff.checked;
  void saveRules();
});

for (const input of MODES) {
  input.addEventListener('change', () => {
    if (input.checked) void apply({ mode: input.value });
  });
}

for (const [key, input] of Object.entries(RESOURCES)) {
  input.addEventListener('change', () => void apply({ [key]: input.checked }));
}

// o painel também abre pelo botão direito de um torrent
sweet.menu.set([{ id: 'abrir', label: 'IP Guardian', openPanel: true }]);

void loadRules().then(() => {
  contribute();
  return tick();
});
setInterval(() => void tick(), 2000);
