const HOSTS = ["odin", "heimdall", "loki", "valhal"];
const PALETTE = {
  cyan: "#00F0FF",
  magenta: "#FF2A85",
  violet: "#A855F7",
  mint: "#10F5A0",
  amber: "#FFB800",
  crimson: "#FF3366",
  track: "#161C36",
};

const previewState = {
  section: "status",
  host: null,
  tv: false,
  filter: "All",
  page: 0,
  rawOpen: false,
  payload: null,
  updatedAt: null,
  error: "",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function compactDecimal(value) {
  const rounded = Math.round(value * 10) / 10;
  return Math.abs(rounded - Math.round(rounded)) < 0.05 ? String(Math.round(rounded)) : rounded.toFixed(1);
}

function formatPercent(value, decimals = 0) {
  const n = num(value);
  if (n === null) return "n/a";
  return decimals ? `${compactDecimal(n)}%` : `${Math.round(n)}%`;
}

function formatMbps(value) {
  const n = num(value);
  return n === null ? "n/a" : `${compactDecimal(n)} Mbps`;
}

function formatPing(value) {
  const n = num(value);
  return n === null ? "n/a" : `${compactDecimal(n)} ms`;
}

function formatTb(value) {
  const n = num(value);
  return n === null ? "n/a" : `${n.toFixed(1)} TB`;
}

function formatBytes(value) {
  const n = num(value);
  if (n === null) return "n/a";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(1)} TB`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  if (abs >= 1e3) return `${Math.round(n / 1e3)} KB`;
  return `${Math.round(n)} B`;
}

function formatBps(value) {
  const n = num(value);
  if (n === null) return "n/a";
  const bits = n * 8;
  if (bits >= 1e9) return `${compactDecimal(bits / 1e9)} Gbps`;
  if (bits >= 1e6) return `${compactDecimal(bits / 1e6)} Mbps`;
  if (bits >= 1e3) return `${compactDecimal(bits / 1e3)} Kbps`;
  return `${Math.round(bits)} bps`;
}

function formatRate(value) {
  const n = num(value);
  if (n === null) return "n/a";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${compactDecimal(n / 1e9)} GB/s`;
  if (abs >= 1e6) return `${compactDecimal(n / 1e6)} MB/s`;
  if (abs >= 1e3) return `${compactDecimal(n / 1e3)} KB/s`;
  return `${Math.round(n)} B/s`;
}

function formatUptime(seconds) {
  const n = num(seconds);
  if (n === null || n <= 0) return "n/a";
  const total = Math.floor(n);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  if (days > 0) return `${days}d ${hours}h`;
  const minutes = Math.floor((total % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

function formatTemp(value) {
  const n = num(value);
  return n === null ? "n/a" : `${Math.round(n)} C`;
}

function formatLoad(value) {
  const n = num(value);
  return n === null ? "n/a" : n.toFixed(2);
}

function clock(value) {
  const date = value instanceof Date ? value : new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) return "n/a";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

function hostByName(payload, name) {
  return (payload.hosts || []).find((host) => host.host === name) || null;
}

function diskPercent(payload, name) {
  const host = hostByName(payload, name);
  if (num(host?.diskPercent) !== null) return host.diskPercent;
  if (name === "valhal") return payload.storage?.usedPercent ?? null;
  return (payload.storage?.disks || []).find((disk) => disk.host === name)?.usedPercent ?? null;
}

function sparkValues(host) {
  const history = (host?.cpuHistory || []).map((point) => num(point.value)).filter((value) => value !== null);
  if (history.length >= 2) return history;
  if (num(host?.cpuPercent) !== null) return [host.cpuPercent, host.cpuPercent];
  return [0, 0];
}

function ringGauge(percent, label, tint) {
  const value = Math.min(Math.max((num(percent) ?? 0) / 100, 0), 1);
  const radius = 30;
  const circ = 2 * Math.PI * radius;
  const dash = `${(circ * value).toFixed(2)} ${circ.toFixed(2)}`;
  return `<div class="ring">
    <svg viewBox="0 0 78 78" aria-hidden="true">
      <circle cx="39" cy="39" r="${radius}" fill="none" stroke="${PALETTE.track}" stroke-width="8"></circle>
      <circle cx="39" cy="39" r="${radius}" fill="none" stroke="${tint}" stroke-width="8" stroke-linecap="round"
        stroke-dasharray="${dash}" transform="rotate(-90 39 39)"></circle>
    </svg>
    <div class="ring-label">${formatPercent(percent)}<span>${escapeHtml(label)}</span></div>
  </div>`;
}

function sparkline(values, tint) {
  const pts = values.length ? values : [0, 0];
  const max = Math.max(...pts, 1);
  const min = 0;
  const span = Math.max(max - min, 1);
  const coords = pts.map((value, index) => {
    const x = pts.length === 1 ? 0 : (index / (pts.length - 1)) * 160;
    const y = 56 - ((value - min) / span) * 48;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<div class="spark"><svg viewBox="0 0 160 64" preserveAspectRatio="none" aria-hidden="true">
    <polyline fill="none" stroke="${tint}" stroke-width="2" points="${coords.join(" ")}"></polyline>
  </svg></div>`;
}

function failedSample(sample) {
  const status = String(sample?.status || "").trim().toLowerCase();
  return status === "failed" || status === "fail" || status === "error";
}

function speedSeries(history, key) {
  return (Array.isArray(history) ? history : []).flatMap((sample, index) => {
    if (failedSample(sample)) return [];
    const value = num(sample?.[key]);
    if (value === null || value <= 0) return [];
    return [{ index, value, time: sample.time || String(index) }];
  });
}

function historySeries(points) {
  return (Array.isArray(points) ? points : []).flatMap((point, index) => {
    const value = num(point?.value);
    if (value === null) return [];
    return [{ index, value, time: point.time || String(index) }];
  });
}

function emptyChart() {
  return `<div class="chart-empty">No history yet</div>`;
}

function legend(items) {
  if (!items.length) return "";
  return `<div class="chart-legend">${items.map((item) => `<span><i style="background:${item.tint}"></i>${escapeHtml(item.name)}</span>`).join("")}</div>`;
}

function axisLabels(count) {
  if (count <= 1) return `<div class="chart-axis"><span>now</span></div>`;
  return `<div class="chart-axis"><span>start</span><span>mid</span><span>now</span></div>`;
}

function areaChart(series, options = {}) {
  const points = series.flatMap((item) => item.points || []);
  if (!points.length) return emptyChart();
  const width = 520;
  const height = 180;
  const padX = 28;
  const padY = 18;
  const all = points.map((point) => point.value);
  const max = Math.max(...all, 1);
  const min = options.zeroBased === false ? Math.min(...all, 0) : 0;
  const span = Math.max(max - min, 1);
  const paths = series.map((item) => {
    if (!item.points.length) return "";
    const coords = item.points.map((point, idx) => {
      const x = padX + (item.points.length === 1 ? 0 : (idx / (item.points.length - 1)) * (width - padX * 2));
      const y = height - padY - ((point.value - min) / span) * (height - padY * 2);
      return { x, y };
    });
    const line = coords.map((point, idx) => `${idx ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
    const first = coords[0];
    const last = coords[coords.length - 1];
    const area = `${line} L${last.x.toFixed(1)} ${(height - padY).toFixed(1)} L${first.x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;
    return `<path d="${area}" fill="${item.tint}" fill-opacity="0.16"></path>
      <path d="${line}" fill="none" stroke="${item.tint}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"></path>`;
  }).join("");
  const yTop = compactDecimal(max);
  return `${legend(series.filter((item) => item.name).map((item) => ({ name: item.name, tint: item.tint })))}
    <div class="area-chart"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
      <text x="4" y="14" fill="#9aa3b8" font-size="11">${yTop}</text>
      <text x="4" y="${height - 6}" fill="#9aa3b8" font-size="11">0</text>
      <line x1="${padX}" y1="${height - padY}" x2="${width - padX}" y2="${height - padY}" stroke="#161C36" stroke-width="1"></line>
      ${paths}
    </svg></div>
    ${axisLabels(Math.max(...series.map((item) => item.points.length), 1))}`;
}

function verticalBars(points, tint, secondary = [], secondaryTint = PALETTE.magenta) {
  if (!points.length && !secondary.length) return emptyChart();
  const width = 520;
  const height = 160;
  const pad = 18;
  const values = [...points, ...secondary].map((point) => num(point.value) ?? 0);
  const max = Math.max(...values, 1);
  const gap = 4;
  const count = Math.max(points.length, secondary.length, 1);
  const barW = (width - pad * 2 - gap * Math.max(count - 1, 0)) / count;
  const bars = Array.from({ length: count }, (_, index) => {
    const primary = num(points[index]?.value) ?? 0;
    const extra = num(secondary[index]?.value) ?? 0;
    const h = Math.max(2, ((primary / max) * (height - pad * 2)));
    const h2 = Math.max(0, ((extra / max) * (height - pad * 2)));
    const x = pad + index * (barW + gap);
    const y = height - pad - h;
    const y2 = height - pad - h2;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(barW, 2).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${tint}"></rect>
      ${secondary.length ? `<rect x="${(x + barW * 0.25).toFixed(1)}" y="${y2.toFixed(1)}" width="${Math.max(barW * 0.5, 2).toFixed(1)}" height="${h2.toFixed(1)}" rx="2" fill="${secondaryTint}"></rect>` : ""}`;
  }).join("");
  return `<div class="bar-chart"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
      <text x="4" y="14" fill="#9aa3b8" font-size="11">${compactDecimal(max)}</text>
      <text x="4" y="${height - 4}" fill="#9aa3b8" font-size="11">0</text>
      ${bars}
    </svg></div>
    ${axisLabels(count)}`;
}

function horizontalBars(rows, emptyLabel = "No history yet") {
  const max = Math.max(...rows.map((row) => num(row.value) ?? 0), 1);
  if (!rows.length) return `<p class="muted">${escapeHtml(emptyLabel)}</p>`;
  return `<div class="hbar">${rows.map((row) => {
    const value = num(row.value) ?? 0;
    const width = Math.max(4, (value / max) * 100);
    const label = row.display ?? (Number.isInteger(value) ? String(Math.round(value)) : compactDecimal(value));
    return `<div class="hbar-row"><span>${escapeHtml(row.name)}</span>
      <div class="hbar-track"><div class="hbar-fill" style="width:${width}%;background:${row.tint}"></div></div>
      <span>${escapeHtml(label)}</span></div>`;
  }).join("")}</div>`;
}

function donut(percent, tint) {
  const value = Math.min(Math.max((num(percent) ?? 0) / 100, 0), 1);
  const radius = 42;
  const circ = 2 * Math.PI * radius;
  const dash = `${(circ * value).toFixed(2)} ${circ.toFixed(2)}`;
  return `<div class="donut">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="${radius}" fill="none" stroke="${PALETTE.track}" stroke-width="14"></circle>
      <circle cx="60" cy="60" r="${radius}" fill="none" stroke="${tint}" stroke-width="14" stroke-linecap="round"
        stroke-dasharray="${dash}" transform="rotate(-90 60 60)"></circle>
    </svg>
    <div class="donut-center">${formatPercent(percent, 1)}</div>
  </div>`;
}

function loadRings(host) {
  const cores = Math.max(num(host?.coreCount) ?? 1, 1);
  const rings = [
    { value: num(host?.load15) ?? 0, inset: 8, color: PALETTE.magenta },
    { value: num(host?.load5) ?? 0, inset: 20, color: PALETTE.violet },
    { value: num(host?.load1) ?? 0, inset: 32, color: PALETTE.mint },
  ];
  const circles = rings.map((ring) => {
    const radius = 46 - ring.inset;
    const circ = 2 * Math.PI * radius;
    const pct = Math.min(Math.max(ring.value / cores, 0), 1);
    return `<circle cx="54" cy="54" r="${radius}" fill="none" stroke="${PALETTE.track}" stroke-width="7"></circle>
      <circle cx="54" cy="54" r="${radius}" fill="none" stroke="${ring.color}" stroke-width="7" stroke-linecap="round"
        stroke-dasharray="${(circ * pct).toFixed(2)} ${circ.toFixed(2)}" transform="rotate(-90 54 54)"></circle>`;
  }).join("");
  return `<div class="load-rings"><svg viewBox="0 0 108 108" aria-hidden="true">${circles}</svg>
    <div class="load-rings-label"><span>LOAD</span><strong>${formatLoad(host?.load1)}</strong></div></div>`;
}

function blurIp(value) {
  const text = value ? String(value) : "n/a";
  return `<span class="secret">${escapeHtml(text)}</span>`;
}

function sourceHealth(payload) {
  const entries = Object.values(payload.sources || {});
  const ok = entries.filter((item) => item.status === "ok").length;
  return entries.length ? `${ok}/${entries.length} sources ok` : "sources n/a";
}

function usageBar(percent, tint) {
  const width = Math.max(4, Math.min(100, num(percent) ?? 0));
  return `<div class="usage-bar"><div class="usage-fill" style="width:${width}%;background:${tint}"></div></div>`;
}

function smartTint(disk) {
  if ((disk.errors ?? 0) > 0) return PALETTE.crimson;
  const health = String(disk.health || "").toLowerCase();
  if (health && !["ok", "passed", "true", "healthy", "unknown"].includes(health)) return PALETTE.crimson;
  const temp = num(disk.tempC) ?? 0;
  if (temp >= 50) return PALETTE.crimson;
  if (temp >= 42) return PALETTE.amber;
  return PALETTE.mint;
}

function renderStatus(payload) {
  if (previewState.host) return renderMachine(payload, previewState.host);
  const cards = HOSTS.map((name) => {
    const host = hostByName(payload, name);
    const down = !host || host.online !== true;
    const rx = host?.network?.rxBps ?? (name === "valhal" ? payload.wan?.rxBps : null);
    const tx = host?.network?.txBps ?? (name === "valhal" ? payload.wan?.txBps : null);
    const uptime = name === "valhal" ? (payload.uptime?.seconds ?? host?.uptimeSeconds) : host?.uptimeSeconds;
    return `<button type="button" class="host-card" data-host="${name}">
      <div class="host-top">
        <div class="host-name">${name}</div>
        <span class="status-pill ${down ? "down" : ""}">${down ? "Down" : "Active"}</span>
        <div class="host-meta"><span>${formatTemp(host?.tempC)}</span><span>${formatUptime(uptime)}</span></div>
      </div>
      <div class="host-gauges">
        ${ringGauge(host?.cpuPercent, "CPU", PALETTE.violet)}
        ${ringGauge(host?.memPercent, "Mem", PALETTE.cyan)}
        ${ringGauge(diskPercent(payload, name), "Disk", PALETTE.amber)}
        <div class="host-rates">
          <div class="k">Download</div><div class="v" style="color:${PALETTE.cyan}">${formatBps(rx)}</div>
          <div class="k" style="margin-top:8px">Upload</div><div class="v" style="color:${PALETTE.mint}">${formatBps(tx)}</div>
        </div>
        ${sparkline(sparkValues(host), PALETTE.cyan)}
      </div>
    </button>`;
  }).join("");
  const storage = payload.storage || {};
  const xyops = payload.xyops || {};
  const used = num(storage.usedPercent) ?? 0;
  const smartDisks = (storage.smart || []).length ? storage.smart : (storage.temps || []).map((item) => ({ device: item.device, tempC: item.celsius, errors: 0, health: "ok" }));
  const activeAlerts = (xyops.alerts || []).filter((alert) => alert.active);
  return `<div class="preview-head">
      <h2>Host Overview</h2>
      <div class="head-meta">
        <span class="${sourceHealth(payload).startsWith("sources") ? "muted" : ""}">${escapeHtml(sourceHealth(payload))}</span>
        <span style="color:${payload.alerts?.level === "crit" ? PALETTE.crimson : payload.alerts?.level === "warn" ? PALETTE.amber : PALETTE.mint}">${escapeHtml(payload.alerts?.message || "All clear")}</span>
      </div>
    </div>
    <div class="host-grid">${cards}</div>
    <div class="storage-strip rich">
      <div class="strip-tile">
        <div class="k">${escapeHtml(String(storage.raidLevel || "raid5").toUpperCase())} ${escapeHtml(storage.device || "md0")}</div>
        <div class="raid-track"><div class="raid-fill" style="width:${Math.max(4, used)}%"></div></div>
        <div class="v">${formatTb(storage.usedTb)} / ${formatTb(storage.totalTb)} · ${Math.round(storage.activeDisks ?? 0)} active / ${storage.failedDisks ?? 0} failed</div>
      </div>
      <div class="strip-tile">
        <div class="k">SMART</div>
        <div class="smart-row">${smartDisks.slice(0, 6).map((disk) => `<div class="smart-mini" style="border-color:${smartTint(disk)}"><span>${escapeHtml(disk.device || "disk")}</span><strong>${formatTemp(disk.tempC)}</strong></div>`).join("") || `<span class="muted">No SMART rows</span>`}</div>
      </div>
      <div class="strip-tile">
        <div class="k">xyOps</div>
        <div class="alert-list">${activeAlerts.length ? activeAlerts.slice(0, 3).map((alert) => `<div class="alert-chip"><span class="status-pill ${/crit|error/i.test(alert.severity) ? "down" : "warn"}">${escapeHtml(alert.severity || "warning")}</span><span>${escapeHtml(alert.host || "host")}</span><span>${escapeHtml(alert.message || alert.title || "Alert")}</span></div>`).join("") : `<div class="v">clear</div>`}</div>
      </div>
    </div>`;
}

function renderMachine(payload, name) {
  const host = hostByName(payload, name);
  const disk = diskPercent(payload, name);
  const address = name === "valhal" && payload.wan?.ip
    ? payload.wan.ip
    : ((payload.xyops?.servers || []).find((server) => server.hostname === name || server.id === name)?.ip || name);
  const cpuPoints = historySeries(host?.cpuHistory);
  const memPoints = historySeries(host?.memHistory);
  const rxHistory = name === "valhal" ? (payload.wan?.rxHistory || []) : (host?.rxHistory || host?.network?.rxHistory || []);
  const txHistory = name === "valhal" ? (payload.wan?.txHistory || []) : (host?.txHistory || host?.network?.txHistory || []);
  const showingCores = name !== "odin" || !(payload.containers?.items || []).length;
  const consumers = showingCores
    ? (host?.cpu?.cores || []).slice().sort((a, b) => (num(b.totalPct) ?? 0) - (num(a.totalPct) ?? 0)).slice(0, 8)
      .map((core, index) => ({ name: core.id, value: core.totalPct ?? 0, tint: [PALETTE.violet, PALETTE.cyan, PALETTE.amber, PALETTE.magenta, PALETTE.mint][index % 5] }))
    : [...(payload.containers?.items || [])].sort((a, b) => (num(b.memUsedBytes) ?? 0) - (num(a.memUsedBytes) ?? 0)).slice(0, 5)
      .map((item, index) => ({ name: item.name, value: item.memPct ?? item.memPercent ?? 0, tint: [PALETTE.violet, PALETTE.cyan, PALETTE.amber, PALETTE.magenta, PALETTE.mint][index % 5] }));
  const cores = host?.cpu?.cores || [];
  return `<div class="preview-head">
      <h2>${escapeHtml(name)}</h2>
      <button type="button" class="preview-back" data-back="1">Overview</button>
    </div>
    <div class="detail-grid">
      <article class="detail-card">
        <div class="identity-row">
          <div>
            <div class="host-name">${escapeHtml(name)}</div>
            <div class="metric" style="margin:8px 0">${blurIp(address)}</div>
            <span class="status-pill ${!host || host.online !== true ? "down" : ""}">${!host || host.online !== true ? "Down" : "Active"}</span>
            <div class="detail-meta">
              <div><span>Uptime</span><strong>${formatUptime(host?.uptimeSeconds)}</strong></div>
              <div><span>Temp</span><strong>${formatTemp(host?.tempC)}</strong></div>
              <div><span>Interface</span><strong>${escapeHtml(host?.network?.interface || "n/a")}</strong></div>
              <div><span>Disk I/O</span><strong>${formatRate(host?.diskIo?.readBps)} / ${formatRate(host?.diskIo?.writeBps)}</strong></div>
            </div>
          </div>
          ${loadRings(host)}
        </div>
      </article>
      <div>
        <article class="detail-card" style="margin-bottom:12px">
          <div class="spec-row">
            <div><div class="k">CPU</div><div class="v">${host?.coreCount != null ? `${Math.round(host.coreCount)} cores` : "n/a"}</div></div>
            <div><div class="k">Memory</div><div class="v">${formatBytes(host?.mem?.totalBytes ?? host?.mem?.total)}</div></div>
            <div><div class="k">Disk</div><div class="v">${formatPercent(disk)}${host?.diskTotalBytes ? ` · ${formatBytes(host.diskTotalBytes)}` : ""}</div></div>
            <div><div class="k">${name === "valhal" ? "RAID" : "I/O"}</div><div class="v">${name === "valhal" ? formatPercent(payload.storage?.usedPercent) : `${formatRate(host?.diskIo?.readBps)} / ${formatRate(host?.diskIo?.writeBps)}`}</div></div>
          </div>
        </article>
        <article class="detail-card">
          <div class="resource-row">
            ${ringGauge(host?.cpuPercent, "CPU", PALETTE.violet)}
            ${ringGauge(host?.memPercent, "Mem", PALETTE.cyan)}
            ${ringGauge(disk, "Disk", PALETTE.amber)}
            ${ringGauge(name === "valhal" ? payload.storage?.usedPercent : (host?.mem?.swapPercent ?? null), name === "valhal" ? "RAID" : "Swap", PALETTE.magenta)}
          </div>
        </article>
      </div>
    </div>
    <div class="net-mid">
      <article class="net-card">
        <div class="chart-head"><span class="muted">CPU</span><span>${formatPercent(host?.cpuPercent)}</span></div>
        <div class="split-row">
          <span>User ${formatPercent(host?.cpu?.userPct, 1)}</span>
          <span>Sys ${formatPercent(host?.cpu?.sysPct, 1)}</span>
          <span>I/O wait ${formatPercent(host?.cpu?.iowaitPct, 1)}</span>
        </div>
        ${areaChart([{ name: "CPU", points: cpuPoints, tint: PALETTE.violet }])}
      </article>
      <article class="net-card">
        <div class="chart-head"><span class="muted">Memory</span><span>${formatBytes(host?.mem?.usedBytes ?? host?.mem?.used)} / ${formatBytes(host?.mem?.totalBytes ?? host?.mem?.total)}</span></div>
        ${usageBar(host?.memPercent, PALETTE.cyan)}
        <div class="split-row">
          <span>Cache ${formatBytes(host?.mem?.cachedBytes)}</span>
          <span>Available ${formatBytes(host?.mem?.available ?? host?.mem?.freeBytes)}</span>
        </div>
        ${areaChart([{ name: "Memory", points: memPoints, tint: PALETTE.cyan }])}
      </article>
    </div>
    <div class="net-bot">
      <article class="net-card">
        <div class="muted">${showingCores ? "Top CPU Cores" : "Top consumers"}</div>
        ${showingCores ? `<div class="core-matrix">${cores.map((core) => `<div class="core-row"><span>${escapeHtml(String(core.id || "").replace("cpu", ""))}</span>${usageBar(core.totalPct, PALETTE.violet)}<strong>${formatPercent(core.totalPct)}</strong></div>`).join("") || `<p class="muted">No core samples.</p>`}</div>` : horizontalBars(consumers, "No consumers.")}
      </article>
      <article class="net-card">
        <div class="chart-head"><span class="muted">${name === "valhal" ? "WAN RX / TX" : "Host RX / TX"}</span><span>${formatBps(name === "valhal" ? payload.wan?.rxBps : host?.network?.rxBps)} / ${formatBps(name === "valhal" ? payload.wan?.txBps : host?.network?.txBps)}</span></div>
        ${areaChart([
          { name: "RX", points: historySeries(rxHistory.slice(-16)), tint: PALETTE.cyan },
          { name: "TX", points: historySeries(txHistory.slice(-16)), tint: PALETTE.mint },
        ])}
      </article>
    </div>`;
}

function renderNetwork(payload) {
  const history = payload.speedtest?.history || [];
  const download = speedSeries(history, "downloadMbps");
  const upload = speedSeries(history, "uploadMbps");
  const ping = speedSeries(history, "pingMs");
  const jitterRaw = speedSeries(history, "jitterMs");
  const jitter = jitterRaw.some((point) => point.value > 0) ? jitterRaw : [];
  const hourly = (payload.adguard?.hourlyQueries || payload.adguard?.hourly || []).map((item, index) => ({
    value: typeof item === "number" ? item : (item.queries ?? 0),
    label: String(index),
  }));
  const blockedHourly = (payload.adguard?.hourlyBlocked || []).map((item, index) => ({
    value: typeof item === "number" ? item : (item.blocked ?? 0),
    label: String(index),
  }));
  const blocked = (payload.adguard?.topBlockedDomains || payload.adguard?.topBlocked || []).slice(0, 5).map((item, index) => ({
    name: item.name,
    value: item.count,
    tint: [PALETTE.violet, PALETTE.cyan, PALETTE.amber, PALETTE.magenta, PALETTE.mint][index % 5],
  }));
  const clients = payload.lanClients || [];
  const topClients = payload.adguard?.topClients || [];
  const useDnsClients = clients.length === 0;
  const deviceRows = useDnsClients
    ? topClients.slice(0, 8).map((client, index) => ({
        name: client.name,
        value: client.count,
        tint: [PALETTE.violet, PALETTE.cyan, PALETTE.amber, PALETTE.magenta, PALETTE.mint][index % 5],
      }))
    : [];
  const peak = Math.max(...clients.map((client) => (num(client.rxBps) ?? 0) + (num(client.txBps) ?? 0)), 1);
  const dnsVolume = payload.adguard?.timeUnits === "days" ? "DNS Volume (30d)" : "DNS Volume (24h)";
  const vpnHealthy = Boolean(payload.vpn?.healthy);
  return `<div class="preview-head">
      <h2>Network</h2>
      <div class="ip-pills">
        <div class="ip-pill"><span class="k">WAN</span>${blurIp(payload.wan?.ip)}</div>
        <div class="ip-pill"><span class="k">VPN</span>${blurIp(payload.vpn?.ip)}</div>
        <span class="status-pill ${vpnHealthy ? "" : "down"}">${escapeHtml(payload.vpn?.state || (vpnHealthy ? "running" : "down"))}</span>
      </div>
    </div>
    <div class="net-top">
      <article class="net-card">
        <div class="muted">Live WAN</div>
        <div class="metric-row" style="margin-top:10px">
          <div class="metric"><div class="k">Download</div><div class="v" style="color:${PALETTE.cyan}">${formatBps(payload.wan?.rxBps)}</div></div>
          <div class="metric"><div class="k">Upload</div><div class="v" style="color:${PALETTE.mint}">${formatBps(payload.wan?.txBps)}</div></div>
          <div class="metric"><div class="k">Speed down</div><div class="v">${formatMbps(payload.speedtest?.downloadMbps)}</div></div>
          <div class="metric"><div class="k">Speed up</div><div class="v">${formatMbps(payload.speedtest?.uploadMbps)}</div></div>
          <div class="metric"><div class="k">Ping</div><div class="v">${formatPing(payload.speedtest?.pingMs)}</div></div>
          <div class="metric"><div class="k">Loss</div><div class="v">${formatPercent(payload.speedtest?.lossPct, 1)}</div></div>
        </div>
        ${areaChart([
          { name: "Download", points: historySeries((payload.wan?.rxHistory || []).slice(-24)), tint: PALETTE.cyan },
          { name: "Upload", points: historySeries((payload.wan?.txHistory || []).slice(-24)), tint: PALETTE.mint },
        ])}
      </article>
      <article class="net-card">
        <div class="muted">${useDnsClients ? `DNS Clients  ${topClients.length}` : `Connected LAN Devices  ${clients.length}`}</div>
        ${useDnsClients ? `<div class="muted" style="margin-top:8px">Top clients</div>${horizontalBars(deviceRows, "No LAN clients.")}` : `<div class="lan-list">${clients.slice(0, 8).map((client) => `<div class="lan-row stacked">
          <div class="lan-meta"><div>${escapeHtml(client.hostname || client.device || "client")}</div><div class="sub">${escapeHtml(client.ip || "")}  ${escapeHtml(client.band || client.group || "")}</div></div>
          <div><span style="color:${PALETTE.cyan}">${formatBps(client.rxBps)}</span>  <span style="color:${PALETTE.mint}">${formatBps(client.txBps)}</span></div>
          ${usageBar((((num(client.rxBps) ?? 0) + (num(client.txBps) ?? 0)) / peak) * 100, PALETTE.cyan)}
        </div>`).join("")}</div>`}
      </article>
    </div>
    <div class="net-mid">
      <article class="net-card">
        <div class="chart-head"><span class="muted">Speedtest</span><span>${formatMbps(payload.speedtest?.downloadMbps)}  ${formatMbps(payload.speedtest?.uploadMbps)}</span></div>
        ${areaChart([
          { name: "Download", points: download, tint: PALETTE.cyan },
          { name: "Upload", points: upload, tint: PALETTE.mint },
        ])}
      </article>
      <article class="net-card">
        <div class="chart-head"><span class="muted">Latency</span><span>${formatPing(payload.speedtest?.pingMs)}  ${jitter.length ? formatPing(payload.speedtest?.jitterMs) : "n/a"}</span></div>
        ${areaChart([
          { name: "Ping", points: ping, tint: PALETTE.magenta },
          ...(jitter.length ? [{ name: "Jitter", points: jitter, tint: PALETTE.violet }] : []),
        ])}
      </article>
    </div>
    <div class="net-bot">
      <article class="net-card">
        <div class="muted">AdGuard</div>
        <div class="donut-wrap" style="margin-top:8px">
          ${donut(payload.adguard?.blockPercent ?? payload.adguard?.blockRatePct, PALETTE.magenta)}
          <div class="metric-row">
            <div class="metric"><div class="k">Queries</div><div class="v">${Math.round(num(payload.adguard?.queries) ?? 0)}</div></div>
            <div class="metric"><div class="k">Blocked</div><div class="v" style="color:${PALETTE.magenta}">${Math.round(num(payload.adguard?.blocked) ?? 0)}</div></div>
            <div class="metric"><div class="k">Allowed</div><div class="v" style="color:${PALETTE.mint}">${Math.round(num(payload.adguard?.allowed) ?? 0)}</div></div>
            <div class="metric"><div class="k">Avg</div><div class="v">${formatPing(payload.adguard?.avgProcessingMs)}</div></div>
          </div>
        </div>
        <div class="muted" style="margin-top:12px">Top blocked domains</div>
        ${horizontalBars(blocked, "No blocked domains.")}
      </article>
      <article class="net-card">
        <div class="muted">${escapeHtml(dnsVolume)}</div>
        ${legend([{ name: "Queries", tint: PALETTE.mint }, { name: "Blocked", tint: PALETTE.magenta }])}
        ${verticalBars(hourly, PALETTE.mint, blockedHourly, PALETTE.magenta)}
      </article>
    </div>`;
}

function streamMap(streams) {
  const pins = (streams || []).filter((stream) => num(stream.lat) !== null && (num(stream.lon) !== null || num(stream.lng) !== null));
  const world = "M40 78c18-22 46-28 70-18 10 18 8 34-6 46-22 8-48 4-64-10-8-8-8-12 0-18zm92-18c22-8 48-4 62 12 4 16-8 30-26 34-20 2-40-8-46-24-2-10 2-18 10-22zm-28 52c16-4 34 2 40 16-8 14-28 18-44 10-8-8-6-20 4-26zm118-62c20-10 48-6 60 12 2 16-12 28-30 30-22 2-42-10-46-26 0-8 6-14 16-16zm-18 48c18-6 40 0 48 16-10 16-34 20-50 10-8-10-8-20 2-26zM292 86c14-8 30-4 36 8-6 12-22 16-36 10-6-6-6-14 0-18z";
  const caption = pins.length ? "" : `<div class="map-caption"><strong>No geo pins in recent streams</strong><span>Homelab origin</span></div>`;
  const markers = pins.map((stream) => {
    const lon = num(stream.lng) ?? num(stream.lon) ?? 0;
    const lat = num(stream.lat) ?? 0;
    const x = ((lon + 180) / 360) * 360;
    const y = ((90 - lat) / 180) * 180;
    const label = stream.city || stream.country || stream.title || "stream";
    return `<g>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${PALETTE.cyan}"></circle>
      <text x="${(x + 5).toFixed(1)}" y="${(y - 4).toFixed(1)}" fill="#d7deee" font-size="8">${escapeHtml(label)}</text>
    </g>`;
  }).join("");
  return `<div class="world-map"><svg viewBox="0 0 360 180" aria-hidden="true">
    <rect width="360" height="180" fill="#07080D"></rect>
    <path d="${world}" fill="#161C36" stroke="#243056" stroke-width="1"></path>
    ${markers}
  </svg>${caption}</div>`;
}

function playbackBadge(stream) {
  const value = String(stream.playback || stream.status || "").toLowerCase();
  if (value.includes("transcode")) return "Transcode";
  if (value.includes("direct")) return "Direct";
  if (value.includes("pause")) return "Paused";
  return stream.playback || stream.status || "playing";
}

function seerrTint(status) {
  const value = String(status || "").toLowerCase();
  if (value === "pending") return PALETTE.amber;
  if (value === "processing") return PALETTE.violet;
  if (value === "approved") return PALETTE.cyan;
  if (value === "available" || value === "completed") return PALETTE.mint;
  return PALETTE.magenta;
}

function shortDate(value) {
  const text = String(value || "");
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(5, 10);
  return text.slice(0, 10) || "";
}

function formatHours(seconds) {
  const n = num(seconds);
  if (n === null) return "n/a";
  return `${compactDecimal(n / 3600)} h`;
}

function formatGb(value) {
  if (value === null || value === undefined || value === "") return "n/a";
  const n = num(value);
  return n === null ? "n/a" : `${compactDecimal(n)} GB`;
}

function stackedPlayBars(rows) {
  if (!rows.length) return emptyChart();
  const width = 520;
  const height = 168;
  const padX = 28;
  const padY = 18;
  const max = Math.max(...rows.map((row) => (num(row.movies) ?? 0) + (num(row.tv) ?? 0) || num(row.total) || 0), 1);
  const gap = 6;
  const barW = (width - padX * 2 - gap * Math.max(rows.length - 1, 0)) / rows.length;
  const bars = rows.map((row, index) => {
    const movies = num(row.movies) ?? 0;
    const tv = num(row.tv) ?? 0;
    const total = movies + tv || num(row.total) || 0;
    const movieH = (movies / max) * (height - padY * 2);
    const tvH = (tv / max) * (height - padY * 2);
    const totalH = Math.max(total ? 2 : 0, (total / max) * (height - padY * 2));
    const x = padX + index * (barW + gap);
    const movieY = height - padY - movieH;
    const tvY = movieY - tvH;
    if (movies || tv) {
      return `<rect x="${x.toFixed(1)}" y="${movieY.toFixed(1)}" width="${Math.max(barW, 3).toFixed(1)}" height="${Math.max(movieH, movies ? 2 : 0).toFixed(1)}" rx="3" fill="${PALETTE.cyan}"></rect>
        <rect x="${x.toFixed(1)}" y="${tvY.toFixed(1)}" width="${Math.max(barW, 3).toFixed(1)}" height="${Math.max(tvH, tv ? 2 : 0).toFixed(1)}" rx="3" fill="${PALETTE.violet}"></rect>`;
    }
    return `<rect x="${x.toFixed(1)}" y="${(height - padY - totalH).toFixed(1)}" width="${Math.max(barW, 3).toFixed(1)}" height="${totalH.toFixed(1)}" rx="3" fill="${PALETTE.cyan}"></rect>`;
  }).join("");
  const first = shortDate(rows[0]?.date);
  const mid = shortDate(rows[Math.floor((rows.length - 1) / 2)]?.date);
  const last = shortDate(rows[rows.length - 1]?.date);
  return `${legend([{ name: "Movies", tint: PALETTE.cyan }, { name: "TV", tint: PALETTE.violet }])}
    <div class="bar-chart"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
      <text x="4" y="14" fill="#9aa3b8" font-size="11">${compactDecimal(max)}</text>
      <text x="4" y="${height - 4}" fill="#9aa3b8" font-size="11">0</text>
      <line x1="${padX}" y1="${height - padY}" x2="${width - padX}" y2="${height - padY}" stroke="#161C36" stroke-width="1"></line>
      ${bars}
    </svg></div>
    <div class="chart-axis"><span>${escapeHtml(first)}</span><span>${escapeHtml(mid)}</span><span>${escapeHtml(last)}</span></div>`;
}

function segmentedBar(parts) {
  const total = parts.reduce((sum, part) => sum + (num(part.value) ?? 0), 0);
  if (!total) return `<div class="seg-bar empty"></div>`;
  return `<div class="seg-bar">${parts.map((part) => {
    const width = Math.max(0, ((num(part.value) ?? 0) / total) * 100);
    return width ? `<span style="width:${width}%;background:${part.tint}" title="${escapeHtml(part.name)}"></span>` : "";
  }).join("")}</div>`;
}

function streamPins(streams) {
  return (streams || []).filter((stream) => num(stream.lat) !== null && (num(stream.lon) !== null || num(stream.lng) !== null));
}

function renderMedia(payload) {
  const streams = payload.streams || {};
  const media = payload.media || {};
  const plex = media.plex || {};
  const seerr = media.seerr || {};
  const sab = media.sabnzbd || {};
  const mix = media.playbackMix || media.tracearr?.streamMix || {};
  const active = streams.active || [];
  const recent = streams.recent || [];
  const requests = seerr.requests || [];
  const idle = active.length === 0;
  const shown = idle ? recent.slice(0, 6) : active.slice(0, 6);
  const plays = media.dailyPlays || media.playsByDate || media.tracearr?.dailyPlays || media.tracearr?.playsByDate || [];
  const users = streams.users || media.tracearr?.users || media.tracearr?.topUsers || [];
  const upcoming = media.upcoming || [...(media.sonarr?.upcoming || []), ...(media.radarr?.upcoming || [])].slice(0, 6);
  const pins = streamPins(active.concat(recent));
  const mixTotal = num(mix.total) || ((num(mix.directPlay) ?? 0) + (num(mix.directStream) ?? 0) + (num(mix.transcode) ?? 0));
  const directPct = mixTotal ? (((num(mix.directPlay) ?? 0) + (num(mix.directStream) ?? 0)) / mixTotal) * 100 : 0;
  const streamCards = shown.length
    ? shown.map((stream) => `<div class="stream-card ${idle ? "recent" : ""}">
        <div class="stream-top"><strong>${escapeHtml(stream.title || "Untitled")}</strong><span class="status-pill ${/transcode/i.test(stream.playback || "") ? "warn" : ""}">${escapeHtml(playbackBadge(stream))}</span></div>
        <div class="sub">${escapeHtml(stream.user || "Unknown")}  ${escapeHtml(stream.client || "")}  ${formatMbps(stream.bitrateMbps)}${stream.city || stream.country ? `  ${escapeHtml([stream.city, stream.country].filter(Boolean).join(", "))}` : ""}</div>
        ${usageBar(stream.progressPercent, PALETTE.cyan)}
      </div>`).join("")
    : `<div class="stream-card recent"><strong>No recent playback</strong><div class="sub">Waiting for the next Tracearr session.</div></div>`;
  return `<div class="preview-head">
      <h2>Media</h2>
      <div style="color:${PALETTE.mint}">${streams.activeCount ?? active.length} active  ${formatMbps(streams.totalMbps)}</div>
    </div>
    <div class="media-kpis">
      <article class="media-card">
        <div class="muted">Plex library</div>
        <div class="icon-pills">
          <span class="icon-pill">Movies <strong>${plex.movies ?? 0}</strong></span>
          <span class="icon-pill">Shows <strong>${plex.shows ?? 0}</strong></span>
          <span class="icon-pill">Episodes <strong>${plex.episodes ?? 0}</strong></span>
        </div>
        <div class="sub">${plex.music ?? 0} music  ${plex.totalItems ?? 0} items</div>
      </article>
      <article class="media-card">
        <div class="muted">Seerr requests</div>
        ${segmentedBar([
          { name: "Available", value: seerr.available, tint: PALETTE.mint },
          { name: "Approved", value: seerr.approved, tint: PALETTE.cyan },
          { name: "Processing", value: seerr.processing, tint: PALETTE.violet },
          { name: "Pending", value: seerr.pending, tint: PALETTE.amber },
        ])}
        <div class="metric-row">
          <div class="metric"><div class="k">Available</div><div class="v" style="color:${PALETTE.mint}">${seerr.available ?? 0}</div></div>
          <div class="metric"><div class="k">Pending</div><div class="v" style="color:${PALETTE.amber}">${seerr.pending ?? 0}</div></div>
          <div class="metric"><div class="k">Movie / TV</div><div class="v">${seerr.movie ?? 0} / ${seerr.tv ?? 0}</div></div>
        </div>
      </article>
      <article class="media-card">
        <div class="muted">Download pipeline</div>
        <div class="icon-pills">
          <span class="icon-pill">${sab.paused ? "Paused" : escapeHtml(sab.status || "Idle")}</span>
          <span class="icon-pill">${escapeHtml(sab.speed || "0")} </span>
          <span class="icon-pill">${sab.queueCount ?? 0} queued</span>
        </div>
        <div class="metric-row">
          <div class="metric"><div class="k">Today</div><div class="v">${escapeHtml(sab.daySize || "n/a")}</div></div>
          <div class="metric"><div class="k">Week</div><div class="v">${escapeHtml(sab.weekSize || "n/a")}</div></div>
          <div class="metric"><div class="k">Month</div><div class="v">${escapeHtml(sab.monthSize || "n/a")}</div></div>
          <div class="metric"><div class="k">NAS free</div><div class="v">${formatGb(sab.diskspaceGb ?? sab.diskspace1)}</div></div>
        </div>
        <div class="sub">Sonarr ${media.sonarr?.seriesCount ?? 0} series  Radarr ${media.radarr?.movieCount ?? 0} movies  Tdarr ${media.tdarr?.queue ?? 0}</div>
      </article>
      <article class="media-card">
        <div class="muted">Playback mix 14d  Tracearr</div>
        <div class="donut-wrap compact">
          ${donut(directPct, PALETTE.mint)}
          <div>
            <div class="metric"><div class="k">Direct play</div><div class="v">${mix.directPlay ?? 0}</div></div>
            <div class="metric"><div class="k">Transcode</div><div class="v" style="color:${PALETTE.amber}">${mix.transcode ?? 0}</div></div>
            <div class="sub">${streams.activeCount ?? active.length} active streams</div>
          </div>
        </div>
      </article>
    </div>
    <div class="media-mid">
      <article class="media-card">
        <div class="muted">14-day play activity  Tracearr</div>
        ${stackedPlayBars(plays)}
      </article>
      <article class="media-card">
        <div class="muted ${idle ? "idle-label" : ""}">${idle ? "Top Plex users  idle  Tracearr" : "Top Plex users  Tracearr"}</div>
        ${horizontalBars(users.slice(0, 6).map((user, index) => ({
          name: user.name,
          value: user.plays,
          display: `${user.plays ?? 0}  ${formatHours(user.duration)}`,
          tint: [PALETTE.cyan, PALETTE.violet, PALETTE.mint, PALETTE.amber, PALETTE.magenta][index % 5],
        })), "No Tracearr user stats.")}
      </article>
    </div>
    <div class="media-bot">
      <article class="media-card">
        <div class="muted">${idle ? "Recently watched  Tracearr" : "Now playing  Tracearr"}</div>
        <div class="stream-list ${idle ? "idle" : ""}">${streamCards}</div>
        ${pins.length ? `<div class="muted" style="margin-top:12px">Stream map</div>${streamMap(pins)}` : ""}
      </article>
      <article class="media-card">
        <div class="muted">Recent requests and upcoming</div>
        <div class="req-list">${requests.slice(0, 6).map((item) => `<div class="req-row"><div>${escapeHtml(item.title)}<div class="sub">${escapeHtml(item.requestedBy)}  ${escapeHtml(item.mediaType || "")}</div></div><span class="status-pill" style="background:${seerrTint(item.status)}">${escapeHtml(item.status)}</span></div>`).join("") || `<p class="muted">No requests.</p>`}</div>
        <div class="muted" style="margin-top:12px">Upcoming 7 days</div>
        <div class="pipe-list">${upcoming.slice(0, 6).map((item) => `<div class="pipe-row"><span>${escapeHtml(item.title)}</span><span class="muted">${escapeHtml(shortDate(item.date))}  ${escapeHtml(item.subtitle || item.mediaType || "")}</span></div>`).join("") || `<p class="muted">No upcoming releases.</p>`}</div>
      </article>
    </div>`;
}

function containerRank(item) {
  if (!item.healthy || String(item.state || "") !== "running") return 0;
  const cpu = num(item.cpuPct ?? item.cpuPercent) ?? 0;
  const mem = num(item.memPct ?? item.memPercent) ?? 0;
  if (cpu >= 40 || mem >= 70) return 1;
  return 2;
}

function renderContainers(payload) {
  const items = [...(payload.containers?.items || [])].sort((a, b) => {
    const rank = containerRank(a) - containerRank(b);
    if (rank !== 0) return rank;
    return (num(b.cpuPct ?? b.cpuPercent) ?? 0) - (num(a.cpuPct ?? a.cpuPercent) ?? 0);
  });
  const filtered = items.filter((item) => {
    if (previewState.filter === "Healthy") return Boolean(item.healthy);
    if (previewState.filter === "Attention") return !item.healthy;
    return true;
  });
  const pageSize = previewState.tv ? 8 : 12;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  if (previewState.page >= pageCount) previewState.page = pageCount - 1;
  const pageItems = filtered.slice(previewState.page * pageSize, previewState.page * pageSize + pageSize);
  const healthyPct = payload.containers?.total ? ((payload.containers.healthy ?? 0) / payload.containers.total) * 100 : 0;
  const topCpu = [...items].sort((a, b) => (num(b.cpuPct ?? b.cpuPercent) ?? 0) - (num(a.cpuPct ?? a.cpuPercent) ?? 0))[0];
  const topMem = [...items].sort((a, b) => (num(b.memPct ?? b.memPercent) ?? 0) - (num(a.memPct ?? a.memPercent) ?? 0))[0];
  return `<div class="preview-head">
      <h2>Containers</h2>
      <div style="color:${PALETTE.mint}">${payload.containers?.healthy ?? 0} healthy / ${payload.containers?.total ?? items.length}</div>
    </div>
    <div class="container-summary">
      ${donut(healthyPct, PALETTE.mint)}
      <div class="metric"><div class="k">Top CPU</div><div class="v">${escapeHtml(topCpu?.name || "n/a")}  ${formatPercent(topCpu?.cpuPct ?? topCpu?.cpuPercent, 1)}</div></div>
      <div class="metric"><div class="k">Top RAM</div><div class="v">${escapeHtml(topMem?.name || "n/a")}  ${formatPercent(topMem?.memPct ?? topMem?.memPercent, 1)}</div></div>
    </div>
    <div class="preview-filter">
      ${["All", "Healthy", "Attention"].map((name) => `<button type="button" data-filter="${name}" class="${previewState.filter === name ? "active" : ""}">${name}</button>`).join("")}
      ${pageCount > 1 ? `<button type="button" data-page="prev">Previous</button><span class="muted">Page ${previewState.page + 1} / ${pageCount}</span><button type="button" data-page="next">Next</button>` : ""}
    </div>
    <div class="container-grid">${pageItems.map((item) => `<article class="container-card">
      ${ringGauge(item.cpuPct ?? item.cpuPercent, "CPU", PALETTE.violet)}
      <div style="flex:1">
        <div class="host-top" style="margin-bottom:6px">
          <strong>${escapeHtml(item.name || "container")}</strong>
          <span class="status-pill ${item.healthy ? "" : "warn"}">${escapeHtml(item.healthy ? "Active" : (item.health || item.state || "attention"))}</span>
        </div>
        ${usageBar(item.memPct ?? item.memPercent, PALETTE.cyan)}
        <div class="muted" style="font-size:0.78rem;margin:6px 0">${formatUptime(item.uptimeSeconds ?? item.uptime)}  RAM ${formatPercent(item.memPct ?? item.memPercent, 1)}</div>
        <div class="container-metrics">
          <span>RX ${formatBps(item.netRxBps)}</span>
          <span>TX ${formatBps(item.netTxBps)}</span>
          <span>Read ${formatRate(item.blockReadBps)}</span>
          <span>Write ${formatRate(item.blockWriteBps)}</span>
        </div>
      </div>
    </article>`).join("") || `<p class="muted">No containers match this filter.</p>`}</div>`;
}

function renderBody(payload) {
  if (previewState.section === "network") return renderNetwork(payload);
  if (previewState.section === "media") return renderMedia(payload);
  if (previewState.section === "containers") return renderContainers(payload);
  return renderStatus(payload);
}

function paint() {
  const root = document.getElementById("preview-root");
  if (!root) return;
  if (previewState.error) {
    root.innerHTML = `<div class="preview-msg error">${escapeHtml(previewState.error)}</div>`;
    return;
  }
  const payload = previewState.payload;
  if (!payload) {
    root.innerHTML = `<div class="preview-msg">Loading live preview...</div>`;
    return;
  }
  const logo = String(payload.logoText || "LUX").trim() || "LUX";
  const updated = previewState.updatedAt ? clock(previewState.updatedAt) : clock(payload.generatedAt);
  root.innerHTML = `<div class="preview-frame ${previewState.tv ? "tv" : ""}">
    <div class="preview-bar">
      <div class="preview-logo">${escapeHtml(logo)}</div>
      <div class="preview-switch">
        ${["status", "network", "media", "containers"].map((name) => `<button type="button" data-section="${name}" class="${previewState.section === name ? "active" : ""}">${name[0].toUpperCase()}${name.slice(1)}</button>`).join("")}
      </div>
      <div class="preview-live">
        <span class="live-pill"><span class="live-dot"></span>Live</span>
        <span>Updated ${escapeHtml(updated)}</span>
        <button type="button" class="ghost" data-refresh="1">Refresh</button>
        <button type="button" class="preview-chip ${previewState.tv ? "on" : ""}" data-tv="1">16:9 TV Frame</button>
      </div>
    </div>
    <div class="preview-body">${renderBody(payload)}</div>
    <div class="preview-raw">
      <button type="button" class="ghost" data-raw="1">${previewState.rawOpen ? "Hide Raw JSON" : "Raw JSON"}</button>
      ${previewState.rawOpen ? `<pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>` : ""}
    </div>
  </div>`;
}

function bind(root) {
  root.onclick = (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.dataset.section) {
      previewState.section = target.dataset.section;
      previewState.page = 0;
      if (previewState.section !== "status") previewState.host = null;
      paint();
    }
    if (target.dataset.host) {
      previewState.section = "status";
      previewState.host = target.dataset.host;
      paint();
    }
    if (target.dataset.back) {
      previewState.host = null;
      previewState.section = "status";
      paint();
    }
    if (target.dataset.filter) {
      previewState.filter = target.dataset.filter;
      previewState.page = 0;
      paint();
    }
    if (target.dataset.page === "prev") {
      previewState.page = Math.max(0, previewState.page - 1);
      paint();
    }
    if (target.dataset.page === "next") {
      previewState.page += 1;
      paint();
    }
    if (target.dataset.tv) {
      previewState.tv = !previewState.tv;
      paint();
    }
    if (target.dataset.raw) {
      previewState.rawOpen = !previewState.rawOpen;
      paint();
    }
    if (target.dataset.refresh && window.LuxPreview?.onRefresh) {
      window.LuxPreview.onRefresh();
    }
  };
}

window.LuxPreview = {
  onRefresh: null,
  reset() {
    previewState.payload = null;
    previewState.error = "";
    previewState.host = null;
    previewState.page = 0;
    paint();
  },
  showLoading() {
    if (!previewState.payload) {
      previewState.error = "";
      paint();
    }
  },
  showError(message) {
    previewState.error = message || "Unable to load dashboard";
    paint();
  },
  render(payload) {
    previewState.payload = payload;
    previewState.updatedAt = new Date();
    previewState.error = "";
    paint();
  },
};

document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("preview-root");
  if (root) bind(root);
});
if (document.getElementById("preview-root")) {
  bind(document.getElementById("preview-root"));
}
