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
  const min = Math.min(...pts, 0);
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

function areaChart(series) {
  const width = 520;
  const height = 180;
  const padX = 8;
  const padY = 12;
  const all = series.flatMap((item) => item.points.map((point) => point.value));
  const max = Math.max(...all, 1);
  const min = Math.min(...all, 0);
  const span = Math.max(max - min, 1);
  const count = Math.max(...series.map((item) => item.points.length), 2);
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
  return `<div class="area-chart"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg></div>`;
}

function verticalBars(points, tint) {
  const width = 520;
  const height = 160;
  const pad = 8;
  const values = points.map((point) => num(point.value) ?? 0);
  const max = Math.max(...values, 1);
  const gap = 4;
  const barW = points.length ? (width - pad * 2 - gap * Math.max(points.length - 1, 0)) / points.length : 0;
  const bars = points.map((point, index) => {
    const value = num(point.value) ?? 0;
    const h = Math.max(2, ((value / max) * (height - pad * 2)));
    const x = pad + index * (barW + gap);
    const y = height - pad - h;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(barW, 2).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${tint}"></rect>`;
  }).join("");
  return `<div class="bar-chart"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${bars}</svg></div>`;
}

function horizontalBars(rows, emptyLabel = "No rows.") {
  const max = Math.max(...rows.map((row) => num(row.value) ?? 0), 1);
  if (!rows.length) return `<p class="muted">${escapeHtml(emptyLabel)}</p>`;
  return `<div class="hbar">${rows.map((row) => {
    const value = num(row.value) ?? 0;
    const width = Math.max(4, (value / max) * 100);
    return `<div class="hbar-row"><span>${escapeHtml(row.name)}</span>
      <div class="hbar-track"><div class="hbar-fill" style="width:${width}%;background:${row.tint}"></div></div>
      <span>${Math.round(value)}</span></div>`;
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

function blurIp(value) {
  const text = value ? String(value) : "n/a";
  return `<span class="secret">${escapeHtml(text)}</span>`;
}

function renderStatus(payload) {
  if (previewState.host) return renderMachine(payload, previewState.host);
  const cards = HOSTS.map((name) => {
    const host = hostByName(payload, name);
    const down = !host || host.online === false;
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
  const raidOk = (storage.failedDisks ?? 0) === 0;
  const smartOk = (storage.smartErrorCount ?? 0) === 0;
  const xyClear = (xyops.activeCount ?? 0) === 0;
  const raidLabel = `${String(storage.raidLevel || "raid5").toUpperCase()}  ${storage.raidState || "n/a"}  ${formatPercent(storage.usedPercent)}`;
  const smartLabel = smartOk ? `ok  ${(storage.smart || []).length} disks` : `${storage.smartErrorCount} errors`;
  const xyLabel = xyClear ? "clear" : `${xyops.activeCount} alerts`;
  return `<div class="preview-head">
      <h2>Host Overview</h2>
      <div style="color:${payload.alerts?.level === "crit" ? PALETTE.crimson : payload.alerts?.level === "warn" ? PALETTE.amber : PALETTE.mint}">${escapeHtml(payload.alerts?.message || "All clear")}</div>
    </div>
    <div class="host-grid">${cards}</div>
    <div class="storage-strip">
      <div class="strip-tile ${raidOk ? "ok" : "bad"}"><div class="k">RAID5 md0</div><div class="v">${escapeHtml(raidLabel)}</div></div>
      <div class="strip-tile ${smartOk ? "ok" : "bad"}"><div class="k">SMART</div><div class="v">${escapeHtml(smartLabel)}</div></div>
      <div class="strip-tile ${xyClear ? "ok" : "warn"}"><div class="k">xyOps</div><div class="v">${escapeHtml(xyLabel)}</div></div>
      <div class="strip-tile"><div class="k">Capacity</div><div class="v">${formatTb(storage.usedTb)} / ${formatTb(storage.totalTb)}</div></div>
    </div>`;
}

function renderMachine(payload, name) {
  const host = hostByName(payload, name);
  const disk = name === "valhal"
    ? ((payload.storage?.disks || []).find((item) => item.host === "valhal" && item.path !== "/mnt/md0")?.usedPercent
      ?? (payload.storage?.disks || []).find((item) => item.host === name)?.usedPercent)
    : (payload.storage?.disks || []).find((item) => item.host === name)?.usedPercent;
  const address = name === "valhal" && payload.wan?.ip
    ? payload.wan.ip
    : ((payload.xyops?.servers || []).find((server) => server.hostname === name || server.id === name)?.ip || name);
  const cpuPoints = historySeries(host?.cpuHistory);
  const memPoints = historySeries(host?.memHistory);
  const wanPoints = historySeries((payload.wan?.rxHistory || []).slice(-16));
  const consumers = name === "odin"
    ? [...(payload.containers?.items || [])].sort((a, b) => (num(b.memUsedBytes) ?? 0) - (num(a.memUsedBytes) ?? 0)).slice(0, 5)
      .map((item, index) => ({ name: item.name, value: item.memPct ?? item.memPercent ?? 0, tint: [PALETTE.violet, PALETTE.cyan, PALETTE.amber, PALETTE.magenta, PALETTE.mint][index % 5] }))
    : (host?.cpu?.cores || []).slice(0, 5).map((core, index) => ({ name: core.id, value: core.totalPct ?? 0, tint: [PALETTE.violet, PALETTE.cyan, PALETTE.amber, PALETTE.magenta, PALETTE.mint][index % 5] }));
  return `<div class="preview-head">
      <h2>${escapeHtml(name)}</h2>
      <button type="button" class="preview-back" data-back="1">Overview</button>
    </div>
    <div class="detail-grid">
      <article class="detail-card">
        <div class="host-name">${escapeHtml(name)}</div>
        <div class="metric" style="margin:8px 0">${blurIp(address)}</div>
        <span class="status-pill ${!host || host.online === false ? "down" : ""}">${!host || host.online === false ? "Down" : "Active"}</span>
        <div class="detail-meta">
          <div><span>Uptime</span><strong>${formatUptime(host?.uptimeSeconds)}</strong></div>
          <div><span>Load</span><strong>${formatLoad(host?.load1)}  ${formatLoad(host?.load5)}  ${formatLoad(host?.load15)}</strong></div>
          <div><span>Temp</span><strong>${formatTemp(host?.tempC)}</strong></div>
          <div><span>Interface</span><strong>${escapeHtml(host?.network?.interface || "n/a")}</strong></div>
        </div>
      </article>
      <div>
        <article class="detail-card" style="margin-bottom:12px">
          <div class="spec-row">
            <div><div class="k">CPU</div><div class="v">${host?.coreCount != null ? `${Math.round(host.coreCount)} cores` : "n/a"}</div></div>
            <div><div class="k">Memory</div><div class="v">${formatBytes(host?.mem?.totalBytes ?? host?.mem?.total)}</div></div>
            <div><div class="k">Disk</div><div class="v">${formatPercent(disk)}</div></div>
            <div><div class="k">${name === "valhal" ? "RAID" : "Net"}</div><div class="v">${name === "valhal" ? formatPercent(payload.storage?.usedPercent) : formatBps(host?.network?.rxBps)}</div></div>
          </div>
        </article>
        <article class="detail-card">
          <div class="resource-row">
            ${ringGauge(host?.cpuPercent, "CPU", PALETTE.violet)}
            ${ringGauge(host?.memPercent, "Mem", PALETTE.cyan)}
            ${ringGauge(disk, "Disk", PALETTE.amber)}
            ${ringGauge(name === "valhal" ? payload.storage?.usedPercent : null, name === "valhal" ? "RAID" : "Net", PALETTE.magenta)}
          </div>
        </article>
      </div>
    </div>
    <div class="net-mid">
      <article class="net-card"><div class="muted">CPU trend  ${formatPercent(host?.cpuPercent)}</div>${areaChart([{ points: cpuPoints.length ? cpuPoints : [{ value: num(host?.cpuPercent) ?? 0 }], tint: PALETTE.violet }])}</article>
      <article class="net-card"><div class="muted">Memory trend  ${formatBytes(host?.mem?.usedBytes ?? host?.mem?.used)} / ${formatBytes(host?.mem?.totalBytes ?? host?.mem?.total)}</div>${areaChart([{ points: memPoints.length ? memPoints : [{ value: num(host?.memPercent) ?? 0 }], tint: PALETTE.cyan }])}</article>
    </div>
    <div class="net-bot">
      <article class="net-card"><div class="muted">Top consumers</div>${horizontalBars(consumers, "No consumers.")}</article>
      <article class="net-card"><div class="muted">WAN history</div>${verticalBars(wanPoints.length ? wanPoints : [{ value: num(host?.network?.rxBps) ?? 0 }], PALETTE.mint)}</article>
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
  const blocked = (payload.adguard?.topBlockedDomains || payload.adguard?.topBlocked || []).slice(0, 5).map((item, index) => ({
    name: item.name,
    value: item.count,
    tint: [PALETTE.violet, PALETTE.cyan, PALETTE.amber, PALETTE.magenta, PALETTE.mint][index % 5],
  }));
  const clients = payload.lanClients || [];
  return `<div class="preview-head">
      <h2>Network</h2>
      <div class="ip-pills">
        <div class="ip-pill"><span class="k">WAN</span>${blurIp(payload.wan?.ip)}</div>
        <div class="ip-pill"><span class="k">VPN</span>${blurIp(payload.vpn?.ip)}</div>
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
      </article>
      <article class="net-card">
        <div class="muted">Connected LAN Devices  ${clients.length}</div>
        <div class="lan-list">${clients.length ? clients.map((client) => `<div class="lan-row">
          <div><div>${escapeHtml(client.hostname || client.device || "client")}</div><div class="sub">${escapeHtml(client.ip || "")}  ${escapeHtml(client.group || client.band || "")}</div></div>
          <div><span style="color:${PALETTE.cyan}">${formatBps(client.rxBps)}</span>  <span style="color:${PALETTE.mint}">${formatBps(client.txBps)}</span></div>
        </div>`).join("") : `<p class="muted">No LAN clients.</p>`}</div>
      </article>
    </div>
    <div class="net-mid">
      <article class="net-card">
        <div class="muted">Download / Upload  ${formatMbps(payload.speedtest?.downloadMbps)}  ${formatMbps(payload.speedtest?.uploadMbps)}</div>
        ${areaChart([
          { points: download, tint: PALETTE.cyan },
          { points: upload, tint: PALETTE.mint },
        ])}
      </article>
      <article class="net-card">
        <div class="muted">Ping / Jitter  ${formatPing(payload.speedtest?.pingMs)}  ${jitter.length ? formatPing(payload.speedtest?.jitterMs) : "n/a"}</div>
        ${areaChart([
          { points: ping, tint: PALETTE.magenta },
          ...(jitter.length ? [{ points: jitter, tint: PALETTE.violet }] : []),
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
          </div>
        </div>
        <div class="muted" style="margin-top:12px">Top blocked domains</div>
        ${horizontalBars(blocked, "No blocked domains.")}
      </article>
      <article class="net-card">
        <div class="muted">Hourly queries  24h</div>
        ${verticalBars(hourly.length ? hourly : [{ value: 0 }], PALETTE.mint)}
      </article>
    </div>`;
}

function renderMedia(payload) {
  const streams = payload.streams || {};
  const media = payload.media || {};
  const active = streams.active || [];
  const recent = streams.recent || [];
  const requests = media.seerr?.requests || [];
  const pipe = [
    ["SABnzbd", `${media.sabnzbd?.queueCount ?? 0} queued  ${media.sabnzbd?.speed || "n/a"}`],
    ["Tdarr", `workers ${media.tdarr?.workers ?? 0}  fps ${media.tdarr?.fps != null ? compactDecimal(media.tdarr.fps) : "n/a"}  queue ${media.tdarr?.queue ?? 0}`],
    ["Sonarr", `queue ${media.sonarr?.queueCount ?? 0}`],
    ["Radarr", `queue ${media.radarr?.queueCount ?? 0}`],
  ];
  const streamRows = (list, empty) => list.length
    ? list.map((stream) => `<div class="stream-row"><div><div>${escapeHtml(stream.title || "Untitled")}</div>
        <div class="sub">${escapeHtml(stream.user || "Unknown")}  ${escapeHtml(stream.client || "")}  ${escapeHtml(stream.status || stream.playback || "")}  ${formatMbps(stream.bitrateMbps)}</div></div></div>`).join("")
    : `<p class="muted">${empty}</p>`;
  return `<div class="preview-head">
      <h2>Media</h2>
      <div style="color:${PALETTE.mint}">${streams.activeCount ?? active.length} active  ${formatMbps(streams.totalMbps)}</div>
    </div>
    <div class="media-top">
      <article class="media-card">
        <div class="muted">Active streams</div>
        <div class="stream-list">${streamRows(active, "No active streams.")}</div>
        <div class="muted" style="margin-top:14px">Recent streams</div>
        <div class="stream-list">${streamRows(recent.slice(0, 8), "No recent streams.")}</div>
      </article>
      <div>
        <article class="media-card" style="margin-bottom:12px">
          <div class="muted">Seerr requests</div>
          <div class="metric-row" style="margin:10px 0">
            <div class="metric"><div class="k">Pending</div><div class="v" style="color:${PALETTE.amber}">${media.seerr?.pending ?? 0}</div></div>
            <div class="metric"><div class="k">Approved</div><div class="v" style="color:${PALETTE.mint}">${media.seerr?.approved ?? 0}</div></div>
            <div class="metric"><div class="k">Available</div><div class="v">${media.seerr?.available ?? 0}</div></div>
          </div>
          <div class="req-list">${requests.slice(0, 6).map((item) => `<div class="req-row"><div>${escapeHtml(item.title)}</div><div class="sub">${escapeHtml(item.requestedBy)}  ${escapeHtml(item.status)}</div></div>`).join("") || `<p class="muted">No requests.</p>`}</div>
        </article>
        <article class="media-card">
          <div class="muted">Pipeline</div>
          <div class="pipe-list">${pipe.map(([name, value]) => `<div class="pipe-row"><strong>${name}</strong><span class="muted">${escapeHtml(value)}</span></div>`).join("")}</div>
        </article>
      </div>
    </div>
    <div class="media-bot">
      <article class="media-card">
        <div class="muted">SABnzbd downloads</div>
        <div class="pipe-list">${(media.sabnzbd?.downloads || []).map((item) => `<div class="pipe-row"><span>${escapeHtml(item.title)}</span><span class="muted">${escapeHtml(item.status)}  ${formatPercent(item.percentage)}</span></div>`).join("") || `<p class="muted">Queue empty.</p>`}</div>
      </article>
      <article class="media-card">
        <div class="muted">Sonarr / Radarr</div>
        <div class="pipe-list">${[...(media.sonarr?.items || []).map((item) => ({ ...item, kind: "Sonarr" })), ...(media.radarr?.items || []).map((item) => ({ ...item, kind: "Radarr" }))].slice(0, 8).map((item) => `<div class="pipe-row"><span>${escapeHtml(item.kind)}  ${escapeHtml(item.title)}</span><span class="muted">${escapeHtml(item.status || "")}</span></div>`).join("") || `<p class="muted">No queued titles.</p>`}</div>
      </article>
    </div>`;
}

function renderContainers(payload) {
  const items = payload.containers?.items || [];
  const filtered = items.filter((item) => {
    if (previewState.filter === "Healthy") return Boolean(item.healthy);
    if (previewState.filter === "Attention") return !item.healthy;
    return true;
  });
  return `<div class="preview-head">
      <h2>Containers</h2>
      <div style="color:${PALETTE.mint}">${payload.containers?.healthy ?? 0} healthy / ${payload.containers?.total ?? items.length}</div>
    </div>
    <div class="preview-filter">
      ${["All", "Healthy", "Attention"].map((name) => `<button type="button" data-filter="${name}" class="${previewState.filter === name ? "active" : ""}">${name}</button>`).join("")}
    </div>
    <div class="container-grid">${filtered.map((item) => `<article class="container-card">
      ${ringGauge(item.cpuPct ?? item.cpuPercent, "CPU", PALETTE.violet)}
      <div style="flex:1">
        <div class="host-top" style="margin-bottom:6px">
          <strong>${escapeHtml(item.name || "container")}</strong>
          <span class="status-pill ${item.healthy ? "" : "warn"}">${escapeHtml(item.healthy ? "Active" : (item.health || item.state || "attention"))}</span>
        </div>
        <div class="muted" style="font-size:0.78rem;margin-bottom:6px">${formatUptime(item.uptimeSeconds ?? item.uptime)}</div>
        <div class="container-metrics">
          <span>CPU ${formatPercent(item.cpuPct ?? item.cpuPercent, 1)}</span>
          <span>RAM ${formatPercent(item.memPct ?? item.memPercent, 1)}</span>
          <span>RX ${formatBytes(item.netRxBytes)}</span>
          <span>TX ${formatBytes(item.netTxBytes)}</span>
          <span>Read ${formatBytes(item.blockReadBytes)}</span>
          <span>Write ${formatBytes(item.blockWriteBytes)}</span>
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
