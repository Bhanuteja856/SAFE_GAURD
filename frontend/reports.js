const $ = (selector, root = document) => root.querySelector(selector);

const API_BASE = (window.location.protocol === "file:" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "localhost") && window.location.port !== "5000"
  ? `http://${window.location.hostname || "127.0.0.1"}:5000/api`
  : `${window.location.origin}/api`;

const authHeaders = (extra = {}) => {
  let token = "";
  try {
    token = localStorage.getItem("safeguard_auth_token") || "";
  } catch {
    token = "";
  }
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
};

const map = L.map("reportsMap", { zoomControl: false }).setView([22.5937, 78.9629], 5);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "© OpenStreetMap"
}).addTo(map);
L.control.zoom({ position: "topright" }).addTo(map);

const reportMarkers = new Map();
let selectedReportMarker = null;

function setReportCoordinates(latitude, longitude) {
  const form = $("#reportForm");
  const latitudeText = latitude.toFixed(6);
  const longitudeText = longitude.toFixed(6);
  form.elements.latitude.value = latitudeText;
  form.elements.longitude.value = longitudeText;
  $("#selectedCoordinates").textContent =
    `Selected point — Latitude: ${latitudeText}, Longitude: ${longitudeText}`;

  const position = [latitude, longitude];
  if (selectedReportMarker) {
    selectedReportMarker.setLatLng(position);
    selectedReportMarker.setTooltipContent(
      `Latitude: ${latitudeText}<br>Longitude: ${longitudeText}`
    );
  } else {
    selectedReportMarker = L.marker(position, {
      draggable: true,
      title: "Report location"
    }).addTo(map);
    selectedReportMarker.bindTooltip(
      `Latitude: ${latitudeText}<br>Longitude: ${longitudeText}`,
      {
        permanent: false,
        direction: "top"
      }
    );
    selectedReportMarker.on("drag", event => {
      userHasPickedPoint = true;
      const point = event.target.getLatLng();
      setReportCoordinates(point.lat, point.lng);
    });
  }
}

map.on("click", event => {
  userHasPickedPoint = true;
  setReportCoordinates(event.latlng.lat, event.latlng.lng);
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function visibleReport(report) {
  return report.status === "approved" &&
    Number(report.confirmCount) >= 1 &&
    new Date(report.decayAt).getTime() > Date.now();
}

async function syncPublicReports() {
  try {
    const response = await fetch(`${API_BASE}/community-reports/public`);
    if (!response.ok) throw new Error("Unable to load reports");
    const json = await response.json();
    const visible = (json.data || []).filter(visibleReport);
    const visibleIds = new Set(visible.map(report => String(report._id)));

    visible.forEach(report => {
      const id = String(report._id);
      const position = [report.latitude, report.longitude];
      const popup = `<b>${escapeHtml(report.category.replaceAll("_", " "))}</b><br>${escapeHtml(report.description || "")}<br>Confirmations: ${report.confirmCount}`;
      if (reportMarkers.has(id)) {
        reportMarkers.get(id).setLatLng(position).bindPopup(popup);
      } else {
        const marker = L.marker(position).bindPopup(popup).addTo(map);
        marker.reportId = id;
        reportMarkers.set(id, marker);
      }
    });

    reportMarkers.forEach((marker, id) => {
      if (!visibleIds.has(id)) {
        map.removeLayer(marker);
        reportMarkers.delete(id);
      }
    });
    $("#reportStatus").textContent = "Live";
  } catch {
    $("#reportStatus").textContent = "Offline";
  }
}

let userHasPickedPoint = false;

function focusCurrentLocation(force = false) {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    position => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      try { localStorage.setItem("safeguard_last_pos", JSON.stringify([lat, lng])); } catch { }
      if (force || !userHasPickedPoint) {
        setReportCoordinates(lat, lng);
        map.setView([lat, lng], 16);
      }
    },
    () => {
      // Keep default/cached view if permission denied
    },
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
  );
}

// Show cached location instantly on open, then refine with live GPS
try {
  const cached = JSON.parse(localStorage.getItem("safeguard_last_pos") || "null");
  if (Array.isArray(cached) && cached.length === 2 && Number.isFinite(cached[0]) && Number.isFinite(cached[1])) {
    setReportCoordinates(cached[0], cached[1]);
    map.setView(cached, 15);
  }
} catch { }
focusCurrentLocation(false);

$("#locateBtn").onclick = () => {
  userHasPickedPoint = true;
  focusCurrentLocation(true);
};

$("#reportForm").onsubmit = async event => {
  event.preventDefault();
  const message = $("#submitMessage");
  message.textContent = "Submitting…";
  try {
    const response = await fetch(`${API_BASE}/community-reports`, {
      method: "POST",
      headers: authHeaders(),
      body: new FormData(event.currentTarget)
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || "Submission failed");
    message.textContent = `Submitted. Report ID: ${json.data._id}`;
    event.currentTarget.reset();
    if (selectedReportMarker) {
      map.removeLayer(selectedReportMarker);
      selectedReportMarker = null;
    }
    $("#selectedCoordinates").textContent =
      "Selected point: click the map to choose a location";
    loadTrustAndQuota();
  } catch (error) {
    message.textContent = error.message;
  }
};

$("#confirmBtn").onclick = async () => {
  const id = $("#confirmId").value.trim();
  const message = $("#confirmMessage");
  if (!id) return;
  try {
    const response = await fetch(`${API_BASE}/community-reports/${encodeURIComponent(id)}/confirm`, {
      method: "POST",
      headers: authHeaders()
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || "Confirmation failed");
    message.textContent = `Confirmed. Count: ${json.data.confirmCount}`;
  } catch (error) {
    message.textContent = error.message;
  }
};

function moderatorHeaders(extra = {}) {
  return authHeaders({
    ...extra,
    "x-user-role": "moderator",
    "x-moderator-key": $("#moderatorKey").value
  });
}

async function loadTrustAndQuota() {
  const trustEl = $("#trustScoreVal");
  const quotaEl = $("#dailyQuotaVal");
  if (!trustEl || !quotaEl) return;
  try {
    const res = await fetch(`${API_BASE}/community-reports/trust/me`, {
      headers: authHeaders()
    });
    if (res.status === 401) {
      trustEl.textContent = "Sign in";
      quotaEl.textContent = "— / 10";
      return;
    }
    if (!res.ok) return;
    const json = await res.json();
    trustEl.textContent = `${json.score ?? 100} / 100`;
    trustEl.style.color = (json.score ?? 100) < 60 ? "var(--danger)" : "";
    quotaEl.textContent = `${json.reportsToday ?? 0} / ${json.dailyLimit ?? 10}`;
    quotaEl.style.color = (json.reportsToday ?? 0) >= (json.dailyLimit ?? 10) ? "var(--danger)" : "";
  } catch { }
}

async function loadQueue() {
  const queue = $("#moderationQueue");
  const includeApproved = $("#includeApprovedChk")?.checked ? "?includeApproved=1" : "";
  queue.textContent = "Loading…";
  try {
    const response = await fetch(`${API_BASE}/community-reports/pending${includeApproved}`, {
      headers: moderatorHeaders()
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || "Could not load queue");
    queue.innerHTML = (json.data || []).map(report => {
      const isPending = report.status === "pending";
      return `
      <div class="queue-item" data-id="${escapeHtml(report._id)}">
        <div class="between">
          <b>${escapeHtml(report.category.replaceAll("_", " "))}</b>
          <span class="val-badge ${isPending ? "pending" : "ok"}">${escapeHtml(report.status.toUpperCase())}</span>
        </div>
        <span>${escapeHtml(report.description || "")}</span>
        <span>Confirmations: ${report.confirmCount}</span>
        <span>ID: ${escapeHtml(report._id)}</span>
        ${report.photoUrl ? `<img class="queue-photo" src="${escapeHtml(report.photoUrl)}" alt="Reported hazard">` : ""}
        <div class="row2">
          ${isPending ? '<button data-action="approve" class="primary">Approve</button>' : ""}
          <button data-action="remove" class="s-confirm-del">Remove</button>
        </div>
      </div>
    `;
    }).join("") || "<p class='hint'>No reports in queue.</p>";
  } catch (error) {
    queue.textContent = error.message;
  }
}

$("#queueBtn").onclick = loadQueue;
$("#includeApprovedChk")?.addEventListener("change", loadQueue);
$("#moderationQueue").onclick = async event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const item = button.closest(".queue-item");
  try {
    const response = await fetch(`${API_BASE}/community-reports/${encodeURIComponent(item.dataset.id)}/moderate`, {
      method: "POST",
      headers: moderatorHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ action: button.dataset.action })
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || "Moderation failed");
    await loadQueue();
    await syncPublicReports();
    await loadTrustAndQuota();
  } catch (error) {
    $("#moderationQueue").textContent = error.message;
  }
};

loadTrustAndQuota();
syncPublicReports();
setInterval(syncPublicReports, 15000);
