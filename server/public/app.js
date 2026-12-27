const state = {
  me: null,
  settings: null,
  tab: "dashboard",
};

const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
  return { res, data };
}

function show(id, on) {
  $(id).hidden = !on;
}

function setTab(tab) {
  state.tab = tab;
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  const signedIn = Boolean(state.me);
  show("login-view", !signedIn && tab !== "dashboard");
  show("dashboard-view", tab === "dashboard");
  show("settings-view", signedIn && tab === "settings");
  show("account-view", signedIn && tab === "account");
  if (tab === "dashboard") loadDashboard();
  if (signedIn && tab === "settings") loadSettings();
  if (signedIn && tab === "account") loadAccount();
}

function applyChrome() {
  const signedIn = Boolean(state.me);
  show("tabs", true);
  show("logout", signedIn);
  const banner = $("banner");
  banner.hidden = !(signedIn && state.me.mustChangePassword);
}

function applyLogoText(value) {
  const text = String(value || "").trim() || "LUX";
  const logo = $("brand-logo");
  if (logo) logo.textContent = text;
  document.title = text;
}

async function refreshMe() {
  const { res, data } = await api("/api/auth/me");
  state.me = res.ok ? data.user : null;
  applyChrome();
}

function blurValue(value) {
  if (value === null || value === undefined || value === "") return "n/a";
  return `<span class="secret">${escapeHtml(String(value))}</span>`;
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatPercent(value) {
  if (value === null || value === undefined || value === "") return "n/a";
  const n = Number(value);
  if (!Number.isFinite(n)) return "n/a";
  const rounded = Math.round(n * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

function pickIp(obj) {
  if (!obj || typeof obj !== "object") return "";
  return obj.public_ip || obj.publicIp || obj.ip || obj.wan_ip || obj.address || "";
}

async function loadDashboard() {
  $("dash-status").textContent = "Loading snapshot...";
  const { res, data } = await api("/api/v1/dashboard");
  if (!res.ok) {
    $("dash-status").textContent = data?.error || "Unable to load dashboard";
    $("dash-grid").innerHTML = "";
    return;
  }
  applyLogoText(data.logoText);
  $("dash-status").textContent = "Live preview. Hover WAN or VPN addresses to reveal them.";
  const hosts = Array.isArray(data.hosts) ? data.hosts : [];
  const hostCards = hosts.map((h) => {
    const cpu = formatPercent(h.cpu?.usagePercent);
    const mem = formatPercent(h.mem?.usedPercent);
    return `<article class="stat"><h2>${escapeHtml(String(h.host || "host"))}</h2>
      <div class="value">${cpu} CPU</div>
      <div class="muted">${mem} memory</div></article>`;
  }).join("");
  const wanIp = pickIp(data.wan);
  const vpnIp = data.vpn?.ip || pickIp(data.vpn?.live) || pickIp(data.vpn?.publicIp) || data.vpn?.publicIp?.public_ip || "";
  const running = data.containers?.running ?? 0;
  const total = data.containers?.total ?? 0;
  $("dash-grid").innerHTML = `
    <article class="stat"><h2>WAN</h2><div class="value">${blurValue(wanIp)}</div></article>
    <article class="stat"><h2>VPN</h2><div class="value">${blurValue(vpnIp)}</div></article>
    <article class="stat"><h2>Containers</h2><div class="value">${running} / ${total}</div><div class="muted">running</div></article>
    <article class="stat"><h2>Glance</h2><div class="value">${escapeHtml(String(data.glance || "n/a"))}</div></article>
    ${hostCards}
  `;
}

function sourceCard(source) {
  const fields = (source.fields || []).map((field) => {
    const type = field.kind === "secret" ? "password" : "text";
    const placeholder = field.has_secret ? "Saved (leave blank to keep)" : field.label;
    const value = field.kind === "secret" ? "" : (field.value || "");
    return `<label>${escapeHtml(field.label)}
      <input data-field="${escapeHtml(field.key)}" type="${type}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" /></label>`;
  }).join("");
  const dbField = source.id === "influxdb"
    ? `<label>Database <input data-field="db" value="${escapeHtml(source.db || "metrics")}" /></label>`
    : "";
  return `<article class="source" data-id="${escapeHtml(source.id)}">
    <header>
      <div>
        <h2>${escapeHtml(source.name)}</h2>
        <div class="muted">${escapeHtml(source.group)}</div>
      </div>
      <label class="toggle"><input type="checkbox" data-field="enabled" ${source.enabled ? "checked" : ""} /> Enabled</label>
    </header>
    <div class="fields">
      <label>Base URL <input data-field="baseUrl" value="${escapeHtml(source.baseUrl)}" /></label>
      <label>Poll interval (seconds) <input data-field="pollIntervalSeconds" type="number" min="5" value="${source.pollIntervalSeconds}" /></label>
      ${dbField}
      ${fields}
    </div>
    <div class="row">
      <button type="button" class="save-btn">Save</button>
      <button type="button" class="test-btn">Test Connection</button>
      <span class="test-result muted"></span>
    </div>
  </article>`;
}

async function loadSettings() {
  const { res, data } = await api("/api/settings");
  if (!res.ok) {
    $("sources").innerHTML = `<p class="error">Sign in to edit settings.</p>`;
    return;
  }
  state.settings = data;
  $("global-form").logoText.value = data.logoText || "LUX";
  $("global-form").cacheTtlSeconds.value = data.cacheTtlSeconds;
  $("global-form").influxWindow.value = data.influxWindow;
  applyLogoText(data.logoText);
  $("sources").innerHTML = data.sources.map(sourceCard).join("");
}

async function loadAccount() {
  $("account-form").username.value = state.me?.username || "";
  const { data } = await api("/api/auth/me");
  $("token-state").textContent = data?.apiTokenSet ? "A read-only API token is configured." : "No API token is set. /api/v1 is open on the LAN.";
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    if ((tab === "settings" || tab === "account") && !state.me) {
      history.replaceState({}, "", "/login");
    } else {
      history.replaceState({}, "", tab === "dashboard" ? "/" : `/${tab}`);
    }
    setTab(tab);
  });
});

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const { res, data } = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: form.username.value, password: form.password.value }),
  });
  if (!res.ok) {
    $("login-error").hidden = false;
    $("login-error").textContent = data?.error || "Sign in failed";
    return;
  }
  $("login-error").hidden = true;
  await refreshMe();
  const next = location.pathname === "/account" ? "account" : "settings";
  history.replaceState({}, "", `/${next}`);
  setTab(next);
});

$("logout").addEventListener("click", async () => {
  await api("/api/auth/logout", { method: "POST" });
  state.me = null;
  applyChrome();
  history.replaceState({}, "", "/");
  setTab("dashboard");
});

$("global-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  await api("/api/settings", {
    method: "PUT",
    body: JSON.stringify({
      cacheTtlSeconds: Number(form.cacheTtlSeconds.value),
      influxWindow: form.influxWindow.value,
      logoText: form.logoText.value,
    }),
  });
  await loadSettings();
});

$("sources").addEventListener("click", async (event) => {
  const btn = event.target.closest("button");
  if (!btn) return;
  const card = btn.closest(".source");
  if (!card) return;
  const id = card.dataset.id;
  if (btn.classList.contains("save-btn")) {
    const body = {
      enabled: card.querySelector("[data-field=enabled]").checked,
      baseUrl: card.querySelector("[data-field=baseUrl]").value,
      pollIntervalSeconds: Number(card.querySelector("[data-field=pollIntervalSeconds]").value),
      fields: {},
    };
    card.querySelectorAll("[data-field]").forEach((input) => {
      const key = input.dataset.field;
      if (["enabled", "baseUrl", "pollIntervalSeconds"].includes(key)) return;
      if (key === "db") body.db = input.value;
      else body.fields[key] = input.value;
    });
    await api(`/api/settings/sources/${id}`, { method: "PUT", body: JSON.stringify(body) });
    await loadSettings();
  }
  if (btn.classList.contains("test-btn")) {
    const resultEl = card.querySelector(".test-result");
    resultEl.textContent = "Testing...";
    const { data } = await api(`/api/sources/${id}/test`, { method: "POST", body: "{}" });
    resultEl.textContent = data?.ok ? "Connection ok" : (data?.message || "Failed");
    resultEl.className = `test-result ${data?.ok ? "status-ok" : "status-bad"}`;
  }
});

$("account-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const { res, data } = await api("/api/auth/account", {
    method: "POST",
    body: JSON.stringify({
      username: form.username.value,
      currentPassword: form.currentPassword.value,
      password: form.password.value,
    }),
  });
  $("account-msg").textContent = res.ok ? "Account updated." : (data?.error || "Update failed");
  if (res.ok) {
    form.currentPassword.value = "";
    form.password.value = "";
    await refreshMe();
  }
});

$("token-generate").addEventListener("click", async () => {
  const { res, data } = await api("/api/auth/account/token", { method: "POST", body: "{}" });
  if (res.ok && data.token) {
    $("token-once").hidden = false;
    $("token-once").textContent = data.token;
  }
  await loadAccount();
});

$("token-clear").addEventListener("click", async () => {
  await api("/api/auth/account/token", { method: "POST", body: JSON.stringify({ clear: true }) });
  $("token-once").hidden = true;
  await loadAccount();
});

const path = location.pathname;
const initial = path.startsWith("/settings") ? "settings" : path.startsWith("/account") ? "account" : path.startsWith("/login") ? "settings" : "dashboard";

refreshMe().then(() => setTab(initial));
setInterval(() => {
  if (state.tab === "dashboard") loadDashboard();
}, 15000);
