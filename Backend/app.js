/* SafeGuard prototype — all data is mock */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2200); };

const INDIA_CENTER = [22.5937, 78.9629];
const INDIA_BOUNDS = [[6.75, 68.1], [35.5, 97.4]];

/* ---------- mock state ---------- */
const state = {
  user: { name: 'You', pos: INDIA_CENTER },
  contacts: [
    { name: 'Mom', phone: '+919876543210', rel: 'Family' },
    { name: 'Riya', phone: '+919812345678', rel: 'Friend' }
  ],
  reports: [
    { id: 1, pos: [12.9722, 77.6150], cat: 'Lighting', sev: 2, ago: 45, votes: 12, route: 'fast' },
    { id: 2, pos: [12.9776, 77.6290], cat: 'Suspicious activity', sev: 3, ago: 120, votes: 7, route: 'fast' },
    { id: 3, pos: [12.9790, 77.6215], cat: 'Obstacle', sev: 1, ago: 600, votes: 3, route: 'fast' },
    { id: 4, pos: [12.9835, 77.6260], cat: 'Lighting', sev: 1, ago: 1500, votes: 4, route: 'lit' },
    { id: 5, pos: [12.9695, 77.6200], cat: 'Obstacle', sev: 1, ago: 2000, votes: 2, route: 'safe' }
  ],
  places: [
    { id: 'p1', type: 'police', name: 'Cubbon Park Police Station', pos: [12.9763, 77.5929], phone: '080-22942222' },
    { id: 'p2', type: 'police', name: 'Indiranagar Police Station', pos: [12.9719, 77.6412], phone: '080-25201212' },
    { id: 'h1', type: 'hospital', name: 'Manipal Hospital Old Airport Rd', pos: [12.9582, 77.6486], phone: '080-25024444' },
    { id: 'h2', type: 'hospital', name: 'Victoria Hospital', pos: [12.9640, 77.5740], phone: '080-26701150' },
    { id: 'f1', type: 'fire', name: 'Ulsoor Fire Station', pos: [12.9810, 77.6190], phone: '101' },
    { id: 'f2', type: 'fire', name: 'Shivajinagar Fire Station', pos: [12.9857, 77.6010], phone: '101' }
  ],
  zones: [
    { kind: 'safe', pos: [12.9740, 77.6000], r: 650, label: 'Safe — well lit, no reports in 30 days' },
    { kind: 'safe', pos: [12.9650, 77.6320], r: 550, label: 'Safe — well lit, no reports in 30 days' },
    { kind: 'caution', pos: [12.9800, 77.6180], r: 520, label: 'Caution — 1–3 minor reports' },
    { kind: 'risk', pos: [12.9725, 77.6150], r: 330, label: 'Reported risk — multiple recent reports' }
  ]
};
const ZC = { safe: '#22c55e', caution: '#f59e0b', risk: '#ef4444' };
const ICON = { police: '🚓', hospital: '🏥', fire: '🚒' };

/* ---------- helpers ---------- */
const km = (a, b) => {
  const R = 6371, d = Math.PI / 180, dl = (b[0] - a[0]) * d, dn = (b[1] - a[1]) * d;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * d) * Math.cos(b[0] * d) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x));
};
const ago = m => m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago';
const scoreClass = s => s >= 70 ? 'g' : s >= 40 ? 'y' : 'r';
const scoreColor = s => s >= 70 ? '#16a34a' : s >= 40 ? '#eab308' : '#ef4444';
const tr = (k, vars) => window.SG_I18N ? window.SG_I18N.t(k, vars) : k;
const speakText = (k, vars, force = false) => window.SG_I18N ? window.SG_I18N.speak(k, vars, force) : false;
const routeDisplayName = name => {
  const n = String(name || '').toLowerCase();
  if (n === 'safest') return tr('route_safest');
  if (n === 'fastest') return tr('route_fastest');
  if (n === 'balanced') return tr('route_balanced');
  return tr('route_alternative');
};
const scoreLabel = s => s >= 70 ? tr('lbl_safe') : s >= 40 ? tr('lbl_moderate') : tr('lbl_risk');
const emoji = (e, size = 28) => L.divIcon({ className: '', html: `<div class="emj">${e}</div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
const tiles = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  updateWhenIdle: true,
  keepBuffer: 2,
  detectRetina: false,
  attribution: '© OpenStreetMap'
});

/* ---------- theme / settings / tabs ---------- */
const PROFILE_KEY = 'safeguard_profile_v1';
const TOKEN_KEY = 'safeguard_auth_token';
const THEME_KEY = 'safeguard_theme';
const API_BASE = (window.location.protocol === 'file:' || window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') && window.location.port !== '5000'
  ? `http://${window.location.hostname || '127.0.0.1'}:5000/api`
  : `${window.location.origin}/api`;

function getAuthToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}

function authHeaders(extra = {}) {
  const token = getAuthToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

function loadSharedProfile() {
  if (!getAuthToken()) return null;
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p.name) state.user.name = p.name;
    if (Array.isArray(p.sos)) state.contacts = p.sos;
    if (typeof updateRoleMenu === 'function') updateRoleMenu(p.role || 'user');
    return p;
  } catch { return null; }
}

function saveSharedContacts() {
  if (!getAuthToken()) return;
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return;
    const p = JSON.parse(raw);
    p.sos = state.contacts;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    if (p._id) {
      fetch(`${API_BASE}/profiles/${p._id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          sos_details: state.contacts.map(s => ({
            name: s.name,
            relation: (s.rel || '').trim() || 'Contact',
            contact_no: s.phone
          }))
        })
      }).catch(() => { });
    }
  } catch { }
}

function updateRoleMenu(role) {
  const modLink = $('#profileDropdown [data-menu="moderator"]');
  if (modLink) {
    modLink.classList.toggle('hidden', role !== 'moderator' && role !== 'admin');
  }
}

async function syncProfileFromDB() {
  if (!getAuthToken()) {
    updateRoleMenu('user');
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/auth/me`, { headers: authHeaders() });
    if (res.status === 401) {
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(PROFILE_KEY);
        localStorage.removeItem('safeguard_tours_v1');
      } catch { }
      updateRoleMenu('user');
      return;
    }
    if (!res.ok) return;
    const json = await res.json();
    const doc = json?.data;
    if (!doc || !doc._id) return;
    const synced = {
      _id: doc._id,
      name: doc.profile_name,
      phone: doc.contact_no,
      mail: doc.mail,
      role: doc.role || 'user',
      avatar: doc.profile_image || '',
      sos: (doc.sos_details || []).map(s => ({ name: s.name, rel: s.relation || 'Contact', phone: s.contact_no }))
    };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(synced));
    state.user.name = synced.name;
    state.contacts = synced.sos;
    updateRoleMenu(synced.role);
    if (typeof renderContacts === 'function') renderContacts();
  } catch { }
}

loadSharedProfile();
syncProfileFromDB();

function setTheme(dark) {
  const theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  $('#themeBtn').textContent = dark ? '🌙' : '☀️'; $('#setTheme').checked = dark;
  try { localStorage.setItem(THEME_KEY, theme); } catch { }
}
try {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme === 'dark');
} catch { }
function setSaver(on, silent = false) {
  document.body.classList.toggle('saver', on);
  $('#saverBtn').setAttribute('aria-pressed', on); $('#setSaver').checked = on;
  $('#userStatus').textContent = on ? tr('status_saver') : tr('status_protected');
  try { localStorage.setItem('safeguard_saver', on ? '1' : '0'); } catch { }
  if (!silent) toast(on ? tr('status_saver') : tr('status_protected'));
}
function setHC(on) {
  document.body.classList.toggle('hc', on);
  $('#setHC').checked = on;
  try { localStorage.setItem('safeguard_hc', on ? '1' : '0'); } catch { }
}
try {
  if (localStorage.getItem('safeguard_saver') === '1') setSaver(true, true);
  if (localStorage.getItem('safeguard_hc') === '1') setHC(true);
} catch { }
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme !== 'dark');
$('#setTheme').onchange = e => setTheme(e.target.checked);
$('#saverBtn').onclick = () => setSaver(!document.body.classList.contains('saver'));
$('#setSaver').onchange = e => setSaver(e.target.checked);
$('#setHC').onchange = e => setHC(e.target.checked);
const profileBtn = $('#profileBtn');
const profileDropdown = $('#profileDropdown');

function setProfileMenu(open) {
  profileDropdown.classList.toggle('hidden', !open);
  profileBtn.setAttribute('aria-expanded', String(open));
}

profileBtn.onclick = e => {
  e.stopPropagation();
  setProfileMenu(profileDropdown.classList.contains('hidden'));
};

$$('.menu-item', profileDropdown).forEach(item => {
  item.onclick = () => {
    setProfileMenu(false);
    const target = item.dataset.menu;
    if (target === 'settings') {
      window.location.href = item.getAttribute('href') || 'settings.html';
    } else if (target === 'profile') {
      window.location.href = item.getAttribute('href') || 'profile.html';
    } else if (target === 'travel-routes') {
      window.location.href = item.getAttribute('href') || 'travel-routes.html';
    }
  };
});

document.addEventListener('click', e => {
  if (!profileDropdown.classList.contains('hidden') && !e.target.closest('.profile-menu-wrap')) {
    setProfileMenu(false);
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !profileDropdown.classList.contains('hidden')) {
    setProfileMenu(false);
  }
});

$('#closeSettings').onclick = () => $('#settings').classList.add('hidden');

/* ---------- R5: LANGUAGE SWITCHER, VOICE READOUT & 5-STEP ONBOARDING ---------- */
$$('[data-lang-btn]').forEach(btn => {
  btn.addEventListener('click', () => {
    window.SG_I18N?.setLang(btn.dataset.langBtn);
  });
});

$('#voiceBtn')?.addEventListener('click', () => {
  if (!window.SG_I18N) return;
  const next = !window.SG_I18N.isVoiceEnabled();
  window.SG_I18N.setVoiceEnabled(next);
  toast(tr(next ? 'msg_voice_on' : 'msg_voice_off'));
  if (next) speakText('msg_voice_on', null, true);
});

window.addEventListener('safeguard:langchange', () => {
  if (typeof renderDeck === 'function' && routes.length) renderDeck();
  if (typeof activeJourneyRoute !== 'undefined' && activeJourneyRoute && typeof renderLiveBar === 'function') {
    renderLiveBar(activeJourneyRoute, tr('status_live'));
  }
  if (typeof renderOnboardingStep === 'function' && !$('#onboardingModal')?.classList.contains('hidden')) {
    renderOnboardingStep();
  }
});

const ONBOARD_KEY = 'safeguard_onboarded_v1';
const OB_STEPS = [
  { icon: '🌐', titleKey: 'ob_1_title', descKey: 'ob_1_desc', showLang: true },
  { icon: '🛡️', titleKey: 'ob_2_title', descKey: 'ob_2_desc', showLang: false },
  { icon: '📍', titleKey: 'ob_3_title', descKey: 'ob_3_desc', showLang: false },
  { icon: '⚠️', titleKey: 'ob_4_title', descKey: 'ob_4_desc', showLang: false },
  { icon: '🚨', titleKey: 'ob_5_title', descKey: 'ob_5_desc', showLang: false }
];
let obStep = 0;

function renderOnboardingStep() {
  const modal = $('#onboardingModal');
  if (!modal) return;
  const s = OB_STEPS[obStep];
  $('#obStepLabel').textContent = tr('ob_step_label', { n: obStep + 1, total: OB_STEPS.length });
  $('#obIcon').textContent = s.icon;
  $('#obTitle').textContent = tr(s.titleKey);
  $('#obDesc').textContent = tr(s.descKey);
  $('#obLangBox').classList.toggle('hidden', !s.showLang);
  if (s.showLang && $('#obVoiceChk')) {
    $('#obVoiceChk').checked = window.SG_I18N ? window.SG_I18N.isVoiceEnabled() : true;
  }
  $('#obBackBtn').classList.toggle('hidden', obStep === 0);
  $('#obNextBtn').textContent = tr(obStep === OB_STEPS.length - 1 ? 'ob_finish' : 'ob_next');
  $('#obDots').innerHTML = OB_STEPS.map((_, idx) => `<span class="ob-dot ${idx === obStep ? 'active' : ''}"></span>`).join('');
}

function openOnboarding(step = 0) {
  obStep = step;
  renderOnboardingStep();
  $('#onboardingModal')?.classList.remove('hidden');
}

function closeOnboarding() {
  $('#onboardingModal')?.classList.add('hidden');
  try { localStorage.setItem(ONBOARD_KEY, '1'); } catch { }
}

$('#obVoiceChk')?.addEventListener('change', e => {
  window.SG_I18N?.setVoiceEnabled(e.target.checked);
});
$('#obSpeakBtn')?.addEventListener('click', () => {
  const s = OB_STEPS[obStep];
  speakText(`${tr(s.titleKey)}. ${tr(s.descKey)}`, null, true);
});
$('#obBackBtn')?.addEventListener('click', () => {
  if (obStep > 0) { obStep--; renderOnboardingStep(); }
});
$('#obNextBtn')?.addEventListener('click', () => {
  if (obStep < OB_STEPS.length - 1) { obStep++; renderOnboardingStep(); }
  else closeOnboarding();
});
$('#obSkipBtn')?.addEventListener('click', closeOnboarding);
$('#replayOnboardingMenuBtn')?.addEventListener('click', () => {
  setProfileMenu(false);
  openOnboarding(0);
});

try {
  const qp = new URLSearchParams(window.location.search);
  if (qp.get('onboarding') === '1' || !localStorage.getItem(ONBOARD_KEY)) {
    openOnboarding(0);
  }
} catch { }

let safetyTilesAdded = false;
function switchTab(tab) {
  $$('.bottom button').forEach(x => x.classList.toggle('active', x.dataset.tab === tab));
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + tab));
  setTimeout(() => {
    routeMap.invalidateSize();
    if (tab === 'map') {
      safetyMap.invalidateSize();
      if (!userLocated && !safetyMapFitted && !liveWatchId) {
        safetyMap.fitBounds(INDIA_BOUNDS);
        safetyMapFitted = true;
      }
      if (!safetyTilesAdded) {
        tiles().addTo(safetyMap);
        safetyTilesAdded = true;
      }
    }
  }, 50);
}
$$('.bottom button').forEach(b => b.onclick = () => switchTab(b.dataset.tab));

/* ---------- FEATURE 1: SAFE ROUTES ---------- */
const LAST_POS_KEY = 'safeguard_last_pos';
let cachedPos = null;
try {
  const p = JSON.parse(localStorage.getItem(LAST_POS_KEY) || 'null');
  if (Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) cachedPos = p;
} catch { }

const routeMap = L.map('routeMap', { zoomControl: false, preferCanvas: true });
if (cachedPos) {
  routeMap.setView(cachedPos, 14);
} else {
  routeMap.fitBounds(INDIA_BOUNDS);
}
tiles().addTo(routeMap);

let routes = [];
const endpoints = { from: null, to: null };
let selRoute = null, layers = {}, hazardLayer = L.layerGroup().addTo(routeMap), stepMarker = null, stepIdx = 0;
let markerA = null, markerB = null, userDot = null, safetyUserDot = null, userLocated = Boolean(cachedPos), safetyMapFitted = false;
let userHeading = 0;

function calcBearing(from, to) {
  const rad = Math.PI / 180;
  const lat1 = from[0] * rad, lat2 = to[0] * rad;
  const dLng = (to[1] - from[1]) * rad;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

function makeArrowIcon(deg = 0, color = '#3b82f6') {
  return L.divIcon({
    className: '',
    html: `<div class="user-arrow" style="transform:rotate(${Math.round(deg)}deg)"><svg viewBox="0 0 36 36" aria-hidden="true"><path d="M18 3L30 30L18 24L6 30Z" fill="${color}" stroke="#ffffff" stroke-width="2.6" stroke-linejoin="round"/></svg></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
}

function setUserHeading(deg) {
  if (!Number.isFinite(deg)) return;
  userHeading = (deg % 360 + 360) % 360;
  [userDot, safetyUserDot].forEach(m => {
    const el = m?.getElement?.()?.querySelector?.('.user-arrow');
    if (el) el.style.transform = `rotate(${Math.round(userHeading)}deg)`;
  });
}

let compassActive = false, hasAbsoluteOrient = false, lastCompassAt = 0;

function onOrient(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
    h = e.webkitCompassHeading;
    hasAbsoluteOrient = true;
  } else if (e.type === 'deviceorientationabsolute' || e.absolute === true) {
    if (typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
      const screenAngle = (screen.orientation && typeof screen.orientation.angle === 'number')
        ? screen.orientation.angle
        : (typeof window.orientation === 'number' ? window.orientation : 0);
      h = (360 - e.alpha + screenAngle) % 360;
      hasAbsoluteOrient = true;
    }
  } else if (!hasAbsoluteOrient && typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
    h = (360 - e.alpha) % 360;
  }
  if (h !== null) {
    compassActive = true;
    lastCompassAt = Date.now();
    setUserHeading(h);
  }
}

let orientBound = false;
function attachCompassListeners() {
  if (orientBound || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return;
  orientBound = true;
  if ('ondeviceorientationabsolute' in window) {
    window.addEventListener('deviceorientationabsolute', onOrient, true);
  }
  window.addEventListener('deviceorientation', onOrient, true);
}

async function enableCompass(showToast = false) {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    if (showToast) toast('Compass sensor not available on this device');
    return;
  }
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res === 'granted') {
        attachCompassListeners();
        if (showToast) toast('Compass enabled');
      } else if (showToast) {
        toast('Motion/Compass permission denied');
      }
    } catch { }
    return;
  }
  attachCompassListeners();
  if (showToast) {
    setTimeout(() => {
      if (!compassActive && !window.isSecureContext) {
        toast('Compass needs HTTPS on mobile browsers');
      }
    }, 800);
  }
}

// Start immediately on Android/desktop, and request iOS permission on first tap
enableCompass(false);
document.addEventListener('click', () => enableCompass(false), { once: true });

if (cachedPos) {
  state.user.pos = cachedPos;
  userDot = L.marker(cachedPos, { icon: makeArrowIcon(userHeading), zIndexOffset: 1000, interactive: false }).addTo(routeMap);
}

function setEndpointMarker(field, pos) {
  const isFrom = field === 'from';
  let marker = isFrom ? markerA : markerB;
  if (!pos) {
    if (marker) routeMap.removeLayer(marker);
    if (isFrom) markerA = null; else markerB = null;
    return;
  }
  if (!marker) {
    marker = L.marker(pos, { icon: emoji(isFrom ? '🟢' : '📍', isFrom ? 20 : 28) }).addTo(routeMap);
    if (isFrom) markerA = marker; else markerB = marker;
  } else {
    marker.setLatLng(pos);
  }
}

function updateUserLocation(pos, recenter = true, heading = null) {
  const prevPos = state.user.pos;
  const distKm = km(prevPos, pos);
  const movedFar = !userLocated || distKm > 0.3;
  if (Number.isFinite(heading)) {
    userHeading = (heading % 360 + 360) % 360;
  } else if (userLocated && distKm > 0.003 && (Date.now() - lastCompassAt > 2000)) {
    userHeading = calcBearing(prevPos, pos);
  }
  state.user.pos = pos;
  userLocated = true;
  try { localStorage.setItem(LAST_POS_KEY, JSON.stringify(pos)); } catch { }
  if (!userDot) {
    userDot = L.marker(pos, { icon: makeArrowIcon(userHeading), zIndexOffset: 1000, interactive: false }).addTo(routeMap);
  } else {
    userDot.setLatLng(pos);
  }
  if (typeof safetyMap !== 'undefined') {
    if (!safetyUserDot) {
      safetyUserDot = L.marker(pos, { icon: makeArrowIcon(userHeading), zIndexOffset: 1000, interactive: false }).addTo(safetyMap);
    } else {
      safetyUserDot.setLatLng(pos);
    }
  }
  setUserHeading(userHeading);
  if (recenter && movedFar) {
    if (!routes.length && !endpoints.from && !endpoints.to) routeMap.setView(pos, 14);
    if (typeof safetyMap !== 'undefined') safetyMap.setView(pos, 14);
  }
}

async function fetchJson(url, ms = 7000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
async function geocode(q) {
  const query = encodeURIComponent(q);
  // 1) Try backend proxy (reliable, avoids Nominatim browser 403)
  try {
    const res = await fetchJson(`${API_BASE}/geocode?q=${query}`, 6000);
    if (Array.isArray(res) && res.length) return res;
  } catch { }
  // 2) Direct Photon OSM autocomplete fallback (free, no key, browser-friendly)
  try {
    const photon = await fetchJson(`https://photon.komoot.io/api/?limit=5&q=${query}`, 6000);
    if (Array.isArray(photon?.features) && photon.features.length) {
      return photon.features.map(f => {
        const coords = f.geometry?.coordinates || [];
        const p = f.properties || {};
        const parts = [...new Set([p.name, p.street, p.district || p.suburb, p.city || p.county, p.state, p.country].filter(Boolean))];
        return { lat: String(coords[1]), lon: String(coords[0]), display_name: parts.join(', ') };
      }).filter(it => it.display_name && it.lat !== 'undefined' && it.lon !== 'undefined');
    }
  } catch { }
  // 3) Final fallback to Nominatim
  return fetchJson(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${query}`, 6000);
}

function scoreRoute(pts) {
  const step = Math.max(1, Math.floor(pts.length / 40)), sample = pts.filter((_, i) => i % step === 0);
  let score = 92, reportCount = 0;
  state.reports.forEach(h => {
    if (sample.some(p => km(p, h.pos) <= 0.25)) { reportCount++; score -= h.sev * 7; }
  });
  state.zones.forEach(z => {
    if (sample.some(p => km(p, z.pos) <= z.r / 1000)) score += z.kind === 'safe' ? 4 : z.kind === 'caution' ? -5 : -12;
  });
  return { score: Math.max(42, Math.min(98, score)), reportCount };
}

function formatStep(s) {
  const m = s.maneuver || {}, t = m.type || 'continue', mod = m.modifier ? m.modifier.replace(/-/g, ' ') : '';
  const road = s.name ? ` onto ${s.name}` : '';
  const dist = s.distance ? ` (${s.distance >= 1000 ? (s.distance / 1000).toFixed(1) + ' km' : Math.round(s.distance) + ' m'})` : '';
  if (t === 'depart') return `Head ${mod || 'out'}${road}${dist}`;
  if (t === 'arrive') return 'Arrive at destination';
  if (t === 'roundabout' || t === 'rotary') return `Enter roundabout${road}${dist}`;
  if (t === 'turn' || t === 'new name' || t === 'end of road' || t === 'fork') return `${t === 'turn' ? 'Turn' : 'Continue'} ${mod}${road}${dist}`.trim();
  return `${mod ? 'Keep ' + mod : 'Continue'}${road}${dist}`;
}

let r2OsmMeta = null;
let segmentLayer = L.layerGroup().addTo(routeMap);

function openScoreInfoModal() {
  const m = $('#scoreInfoModal');
  if (m) m.classList.remove('hidden');
}
function closeScoreInfoModal() {
  const m = $('#scoreInfoModal');
  if (m) m.classList.add('hidden');
}
$('#closeScoreInfo')?.addEventListener('click', closeScoreInfoModal);
$('#doneScoreInfo')?.addEventListener('click', closeScoreInfoModal);
$('#scoreInfoModal')?.addEventListener('click', e => {
  if (e.target.id === 'scoreInfoModal') closeScoreInfoModal();
});

function getCurrentUserId() {
  if (!getAuthToken()) return '';
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    const p = raw ? JSON.parse(raw) : null;
    return p?._id ? String(p._id) : '';
  } catch { return ''; }
}

function canRemoveReport(h) {
  const uid = getCurrentUserId();
  if (h.ownerId && uid && String(h.ownerId) === uid) return true;
  if (!h.ownerId && uid) return true; // allow removing legacy reports saved before owner_id tracking
  if (!h.fromDb && h.localOwned) return true;
  return false;
}

function buildHazardPopup(h) {
  const d = document.createElement('div');
  d.className = 'popup haz-popup';
  const noteHtml = h.note ? `<div class="haz-note">${esc(h.note)}</div>` : '';
  const removable = canRemoveReport(h);
  d.innerHTML = `
    <b>${esc(h.cat)} reported</b>
    <div>${ago(h.ago)} · <span class="v">${h.votes}</span> verified</div>
    ${noteHtml}
    <div class="haz-actions">
      <button type="button" class="haz-verify">👍 Verify</button>
      ${removable ? '<button type="button" class="haz-remove">🗑️ Remove</button>' : ''}
    </div>`;

  const verifyBtn = $('.haz-verify', d);
  verifyBtn.onclick = () => {
    h.votes++;
    $('.v', d).textContent = h.votes;
    verifyBtn.disabled = true;
    verifyBtn.textContent = 'Thanks!';
    if (h.fromDb && h.id) {
      fetch(`${API_BASE}/reports/${h.id}/confirm`, { method: 'POST' }).catch(() => { });
    }
  };

  const removeBtn = $('.haz-remove', d);
  if (removeBtn) {
    removeBtn.onclick = async () => {
      removeBtn.disabled = true;
      removeBtn.textContent = 'Removing…';
      if (h.fromDb && h.id) {
        try {
          const res = await fetch(`${API_BASE}/reports/${h.id}`, {
            method: 'DELETE',
            headers: authHeaders()
          });
          if (!res.ok) {
            const json = await res.json().catch(() => ({}));
            throw new Error(json.message || 'Could not remove hazard');
          }
        } catch (err) {
          removeBtn.disabled = false;
          removeBtn.textContent = '🗑️ Remove';
          toast(err.message || 'Could not remove hazard');
          return;
        }
      }
      state.reports = state.reports.filter(r => r !== h && r.id !== h.id);
      safetyMap.closePopup();
      routeMap.closePopup();
      renderReports();
      drawRoutes();
      toast('Hazard removed from map');
    };
  }
  return d;
}

async function loadReportsFromDB() {
  const sevMap = { harassment_spot: 3, dark_street: 2, broken_road: 1 };
  const labelMap = {
    harassment_spot: 'Harassment spot',
    dark_street: 'Dark street',
    broken_road: 'Broken road'
  };
  const combined = [];
  try {
    const res = await fetch(`${API_BASE}/reports`);
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list)) {
        list
          .filter(r => Number.isFinite(Number(r.latitude)) && Number.isFinite(Number(r.longitude)))
          .forEach(r => combined.push({
            id: r._id,
            ownerId: r.owner_id ? String(r.owner_id) : null,
            pos: [Number(r.latitude), Number(r.longitude)],
            cat: r.category || 'Hazard',
            note: r.description || '',
            sev: Number(r.severity) || 2,
            ago: r.createdAt ? Math.max(0, Math.round((Date.now() - new Date(r.createdAt).getTime()) / 60000)) : 0,
            votes: Number(r.confirmations) || 1,
            route: null,
            fromDb: true
          }));
      }
    }
  } catch { }

  try {
    const res2 = await fetch(`${API_BASE}/community-reports/public`);
    if (res2.ok) {
      const json2 = await res2.json();
      const list2 = Array.isArray(json2?.data) ? json2.data : [];
      list2
        .filter(r => Number.isFinite(Number(r.latitude)) && Number.isFinite(Number(r.longitude)))
        .forEach(r => combined.push({
          id: r._id,
          ownerId: null,
          pos: [Number(r.latitude), Number(r.longitude)],
          cat: labelMap[r.category] || r.category || 'Hazard',
          note: r.description || '',
          sev: sevMap[r.category] || 2,
          ago: r.createdAt ? Math.max(0, Math.round((Date.now() - new Date(r.createdAt).getTime()) / 60000)) : 0,
          votes: Number(r.confirmCount) || 1,
          route: null,
          fromDb: false,
          fromCommunity: true
        }));
    }
  } catch { }

  if (combined.length) {
    state.reports = combined;
    if (typeof renderReports === 'function') renderReports();
  }
}
loadReportsFromDB();

function parseOsrmRoute(r, id) {
  const pts = r.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
  const legSteps = (r.legs || []).flatMap(l => l.steps || []);
  const { score, reportCount } = scoreRoute(pts);
  return {
    id, name: 'Route', icon: '🧭',
    min: Math.max(1, Math.round(r.duration / 60)),
    dist: +(r.distance / 1000).toFixed(1),
    durationSec: Math.round(r.duration),
    distanceM: Math.round(r.distance),
    score, reportCount, pts,
    segments: [],
    confidence: null,
    period: (new Date().getHours() >= 18 || new Date().getHours() < 6) ? 'night' : 'day',
    variableAverages: null,
    steps: legSteps.length ? legSteps.map(formatStep) : ['Follow highlighted route to destination'],
    stepPts: legSteps.length ? legSteps.map(s => [s.maneuver.location[1], s.maneuver.location[0]]) : [pts[0]]
  };
}

function isNearDuplicateRoute(a, b) {
  if (!a?.pts?.length || !b?.pts?.length) return true;
  const distRatio = Math.abs(a.distanceM - b.distanceM) / Math.max(1, Math.min(a.distanceM, b.distanceM));
  const midA = a.pts[Math.floor(a.pts.length / 2)];
  const midB = b.pts[Math.floor(b.pts.length / 2)];
  const midGapM = km(midA, midB) * 1000;
  const qA = a.pts[Math.floor(a.pts.length / 4)];
  const qB = b.pts[Math.floor(b.pts.length / 4)];
  const qGapM = km(qA, qB) * 1000;
  const minGapM = Math.max(50, Math.min(a.distanceM, b.distanceM) * 0.04);
  return distRatio < 0.04 && midGapM < minGapM && qGapM < minGapM;
}

function buildDetourWaypoints(fromPos, toPos) {
  const latRef = (fromPos[0] + toPos[0]) / 2;
  const cosLat = Math.max(0.2, Math.cos(latRef * Math.PI / 180));
  const dx = (toPos[1] - fromPos[1]) * cosLat;
  const dy = toPos[0] - fromPos[0];
  const straightKm = Math.max(0.3, km(fromPos, toPos));
  const norm = Math.hypot(dx, dy);
  if (!norm) return [];
  // Unit perpendicular vector in scaled lat/lng space
  const px = -dy / norm;
  const py = dx / norm;
  // Gentle offset (~18% of route length, clamped 0.15 km – 2.0 km)
  const offsetKm = Math.min(2.0, Math.max(0.15, straightKm * 0.18));
  const degLat = offsetKm / 110.54;
  const degLng = offsetKm / (111.32 * cosLat);
  const midLat = (fromPos[0] + toPos[0]) / 2;
  const midLng = (fromPos[1] + toPos[1]) / 2;
  return [
    [midLat + py * degLat, midLng + px * degLng],
    [midLat - py * degLat, midLng - px * degLng]
  ];
}

async function fetchRoutes(fromPos, toPos) {
  const baseUrl = `https://router.project-osrm.org/route/v1/foot/${fromPos[1]},${fromPos[0]};${toPos[1]},${toPos[0]}?alternatives=3&steps=true&geometries=geojson&overview=full`;
  const data = await fetchJson(baseUrl, 9000);
  if (!data.routes?.length) throw new Error('No routes found');

  const collected = [];
  const addUnique = (routeObj, maxDistM = Infinity) => {
    if (!routeObj || routeObj.distanceM > maxDistM) return;
    if (collected.some(existing => isNearDuplicateRoute(existing, routeObj))) return;
    collected.push({ ...routeObj, id: 'r' + collected.length });
  };

  data.routes.forEach((r, i) => addUnique(parseOsrmRoute(r, 'r' + i)));
  const primaryDistM = collected[0]?.distanceM || 1;

  // OSRM often returns only 1 route; fetch gentle left/right waypoint detours to surface up to 3 real roads
  if (collected.length < 3 && primaryDistM <= 50000) {
    const waypoints = buildDetourWaypoints(fromPos, toPos);
    const detourResults = await Promise.allSettled(
      waypoints.map(wp =>
        fetchJson(
          `https://router.project-osrm.org/route/v1/foot/${fromPos[1]},${fromPos[0]};${wp[1]},${wp[0]};${toPos[1]},${toPos[0]}?steps=true&geometries=geojson&overview=full`,
          7000
        )
      )
    );
    detourResults.forEach(res => {
      if (res.status === 'fulfilled' && res.value?.routes?.[0] && collected.length < 3) {
        addUnique(parseOsrmRoute(res.value.routes[0], 'r' + collected.length), primaryDistM * 2.2);
      }
    });
  }

  const parsed = collected.slice(0, 3).map((r, i) => ({
    ...r,
    id: 'r' + i,
    name: 'Route ' + (i + 1)
  }));

  // Score up to 3 alternative routes via R2 backend (real Overpass OSM + approved DB reports)
  try {
    const res = await fetch(`${API_BASE}/routes/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        departureTime: new Date().toISOString(),
        routes: parsed.map(r => ({
          id: r.id,
          pts: r.pts,
          durationSec: r.durationSec,
          distanceM: r.distanceM
        }))
      })
    });
    if (res.ok) {
      const json = await res.json();
      r2OsmMeta = json.osm || null;
      const byId = new Map((json.routes || []).map(x => [x.id, x]));
      parsed.forEach(r => {
        const scored = byId.get(r.id);
        if (!scored) return;
        r.score = scored.safetyScore;
        r.name = scored.label || r.name;
        r.icon = scored.icon || r.icon;
        r.confidence = scored.confidence;
        r.period = scored.period;
        r.variableAverages = scored.variableAverages;
        r.reportCount = scored.reportCount;
        r.segments = Array.isArray(scored.segments) ? scored.segments : [];
      });
      return parsed;
    }
  } catch { }

  // Graceful fallback classification if backend scoring endpoint is offline
  const byTime = [...parsed].sort((a, b) => a.min - b.min)[0];
  byTime.name = parsed.length === 1 ? 'Safest' : 'Fastest'; byTime.icon = parsed.length === 1 ? '🛡️' : '⚡';
  const rest = parsed.filter(r => r !== byTime);
  if (rest.length) {
    const safest = [...rest].sort((a, b) => b.score - a.score)[0];
    safest.name = 'Safest'; safest.icon = '🛡️';
    rest.filter(r => r !== safest).forEach(r => { r.name = 'Balanced'; r.icon = '⚖️'; });
  }
  return parsed;
}

function buildSegmentPopup(seg, idx) {
  const b = seg.breakdown || {};
  const polTxt = b.police?.nearestDistM !== null && b.police?.nearestDistM !== undefined
    ? `${b.police.nearestDistM} m`
    : 'none in range';
  const litTxt = b.lighting?.status ? ` (${b.lighting.status})` : '';
  const openTxt = b.pois ? ` (${b.pois.openCount} open / ${b.pois.nearbyTotal})` : '';
  const hazTxt = b.hazards ? ` (${b.hazards.activeCount} active)` : '';
  const div = document.createElement('div');
  div.className = 'popup seg-popup';
  div.innerHTML = `
    <b>Segment ${idx + 1} · ${seg.score} (${seg.period === 'night' ? '🌙 Night' : '☀️ Day'})</b>
    <div class="seg-rows">
      <div>💡 Lighting (L): <b>${seg.variables.L}</b>${esc(litTxt)}</div>
      <div>🏪 Open POIs (P): <b>${seg.variables.P}</b>${esc(openTxt)}</div>
      <div>🚓 Police (Pol): <b>${seg.variables.Pol}</b> (${esc(polTxt)})</div>
      <div>⚠️ Hazards (H): <b>${seg.variables.H}</b>${esc(hazTxt)}</div>
      <div>📊 Confidence: <b>${seg.confidence}%</b> · ${Math.round(seg.lengthM)} m</div>
    </div>`;
  return div;
}

function drawRoutes() {
  Object.values(layers).forEach(l => routeMap.removeLayer(l)); layers = {};
  segmentLayer.clearLayers();
  hazardLayer.clearLayers();
  if (!routes.length) return;
  routes.forEach(r => {
    const sel = selRoute === r.id;
    const hasSegs = Boolean(r.segments?.length && (sel || !selRoute));
    layers[r.id] = L.polyline(r.pts, {
      color: scoreColor(r.score),
      weight: sel ? 4 : 5,
      opacity: selRoute && !sel ? .28 : (hasSegs ? 0 : .9),
      dashArray: !hasSegs && r.score < 40 ? '10 8' : null
    }).addTo(routeMap).on('click', () => pick(r.id));

    // Draw individual color-coded segments for the selected route (or all if none selected)
    if (hasSegs) {
      r.segments.forEach((seg, idx) => {
        const line = L.polyline(seg.coords?.length >= 2 ? seg.coords : [seg.start, seg.end], {
          color: scoreColor(seg.score),
          weight: sel ? 7 : 5,
          opacity: sel ? .96 : .9
        }).addTo(segmentLayer);
        line.bindPopup(() => buildSegmentPopup(seg, idx));
      });
    }
  });
  state.reports.filter(h => !selRoute || !h.route || h.route === selRoute).forEach(h => {
    L.marker(h.pos, { icon: emoji('⚠️', 24) }).addTo(hazardLayer).bindPopup(() => buildHazardPopup(h));
  });
}
function renderDeck() {
  $('#routeDeck').innerHTML = routes.map(r => `
    <div class="rcard ${selRoute === r.id ? 'sel' : ''}" data-id="${r.id}">
      <h4>
        <span>${r.icon} ${esc(routeDisplayName(r.name))}</span>
        <span class="score-wrap">
          <span class="badge ${scoreClass(r.score)}">${r.score} · ${scoreLabel(r.score)}</span>
          <button type="button" class="score-info-btn" data-info="1" title="${esc(tr('score_info_title'))}" aria-label="${esc(tr('score_info_title'))}">ⓘ</button>
        </span>
      </h4>
      <div class="meta">${r.min} min · ${r.dist} km · ${r.reportCount ?? 0} reports${r.confidence !== null ? ` · ${r.confidence}% conf` : ''}${r.period ? ` · ${r.period === 'night' ? '🌙' : '☀️'}` : ''}</div>
      ${selRoute === r.id
      ? `<div class="row2"><button type="button" class="go start" data-start="${r.id}">${esc(tr('btn_start'))}</button><button type="button" class="go" data-preview="${r.id}">${esc(tr('btn_preview'))}</button><button type="button" class="go" data-speak="${r.id}">${esc(tr('btn_listen'))}</button></div>`
      : `<button type="button" class="go">${esc(tr('btn_select_route'))}</button>`}
    </div>`).join('');
  $$('.rcard').forEach(c => c.onclick = () => {
    const id = c.dataset.id;
    if (selRoute !== id) pick(id);
  });
  $$('[data-info]').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    openScoreInfoModal();
  });
  $$('[data-speak]').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    const r = routes.find(x => x.id === btn.dataset.speak);
    if (!r) return;
    speakText('msg_routes_found', {
      count: routes.length,
      best: routeDisplayName(r.name),
      score: r.score,
      min: r.min
    }, true);
  });
  $$('[data-start]').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    startLiveNavigation(btn.dataset.start);
  });
  $$('[data-preview]').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    startPreview();
  });
}
function pick(id) {
  selRoute = id; renderDeck(); drawRoutes(); $('#navPreview').classList.add('hidden');
  routeMap.fitBounds(layers[id].getBounds(), { padding: [30, 30] });
}
function startPreview() {
  stepIdx = 0; $('#navPreview').classList.remove('hidden'); showStep();
}
function showStep() {
  const r = routes.find(x => x.id === selRoute), n = r.steps.length;
  const p = r.stepPts?.[stepIdx] || r.pts[Math.min(Math.round(stepIdx * (r.pts.length - 1) / Math.max(1, n - 1)), r.pts.length - 1)];
  if (stepMarker) routeMap.removeLayer(stepMarker);
  stepMarker = L.marker(p, { icon: emoji('🚶', 28) }).addTo(routeMap); routeMap.panTo(p);
  $('#navPreview').innerHTML = `<div class="between"><b>${r.icon} ${r.name} route</b><span class="hint">Step ${stepIdx + 1}/${n}</span></div>
    <div class="stp">${esc(r.steps[stepIdx])}</div>
    <div class="row2"><button class="ghost" id="pv">◀ Back</button><button class="primary" id="nx">${stepIdx === n - 1 ? 'Finish' : 'Next ▶'}</button></div>`;
  $('#pv').onclick = () => { stepIdx = Math.max(0, stepIdx - 1); showStep(); };
  $('#nx').onclick = () => { if (stepIdx === n - 1) { $('#navPreview').classList.add('hidden'); if (stepMarker) routeMap.removeLayer(stepMarker); } else { stepIdx++; showStep(); } };
}

// autocomplete for #from and #to via OpenStreetMap Nominatim
let sugTimer = 0, activeField = null;
const sugList = $('#sugList');
function hideSug() { sugList.classList.add('hidden'); sugList.innerHTML = ''; }
['from', 'to'].forEach(field => {
  const inp = $('#' + field);
  inp.addEventListener('input', () => {
    endpoints[field] = null; activeField = field; clearTimeout(sugTimer);
    const q = inp.value.trim();
    if (q.length < 3) return hideSug();
    sugTimer = setTimeout(async () => {
      try {
        const items = await geocode(q);
        if (activeField !== field || inp.value.trim() !== q || !items.length) return hideSug();
        sugList.innerHTML = items.map((it, idx) => `<button type="button" data-i="${idx}" title="${esc(it.display_name)}">📍 ${esc(it.display_name)}</button>`).join('');
        sugList.classList.remove('hidden');
        $$('button', sugList).forEach(btn => btn.onmousedown = e => {
          e.preventDefault();
          const it = items[+btn.dataset.i], pos = [+it.lat, +it.lon];
          inp.value = it.display_name; endpoints[field] = pos;
          setEndpointMarker(field, pos);
          routeMap.panTo(pos); hideSug();
        });
      } catch { hideSug(); }
    }, 350);
  });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); hideSug(); $('#searchBtn').click(); } else if (e.key === 'Escape') hideSug(); });
});
document.addEventListener('click', e => { if (!e.target.closest('.search')) hideSug(); });

$('#searchBtn').onclick = async () => {
  const b = $('#searchBtn'), fromTxt = $('#from').value.trim(), toTxt = $('#to').value.trim();
  if (!fromTxt || !toTxt) return toast(tr('msg_enter_both'));
  hideSug(); b.textContent = tr('btn_finding_routes'); b.disabled = true;
  try {
    if (!endpoints.from) {
      const res = await geocode(fromTxt);
      if (!res.length) throw new Error('Start location not found');
      endpoints.from = [+res[0].lat, +res[0].lon];
    }
    if (!endpoints.to) {
      const res = await geocode(toTxt);
      if (!res.length) throw new Error('Destination not found');
      endpoints.to = [+res[0].lat, +res[0].lon];
    }
    setEndpointMarker('from', endpoints.from);
    setEndpointMarker('to', endpoints.to);
    routes = await fetchRoutes(endpoints.from, endpoints.to);
    selRoute = null; $('#navPreview').classList.add('hidden');
    if (stepMarker) { routeMap.removeLayer(stepMarker); stepMarker = null; }
    renderDeck(); drawRoutes();
    routeMap.fitBounds(L.latLngBounds([endpoints.from, endpoints.to]), { padding: [36, 36] });
    const best = routes.find(x => x.name === 'Safest') || routes[0];
    const spokenVars = {
      count: routes.length,
      best: routeDisplayName(best?.name || 'Safest'),
      score: best?.score ?? 0,
      min: best?.min ?? 1
    };
    toast(tr('msg_routes_found', spokenVars));
    speakText('msg_routes_found', spokenVars);
  } catch (err) {
    toast(err.message || 'Could not fetch routes — check internet');
  } finally {
    b.textContent = tr('btn_find_routes'); b.disabled = false;
  }
};

// Pre-fill and search if opened from Travel Routes / Tours; otherwise center on user's location if permitted
const urlParams = new URLSearchParams(window.location.search);
const fromParam = urlParams.get('from');
const toParam = urlParams.get('to');
if (fromParam && toParam) {
  $('#from').value = fromParam;
  $('#to').value = toParam;
  endpoints.from = null;
  endpoints.to = null;
  setTimeout(() => $('#searchBtn').click(), 100);
} else if (navigator.geolocation) {
  navigator.geolocation.getCurrentPosition(
    p => updateUserLocation([p.coords.latitude, p.coords.longitude], true),
    () => { },
    { timeout: 4000, maximumAge: 300000, enableHighAccuracy: false }
  );
}
$('#swapBtn').onclick = () => {
  const f = $('#from'), t = $('#to');[f.value, t.value] = [t.value, f.value];
  [endpoints.from, endpoints.to] = [endpoints.to, endpoints.from];
  setEndpointMarker('from', endpoints.from);
  setEndpointMarker('to', endpoints.to);
};
$('#clearToBtn')?.addEventListener('click', () => {
  const t = $('#to');
  t.value = '';
  endpoints.to = null;
  setEndpointMarker('to', null);
  hideSug();
  t.focus();
});
$('#locBtn').onclick = () => {
  if (!navigator.geolocation) return toast('Geolocation unavailable');
  navigator.geolocation.getCurrentPosition(p => {
    const pos = [p.coords.latitude, p.coords.longitude];
    updateUserLocation(pos, false);
    endpoints.from = pos;
    setEndpointMarker('from', pos);
    $('#from').value = 'My current location'; routeMap.setView(pos, 14);
    toast('Using your current location');
  }, () => toast('Location permission denied — showing India map'), { timeout: 5000, maximumAge: 60000, enableHighAccuracy: false });
};
renderDeck(); drawRoutes();

/* ---------- FEATURE 2: SAFETY MAP ---------- */
const safetyMap = L.map('safetyMap', { zoomControl: false, preferCanvas: true }).setView(userLocated ? state.user.pos : INDIA_CENTER, userLocated ? 14 : 5);
if (userLocated) {
  safetyUserDot = L.marker(state.user.pos, { icon: makeArrowIcon(userHeading), zIndexOffset: 1000, interactive: false }).addTo(safetyMap);
}
L.control.zoom({ position: 'topright' }).addTo(safetyMap);

/* ---------- R1: LIVE JOURNEY, CHECK-INS, DEVIATION (>200m), AUTO-ARRIVAL (≤50m) & FAKE CALL ---------- */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}

const DEVIATION_LIMIT_M = 200;
const ARRIVAL_RADIUS_M = 50;
const CHECKIN_INTERVAL_SEC = 120;
const CHECKIN_WARN_SEC = 30;
const LOCATION_SYNC_INTERVAL_MS = 15000;

let liveWatchId = null, followLive = true, liveAccuracyCircle = null;
let activeTravelRouteId = null, activeJourneyId = null, activeJourneyRoute = null;
let liveRecordedPath = [], lastPathPushAt = 0, locationSyncTimer = null;
let checkinTimer = null, checkinRemainingSec = CHECKIN_INTERVAL_SEC;
let deviationAlerted = false, missedCheckinAlerted = false, arrivalHandled = false;
let lastDeviationM = 0, lastDistToDestM = 0;
const activeRouteLayer = L.layerGroup().addTo(safetyMap);
let activeRouteLine = null;

function remainingRouteFromPosition(pos, pts) {
  if (!Array.isArray(pts) || pts.length < 2) return pts || [];
  let bestIdx = 0;
  let bestDist = Infinity;
  let bestProj = pts[0];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const latRef = (pos[0] + a[0] + b[0]) / 3;
    const kx = 111320 * Math.cos(latRef * Math.PI / 180);
    const ky = 110540;
    const px = (pos[1] - a[1]) * kx, py = (pos[0] - a[0]) * ky;
    const bx = (b[1] - a[1]) * kx, by = (b[0] - a[0]) * ky;
    const lenSq = bx * bx + by * by;
    const t = lenSq ? Math.max(0, Math.min(1, (px * bx + py * by) / lenSq)) : 0;
    const proj = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const d = Math.hypot(px - t * bx, py - t * by);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
      bestProj = proj;
    }
  }

  const tail = pts.slice(bestIdx + 1);
  // Start the remaining route right at the user's current arrow head
  if (bestDist <= 40) return [pos, ...tail];
  return [pos, bestProj, ...tail];
}

safetyMap.on('dragstart', () => {
  if (liveWatchId !== null) followLive = false;
});

function pointToSegmentMeters(p, a, b) {
  const latRef = (p[0] + a[0] + b[0]) / 3;
  const kx = 111320 * Math.cos(latRef * Math.PI / 180);
  const ky = 110540;
  const px = (p[1] - a[1]) * kx, py = (p[0] - a[0]) * ky;
  const bx = (b[1] - a[1]) * kx, by = (b[0] - a[0]) * ky;
  const lenSq = bx * bx + by * by;
  const t = lenSq ? Math.max(0, Math.min(1, (px * bx + py * by) / lenSq)) : 0;
  const dx = px - t * bx, dy = py - t * by;
  return Math.hypot(dx, dy);
}

function routeDeviationMeters(pos, pts) {
  if (!Array.isArray(pts) || pts.length === 0) return 0;
  if (pts.length === 1) return km(pos, pts[0]) * 1000;
  let min = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = pointToSegmentMeters(pos, pts[i], pts[i + 1]);
    if (d < min) min = d;
  }
  return min;
}

function fmtMeters(m) {
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function playAlertBeep(freq = 880, count = 2) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < count; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = freq;
      g.gain.value = 0.2;
      o.connect(g).connect(ctx.destination);
      const t0 = ctx.currentTime + i * 0.24;
      o.start(t0);
      o.stop(t0 + 0.16);
    }
  } catch { }
}

function getTrackerUrl(id) {
  const base = location.href.split('?')[0].split('#')[0].replace(/index\.html$/, '');
  return `${base}track.html${id ? `?id=${encodeURIComponent(id)}` : ''}`;
}

function buildTravelRoutePayload(r, status) {
  const pts = Array.isArray(r.pts) ? r.pts : [];
  const startPt = pts[0] || state.user.pos;
  const endPt = pts[pts.length - 1] || state.user.pos;
  return {
    from: {
      name: $('#from').value.trim() || 'Start location',
      latitude: Number(startPt[0]),
      longitude: Number(startPt[1])
    },
    to: {
      name: $('#to').value.trim() || 'Destination',
      latitude: Number(endPt[0]),
      longitude: Number(endPt[1])
    },
    time: `${r.min} min`,
    date: new Date().toISOString(),
    distance: Number(r.dist) || 0,
    safety_percentage: Number(r.score) || 0,
    current_path: pts.map(([latitude, longitude]) => ({ latitude, longitude })),
    mode: `${r.name} Route`,
    status,
    notes: `${r.min} min · ${r.dist} km · ${r.reportCount ?? 0} hazard report(s) nearby`
  };
}

async function saveTravelRouteToDB(payload) {
  if (!getAuthToken()) return null;
  try {
    const res = await fetch(`${API_BASE}/travelroutes`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data || null;
  } catch {
    return null;
  }
}

async function updateTravelRouteInDB(id, patch) {
  if (!id || !getAuthToken()) return;
  try {
    await fetch(`${API_BASE}/travelroutes/${id}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(patch)
    });
  } catch { }
}

async function postJourney(path, body = {}) {
  try {
    const res = await fetch(`${API_BASE}/journeys${path}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body)
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data || null;
  } catch {
    return null;
  }
}

function showLiveAlert(msg, showDismiss = true) {
  const bar = $('#liveTrackBar');
  const strip = $('#liveAlertStrip');
  if (!strip) return;
  bar.classList.add('alert');
  strip.classList.remove('hidden');
  strip.innerHTML = `<span>${esc(msg)}</span>${showDismiss ? '<button type="button" class="live-btn" id="dismissLiveAlert">OK</button>' : ''}`;
  if (showDismiss) {
    $('#dismissLiveAlert').onclick = () => {
      strip.classList.add('hidden');
      bar.classList.remove('alert');
    };
  }
}

function updateLiveMetricsUI() {
  const distEl = $('#liveDistVal');
  const devEl = $('#liveDevVal');
  const chkEl = $('#liveCheckinVal');
  if (distEl) distEl.textContent = fmtMeters(lastDistToDestM);
  if (devEl) {
    devEl.textContent = fmtMeters(lastDeviationM);
    devEl.style.color = lastDeviationM > DEVIATION_LIMIT_M ? 'var(--danger)' : '';
  }
  if (chkEl) {
    chkEl.textContent = fmtClock(checkinRemainingSec);
    chkEl.style.color = checkinRemainingSec <= CHECKIN_WARN_SEC ? 'var(--warn)' : '';
  }
  const big = $('#checkinBigTimer');
  if (big) big.textContent = fmtClock(checkinRemainingSec);
}

function triggerCheckIn(manual = true) {
  checkinRemainingSec = CHECKIN_INTERVAL_SEC;
  missedCheckinAlerted = false;
  $('#checkinSheet').classList.add('hidden');
  $('#liveTrackBar').classList.remove('alert');
  const strip = $('#liveAlertStrip');
  if (strip) strip.classList.add('hidden');
  updateLiveMetricsUI();
  if (activeJourneyId) {
    postJourney(`/${activeJourneyId}/checkin`, {});
  }
  if (manual) {
    toast(tr('msg_checkin_ok'));
    speakText('msg_checkin_ok');
  }
}

function triggerJourneyAlert(type, message, distance_m) {
  playAlertBeep(type === 'sos' ? 980 : 760, 3);
  navigator.vibrate?.([200, 100, 200]);
  showLiveAlert(message);
  toast(message);
  speakText(message);
  $('#userStatus').textContent = tr('status_alert');
  if (activeJourneyId) {
    postJourney(`/${activeJourneyId}/alert`, {
      type,
      message,
      latitude: state.user.pos[0],
      longitude: state.user.pos[1],
      distance_m
    });
  }
}

function startCheckinTimer() {
  clearInterval(checkinTimer);
  checkinRemainingSec = CHECKIN_INTERVAL_SEC;
  missedCheckinAlerted = false;
  updateLiveMetricsUI();
  checkinTimer = setInterval(() => {
    if (!activeJourneyRoute) return clearInterval(checkinTimer);
    checkinRemainingSec--;
    updateLiveMetricsUI();
    if (checkinRemainingSec === CHECKIN_WARN_SEC && !missedCheckinAlerted) {
      $('#checkinPromptMsg').textContent = 'Please confirm you are safe before the timer runs out, or an alert will be sent to your trusted contacts.';
      $('#checkinSheet').classList.remove('hidden');
      playAlertBeep(660, 1);
    }
    if (checkinRemainingSec <= 0 && !missedCheckinAlerted) {
      missedCheckinAlerted = true;
      $('#checkinSheet').classList.add('hidden');
      triggerJourneyAlert('missed_checkin', '⏰ Missed check-in! Alert sent to trusted contacts.');
    }
  }, 1000);
}

function handleJourneyPosition(pos, acc = 0, forcePush = false, heading = null) {
  if (!activeJourneyRoute || arrivalHandled) return;
  const r = activeJourneyRoute;
  const dest = r.pts[r.pts.length - 1];
  updateUserLocation(pos, false, heading);

  if (!liveAccuracyCircle) {
    liveAccuracyCircle = L.circle(pos, { radius: acc || 20, color: '#3b82f6', weight: 1, fillColor: '#3b82f6', fillOpacity: .12 }).addTo(safetyMap);
  } else {
    liveAccuracyCircle.setLatLng(pos).setRadius(acc || 20);
  }
  if (followLive) safetyMap.setView(pos, Math.max(safetyMap.getZoom(), 16));

  // Trim passed portion of the route so the line shrinks to the user's arrow head
  if (activeRouteLine && r.pts.length >= 2) {
    activeRouteLine.setLatLngs(remainingRouteFromPosition(pos, r.pts));
  }

  lastDeviationM = routeDeviationMeters(pos, r.pts);
  lastDistToDestM = dest ? km(pos, dest) * 1000 : 0;
  updateLiveMetricsUI();

  const meta = $('#liveTrackMeta');
  if (meta) meta.textContent = acc ? `Live GPS active (±${acc} m)` : 'Live tracking active';

  // Auto-end within 50 m of destination and notify contacts
  if (dest && lastDistToDestM <= ARRIVAL_RADIUS_M) {
    arrivalHandled = true;
    const distRounded = Math.round(lastDistToDestM);
    const jId = activeJourneyId;
    const trId = activeTravelRouteId;
    const destName = $('#to').value.trim() || 'destination';
    if (jId) {
      postJourney(`/${jId}/end`, {
        reason: 'arrived',
        latitude: pos[0],
        longitude: pos[1],
        distance_m: distRounded
      });
    }
    if (trId) {
      updateTravelRouteInDB(trId, {
        status: 'Arrived safely',
        current_path: liveRecordedPath.concat([{ latitude: pos[0], longitude: pos[1] }])
      });
    }
    stopLiveNavigation(true);
    playAlertBeep(587, 2);
    const arrivedTxt = tr('msg_arrived_speak', { dist: distRounded, dest: destName });
    $('#arrivedMsg').textContent = arrivedTxt;
    speakText(arrivedTxt);
    $('#arrivedTrackLink').href = `track.html${jId ? `?id=${encodeURIComponent(jId)}` : ''}`;
    $('#arrivedOverlay').classList.remove('hidden');
    return;
  }

  // Deviation alert > 200 m
  if (lastDeviationM > DEVIATION_LIMIT_M && !deviationAlerted) {
    deviationAlerted = true;
    triggerJourneyAlert(
      'deviation',
      tr('msg_deviation_alert', { dist: Math.round(lastDeviationM) }),
      Math.round(lastDeviationM)
    );
  } else if (lastDeviationM <= DEVIATION_LIMIT_M && deviationAlerted) {
    deviationAlerted = false;
  }

  const now = Date.now();
  const last = liveRecordedPath[liveRecordedPath.length - 1];
  const moved = !last || km([last.latitude, last.longitude], pos) >= 0.025;
  if (forcePush || (moved && now - lastPathPushAt >= 4000)) {
    liveRecordedPath.push({ latitude: pos[0], longitude: pos[1] });
    lastPathPushAt = now;
    saveActiveJourneyState();
    if (activeJourneyId) {
      postJourney(`/${activeJourneyId}/location`, {
        latitude: pos[0],
        longitude: pos[1],
        accuracy_m: acc,
        deviation_m: Math.round(lastDeviationM),
        distance_to_dest_m: Math.round(lastDistToDestM)
      });
    }
    if (activeTravelRouteId && now % 2 === 0) {
      updateTravelRouteInDB(activeTravelRouteId, { current_path: liveRecordedPath });
    }
  }
}

const ACTIVE_JOURNEY_KEY = 'safeguard_active_journey';

function saveActiveJourneyState() {
  if (!activeJourneyRoute) return;
  try {
    localStorage.setItem(ACTIVE_JOURNEY_KEY, JSON.stringify({
      activeJourneyId,
      activeTravelRouteId,
      route: activeJourneyRoute,
      fromTxt: $('#from').value,
      toTxt: $('#to').value,
      checkinRemainingSec,
      lastDeviationM,
      lastDistToDestM,
      deviationAlerted,
      missedCheckinAlerted,
      liveRecordedPath,
      savedAt: Date.now()
    }));
  } catch { }
}

function clearActiveJourneyState() {
  try { localStorage.removeItem(ACTIVE_JOURNEY_KEY); } catch { }
}

function startGpsWatch() {
  clearInterval(locationSyncTimer);
  locationSyncTimer = setInterval(() => {
    if (!activeJourneyRoute || !activeJourneyId || arrivalHandled) return;
    postJourney(`/${activeJourneyId}/location`, {
      latitude: state.user.pos[0],
      longitude: state.user.pos[1],
      accuracy_m: 0,
      deviation_m: Math.round(lastDeviationM),
      distance_to_dest_m: Math.round(lastDistToDestM)
    });
  }, LOCATION_SYNC_INTERVAL_MS);

  if (!navigator.geolocation) {
    const meta = $('#liveTrackMeta');
    if (meta) meta.textContent = 'Geolocation unavailable — use Demo controls';
    return;
  }
  if (liveWatchId !== null) navigator.geolocation.clearWatch(liveWatchId);
  liveWatchId = navigator.geolocation.watchPosition(
    p => handleJourneyPosition(
      [p.coords.latitude, p.coords.longitude],
      Math.round(p.coords.accuracy || 0),
      false,
      Number.isFinite(p.coords.heading) ? p.coords.heading : null
    ),
    () => {
      const meta = $('#liveTrackMeta');
      if (meta) meta.textContent = 'GPS blocked — use Demo controls to test';
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
  );
}

function restoreActiveJourney() {
  try {
    const raw = localStorage.getItem(ACTIVE_JOURNEY_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved?.route?.pts?.length) return clearActiveJourneyState();
    // Ignore stale journeys older than 6 hours
    if (Date.now() - (saved.savedAt || 0) > 6 * 3600 * 1000) return clearActiveJourneyState();

    activeJourneyId = saved.activeJourneyId || null;
    activeTravelRouteId = saved.activeTravelRouteId || null;
    activeJourneyRoute = saved.route;
    if (saved.fromTxt) $('#from').value = saved.fromTxt;
    if (saved.toTxt) $('#to').value = saved.toTxt;
    lastDeviationM = Number(saved.lastDeviationM) || 0;
    lastDistToDestM = Number(saved.lastDistToDestM) || 0;
    deviationAlerted = Boolean(saved.deviationAlerted);
    missedCheckinAlerted = Boolean(saved.missedCheckinAlerted);
    liveRecordedPath = Array.isArray(saved.liveRecordedPath) ? saved.liveRecordedPath : [];
    const elapsed = Math.max(0, Math.floor((Date.now() - (saved.savedAt || Date.now())) / 1000));
    checkinRemainingSec = Math.max(1, (Number(saved.checkinRemainingSec) || CHECKIN_INTERVAL_SEC) - elapsed);

    switchTab('map');
    const r = activeJourneyRoute;
    const routeLine = L.polyline(r.pts, { color: scoreColor(r.score), weight: 6, opacity: .95 }).addTo(activeRouteLayer);
  activeRouteLine = routeLine;
    L.marker(r.pts[0], { icon: emoji('🟢', 20) }).addTo(activeRouteLayer);
    L.marker(r.pts[r.pts.length - 1], { icon: emoji('📍', 28) }).addTo(activeRouteLayer);
    followLive = true;
    $('#userStatus').textContent = (deviationAlerted || missedCheckinAlerted) ? 'ALERT active' : 'Live tracking';
    renderLiveBar(r, 'Resumed live tracking');
    if (activeJourneyId) {
      const shareEl = $('#liveShareBtn');
      if (shareEl) shareEl.href = getTrackerUrl(activeJourneyId);
    }
    updateLiveMetricsUI();
    clearInterval(checkinTimer);
    checkinTimer = setInterval(() => {
      if (!activeJourneyRoute) return clearInterval(checkinTimer);
      checkinRemainingSec--;
      updateLiveMetricsUI();
      if (checkinRemainingSec === CHECKIN_WARN_SEC && !missedCheckinAlerted) {
        $('#checkinPromptMsg').textContent = 'Please confirm you are safe before the timer runs out, or an alert will be sent to your trusted contacts.';
        $('#checkinSheet').classList.remove('hidden');
        playAlertBeep(660, 1);
      }
      if (checkinRemainingSec <= 0 && !missedCheckinAlerted) {
        missedCheckinAlerted = true;
        $('#checkinSheet').classList.add('hidden');
        triggerJourneyAlert('missed_checkin', '⏰ Missed check-in! Alert sent to trusted contacts.');
      }
    }, 1000);
    setTimeout(() => {
      if (userLocated) safetyMap.setView(state.user.pos, 16);
      else safetyMap.fitBounds(routeLine.getBounds(), { padding: [40, 40] });
    }, 80);
    startGpsWatch();
  } catch { }
}

function stopLiveNavigation(silent = false) {
  if (liveWatchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(liveWatchId);
  }
  liveWatchId = null;
  clearInterval(checkinTimer);
  checkinTimer = null;
  clearInterval(locationSyncTimer);
  locationSyncTimer = null;
  followLive = true;
  $('#checkinSheet').classList.add('hidden');
  if (!silent && activeJourneyId && !arrivalHandled) {
    postJourney(`/${activeJourneyId}/end`, {
      reason: 'stopped',
      latitude: state.user.pos[0],
      longitude: state.user.pos[1],
      distance_m: Math.round(lastDistToDestM)
    });
  }
  if (!silent && activeTravelRouteId && !arrivalHandled) {
    const patch = { status: 'Completed safely' };
    if (liveRecordedPath.length) patch.current_path = liveRecordedPath;
    updateTravelRouteInDB(activeTravelRouteId, patch);
  }
  activeTravelRouteId = null;
  activeJourneyId = null;
  activeJourneyRoute = null;
  liveRecordedPath = [];
  lastPathPushAt = 0;
  deviationAlerted = false;
  missedCheckinAlerted = false;
  activeRouteLayer.clearLayers();
  activeRouteLine = null;
  if (liveAccuracyCircle) {
    safetyMap.removeLayer(liveAccuracyCircle);
    liveAccuracyCircle = null;
  }
  const bar = $('#liveTrackBar');
  bar.classList.add('hidden');
  bar.classList.remove('alert');
  clearActiveJourneyState();
  $('#userStatus').textContent = document.body.classList.contains('saver') ? 'Battery saver' : 'Protected';
  if (!silent) toast('Live journey stopped');
}

function renderLiveBar(r, statusText) {
  const bar = $('#liveTrackBar');
  bar.innerHTML = `
    <div id="liveAlertStrip" class="live-alert-strip hidden"></div>
    <div class="live-head">
      <span class="live-dot"></span>
      <div class="live-info">
        <strong>${r.icon} ${esc(routeDisplayName(r.name))} · ${r.min} min (${r.dist} km)</strong>
        <span id="liveTrackMeta">${esc(statusText)}</span>
      </div>
      <button type="button" class="live-btn" id="recenterLiveBtn" title="Center on me" aria-label="Center on me">📍</button>
      <button type="button" class="live-btn" id="toggleDemoBtn" title="Demo simulation">${esc(tr('live_demo'))}</button>
      <button type="button" class="live-btn stop" id="stopLiveBtn">${esc(tr('live_stop'))}</button>
    </div>
    <div class="live-metrics">
      <div><span>${esc(tr('live_to_dest'))}</span><strong id="liveDistVal">—</strong></div>
      <div><span>${esc(tr('live_off_route'))}</span><strong id="liveDevVal">0 m</strong></div>
      <div><span>${esc(tr('live_checkin'))}</span><strong id="liveCheckinVal">${fmtClock(CHECKIN_INTERVAL_SEC)}</strong></div>
    </div>
    <div class="live-actions">
      <button type="button" class="la-safe" id="liveCheckinBtn">${esc(tr('live_safe'))}</button>
      <a id="liveShareBtn" href="track.html" target="_blank" rel="noopener">${esc(tr('live_track'))}</a>
      <button type="button" id="liveFakeCallBtn">${esc(tr('live_call'))}</button>
      <button type="button" class="la-sos" id="liveQuickSosBtn">${esc(tr('live_sos'))}</button>
    </div>
    <div id="liveDemoRow" class="demo-row hidden">
      <button type="button" id="demoDeviateBtn">Deviate +250m</button>
      <button type="button" id="demoMissBtn">Miss Check-in</button>
      <button type="button" id="demoArriveBtn">Arrive ≤50m</button>
    </div>`;
  bar.classList.remove('hidden');

  $('#recenterLiveBtn').onclick = () => {
    followLive = true;
    if (userLocated) safetyMap.setView(state.user.pos, 16);
  };
  $('#stopLiveBtn').onclick = () => stopLiveNavigation();
  $('#liveCheckinBtn').onclick = () => triggerCheckIn(true);
  $('#liveFakeCallBtn').onclick = () => startFakeCall();
  $('#liveQuickSosBtn').onclick = () => {
    triggerJourneyAlert('sos', '🚨 SOS triggered during live journey!');
    dispatch();
  };
  $('#liveShareBtn').onclick = e => {
    const url = getTrackerUrl(activeJourneyId);
    e.currentTarget.href = url;
    navigator.clipboard?.writeText(url).catch(() => { });
    toast('Live tracker link copied & opening');
  };
  $('#toggleDemoBtn').onclick = () => $('#liveDemoRow').classList.toggle('hidden');

  // Demo controls for hackathon judges
  $('#demoDeviateBtn').onclick = () => {
    const base = state.user.pos && activeJourneyRoute ? activeJourneyRoute.pts[Math.floor(activeJourneyRoute.pts.length / 2)] || state.user.pos : state.user.pos;
    // Offset ~0.0024 deg latitude ≈ 265 m north of the route
    handleJourneyPosition([base[0] + 0.0024, base[1]], 10, true);
  };
  $('#demoMissBtn').onclick = () => {
    checkinRemainingSec = 3;
    missedCheckinAlerted = false;
    $('#checkinPromptMsg').textContent = 'Demo: Check-in expiring in 3 seconds! Tap "I\'m Safe" or wait to trigger missed check-in alert.';
    $('#checkinSheet').classList.remove('hidden');
    updateLiveMetricsUI();
  };
  $('#demoArriveBtn').onclick = () => {
    const dest = r.pts[r.pts.length - 1];
    if (!dest) return;
    // Offset ~0.00018 deg ≈ 20 m from destination (inside 50 m auto-arrival zone)
    handleJourneyPosition([dest[0] + 0.00018, dest[1]], 8, true);
  };
}

async function startLiveNavigation(routeId) {
  const r = routes.find(x => x.id === routeId);
  if (!r) return;
  stopLiveNavigation(true);
  arrivalHandled = false;
  deviationAlerted = false;
  missedCheckinAlerted = false;
  activeJourneyRoute = r;
  switchTab('map');

  const routeLine = L.polyline(r.pts, { color: scoreColor(r.score), weight: 6, opacity: .95 }).addTo(activeRouteLayer);
  activeRouteLine = routeLine;
  if (r.pts.length) {
    L.marker(r.pts[0], { icon: emoji('🟢', 20) }).addTo(activeRouteLayer);
    L.marker(r.pts[r.pts.length - 1], { icon: emoji('📍', 28) }).addTo(activeRouteLayer);
  }

  followLive = true;
  $('#userStatus').textContent = 'Live tracking';
  renderLiveBar(r, 'Starting live GPS & check-in timer…');
  startCheckinTimer();

  const initialPos = userLocated ? state.user.pos : r.pts[0];
  if (initialPos && r.pts.length) {
    lastDistToDestM = km(initialPos, r.pts[r.pts.length - 1]) * 1000;
    lastDeviationM = routeDeviationMeters(initialPos, r.pts);
    updateLiveMetricsUI();
  }

  setTimeout(() => {
    if (userLocated) safetyMap.setView(state.user.pos, 16);
    else safetyMap.fitBounds(routeLine.getBounds(), { padding: [40, 40] });
  }, 80);

  // Store TravelRoute + live Journey in MongoDB
  const trPayload = buildTravelRoutePayload(r, 'In progress');
  liveRecordedPath = initialPos ? [{ latitude: initialPos[0], longitude: initialPos[1] }] : [];
  const trDoc = await saveTravelRouteToDB(trPayload);
  if (trDoc?._id) activeTravelRouteId = trDoc._id;

  const jDoc = await postJourney('', {
    user_name: state.user.name || 'SafeGuard User',
    route_name: r.name,
    travel_route_id: activeTravelRouteId || undefined,
    from: trPayload.from,
    to: trPayload.to,
    route_pts: r.pts.map(([latitude, longitude]) => ({ latitude, longitude })),
    current_pos: initialPos ? { latitude: initialPos[0], longitude: initialPos[1] } : trPayload.from,
    checkin_interval_sec: CHECKIN_INTERVAL_SEC,
    trusted_contacts: state.contacts
  });
  if (jDoc?._id) {
    activeJourneyId = jDoc._id;
    const shareEl = $('#liveShareBtn');
    if (shareEl) shareEl.href = getTrackerUrl(activeJourneyId);
    toast(tr('msg_journey_started', { route: routeDisplayName(r.name) }));
    speakText('msg_journey_started', { route: routeDisplayName(r.name) });
  }
  saveActiveJourneyState();

  startGpsWatch();
}

restoreActiveJourney();

// Check-in sheet buttons
$('#checkinSafeBtn').onclick = () => triggerCheckIn(true);
$('#checkinSosBtn').onclick = () => {
  $('#checkinSheet').classList.add('hidden');
  triggerJourneyAlert('sos', '🚨 SOS triggered from check-in prompt!');
  dispatch();
};
$('#closeArrivedBtn').onclick = () => $('#arrivedOverlay').classList.add('hidden');

/* ---------- FAKE CALL ---------- */
let fcRingTimer = null, fcCallTimer = null, fcSec = 0, fcAudioCtx = null;
function stopFakeRing() {
  clearInterval(fcRingTimer);
  fcRingTimer = null;
  if (fcAudioCtx) {
    fcAudioCtx.close().catch(() => { });
    fcAudioCtx = null;
  }
}
function playFakeRingPulse() {
  navigator.vibrate?.([400, 200, 400]);
  try {
    fcAudioCtx = fcAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = fcAudioCtx.createOscillator(), g = fcAudioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = 440;
    g.gain.value = 0.18;
    o.connect(g).connect(fcAudioCtx.destination);
    o.start();
    o.stop(fcAudioCtx.currentTime + 0.55);
  } catch { }
}
function startFakeCall() {
  const c = state.contacts[0] || { name: 'Mom', phone: '+91 98450 11223', rel: 'Family' };
  $('#fcCaller').textContent = c.name;
  $('#fcSub').textContent = `${c.rel || 'Mobile'} · ${c.phone}`;
  $('#fcStatus').textContent = 'Incoming call…';
  $('#fcTimer').classList.add('hidden');
  $('#fcIncomingBtns').classList.remove('hidden');
  $('#fcActiveBtns').classList.add('hidden');
  $('#fakeCallOverlay').classList.remove('hidden');
  playFakeRingPulse();
  fcRingTimer = setInterval(playFakeRingPulse, 1800);
}
function closeFakeCall() {
  stopFakeRing();
  clearInterval(fcCallTimer);
  fcCallTimer = null;
  fcSec = 0;
  $('#fakeCallOverlay').classList.add('hidden');
}
$('#fcAcceptBtn').onclick = () => {
  stopFakeRing();
  $('#fcStatus').textContent = 'Connected';
  $('#fcIncomingBtns').classList.add('hidden');
  $('#fcActiveBtns').classList.remove('hidden');
  $('#fcTimer').textContent = '00:00';
  $('#fcTimer').classList.remove('hidden');
  fcSec = 0;
  fcCallTimer = setInterval(() => {
    fcSec++;
    $('#fcTimer').textContent = fmtClock(fcSec);
  }, 1000);
};
$('#fcDeclineBtn').onclick = closeFakeCall;
$('#fcEndBtn').onclick = closeFakeCall;
$('#fcMuteBtn').onclick = e => e.currentTarget.classList.toggle('on');
$('#fcSpeakerBtn').onclick = e => e.currentTarget.classList.toggle('on');
$('#fakeCallSosBtn').onclick = startFakeCall;
const zoneGroups = { safe: L.layerGroup(), caution: L.layerGroup(), risk: L.layerGroup() };
state.zones.forEach(z => L.circle(z.pos, { radius: z.r, color: ZC[z.kind], weight: 1, fillColor: ZC[z.kind], fillOpacity: .28 }).bindTooltip(z.label).addTo(zoneGroups[z.kind]));
Object.values(zoneGroups).forEach(g => g.addTo(safetyMap));
const placeLayer = L.layerGroup().addTo(safetyMap), reportLayer = L.layerGroup().addTo(safetyMap);
let placeFilter = 'all';
function renderPlaces() {
  placeLayer.clearLayers();
  state.places.filter(p => placeFilter === 'all' || p.type === placeFilter).forEach(p =>
    L.marker(p.pos, { icon: emoji(ICON[p.type], 32) }).addTo(placeLayer).on('click', () => openDrawer(p)));
}
function renderReports() {
  reportLayer.clearLayers();
  state.reports.forEach(h =>
    L.marker(h.pos, { icon: emoji('⚠️', 22) })
      .addTo(reportLayer)
      .bindTooltip(`${esc(h.cat)} · ${ago(h.ago)}`)
      .bindPopup(() => buildHazardPopup(h))
  );
}
function openDrawer(p) {
  const d = km(state.user.pos, p.pos).toFixed(1), tel = p.phone.replace(/[^\d+]/g, '');
  $('#drawer').innerHTML = `<div class="between"><h3>${ICON[p.type]} ${esc(p.name)}</h3><button id="dx" class="icon">✕</button></div>
    <div class="meta">${d} km away · ${esc(p.phone)}</div>
    <div class="row2"><a class="dcall" href="tel:${tel}">📞 Call Now</a>
    <a class="dnav" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${p.pos[0]},${p.pos[1]}">🧭 Navigate</a></div>`;
  $('#drawer').classList.remove('hidden'); $('#dx').onclick = () => $('#drawer').classList.add('hidden');
}
$$('#zoneFilters .tog').forEach(b => b.onclick = () => {
  b.classList.toggle('on'); const g = zoneGroups[b.dataset.zone];
  b.classList.contains('on') ? g.addTo(safetyMap) : safetyMap.removeLayer(g);
});
$$('#placeFilters .tog').forEach(b => b.onclick = () => {
  $$('#placeFilters .tog').forEach(x => x.classList.toggle('on', x === b)); placeFilter = b.dataset.type; renderPlaces();
});
safetyMap.on('click', () => $('#drawer').classList.add('hidden'));
renderPlaces(); renderReports();

// report modal
let repCat = 'Lighting';
$('#reportBtn').onclick = () => { window.location.href = 'reports.html'; };
function closeReport() { $('#reportModal').classList.add('hidden'); $('#crosshair').classList.add('hidden'); $('#reportBtn').classList.remove('hidden'); $('#reportNote').value = ''; }
$('#closeReport').onclick = closeReport;
$$('#cats button').forEach(b => b.onclick = () => { $$('#cats button').forEach(x => x.classList.toggle('on', x === b)); repCat = b.dataset.c; });
safetyMap.on('click', e => { if (!$('#reportModal').classList.contains('hidden')) safetyMap.panTo(e.latlng); });
$('#submitReport').onclick = async () => {
  const c = safetyMap.getCenter();
  const note = $('#reportNote').value.trim();
  const sev = repCat === 'Crime' || repCat === 'Harassment' ? 3 : repCat === 'Lighting' ? 2 : 1;
  const uid = getCurrentUserId();
  const localRep = {
    id: Date.now(),
    ownerId: uid || null,
    localOwned: true,
    pos: [c.lat, c.lng],
    cat: repCat,
    note,
    sev,
    ago: 0,
    votes: 1,
    route: null
  };
  state.reports.push(localRep);
  renderReports(); drawRoutes(); closeReport();
  try {
    const res = await fetch(`${API_BASE}/reports`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        category: repCat,
        description: note,
        severity: sev,
        status: 'approved',
        confirmations: 1,
        latitude: c.lat,
        longitude: c.lng
      })
    });
    if (res.ok) {
      const json = await res.json();
      if (json.data?._id) {
        localRep.id = json.data._id;
        localRep.fromDb = true;
        if (json.data.owner_id) localRep.ownerId = String(json.data.owner_id);
      }
      toast('Report saved — tap it anytime to remove');
      return;
    }
  } catch { }
  toast('Report added locally (backend offline)');
};

/* ---------- FEATURE 3: SOS ---------- */
const CIRC = 339.3, HOLD_MS = 3000, ring = $('#ringFg'), sos = $('#sosBtn');
let holdStart = 0, raf = 0, cdTimer = 0;
function holdTick() {
  const p = Math.min((performance.now() - holdStart) / HOLD_MS, 1);
  ring.style.strokeDashoffset = CIRC * (1 - p);
  if (p >= 1) { endHold(); startCountdown(); } else raf = requestAnimationFrame(holdTick);
}
function beginHold(e) { if (e.repeat || holdStart) return; holdStart = performance.now(); sos.classList.add('holding'); navigator.vibrate?.(30); raf = requestAnimationFrame(holdTick); }
function endHold() { cancelAnimationFrame(raf); holdStart = 0; sos.classList.remove('holding'); ring.style.strokeDashoffset = CIRC; }
sos.addEventListener('pointerdown', beginHold);
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => sos.addEventListener(ev, endHold));
sos.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); beginHold(e); } });
sos.addEventListener('keyup', endHold);
sos.addEventListener('contextmenu', e => e.preventDefault());

function startCountdown() {
  let n = 3; $('#sosCount').textContent = n; $('#sosOverlay').classList.remove('hidden');
  cdTimer = setInterval(() => { n--; if (n <= 0) { clearInterval(cdTimer); $('#sosOverlay').classList.add('hidden'); dispatch(); } else $('#sosCount').textContent = n; }, 1000);
}
$('#cancelSOS').onclick = () => { clearInterval(cdTimer); $('#sosOverlay').classList.add('hidden'); toast('SOS cancelled'); };

async function dispatch() {
  $('#sosDone').classList.remove('hidden'); $('#sosCoords').textContent = 'Getting your location…'; $('#sosMsg').value = '';
  speakText('msg_sos_speak');
  const pos = await new Promise(res => navigator.geolocation
    ? navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude, true]), () => res([...state.user.pos, false]), { timeout: 6000, enableHighAccuracy: true })
    : res([...state.user.pos, false]));
  const [lat, lng, real] = pos, id = Math.random().toString(36).slice(2, 8);
  const link = `https://safeguard.app/track?id=${id}`;
  let addr = `near ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  try {
    const c = new AbortController(); setTimeout(() => c.abort(), 3000);
    const j = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, { signal: c.signal })).json(); if (j.display_name) addr = j.display_name;
  } catch { }
  const msg = `EMERGENCY: I need help! My current live location is: ${link}. Accompanying address: ${addr}.`;
  $('#sosCoords').textContent = `${real ? 'Live' : 'Demo'} location: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  $('#sosMsg').value = msg;
  const nums = state.contacts.map(c => c.phone).join(',');
  $('#smsBtn').href = `sms:${nums}?body=${encodeURIComponent(msg)}`;
  $('#smsBtn').style.display = $('#autoNotify').checked || nums ? '' : 'none';
  $('#shareBtn').onclick = () => navigator.share ? navigator.share({ title: 'SafeGuard SOS', text: msg }).catch(() => { }) : (navigator.clipboard?.writeText(msg), toast('Message copied'));
  if ($('#autoNotify').checked && state.contacts.length) toast(`Notifying ${state.contacts.length} contact(s) (demo)`);
}
$('#closeSOS').onclick = () => $('#sosDone').classList.add('hidden');

// siren
let actx, osc, sirenTimer;
$('#sirenBtn').onclick = e => {
  const btn = e.currentTarget;
  if (osc) { osc.stop(); osc = null; clearInterval(sirenTimer); btn.classList.remove('on'); btn.textContent = '🔊 Siren'; return; }
  actx = actx || new (window.AudioContext || window.webkitAudioContext)();
  osc = actx.createOscillator(); const g = actx.createGain(); g.gain.value = .6; osc.type = 'square';
  osc.connect(g).connect(actx.destination); osc.start(); let hi = false;
  sirenTimer = setInterval(() => { osc.frequency.setValueAtTime(hi ? 900 : 650, actx.currentTime); hi = !hi; }, 450);
  btn.classList.add('on'); btn.textContent = '⏹ Stop siren';
};

// contacts
function renderContacts() {
  $('#contactCount').textContent = `(${state.contacts.length}/5)`;
  $('#contactList').innerHTML = state.contacts.map((c, i) => `<div class="contact"><div class="avatar">${esc(c.name[0].toUpperCase())}</div>
    <div class="info"><div>${esc(c.name)}</div><div>${esc(c.phone)} · ${esc(c.rel || 'Contact')}</div></div>
    <button data-e="${i}" title="Edit">✏️</button><button data-d="${i}" title="Remove">🗑️</button></div>`).join('') || '<p class="hint">No contacts yet.</p>';
  $('#addContact').classList.toggle('hidden', state.contacts.length >= 5 && $('#contactForm').classList.contains('hidden'));
  $$('[data-d]').forEach(b => b.onclick = () => { state.contacts.splice(+b.dataset.d, 1); saveSharedContacts(); renderContacts(); });
  $$('[data-e]').forEach(b => b.onclick = () => openForm(+b.dataset.e));
}
let editing = -1;
function openForm(i = -1) {
  editing = i; const f = $('#contactForm'), c = state.contacts[i] || {};
  f.name.value = c.name || ''; f.phone.value = c.phone || ''; f.rel.value = c.rel || '';
  f.classList.remove('hidden'); $('#addContact').classList.add('hidden'); f.name.focus();
}
function closeForm() { $('#contactForm').classList.add('hidden'); $('#addContact').classList.remove('hidden'); renderContacts(); }
$('#addContact').onclick = () => openForm();
$('#cancelContact').onclick = closeForm;
$('#contactForm').onsubmit = e => {
  e.preventDefault(); const f = e.target, c = { name: f.name.value.trim(), phone: f.phone.value.trim(), rel: f.rel.value.trim() };
  editing >= 0 ? state.contacts[editing] = c : state.contacts.length < 5 && state.contacts.push(c); saveSharedContacts(); closeForm();
};
renderContacts();
