import { AquaSocket, startClock, updateAlertBadge, initNavActiveState, buildSidebarNodes, statusColor, fmt, timeAgo } from './shared.js';

// ── State ──────────────────────────────────────────────
let activeNode = new URLSearchParams(location.search).get('node') || 'supplier';
let historyData = {};
let nodesData   = {};
let configData  = {};
let chart       = null;

const NODE_ORDER = ['supplier', 'zone_a', 'zone_b', 'zone_c', 'zone_d', 'zone_e', 'zone_f', 'zone_g'];

// ── Init ───────────────────────────────────────────────
startClock();
initNavActiveState();

const socket = new AquaSocket(onMessage);

function onMessage(msg) {
  if (msg.type === 'init') {
    nodesData   = msg.nodes   || {};
    historyData = msg.history || {};
    configData  = msg.config  || {};
    buildSidebarNodes(nodesData);
    buildTabs(nodesData);
    initChart();
    refreshAll();
    // Bug fix: alerts arrive in init too — without this, the badge stays at
    // 0 until the next tick (up to 5s of misleading state).
    updateAlertBadge(msg.alerts || []);
  } else if (msg.type === 'update') {
    nodesData = msg.nodes || {};
    for (const [id, node] of Object.entries(nodesData)) {
      if (!historyData[id]) historyData[id] = [];
      historyData[id].push({ ...node });
      if (historyData[id].length > 120) historyData[id].shift();
    }
    refreshAll();
    updateAlertBadge(msg.alerts || []);
  }
}

function refreshAll() {
  updateSidebarPips(nodesData);
  updateTabs(nodesData);
  const node = nodesData[activeNode];
  if (node) {
    updateGauge(node);
    updateMetrics(node);
    updateTable(historyData[activeNode] || []);
    pushToChart(historyData[activeNode] || []);
  }
}

// ── Node Tabs ──────────────────────────────────────────
function buildTabs(nodes) {
  const container = document.getElementById('node-tabs');
  if (!container || container.children.length > 0) return;

  for (const id of NODE_ORDER) {
    if (!nodes[id]) continue;
    const node = nodes[id];
    const btn  = document.createElement('button');
    btn.className  = `node-tab${id === activeNode ? ' active' : ''}`;
    btn.dataset.id = id;
    btn.innerHTML  = `
      <span class="status-pip ${node.status}" id="tab-pip-${id}"></span>
      ${node.name || id}
    `;
    btn.addEventListener('click', () => selectNode(id));
    container.appendChild(btn);
  }
}

function updateTabs(nodes) {
  for (const id of NODE_ORDER) {
    const pip = document.getElementById(`tab-pip-${id}`);
    if (pip && nodes[id]) pip.className = `status-pip ${nodes[id].status}`;
  }
}

function selectNode(id) {
  activeNode = id;
  document.querySelectorAll('.node-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.id === id);
  });
  if (chart) {
    pushToChart(historyData[id] || [], true);
  }
  const node = nodesData[id];
  if (node) {
    updateGauge(node);
    updateMetrics(node);
    updateTable(historyData[id] || []);
  }
  history.replaceState(null, '', `?node=${id}`);
}

// ── Sidebar pips ───────────────────────────────────────
function updateSidebarPips(nodes) {
  for (const [id, node] of Object.entries(nodes)) {
    const pip = document.getElementById(`pip-${id}`);
    if (pip) pip.className = `status-pip ${node.status}`;
  }
}

// ── SVG Gauge ──────────────────────────────────────────
// Clean 180° semicircle (gauge opens downward, arc across top)
const GAUGE_R  = 80;
const GAUGE_SW = 14;
const CX = 110, CY = 105;
const START_DEG = 180, SWEEP = 180; // arc sweeps from 180° → 360° (top half)

function degToRad(d) { return (d * Math.PI) / 180; }

function arcPath(cx, cy, r, startDeg, endDeg) {
  const s = degToRad(startDeg);
  const e = degToRad(endDeg);
  const x1 = cx + r * Math.cos(s), y1 = cy + r * Math.sin(s);
  const x2 = cx + r * Math.cos(e), y2 = cy + r * Math.sin(e);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

function initGaugeSVG() {
  const svg = document.getElementById('gauge-svg');
  if (!svg || svg.dataset.init) return;
  svg.dataset.init = '1';
  svg.setAttribute('viewBox', '20 15 180 100');

  const track = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  track.setAttribute('d', arcPath(CX, CY, GAUGE_R, START_DEG, START_DEG + SWEEP));
  track.setAttribute('fill', 'none');
  track.setAttribute('stroke', '#202020');
  track.setAttribute('stroke-width', GAUGE_SW);
  track.setAttribute('stroke-linecap', 'round');
  svg.appendChild(track);

  const zones = [
    { start: 0,   end: 20,  color: '#ff2d55' },
    { start: 20,  end: 35,  color: '#ffc300' },
    { start: 35,  end: 65,  color: '#00c36b' },
    { start: 65,  end: 100, color: '#00c36b' },
  ];
  for (const z of zones) {
    const sd = START_DEG + (z.start / 100) * SWEEP;
    const ed = START_DEG + (z.end   / 100) * SWEEP;
    const p  = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', arcPath(CX, CY, GAUGE_R, sd, ed));
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', z.color);
    p.setAttribute('stroke-width', GAUGE_SW);
    p.setAttribute('stroke-opacity', '0.18');
    p.setAttribute('stroke-linecap', 'round');
    svg.appendChild(p);
  }

  const fill = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  fill.setAttribute('id', 'gauge-fill');
  fill.setAttribute('fill', 'none');
  fill.setAttribute('stroke', '#00c36b');
  fill.setAttribute('stroke-width', GAUGE_SW);
  fill.setAttribute('stroke-linecap', 'round');
  svg.appendChild(fill);

  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('id', 'gauge-dot');
  dot.setAttribute('r', 5);
  dot.setAttribute('fill', '#fff');
  svg.appendChild(dot);
}

function updateGauge(node) {
  initGaugeSVG();
  const pct   = Math.max(0, Math.min(100, node.level || 0));
  const color = statusColor(node.status);

  const endDeg = START_DEG + (pct / 100) * SWEEP;
  const fillEl = document.getElementById('gauge-fill');
  if (fillEl) {
    fillEl.setAttribute('d', arcPath(CX, CY, GAUGE_R, START_DEG, endDeg));
    fillEl.setAttribute('stroke', color);
  }

  const dotEl = document.getElementById('gauge-dot');
  if (dotEl) {
    const rad = degToRad(endDeg);
    dotEl.setAttribute('cx', CX + GAUGE_R * Math.cos(rad));
    dotEl.setAttribute('cy', CY + GAUGE_R * Math.sin(rad));
    dotEl.setAttribute('fill', color);
  }

  const pctEl = document.getElementById('gauge-percent');
  if (pctEl) {
    // Match the precision used in the readings table so the live gauge and
    // the top table row always show the same number.
    pctEl.textContent = `${fmt(pct, 1)}%`;
    pctEl.style.color = color;
  }

  const nameEl = document.getElementById('gauge-node-name');
  if (nameEl) nameEl.textContent = node.name || configData[activeNode]?.name || activeNode;

  const badge = document.getElementById('gauge-status-badge');
  if (badge) {
    badge.textContent = node.status.charAt(0).toUpperCase() + node.status.slice(1);
    badge.className = `td-badge ${node.status}`;
  }

  const statusLabel = document.getElementById('gauge-status-label');
  if (statusLabel) statusLabel.textContent = 'Tank Level';
}

// ── Metric Chips ───────────────────────────────────────
function updateMetrics(node) {
  setText('m-depth',    `${fmt(node.depth, 2)} m`);
  setText('m-volume',   `${Math.round(node.volume)} m³`);
  setText('m-flow-in',  `${fmt(node.flow_in, 1)} L/s`);
  setText('m-flow-out', `${fmt(node.flow_out, 1)} L/s`);
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── ECharts Line Chart ─────────────────────────────────
const OR  = '#ff6600';
const GRN = '#00c36b';
const GRID_LINE = 'rgba(255,255,255,0.05)';
const TICK_COLOR = '#383838';

function buildChartOption(slice) {
  const timestamps = slice.map(r => {
    const d = new Date(r.timestamp);
    return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
  });
  const levels = slice.map(r => r.level);
  const depths = slice.map(r => r.depth);

  return {
    backgroundColor: 'transparent',
    // Top-level palette — ECharts uses this for ALL series-coloured elements
    // (legend chips, dataZoom mini-preview, tooltip markers, default symbols).
    // Without it, ECharts falls back to its built-in blue/green palette which
    // doesn't match our chart-card legend.
    color: [OR, GRN],
    animation: true,
    animationDuration: 400,
    animationEasing: 'cubicOut',
    grid: { top: 16, right: 60, bottom: 60, left: 50, containLabel: false },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#181818',
      borderColor: 'rgba(255,255,255,0.08)',
      borderWidth: 1,
      textStyle: { color: '#ebebeb', fontFamily: "'Source Code Pro', monospace", fontSize: 12 },
      axisPointer: {
        type: 'line',
        lineStyle: { color: 'rgba(255,102,0,0.3)', width: 1, type: 'dashed' },
      },
      formatter: params => {
        const ts = params[0]?.axisValue || '';
        let html = `<div style="font-family:'Rajdhani',sans-serif;font-weight:700;font-size:13px;margin-bottom:6px;color:#707070">${ts}</div>`;
        for (const p of params) {
          const unit = p.seriesIndex === 0 ? '%' : ' m';
          html += `<div style="display:flex;gap:12px;align-items:center;margin-bottom:2px">
            <span style="width:10px;height:2px;background:${p.color};display:inline-block;border-radius:2px"></span>
            <span style="color:#707070">${p.seriesName}</span>
            <span style="color:#ebebeb;font-family:'Source Code Pro',monospace;margin-left:auto">${Number(p.value).toFixed(2)}${unit}</span>
          </div>`;
        }
        return html;
      },
    },
    legend: { show: false },
    xAxis: {
      type: 'category',
      data: timestamps,
      axisLine: { lineStyle: { color: TICK_COLOR } },
      axisTick: { show: false },
      axisLabel: {
        color: TICK_COLOR,
        fontFamily: "'Source Code Pro', monospace",
        fontSize: 10,
        interval: Math.floor(slice.length / 5) || 1,
        rotate: 0,
      },
      splitLine: { show: false },
    },
    yAxis: [
      {
        type: 'value',
        name: 'Level %',
        nameTextStyle: { color: TICK_COLOR, fontSize: 10, fontFamily: "'Rajdhani', sans-serif" },
        min: 0,
        max: 100,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: TICK_COLOR,
          fontSize: 10,
          fontFamily: "'Source Code Pro', monospace",
          formatter: v => `${v}%`,
        },
        splitLine: { lineStyle: { color: GRID_LINE, type: 'dashed' } },
      },
      {
        type: 'value',
        name: 'Depth m',
        nameTextStyle: { color: TICK_COLOR, fontSize: 10, fontFamily: "'Rajdhani', sans-serif" },
        min: 0,
        position: 'right',
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: TICK_COLOR,
          fontSize: 10,
          fontFamily: "'Source Code Pro', monospace",
          formatter: v => `${v}m`,
        },
        splitLine: { show: false },
      },
    ],
    dataZoom: [
      {
        type: 'slider',
        bottom: 4,
        height: 18,
        borderColor: 'rgba(255,255,255,0.06)',
        backgroundColor: '#111111',
        fillerColor: 'rgba(255,102,0,0.12)',
        handleStyle: { color: OR, borderColor: OR },
        textStyle: { color: TICK_COLOR, fontFamily: "'Source Code Pro', monospace", fontSize: 10 },
        dataBackground: {
          lineStyle: { color: 'rgba(255,102,0,0.3)' },
          areaStyle: { color: 'rgba(255,102,0,0.05)' },
        },
        selectedDataBackground: {
          lineStyle: { color: OR },
          areaStyle: { color: 'rgba(255,102,0,0.1)' },
        },
        moveHandleStyle: { color: 'rgba(255,102,0,0.4)' },
      },
      { type: 'inside', zoomOnMouseWheel: true, moveOnMouseMove: true },
    ],
    series: [
      {
        name: 'Level (%)',
        type: 'line',
        yAxisIndex: 0,
        data: levels,
        smooth: 0.4,
        symbol: 'none',
        lineStyle: { color: OR, width: 2, shadowColor: 'rgba(255,102,0,0.4)', shadowBlur: 6 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(255,102,0,0.25)' },
              { offset: 1, color: 'rgba(255,102,0,0.01)' },
            ],
          },
        },
      },
      {
        name: 'Depth (m)',
        type: 'line',
        yAxisIndex: 1,
        data: depths,
        smooth: 0.4,
        symbol: 'none',
        lineStyle: { color: GRN, width: 1.5, shadowColor: 'rgba(0,195,107,0.3)', shadowBlur: 4 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(0,195,107,0.12)' },
              { offset: 1, color: 'rgba(0,195,107,0.01)' },
            ],
          },
        },
      },
    ],
  };
}

function initChart() {
  const container = document.getElementById('history-chart');
  if (!container || chart) return;

  chart = echarts.init(container, null, { renderer: 'canvas' });
  chart.setOption(buildChartOption([]));

  window.addEventListener('resize', () => chart?.resize());
}

function pushToChart(history, fullReset = false) {
  if (!chart) return;
  const slice = history.slice(-60);
  const opt = buildChartOption(slice);
  chart.setOption(opt, fullReset);
}

// ── Data Table ─────────────────────────────────────────
const STATUS_LABELS = { normal: '✓ Normal', warning: '⚠ Warning', critical: '✕ Critical' };

function updateTable(history) {
  const tbody = document.getElementById('readings-tbody');
  if (!tbody) return;

  const slice = [...history].reverse().slice(0, 15);
  tbody.innerHTML = slice.map(r => {
    const dt = new Date(r.timestamp);
    const ts = `${dt.toLocaleDateString('en-GB')} ${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}:${String(dt.getSeconds()).padStart(2,'0')}`;
    return `
      <tr>
        <td>${ts}</td>
        <td>${fmt(r.level, 1)}</td>
        <td>${fmt(r.depth, 2)}</td>
        <td>${Math.round(r.volume)}</td>
        <td>${fmt(r.flow_in, 1)}</td>
        <td>${fmt(r.flow_out, 1)}</td>
        <td><span class="td-badge ${r.status}">
          ${STATUS_LABELS[r.status] ?? r.status}
        </span></td>
      </tr>`;
  }).join('');

  const timeEl = document.getElementById('table-update-time');
  if (timeEl && history.length) timeEl.textContent = `Updated ${timeAgo(history.at(-1).timestamp)}`;
}
