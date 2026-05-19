import { AquaSocket, startClock, updateAlertBadge, initNavActiveState, buildSidebarNodes, timeAgo, fmt } from './shared.js';

// ── State ──────────────────────────────────────────────
let allAlerts  = [];
let activeFilter = 'all';

// ── Init ───────────────────────────────────────────────
startClock();
initNavActiveState();

// Filter chips
document.querySelectorAll('.filter-chip').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-chip').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = btn.dataset.filter;
    renderAlerts();
  });
});

const socket = new AquaSocket(onMessage);

function onMessage(msg) {
  if (msg.type === 'init' || msg.type === 'update') {
    if (msg.type === 'init' && msg.nodes) buildSidebarNodes(msg.nodes);

    // Update sidebar node pips
    if (msg.nodes) {
      for (const [id, node] of Object.entries(msg.nodes)) {
        const pip = document.getElementById(`pip-${id}`);
        if (pip) pip.className = `status-pip ${node.status}`;
      }
    }

    allAlerts = (msg.alerts || []).slice().reverse(); // newest first
    updateAlertBadge(allAlerts);
    updateSummary();
    renderAlerts();
  }
}

// ── Summary counts ─────────────────────────────────────
function updateSummary() {
  const critical = allAlerts.filter(a => a.severity === 'critical' && !a.resolved).length;
  const warning  = allAlerts.filter(a => a.severity === 'warning'  && !a.resolved).length;
  const resolved = allAlerts.filter(a => a.resolved).length;

  setText('count-critical', critical);
  setText('count-warning',  warning);
  setText('count-resolved', resolved);
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── Render alert list ──────────────────────────────────
function renderAlerts() {
  const container = document.getElementById('alerts-list');
  if (!container) return;

  const filtered = allAlerts.filter(a => {
    if (activeFilter === 'all')      return true;
    if (activeFilter === 'resolved') return a.resolved;
    return a.severity === activeFilter && !a.resolved;
  });

  if (filtered.length === 0) {
    const emptyIcon = activeFilter === 'resolved'
      ? `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--t2)"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`
      : `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--ok)"><polyline points="20 6 9 17 4 12"/></svg>`;
    container.innerHTML = `
      <div class="empty-state animate-fade">
        <div class="icon">${emptyIcon}</div>
        <div class="msg">${activeFilter === 'resolved' ? 'No resolved alerts' : 'No active alerts — system is healthy'}</div>
      </div>`;
    return;
  }

  container.innerHTML = filtered.map(a => alertCard(a)).join('');
}

const SEVERITY_ICONS = {
  critical: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  warning:  `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  resolved: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
  tanker:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17h4V5H2v12h3"/><path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5"/><path d="M14 17h1"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>`,
};

const METRIC_ICONS = {
  drop:   `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`,
  ruler:  `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 8.7l-9-9a1 1 0 0 0-1.4 0l-8.9 8.9a1 1 0 0 0 0 1.4l9 9a1 1 0 0 0 1.4 0l8.9-8.9a1 1 0 0 0 0-1.4z"/><line x1="7.5" y1="10.5" x2="9.5" y2="8.5"/><line x1="10.5" y1="13.5" x2="12.5" y2="11.5"/><line x1="13.5" y1="16.5" x2="15.5" y2="14.5"/></svg>`,
  volume: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20h20M5 20V10l7-7 7 7v10"/><line x1="9" y1="20" x2="9" y2="14"/><line x1="15" y1="20" x2="15" y2="14"/></svg>`,
};

function alertCard(a) {
  const isTanker  = a.kind === 'tanker_request';
  const severity  = a.resolved ? 'resolved' : a.severity;
  const iconKey   = isTanker && !a.resolved ? 'tanker' : severity;
  const icon      = SEVERITY_ICONS[iconKey] ?? SEVERITY_ICONS.warning;
  const timeStr   = timeAgo(a.timestamp);
  const resolvedStr = a.resolved && a.resolvedAt
    ? ` · Resolved ${timeAgo(a.resolvedAt)}`
    : '';
  const tankerTag = isTanker && !a.resolved
    ? '<span class="alert-tag tanker">TANKER DISPATCH</span>'
    : '';

  return `
    <div class="alert-card ${severity}${isTanker ? ' tanker' : ''} animate-fade">
      <div class="alert-severity ${severity}">${icon}</div>
      <div class="alert-body">
        <div class="alert-message">${tankerTag}${escHtml(a.message)}</div>
        <div class="alert-meta">
          <span>${escHtml(a.nodeName)}</span>
          <span>${timeStr}${resolvedStr}</span>
        </div>
      </div>
      <div class="alert-metrics">
        <span class="metric-pill">${METRIC_ICONS.drop} ${fmt(a.level, 1)}%</span>
        <span class="metric-pill">${METRIC_ICONS.ruler} ${fmt(a.depth, 2)} m</span>
        <span class="metric-pill">${METRIC_ICONS.volume} ${Math.round(a.volume)} m³</span>
      </div>
      <div class="alert-time">#${a.id}</div>
    </div>`;
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
