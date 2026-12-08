/* IP Guardian — interface completa, no estilo do app e nos dois idiomas.
   O plugin é o dono da configuração: interface protegida, modo, recursos e
   automação. O Rust só executa o mecanismo (bind + kill-switch) e guarda o
   estado em disco, para a proteção não depender deste iframe estar vivo. */

const $ = (id) => document.getElementById(id);

const S = {
  en: {
    ifaceSection: 'Protected interface',
    refresh: 'refresh',
    modeSection: 'Mode',
    strictTitle: 'Strict',
    strictHint: 'Only the chosen interface works. If it drops, everything pauses immediately.',
    alertTitle: 'Alert',
    alertHint: 'Keeps working on the default route, but warns when the interface disappears.',
    resSection: 'While active, disable',
    resUpnp: 'UPnP / NAT-PMP mapping on the router',
    resLsd: 'Local peer discovery (LSD)',
    resDht: 'DHT (peers outside trackers)',
    autoSection: 'Automation',
    autoOn: 'On when downloading',
    autoOff: 'Off when idle',
    autoHint: 'Automation never turns the guard off while the tunnel is down: that would resume downloads on the common network.',
    evSection: 'Events',
    showAll: 'show all',
    showLess: 'show less',
    statActiveL: 'Active',
    statPausedL: 'Paused',
    statIpL: 'Tunnel IP',
    chipUpnp: 'UPnP / NAT-PMP',
    chipLsd: 'LSD',
    chipDht: 'DHT',
    powerOn: 'Turn the guard on',
    powerOff: 'Turn the guard off',
    evEmpty: 'none yet',
    noIfaces: 'no interface with IPv4',
    ifPlaceholder: 'Select the interface',
    ifMissing: 'not connected',
    stateOff: 'IP Guardian is off',
    stateOn: 'Protected',
    stateDown: 'Tunnel offline',
    subOff: 'the engine uses the default route',
    subDownStrict: ' · traffic paused',
    subDownAlert: ' · alert mode',
    hintPick: 'Choose the adapter or tunnel (e.g. Cloudflare WARP) the engine should use.',
    hintOff: 'Selected interface. Turn the guard on to bind the engine to it.',
    hintOn: 'Engine connections are bound to this interface. If it drops, nothing goes through the common network.',
    pickFirst: 'Pick the protected interface before turning the guard on.',
    powerAria: 'Turn the guard on or off',
    automation: 'automation',
    ruleOn: 'rule: guard on (active download)',
    ruleOff: 'rule: guard released, library idle',
    groupTunnel: 'Tunnels & VPN',
    groupWifi: 'Wi-Fi',
    groupWired: 'Wired & adapters',
    groupOther: 'Other',
    chipTunnel: 'VPN',
    chipWifi: 'Wi-Fi',
    chipWired: 'LAN',
    chipOther: 'other',
  },
  'pt-BR': {
    ifaceSection: 'Interface protegida',
    refresh: 'atualizar',
    modeSection: 'Modo',
    strictTitle: 'Estrito',
    strictHint: 'Só funciona na interface escolhida. Se ela cair, tudo é pausado na hora.',
    alertTitle: 'Alerta',
    alertHint: 'Deixa seguir pela rota padrão, mas avisa quando a interface some.',
    resSection: 'Enquanto ativa, desligar',
    resUpnp: 'Mapeamento UPnP / NAT-PMP no roteador',
    resLsd: 'Descoberta local de peers (LSD)',
    resDht: 'DHT (peers fora dos trackers)',
    autoSection: 'Automação',
    autoOn: 'Ligar ao baixar',
    autoOff: 'Desligar ao ociosar',
    autoHint: 'A automação nunca desliga a guarda com o túnel fora do ar: isso retomaria downloads pela rede comum.',
    evSection: 'Eventos',
    showAll: 'ver todos',
    showLess: 'ver menos',
    statActiveL: 'Ativos',
    statPausedL: 'Pausados',
    statIpL: 'IP do túnel',
    chipUpnp: 'UPnP / NAT-PMP',
    chipLsd: 'LSD',
    chipDht: 'DHT',
    powerOn: 'Ligar a guarda',
    powerOff: 'Desligar a guarda',
    evEmpty: 'nenhum ainda',
    noIfaces: 'nenhuma interface com IPv4',
    ifPlaceholder: 'Escolha a interface',
    ifMissing: 'não conectada',
    stateOff: 'IP Guardian desligado',
    stateOn: 'Protegido',
    stateDown: 'Túnel fora do ar',
    subOff: 'o motor usa a rota padrão',
    subDownStrict: ' · tráfego pausado',
    subDownAlert: ' · modo alerta',
    hintPick: 'Escolha o adaptador ou túnel (ex.: Cloudflare WARP) que o motor deve usar.',
    hintOff: 'Interface escolhida. Ligue a guarda para amarrar o motor a ela.',
    hintOn: 'As conexões do motor são amarradas a esta interface. Se ela cair, nada passa pela rede comum.',
    pickFirst: 'Escolha a interface protegida antes de ligar a guarda.',
    powerAria: 'Ligar ou desligar a guarda',
    automation: 'automação',
    ruleOn: 'regra: guarda ligada por download ativo',
    ruleOff: 'regra: guarda liberada, biblioteca ociosa',
    groupTunnel: 'Túneis e VPN',
    groupWifi: 'Wi-Fi',
    groupWired: 'Cabo e adaptadores',
    groupOther: 'Outras',
    chipTunnel: 'VPN',
    chipWifi: 'Wi-Fi',
    chipWired: 'LAN',
    chipOther: 'outra',
  },
};
function s(key) {
  const table = S[sweet.locale] || S.en;
  return table[key] || S.en[key] || key;
}

const ui = {
  medal: $('power'),
  ifdnd: $('ifdnd'),
  ifTrigger: $('ifTrigger'),
  ifMenu: $('ifMenu'),
  ifName: $('ifName'),
  ifIp: $('ifIp'),
  ifaceHint: $('ifaceHint'),
  refresh: $('refresh'),
  modeStrict: $('modeStrict'),
  modeAlert: $('modeAlert'),
  autoOn: $('autoOn'),
  autoOff: $('autoOff'),
  events: $('events'),
  evMore: $('evMore'),
  notice: $('notice'),
};

const RESOURCES = {
  disableUpnp: $('disableUpnp'),
  disableLsd: $('disableLsd'),
  disableDht: $('disableDht'),
};

let cfg = null;          // configuração efetiva do mecanismo
let st = null;           // status (up/ip/pausedCount/events)
let ifaces = [];         // interfaces de rede disponíveis
let lastList = [];       // último snapshot dos torrents (alimenta os números do herói)
let rules = { autoOn: false, autoOff: false };
let busy = false;
let tickCount = 0;
let noticeTimer = 0;
let menuOpen = false;
let evOpen = false;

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

/** Rótulos fixos do HTML (e o que o plugin registra no chrome do app). */
function renderStatic() {
  document.documentElement.lang = sweet.locale === 'pt-BR' ? 'pt-BR' : 'en';
  for (const node of document.querySelectorAll('[data-s]')) node.textContent = s(node.dataset.s);
  ui.refresh.setAttribute('aria-label', s('refresh'));
  contribute();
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

/**
 * Agrupa as interfaces por tipo real (ipconfig) + heurística de nome, porque
 * adaptador TAP/VPN se faz de Ethernet. Loopback (127.0.0.1) não é saída de
 * internet: amarrar o motor a ela não protege nada, então some da lista.
 */
function classify(iface) {
  const k = iface.kind;
  const n = iface.name.toLowerCase();
  if (k === 'SoftwareLoopback') return null;
  if (k === 'Tunnel' || k === 'Ppp' || /(vpn|warp|tun|tap|radmin|wireguard|tailscale|nord|proton|anyconnect|openconnect|mullvad|mihomo|clash)/.test(n)) {
    return 'tunnel';
  }
  if (k === 'Ieee80211') return 'wifi';
  if (k === 'EthernetCsmacd' && !/bluetooth/.test(n)) return 'wired';
  return 'other';
}

function renderIfaces() {
  const chosen = ifaces.find((iface) => cfg && iface.name === cfg.device);
  const has = Boolean(cfg && cfg.device);
  ui.ifName.textContent = has ? cfg.device : s('ifPlaceholder');
  ui.ifName.classList.toggle('ph', !has);
  ui.ifIp.textContent = chosen ? chosen.ip : has ? s('ifMissing') : '';
  ui.ifIp.classList.toggle('missing', has && !chosen);
  ui.ifTrigger.classList.toggle('picked', has && Boolean(chosen));
  if (menuOpen) buildMenu();
}

/** Menu do dropdown: grupos por tipo, cada linha com nome, tipo e IPv4. */
function buildMenu() {
  ui.ifMenu.replaceChildren();
  const visible = ifaces.filter((iface) => classify(iface));
  if (visible.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'empty';
    empty.style.padding = '6px 8px';
    empty.textContent = s('noIfaces');
    ui.ifMenu.append(empty);
    return;
  }

  const groups = new Map();
  for (const iface of visible) {
    const kind = classify(iface);
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind).push(iface);
  }

  const cap = (k) => 'group' + k.charAt(0).toUpperCase() + k.slice(1);
  for (const kind of ['tunnel', 'wifi', 'wired', 'other']) {
    const list = groups.get(kind);
    if (!list || list.length === 0) continue;
    const title = document.createElement('div');
    title.className = 'g-title';
    title.textContent = s(cap(kind));
    ui.ifMenu.append(title);
    for (const iface of list) {
      const on = Boolean(cfg && cfg.device === iface.name);
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'ifopt' + (on ? ' on' : '');
      opt.setAttribute('role', 'option');
      opt.setAttribute('aria-selected', String(on));
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = iface.name;
      const chip = document.createElement('span');
      chip.className = 'kind';
      chip.textContent = s('chip' + kind.charAt(0).toUpperCase() + kind.slice(1));
      const ip = document.createElement('span');
      ip.className = 'ip';
      ip.textContent = iface.ip;
      opt.append(name, chip, ip);
      opt.addEventListener('click', () => {
        openIfaceMenu(false);
        void apply({ device: iface.name });
      });
      ui.ifMenu.append(opt);
    }
  }
}

function openIfaceMenu(open) {
  menuOpen = open;
  ui.ifMenu.hidden = !open;
  ui.ifdnd.classList.toggle('is-open', open);
  ui.ifTrigger.setAttribute('aria-expanded', String(open));
  if (!open) {
    ui.ifMenu.classList.remove('up');
    return;
  }
  buildMenu();
  // vira para cima se o menu não couber na área visível do scroll
  const area = document.querySelector('.main').getBoundingClientRect();
  const m = ui.ifMenu.getBoundingClientRect();
  if (m.bottom > area.bottom - 8 && area.top < m.top - m.height) ui.ifMenu.classList.add('up');
}

function renderEvents() {
  const events = st ? st.events : [];
  ui.events.replaceChildren();
  ui.evMore.hidden = events.length <= 2;
  ui.evMore.textContent = evOpen ? s('showLess') : s('showAll');
  ui.events.classList.toggle('collapsed', !evOpen);
  if (events.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = s('evEmpty');
    ui.events.append(empty);
    return;
  }
  for (const event of [...events].reverse()) {
    const item = document.createElement('li');
    item.className = 'event ' + (event.level === 'warn' ? 'warn' : event.level === 'ok' ? 'ok' : '');
    const at = document.createElement('span');
    at.className = 'at';
    at.textContent = new Date(event.at).toLocaleTimeString(sweet.locale === 'pt-BR' ? 'pt-BR' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    item.append(at, document.createTextNode(event.text));
    ui.events.append(item);
  }
}

function render() {
  if (!cfg || !st) return;

  const on = cfg.enabled;
  const up = st.up;
  ui.medal.dataset.tone = !on ? 'off' : up ? 'ok' : 'warn';
  ui.medal.setAttribute('aria-pressed', String(on));
  ui.medal.setAttribute('aria-label', on ? s('powerOff') : s('powerOn'));

  say('stateTitle', !on ? s('stateOff') : up ? s('stateOn') : s('stateDown'));
  say(
    'stateSub',
    !on
      ? s('subOff')
      : up
        ? (cfg.device || '—') + ' · ' + (st.ip || '—')
        : (cfg.device || '—') + (cfg.mode === 'strict' ? s('subDownStrict') : s('subDownAlert')),
  );

  // números reais: ativos na biblioteca, pausados pela guarda, IP do túnel
  say('statActive', String(lastList.filter((t) => t.status === 'downloading' || t.status === 'seeding').length));
  say('statPaused', String(st.pausedCount));
  say('statIp', on && st.ip ? st.ip : '—');

  say(
    'ifaceHint',
    cfg.device
      ? on
        ? s('hintOn')
        : s('hintOff')
      : s('hintPick'),
  );

  ui.modeStrict.classList.toggle('on', cfg.mode === 'strict');
  ui.modeAlert.classList.toggle('on', cfg.mode === 'alert');
  ui.modeStrict.setAttribute('aria-checked', String(cfg.mode === 'strict'));
  ui.modeAlert.setAttribute('aria-checked', String(cfg.mode === 'alert'));
  say('modeHint', cfg.mode === 'strict' ? s('strictHint') : s('alertHint'));

  for (const [key, chip] of Object.entries(RESOURCES)) {
    chip.classList.toggle('on', Boolean(cfg[key]));
    chip.setAttribute('aria-pressed', String(Boolean(cfg[key])));
    chip.title = s('res' + key.slice(7));
  }
  ui.autoOn.classList.toggle('on', rules.autoOn);
  ui.autoOff.classList.toggle('on', rules.autoOff);
  ui.autoOn.setAttribute('aria-pressed', String(rules.autoOn));
  ui.autoOff.setAttribute('aria-pressed', String(rules.autoOff));

  renderIfaces();
  renderEvents();
  contribute();
}

async function apply(patch) {
  if (!cfg || busy) return;
  if (patch.enabled === true && !cfg.device) {
    flash(s('pickFirst'));
    return;
  }
  busy = true;
  document.body.classList.add('busy');
  try {
    const current = await sweet.guardian.get();
    cfg = await sweet.guardian.set(Object.assign({}, current, patch));
    st = await sweet.guardian.status();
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
  lastList = list;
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
    sweet.log(next ? s('ruleOn') : s('ruleOff'));
  } catch (error) {
    flash(s('automation') + ': ' + error.message);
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
    say('stateSub', 'guardian: ' + error.message);
  }
}

ui.medal.addEventListener('click', () => {
  if (cfg) void apply({ enabled: !cfg.enabled });
});

ui.ifTrigger.addEventListener('click', () => openIfaceMenu(!menuOpen));
document.addEventListener('pointerdown', (e) => {
  if (menuOpen && !ui.ifdnd.contains(e.target)) openIfaceMenu(false);
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuOpen) openIfaceMenu(false);
});

ui.refresh.addEventListener('click', () => {
  void sweet.guardian
    .interfaces()
    .then((next) => {
      ifaces = next;
      render();
    })
    .catch((error) => flash(error.message));
});

ui.autoOn.addEventListener('click', () => {
  rules.autoOn = !rules.autoOn;
  void saveRules().then(render);
});
ui.autoOff.addEventListener('click', () => {
  rules.autoOff = !rules.autoOff;
  void saveRules().then(render);
});

ui.evMore.addEventListener('click', () => {
  evOpen = !evOpen;
  renderEvents();
});

ui.modeStrict.addEventListener('click', () => void apply({ mode: 'strict' }));
ui.modeAlert.addEventListener('click', () => void apply({ mode: 'alert' }));

for (const [key, chip] of Object.entries(RESOURCES)) {
  chip.addEventListener('click', () => cfg && void apply({ [key]: !cfg[key] }));
}

// o painel também abre pelo botão direito de um torrent
sweet.menu.set([{ id: 'abrir', label: 'IP Guardian', openPanel: true }]);

// idioma do app: troca tudo sem recarregar o iframe
sweet.onLocale(() => {
  renderStatic();
  render();
});

void loadRules().then(() => {
  renderStatic();
  return tick();
});
setInterval(() => void tick(), 2000);
