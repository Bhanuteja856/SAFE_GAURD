/* SafeGuard prototype — all data is mock */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2200); };

/* ---------- mock state ---------- */
const state = {
  user: { name: 'You', pos: [12.9756, 77.6068] },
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
const km = (a, b) => { const R = 6371, d = Math.PI / 180, dl = (b[0] - a[0]) * d, dn = (b[1] - a[1]) * d;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * d) * Math.cos(b[0] * d) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const ago = m => m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago';
const scoreClass = s => s >= 85 ? 'g' : s >= 70 ? 'y' : 'o';
const scoreColor = s => s >= 85 ? '#16a34a' : s >= 70 ? '#eab308' : '#f97316';
const scoreLabel = s => s >= 85 ? 'Safe' : s >= 70 ? 'Fair' : 'Caution';
const emoji = (e, size = 28) => L.divIcon({ className: '', html: `<div class="emj">${e}</div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
const tiles = () => L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });

/* ---------- theme / settings / tabs ---------- */
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#themeBtn').textContent = dark ? '🌙' : '☀️'; $('#setTheme').checked = dark;
}
function setSaver(on) {
  document.body.classList.toggle('saver', on);
  $('#saverBtn').setAttribute('aria-pressed', on); $('#setSaver').checked = on;
  $('#userStatus').textContent = on ? 'Battery saver' : 'Protected';
  toast(on ? 'Battery saver on' : 'Battery saver off');
}
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme !== 'dark');
$('#setTheme').onchange = e => setTheme(e.target.checked);
$('#saverBtn').onclick = () => setSaver(!document.body.classList.contains('saver'));
$('#setSaver').onchange = e => setSaver(e.target.checked);
$('#setHC').onchange = e => document.body.classList.toggle('hc', e.target.checked);
$('#settingsBtn').onclick = () => $('#settings').classList.remove('hidden');
$('#closeSettings').onclick = () => $('#settings').classList.add('hidden');

$$('.bottom button').forEach(b => b.onclick = () => {
  $$('.bottom button').forEach(x => x.classList.toggle('active', x === b));
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + b.dataset.tab));
  setTimeout(() => { routeMap.invalidateSize(); safetyMap.invalidateSize(); }, 50);
});

/* ---------- FEATURE 1: SAFE ROUTES ---------- */
const routeMap = L.map('routeMap', { zoomControl: false }).setView([12.9765, 77.6240], 14);
tiles().addTo(routeMap);
const A = [12.9756, 77.6068], B = [12.9784, 77.6408];
const routes = [
  { id: 'fast', name: 'Fastest', icon: '⚡', min: 14, dist: 3.9, score: 68,
    pts: [A, [12.9738, 77.6110], [12.9722, 77.6150], [12.9760, 77.6215], [12.9776, 77.6290], [12.9780, 77.6350], B],
    steps: ['Head east on MG Road', 'Continue onto Trinity Circle', 'Turn left toward Halasuru', 'Follow Old Madras Rd', 'Turn right onto 100ft Rd', 'Arrive at destination'] },
  { id: 'safe', name: 'Safest', icon: '🛡️', min: 19, dist: 4.6, score: 94,
    pts: [A, [12.9700, 77.6120], [12.9695, 77.6200], [12.9712, 77.6290], [12.9745, 77.6360], B],
    steps: ['Head south-east via Residency Rd', 'Stay on main road past Richmond Circle', 'Pass Domlur Flyover (lit, busy)', 'Turn left toward Indiranagar', 'Arrive at destination'] },
  { id: 'lit', name: 'Well-Lit', icon: '💡', min: 17, dist: 4.2, score: 85,
    pts: [A, [12.9800, 77.6120], [12.9835, 77.6190], [12.9835, 77.6260], [12.9815, 77.6350], B],
    steps: ['Head north-east via Cubbon Rd', 'Turn right at Ulsoor Lake', 'Follow lit lakeside road', 'Turn right onto 100ft Rd', 'Arrive at destination'] }
];
let selRoute = null, layers = {}, hazardLayer = L.layerGroup().addTo(routeMap), stepMarker = null, stepIdx = 0, routesVisible = false;
L.marker(A, { icon: emoji('🟢', 20) }).addTo(routeMap); L.marker(B, { icon: emoji('📍', 28) }).addTo(routeMap);
const userDot = L.circleMarker(state.user.pos, { radius: 7, color: '#fff', weight: 2, fillColor: '#3b82f6', fillOpacity: 1 }).addTo(routeMap);

function drawRoutes() {
  Object.values(layers).forEach(l => routeMap.removeLayer(l)); layers = {}; hazardLayer.clearLayers();
  routes.forEach(r => {
    const sel = selRoute === r.id;
    layers[r.id] = L.polyline(r.pts, { color: scoreColor(r.score), weight: sel ? 8 : 5, opacity: selRoute && !sel ? .35 : .95, dashArray: r.score < 70 ? '10 8' : null })
      .addTo(routeMap).on('click', () => pick(r.id));
  });
  state.reports.filter(h => !selRoute || h.route === selRoute).forEach(h => {
    L.marker(h.pos, { icon: emoji('⚠️', 24) }).addTo(hazardLayer).bindPopup(() => {
      const d = document.createElement('div'); d.className = 'popup';
      d.innerHTML = `<b>${esc(h.cat)} reported</b>${ago(h.ago)} · <span class="v">${h.votes}</span> verified<br><button>👍 Verify</button>`;
      $('button', d).onclick = e => { h.votes++; $('.v', d).textContent = h.votes; e.target.disabled = true; e.target.textContent = 'Thanks!'; };
      return d;
    });
  });
}
function renderDeck() {
  $('#routeDeck').innerHTML = routes.map(r => `
    <div class="rcard ${selRoute === r.id ? 'sel' : ''}" data-id="${r.id}">
      <h4><span>${r.icon} ${r.name}</span><span class="badge ${scoreClass(r.score)}">${r.score}% ${scoreLabel(r.score)}</span></h4>
      <div class="meta">${r.min} min · ${r.dist} km · ${state.reports.filter(h => h.route === r.id).length} reports</div>
      <button class="go">${selRoute === r.id ? 'Start preview ▶' : 'Select route'}</button>
    </div>`).join('');
  $$('.rcard').forEach(c => c.onclick = () => { const id = c.dataset.id; selRoute === id ? startPreview() : pick(id); });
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
  const p = r.pts[Math.min(Math.round(stepIdx * (r.pts.length - 1) / (n - 1)), r.pts.length - 1)];
  if (stepMarker) routeMap.removeLayer(stepMarker);
  stepMarker = L.marker(p, { icon: emoji('🚶', 28) }).addTo(routeMap); routeMap.panTo(p);
  $('#navPreview').innerHTML = `<div class="between"><b>${r.icon} ${r.name} route</b><span class="hint">Step ${stepIdx + 1}/${n}</span></div>
    <div class="stp">${esc(r.steps[stepIdx])}</div>
    <div class="row2"><button class="ghost" id="pv">◀ Back</button><button class="primary" id="nx">${stepIdx === n - 1 ? 'Finish' : 'Next ▶'}</button></div>`;
  $('#pv').onclick = () => { stepIdx = Math.max(0, stepIdx - 1); showStep(); };
  $('#nx').onclick = () => { if (stepIdx === n - 1) { $('#navPreview').classList.add('hidden'); if (stepMarker) routeMap.removeLayer(stepMarker); } else { stepIdx++; showStep(); } };
}
$('#searchBtn').onclick = () => {
  const b = $('#searchBtn'); b.textContent = 'Searching…'; b.disabled = true;
  setTimeout(() => { b.textContent = 'Find safe routes'; b.disabled = false; selRoute = null; renderDeck(); drawRoutes(); routeMap.fitBounds([A, B], { padding: [30, 30] }); toast('3 routes found'); }, 700);
};
$('#swapBtn').onclick = () => { const f = $('#from'), t = $('#to'); [f.value, t.value] = [t.value, f.value]; };
$('#locBtn').onclick = () => {
  if (!navigator.geolocation) return toast('Geolocation unavailable');
  navigator.geolocation.getCurrentPosition(p => { state.user.pos = [p.coords.latitude, p.coords.longitude]; userDot.setLatLng(state.user.pos); $('#from').value = 'My current location'; routeMap.panTo(state.user.pos); },
    () => toast('Location blocked — using demo location'));
};
renderDeck(); drawRoutes();

/* ---------- FEATURE 2: SAFETY MAP ---------- */
const safetyMap = L.map('safetyMap', { zoomControl: false }).setView([12.9740, 77.6200], 14);
tiles().addTo(safetyMap);
L.control.zoom({ position: 'topright' }).addTo(safetyMap);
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
  state.reports.forEach(h => L.marker(h.pos, { icon: emoji('⚠️', 22) }).addTo(reportLayer).bindTooltip(`${esc(h.cat)} · ${ago(h.ago)}`));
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
$('#reportBtn').onclick = () => { $('#reportModal').classList.remove('hidden'); $('#crosshair').classList.remove('hidden'); $('#drawer').classList.add('hidden'); $('#reportBtn').classList.add('hidden'); };
function closeReport() { $('#reportModal').classList.add('hidden'); $('#crosshair').classList.add('hidden'); $('#reportBtn').classList.remove('hidden'); $('#reportNote').value = ''; }
$('#closeReport').onclick = closeReport;
$$('#cats button').forEach(b => b.onclick = () => { $$('#cats button').forEach(x => x.classList.toggle('on', x === b)); repCat = b.dataset.c; });
safetyMap.on('click', e => { if (!$('#reportModal').classList.contains('hidden')) safetyMap.panTo(e.latlng); });
$('#submitReport').onclick = () => {
  const c = safetyMap.getCenter();
  state.reports.push({ id: Date.now(), pos: [c.lat, c.lng], cat: repCat, sev: 2, ago: 0, votes: 1, route: null });
  renderReports(); drawRoutes(); closeReport(); toast('Report submitted — thank you!');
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
  const pos = await new Promise(res => navigator.geolocation
    ? navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude, true]), () => res([...state.user.pos, false]), { timeout: 6000, enableHighAccuracy: true })
    : res([...state.user.pos, false]));
  const [lat, lng, real] = pos, id = Math.random().toString(36).slice(2, 8);
  const link = `https://safeguard.app/track?id=${id}`;
  let addr = `near ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  try { const c = new AbortController(); setTimeout(() => c.abort(), 3000);
    const j = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, { signal: c.signal })).json(); if (j.display_name) addr = j.display_name; } catch {}
  const msg = `EMERGENCY: I need help! My current live location is: ${link}. Accompanying address: ${addr}.`;
  $('#sosCoords').textContent = `${real ? 'Live' : 'Demo'} location: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  $('#sosMsg').value = msg;
  const nums = state.contacts.map(c => c.phone).join(',');
  $('#smsBtn').href = `sms:${nums}?body=${encodeURIComponent(msg)}`;
  $('#smsBtn').style.display = $('#autoNotify').checked || nums ? '' : 'none';
  $('#shareBtn').onclick = () => navigator.share ? navigator.share({ title: 'SafeGuard SOS', text: msg }).catch(() => {}) : (navigator.clipboard?.writeText(msg), toast('Message copied'));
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
  $$('[data-d]').forEach(b => b.onclick = () => { state.contacts.splice(+b.dataset.d, 1); renderContacts(); });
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
  editing >= 0 ? state.contacts[editing] = c : state.contacts.length < 5 && state.contacts.push(c); closeForm();
};
renderContacts();
