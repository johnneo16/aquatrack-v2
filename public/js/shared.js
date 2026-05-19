// Shared utilities and WebSocket client

export class AquaSocket {
  constructor(onMessage) {
    this._onMessage = onMessage;
    this._ws = null;
    this._reconnectDelay = 2000;
    this._connect();
  }

  _connect() {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
    this._ws = new WebSocket(`${protocol}://${location.host}`);

    this._ws.addEventListener('open', () => {
      console.log('[AquaTrack] WebSocket connected');
      setSystemStatus('online');
    });

    this._ws.addEventListener('message', e => {
      try {
        this._onMessage(JSON.parse(e.data));
      } catch (err) {
        console.error('[AquaTrack] Parse error', err);
      }
    });

    this._ws.addEventListener('close', () => {
      setSystemStatus('offline');
      setTimeout(() => this._connect(), this._reconnectDelay);
    });

    this._ws.addEventListener('error', () => {
      setSystemStatus('offline');
    });
  }
}

export function setSystemStatus(status) {
  const dot = document.querySelector('.status-dot');
  const text = document.getElementById('system-status-text');
  if (!dot) return;
  dot.className = 'status-dot';
  if (status === 'offline') {
    dot.classList.add('critical');
    if (text) text.textContent = 'Disconnected';
  } else {
    if (text) text.textContent = 'All Systems Operational';
  }
}

export function startClock() {
  const el = document.getElementById('live-clock');
  if (!el) return;
  const update = () => {
    el.textContent = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  };
  update();
  setInterval(update, 1000);
}

export function timeAgo(ts) {
  const diff = Date.now() - ts;
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function fmt(val, decimals = 1) {
  if (val == null) return '—';
  return Number(val).toFixed(decimals);
}

export function statusColor(status) {
  return { normal: '#10b981', warning: '#f59e0b', critical: '#ef4444', offline: '#4b5563' }[status] ?? '#4b5563';
}

export function statusIcon(status) {
  return { normal: '✓', warning: '⚠', critical: '✕', offline: '○' }[status] ?? '?';
}

export function updateAlertBadge(alerts) {
  const badge = document.getElementById('alert-badge');
  if (!badge) return;
  const active = alerts.filter(a => !a.resolved);
  if (active.length > 0) {
    badge.textContent = active.length;
    badge.classList.remove('hidden');
    badge.className = 'nav-badge ' + (active.some(a => a.severity === 'critical') ? '' : 'warning');
  } else {
    badge.classList.add('hidden');
  }
}

export function initNavActiveState() {
  const page = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-item[data-page]').forEach(el => {
    if (el.dataset.page === page) el.classList.add('active');
  });
}

// Build the sidebar node list dynamically so adding nodes server-side
// automatically appears in every page's sidebar.
export function buildSidebarNodes(nodes) {
  const container = document.getElementById('sidebar-nodes');
  if (!container || container.dataset.built) return;
  container.dataset.built = '1';

  for (const [id, node] of Object.entries(nodes)) {
    const row = document.createElement('a');
    row.className  = 'nav-item';
    row.id         = `sidebar-${id}`;
    row.href       = `monitor.html?node=${id}`;
    row.setAttribute('aria-label', `${node.name || id} status`);
    row.innerHTML  = `
      <span class="status-pip ${node.status || 'normal'}" id="pip-${id}" aria-hidden="true"></span>
      <span>${node.name || id}</span>
    `;
    container.appendChild(row);
  }
}
