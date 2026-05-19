import { AquaSocket, startClock, updateAlertBadge, initNavActiveState, buildSidebarNodes, statusColor, fmt } from './shared.js';

// ── State ──────────────────────────────────────────────
let nodesData = {};
let pipesData = [];
let configData = {};

// ── Init ───────────────────────────────────────────────
startClock();
initNavActiveState();

const socket = new AquaSocket(onMessage);

function onMessage(msg) {
  if (msg.type === 'init') {
    configData = msg.config || {};
    pipesData  = msg.pipes  || [];
    nodesData  = msg.nodes  || {};
    buildSidebarNodes(nodesData);
    requestAnimationFrame(() => initGraph());
    updateAll(msg.nodes, msg.alerts || []);
  } else if (msg.type === 'update') {
    nodesData = msg.nodes || {};
    pipesData = msg.pipes || [];
    updateAll(msg.nodes, msg.alerts || []);
  }
}

function updateAll(nodes, alerts) {
  updateKPIs(nodes, alerts);
  updateSidebarPips(nodes);
  updateNodeCards(nodes);
  updateAlertBadge(alerts);
  if (simulation) refreshGraphColors(nodes);
}

// ── KPI Cards ──────────────────────────────────────────
function updateKPIs(nodes, alerts) {
  const list = Object.values(nodes);

  const totalVol = list.reduce((s, n) => s + (n.volume || 0), 0);
  const avgLevel = list.reduce((s, n) => s + (n.level || 0), 0) / list.length;
  const totalFlow = list.reduce((s, n) => s + (n.flow_out || 0), 0);
  const activeAlerts = alerts.filter(a => !a.resolved);
  const criticalCount = activeAlerts.filter(a => a.severity === 'critical').length;

  set('stat-volume', Math.round(totalVol).toLocaleString());
  set('stat-level',  fmt(avgLevel, 1));
  set('stat-alerts', activeAlerts.length);
  set('stat-flow',   fmt(totalFlow, 0));

  const lvlEl = document.getElementById('stat-level-trend');
  if (lvlEl) {
    lvlEl.textContent = avgLevel >= 50 ? '▲ Healthy' : avgLevel >= 30 ? '● Moderate' : '▼ Low';
    lvlEl.className = `trend ${avgLevel >= 50 ? 'up' : avgLevel >= 30 ? 'flat' : 'down'}`;
  }

  const alertDetail = document.getElementById('stat-alerts-detail');
  if (alertDetail) {
    alertDetail.textContent = criticalCount > 0
      ? `${criticalCount} critical`
      : activeAlerts.length > 0 ? 'warnings only' : 'All clear';
    alertDetail.className = `trend ${criticalCount > 0 ? 'down' : activeAlerts.length > 0 ? 'flat' : 'up'}`;
  }

  const volTrend = document.getElementById('stat-volume-trend');
  if (volTrend) {
    volTrend.textContent = `${list.length} nodes active`;
    volTrend.className = 'trend flat';
  }

  const flowTrend = document.getElementById('stat-flow-trend');
  if (flowTrend) {
    flowTrend.textContent = '▲ Active distribution';
    flowTrend.className = 'trend up';
  }
}

function set(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── Sidebar pips ───────────────────────────────────────
function updateSidebarPips(nodes) {
  for (const [id, node] of Object.entries(nodes)) {
    const pip = document.getElementById(`pip-${id}`);
    if (pip) pip.className = `status-pip ${node.status}`;
  }
}

// ── Node Status Cards (right column) ───────────────────
function updateNodeCards(nodes) {
  const container = document.getElementById('node-status-cards');
  if (!container) return;

  for (const [id, node] of Object.entries(nodes)) {
    let card = document.getElementById(`ncard-${id}`);
    if (!card) {
      card = document.createElement('div');
      card.id = `ncard-${id}`;
      card.className = 'card';
      card.style.cssText = 'padding:14px 16px;cursor:pointer;transition:border-color 200ms';
      card.onclick = () => location.href = `monitor.html?node=${id}`;
      container.appendChild(card);
    }

    const color = statusColor(node.status);
    const levelBar = Math.round(node.level || 0);

    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
        <div>
          <div style="font-weight:700;font-size:0.9rem;color:var(--t1)">${node.name || id}</div>
          <div style="font-size:0.72rem;color:var(--t2);margin-top:1px">${(node.type || id) === 'supplier' ? 'Source Node' : 'Consumer Node'}</div>
        </div>
        <span style="background:${color}22;color:${color};border:1px solid ${color}44;
          border-radius:2px;padding:3px 10px;font-size:0.7rem;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;font-family:var(--f-mono)">
          ${node.status}
        </span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--t2);margin-bottom:6px">
        <span>Tank Level</span><span style="color:var(--t1);font-family:var(--f-mono)">${fmt(node.level, 1)}%</span>
      </div>
      <div style="height:4px;background:var(--s3);border-radius:2px;overflow:hidden;margin-bottom:10px">
        <div style="height:100%;width:${levelBar}%;background:${color};border-radius:2px;transition:width 1s ease"></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:0.75rem">
        <div style="color:var(--t2)">Depth: <span style="color:var(--t1);font-family:var(--f-mono)">${fmt(node.depth, 2)} m</span></div>
        <div style="color:var(--t2)">Volume: <span style="color:var(--t1);font-family:var(--f-mono)">${Math.round(node.volume)} m³</span></div>
      </div>
    `;
    card.style.borderColor = node.status !== 'normal' ? color + '55' : 'var(--b1)';
  }
}

// ── D3 Force Network Graph ──────────────────────────────
let simulation = null;
let svgSelection = null;
let nodeGroupSel = null;
let linkSel = null;
let linkLabelSel = null;

// Node label letters
const NODE_LABELS = {
  supplier: 'MAIN',
  zone_a:   'A',
  zone_b:   'B',
  zone_c:   'C',
  zone_d:   'D',
  zone_e:   'E',
  zone_f:   'F',
  zone_g:   'CLUB',
};

// Per-node visual symbol kind. Each kind has:
//   ringR     — outer status pulse ring radius
//   bodyR     — collide / center radius (used by force sim)
//   labelDy   — vertical offset of the name label below the symbol
//   shape     — function(g, color, level) draws the body & inner icon
//
// Each icon is a real architectural silhouette — a classic municipal water
// tower for the reservoir, an apartment block with a rooftop tank for towers,
// and a low pavilion with a portico for the clubhouse. The water-level fill
// rises inside each container so tank state is legible at a glance.
const NODE_KINDS = {
  // ── Main reservoir — classic municipal water tower on a tripod ──
  reservoir: {
    ringR: 52, bodyR: 42, labelDy: 70,
    shape(g, color, level) {
      // Three tripod legs (drawn first so they sit under the tank)
      const legs = g.append('g').attr('class', 'node-legs');
      legs.append('line').attr('x1', -16).attr('y1', 6).attr('x2', -24).attr('y2', 36)
        .attr('stroke', color).attr('stroke-width', 1.6).attr('stroke-opacity', 0.7);
      legs.append('line').attr('x1', 16).attr('y1', 6).attr('x2', 24).attr('y2', 36)
        .attr('stroke', color).attr('stroke-width', 1.6).attr('stroke-opacity', 0.7);
      legs.append('line').attr('x1', 0).attr('y1', 8).attr('x2', 0).attr('y2', 38)
        .attr('stroke', color).attr('stroke-width', 1.6).attr('stroke-opacity', 0.7);
      // Cross-brace between legs
      legs.append('line').attr('x1', -20).attr('y1', 22).attr('x2', 20).attr('y2', 22)
        .attr('stroke', color).attr('stroke-width', 1).attr('stroke-opacity', 0.45);

      // Tank body — domed top + cylindrical middle + tapered base
      // Path: starts upper-left, arcs over the top, down right side, tapers in
      const tankPath =
        'M -22,-18 ' +
        'C -22,-32 22,-32 22,-18 ' +   // dome top
        'L 22,4 ' +                     // right wall
        'L 16,10 ' +                    // base taper
        'L -16,10 ' +
        'L -22,4 Z';                    // base taper to start
      g.append('path')
        .attr('d', tankPath)
        .attr('fill', 'url(#node-grad)')
        .attr('stroke', color)
        .attr('stroke-width', 2)
        .attr('stroke-linejoin', 'round')
        .attr('filter', 'url(#glow)')
        .attr('class', 'node-body');

      // Water level fill — clipped to a rectangle inside the tank
      // (We approximate the tank interior as a rectangle for simplicity.)
      const tankTop = -18, tankBot = 8;
      const tankH = tankBot - tankTop;
      const fillH = Math.max(2, (level / 100) * tankH);
      g.append('rect')
        .attr('x', -18).attr('y', tankBot - fillH)
        .attr('width', 36).attr('height', fillH)
        .attr('fill', color)
        .attr('fill-opacity', 0.32)
        .attr('class', 'node-fill');

      // Strapping bands (gives it the industrial look)
      g.append('line').attr('x1', -22).attr('y1', -10).attr('x2', 22).attr('y2', -10)
        .attr('stroke', color).attr('stroke-width', 0.8).attr('stroke-opacity', 0.6);
      g.append('line').attr('x1', -22).attr('y1', -2).attr('x2', 22).attr('y2', -2)
        .attr('stroke', color).attr('stroke-width', 0.8).attr('stroke-opacity', 0.6);

      // Vent/pipe on top
      g.append('rect').attr('x', -2).attr('y', -34).attr('width', 4).attr('height', 6)
        .attr('fill', color).attr('fill-opacity', 0.8);
      g.append('circle').attr('cx', 0).attr('cy', -36).attr('r', 2)
        .attr('fill', color).attr('fill-opacity', 0.9);

      // "MAIN" label inside the band area
      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', -4)
        .attr('font-family', 'var(--f-mono)')
        .attr('font-size', '7px')
        .attr('letter-spacing', '0.15em')
        .attr('fill', 'var(--t1)')
        .attr('fill-opacity', 0.7)
        .text('MAIN');
    },
  },

  // ── Apartment tower — building with a rooftop water tank ──
  tower: {
    ringR: 42, bodyR: 30, labelDy: 56,
    shape(g, color, level) {
      const w = 38, h = 48;
      const bodyTop = -h / 2 + 4;
      const bodyBot = h / 2;

      // Rooftop water tank (small cylinder on top — signature detail)
      // Tank legs
      g.append('line').attr('x1', -7).attr('y1', bodyTop - 2).attr('x2', -7).attr('y2', bodyTop - 8)
        .attr('stroke', color).attr('stroke-width', 1).attr('stroke-opacity', 0.7);
      g.append('line').attr('x1', 7).attr('y1', bodyTop - 2).attr('x2', 7).attr('y2', bodyTop - 8)
        .attr('stroke', color).attr('stroke-width', 1).attr('stroke-opacity', 0.7);
      // Tank body (rounded rectangle)
      g.append('rect')
        .attr('x', -10).attr('y', bodyTop - 14)
        .attr('width', 20).attr('height', 6)
        .attr('rx', 2)
        .attr('fill', color)
        .attr('fill-opacity', 0.85)
        .attr('stroke', color)
        .attr('stroke-width', 0.5);

      // Roof slab (slight overhang)
      g.append('rect')
        .attr('x', -w/2 - 1).attr('y', bodyTop - 2)
        .attr('width', w + 2).attr('height', 2)
        .attr('fill', color)
        .attr('fill-opacity', 0.7);

      // Main building body
      g.append('rect')
        .attr('x', -w/2).attr('y', bodyTop)
        .attr('width', w).attr('height', bodyBot - bodyTop)
        .attr('rx', 1.5)
        .attr('fill', 'url(#node-grad)')
        .attr('stroke', color)
        .attr('stroke-width', 1.8)
        .attr('filter', 'url(#glow)')
        .attr('class', 'node-body');

      // Water-level fill rising from the bottom (visible behind windows)
      const fillH = Math.max(2, (level / 100) * (bodyBot - bodyTop - 4));
      g.append('rect')
        .attr('x', -w/2 + 2).attr('y', bodyBot - 2 - fillH)
        .attr('width', w - 4).attr('height', fillH)
        .attr('fill', color)
        .attr('fill-opacity', 0.22)
        .attr('class', 'node-fill');

      // Floor separator lines (3 horizontal rules giving 4 floors)
      const wins = g.append('g').attr('class', 'node-windows');
      for (let f = 1; f <= 3; f++) {
        wins.append('line')
          .attr('x1', -w/2 + 2)
          .attr('y1', bodyTop + (f * (bodyBot - bodyTop)) / 4)
          .attr('x2', w/2 - 2)
          .attr('y2', bodyTop + (f * (bodyBot - bodyTop)) / 4)
          .attr('stroke', color)
          .attr('stroke-width', 0.5)
          .attr('stroke-opacity', 0.35);
      }

      // Windows — 2 cols × 4 rows of taller rectangular windows (warm glow)
      const floorH = (bodyBot - bodyTop) / 4;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 2; col++) {
          wins.append('rect')
            .attr('x', -8 + col * 8)
            .attr('y', bodyTop + row * floorH + floorH / 2 - 3)
            .attr('width', 4).attr('height', 5)
            .attr('rx', 0.5)
            .attr('fill', '#ffd28a')
            .attr('fill-opacity', 0.45);
        }
      }

      // Entrance door (centred at base)
      g.append('rect')
        .attr('x', -3).attr('y', bodyBot - 7)
        .attr('width', 6).attr('height', 7)
        .attr('fill', color)
        .attr('fill-opacity', 0.55);
    },
  },

  // ── Clubhouse — low community pavilion with a portico ──
  clubhouse: {
    ringR: 36, bodyR: 28, labelDy: 48,
    shape(g, color, level) {
      const w = 44, h = 30;
      const bodyTop = -h / 2 + 3;
      const bodyBot = h / 2;

      // Pitched roof — gentle slope, wider than body for an overhang
      const roofPath =
        `M ${-w/2 - 4},${bodyTop} ` +
        `L 0,${bodyTop - 12} ` +
        `L ${w/2 + 4},${bodyTop} Z`;
      g.append('path')
        .attr('d', roofPath)
        .attr('fill', color)
        .attr('fill-opacity', 0.75)
        .attr('stroke', color)
        .attr('stroke-width', 0.8)
        .attr('stroke-linejoin', 'round')
        .attr('class', 'node-roof');

      // Roof ridge cap (tiny line along the top)
      g.append('line')
        .attr('x1', -1).attr('y1', bodyTop - 12)
        .attr('x2', 1).attr('y2', bodyTop - 13)
        .attr('stroke', color)
        .attr('stroke-width', 1.2);

      // Main body
      g.append('rect')
        .attr('x', -w/2).attr('y', bodyTop)
        .attr('width', w).attr('height', bodyBot - bodyTop)
        .attr('fill', 'url(#node-grad)')
        .attr('stroke', color)
        .attr('stroke-width', 1.8)
        .attr('filter', 'url(#glow)')
        .attr('class', 'node-body');

      // Water level fill
      const fillH = Math.max(2, (level / 100) * (bodyBot - bodyTop - 4));
      g.append('rect')
        .attr('x', -w/2 + 2).attr('y', bodyBot - 2 - fillH)
        .attr('width', w - 4).attr('height', fillH)
        .attr('fill', color)
        .attr('fill-opacity', 0.22)
        .attr('class', 'node-fill');

      // Portico — two columns flanking the entrance
      g.append('rect').attr('x', -10).attr('y', bodyTop + 3)
        .attr('width', 1.5).attr('height', bodyBot - bodyTop - 3)
        .attr('fill', color).attr('fill-opacity', 0.7);
      g.append('rect').attr('x', 8.5).attr('y', bodyTop + 3)
        .attr('width', 1.5).attr('height', bodyBot - bodyTop - 3)
        .attr('fill', color).attr('fill-opacity', 0.7);

      // Glass entrance — wide rectangle between columns
      g.append('rect')
        .attr('x', -7).attr('y', bodyTop + 4)
        .attr('width', 14).attr('height', bodyBot - bodyTop - 4)
        .attr('fill', '#ffd28a')
        .attr('fill-opacity', 0.18)
        .attr('stroke', color)
        .attr('stroke-width', 0.4)
        .attr('stroke-opacity', 0.6);
      // Door frame split (vertical line in entrance)
      g.append('line')
        .attr('x1', 0).attr('y1', bodyTop + 4)
        .attr('x2', 0).attr('y2', bodyBot)
        .attr('stroke', color).attr('stroke-width', 0.5).attr('stroke-opacity', 0.5);

      // Side windows
      g.append('rect').attr('x', -19).attr('y', bodyTop + 6)
        .attr('width', 6).attr('height', 6)
        .attr('fill', '#ffd28a').attr('fill-opacity', 0.4);
      g.append('rect').attr('x', 13).attr('y', bodyTop + 6)
        .attr('width', 6).attr('height', 6)
        .attr('fill', '#ffd28a').attr('fill-opacity', 0.4);
    },
  },
};

function nodeKind(id) {
  if (id === 'supplier') return 'reservoir';
  if (id === 'zone_g')   return 'clubhouse';
  return 'tower';
}

// Initial hint positions (fractions). Force simulation refines and the user
// can drag to rearrange. Roughly: supplier at top centre, two manifold
// branches spread left/right, sub-tanks fan out below.
const NODE_POS = {
  supplier: [0.50, 0.15],
  zone_a:   [0.15, 0.40],
  zone_b:   [0.50, 0.45],
  zone_d:   [0.85, 0.40],
  zone_c:   [0.30, 0.75],
  zone_f:   [0.55, 0.78],
  zone_e:   [0.85, 0.72],
  zone_g:   [0.70, 0.92],
};

function initGraph() {
  const container = document.getElementById('network-graph');
  if (!container || simulation) return;

  const rect = container.getBoundingClientRect();
  const W = rect.width  || container.offsetWidth  || 680;
  const H = rect.height || container.offsetHeight || 420;

  const svg = d3.select('#network-graph')
    .append('svg')
    .attr('width', '100%')
    .attr('height', '100%')
    .attr('viewBox', `0 0 ${W} ${H}`)
    .attr('preserveAspectRatio', 'xMidYMid meet');

  svgSelection = svg;

  // ── Defs ──
  const defs = svg.append('defs');

  // Arrow marker — orange. refX kept small; line endpoints are clamped to
  // each target node's body radius below so arrowheads land just outside.
  defs.append('marker')
    .attr('id', 'arrow')
    .attr('viewBox', '0 -5 10 10')
    .attr('refX', 8)
    .attr('refY', 0)
    .attr('markerWidth', 5)
    .attr('markerHeight', 5)
    .attr('orient', 'auto')
    .append('path')
    .attr('d', 'M0,-5L10,0L0,5')
    .attr('fill', 'rgba(255,102,0,0.75)');

  // Glow filter
  const filter = defs.append('filter').attr('id', 'glow');
  filter.append('feGaussianBlur').attr('stdDeviation', '3').attr('result', 'blur');
  const merge = filter.append('feMerge');
  merge.append('feMergeNode').attr('in', 'blur');
  merge.append('feMergeNode').attr('in', 'SourceGraphic');

  // Node gradient fill
  const grad = defs.append('radialGradient')
    .attr('id', 'node-grad')
    .attr('cx', '50%').attr('cy', '35%').attr('r', '65%');
  grad.append('stop').attr('offset', '0%').attr('stop-color', '#2a2a2a');
  grad.append('stop').attr('offset', '100%').attr('stop-color', '#111111');

  // ── Graph data ──
  // Use live node list (so adding nodes server-side Just Works), fall back to
  // NODE_POS hint when present, otherwise random near centre.
  const nodeIds = Object.keys(nodesData).length ? Object.keys(nodesData) : Object.keys(NODE_POS);
  const graphNodes = nodeIds.map(id => {
    const hint = NODE_POS[id];
    return {
      id,
      x: hint ? hint[0] * W : W / 2 + (Math.random() - 0.5) * 100,
      y: hint ? hint[1] * H : H / 2 + (Math.random() - 0.5) * 100,
    };
  });

  const graphLinks = pipesData.map(p => ({
    source: p.from,
    target: p.to,
    capacity: p.capacity,
    lengthKm: p.lengthKm,
  }));

  // ── Pipe label layer ──
  linkLabelSel = svg.append('g').attr('class', 'link-labels')
    .selectAll('text')
    .data(graphLinks)
    .enter().append('text')
    .attr('fill', 'var(--t3)')
    .attr('font-size', '10px')
    .attr('font-family', 'var(--f-mono)')
    .attr('text-anchor', 'middle')
    .attr('dy', -8)
    .text(d => `${d.lengthKm} km`);

  // ── Pipe line layer ──
  linkSel = svg.append('g').attr('class', 'links')
    .selectAll('line')
    .data(graphLinks)
    .enter().append('line')
    .attr('stroke', 'rgba(255,102,0,0.3)')
    .attr('stroke-width', d => Math.max(2, d.capacity / 120))
    .attr('stroke-dasharray', '8 4')
    .attr('marker-end', 'url(#arrow)')
    .attr('class', 'pipe-line');

  // Animate dashes flowing along pipe
  svg.selectAll('.pipe-line').each(function() {
    const line = d3.select(this);
    line.append('animate')
      .attr('attributeName', 'stroke-dashoffset')
      .attr('from', 0)
      .attr('to', -240)
      .attr('dur', '3.5s')
      .attr('repeatCount', 'indefinite');
  });

  // ── Node groups ──
  nodeGroupSel = svg.append('g').attr('class', 'nodes')
    .selectAll('g')
    .data(graphNodes)
    .enter().append('g')
    .attr('class', d => `node-group node-${d.id}`)
    .style('cursor', 'grab')
    .on('click', (event, d) => {
      // Only navigate if not dragging
      if (!d._dragging) location.href = `monitor.html?node=${d.id}`;
    })
    .on('mouseover', showTooltip)
    .on('mousemove', moveTooltip)
    .on('mouseout', hideTooltip)
    .call(
      d3.drag()
        .on('start', (event, d) => {
          d._dragging = false;
          if (!event.active) sim.alphaTarget(0.4).restart();
          d.fx = d.x;
          d.fy = d.y;
          d3.select(event.sourceEvent.currentTarget).style('cursor', 'grabbing');
        })
        .on('drag', (event, d) => {
          d._dragging = true;
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) sim.alphaTarget(0);
          // Release node — let simulation settle then free it
          setTimeout(() => {
            d.fx = null;
            d.fy = null;
            d._dragging = false;
          }, 1200);
          d3.select(event.sourceEvent.currentTarget).style('cursor', 'grab');
        })
    );

  // Build each node with its kind-specific symbol
  nodeGroupSel.each(function(d) {
    const g     = d3.select(this);
    const kind  = NODE_KINDS[nodeKind(d.id)];
    const node  = nodesData[d.id] || {};
    const color = statusColor(node.status || 'normal');
    const level = node.level || 0;

    // Remember kind on datum for collide & refresh
    d._kind = kind;

    // Outer pulse ring — common to all kinds
    g.append('circle')
      .attr('r', kind.ringR)
      .attr('fill', 'none')
      .attr('stroke', color)
      .attr('stroke-width', 1)
      .attr('stroke-opacity', 0.22)
      .attr('class', 'node-ring');

    // Body + inner symbol
    kind.shape(g, color, level);

    // Node name label below the symbol
    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', kind.labelDy)
      .attr('fill', 'var(--t1)')
      .attr('font-size', d.id === 'supplier' ? '12px' : '11px')
      .attr('font-weight', '700')
      .attr('font-family', 'var(--f-ui)')
      .attr('letter-spacing', '0.06em')
      .text(node.name || d.id);

    // Level % below name
    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', kind.labelDy + 13)
      .attr('fill', 'var(--t2)')
      .attr('font-size', '10px')
      .attr('font-family', 'var(--f-mono)')
      .attr('class', 'node-level-label')
      .text(`${fmt(level, 1)}%`);
  });

  // ── Force simulation ──
  const sim = d3.forceSimulation(graphNodes)
    .force('link', d3.forceLink(graphLinks)
      .id(d => d.id)
      .distance(d => 130 + (d.capacity / 5))
      .strength(0.55))
    .force('charge', d3.forceManyBody().strength(-520))
    .force('center', d3.forceCenter(W / 2, H / 2))
    // Collide radius uses each node's own bodyR + small padding
    .force('collide', d3.forceCollide(d => (d._kind?.bodyR || 28) + 22))
    .force('x', d3.forceX(W / 2).strength(0.04))
    .force('y', d3.forceY(H / 2).strength(0.04))
    .alphaDecay(0.02);

  sim.on('tick', () => {
    // Keep nodes within bounds (margin = largest possible body)
    for (const n of graphNodes) {
      const m = (n._kind?.ringR || 38) + 6;
      n.x = Math.max(m, Math.min(W - m, n.x));
      n.y = Math.max(m, Math.min(H - m + 20, n.y));
    }

    // Clamp pipe endpoints to body edge so arrow lands cleanly outside
    linkSel
      .attr('x1', d => clampToBody(d.source, d.target, d.source._kind?.bodyR || 28).x)
      .attr('y1', d => clampToBody(d.source, d.target, d.source._kind?.bodyR || 28).y)
      .attr('x2', d => clampToBody(d.target, d.source, (d.target._kind?.bodyR || 28) + 4).x)
      .attr('y2', d => clampToBody(d.target, d.source, (d.target._kind?.bodyR || 28) + 4).y);

    linkLabelSel
      .attr('x', d => (d.source.x + d.target.x) / 2)
      .attr('y', d => (d.source.y + d.target.y) / 2);

    nodeGroupSel.attr('transform', d => `translate(${d.x},${d.y})`);
  });

  // Move point `from` toward `to` so it sits just outside `from` by radius r
  function clampToBody(from, to, r) {
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: from.x + (dx / len) * r, y: from.y + (dy / len) * r };
  }

  // Store sim reference for refreshGraphColors
  simulation = { sim, nodeGroupSel, linkSel };
}

// Body interior dimensions for the water-level fill rectangle, matched to
// each kind's shape() above. Updated together with NODE_KINDS — if you tweak
// a body height there, mirror it here.
const FILL_GEOMETRY = {
  reservoir: { x: -18, w: 36, topY: -18, botY: 8 },
  tower:     { x: -17, w: 34, topY: -20, botY: 24 },  // bodyTop -20 = -48/2 +4
  clubhouse: { x: -20, w: 40, topY: -12, botY: 15 },  // bodyTop -12 = -30/2 +3
};

function refreshGraphColors(nodes) {
  if (!nodeGroupSel) return;

  nodeGroupSel.each(function(d) {
    const node  = nodes[d.id] || {};
    const color = statusColor(node.status || 'normal');
    const level = node.level || 0;
    const g     = d3.select(this);

    g.select('.node-ring').attr('stroke', color);
    g.select('.node-body').attr('stroke', color);
    g.select('.node-roof').attr('fill',   color).attr('stroke', color);

    // Animate the water-level fill height + colour
    const fill = g.select('.node-fill');
    const geom = FILL_GEOMETRY[nodeKind(d.id)];
    if (!fill.empty() && geom) {
      const interior = geom.botY - geom.topY;
      const fillH = Math.max(2, (level / 100) * interior);
      fill.transition().duration(900)
        .attr('y', geom.botY - fillH)
        .attr('height', fillH)
        .attr('fill', color)
        .attr('fill-opacity', Math.max(0.18, Math.min(0.35, 0.18 + level / 400)));
    }

    g.select('.node-level-label').text(`${fmt(level, 1)}%`);
  });
}

// ── Tooltip ────────────────────────────────────────────
let tooltip = null;

function getTooltip() {
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.className = 'graph-tooltip';
    tooltip.style.display = 'none';
    document.getElementById('network-graph').appendChild(tooltip);
  }
  return tooltip;
}

function showTooltip(event, d) {
  const node = nodesData[d.id];
  if (!node) return;
  const color = statusColor(node.status);
  const tt = getTooltip();
  tt.innerHTML = `
    <div class="t-name" style="color:${color}">${node.name || d.id}</div>
    <div class="t-row"><span>Level</span><span class="t-val">${fmt(node.level, 1)}%</span></div>
    <div class="t-row"><span>Depth</span><span class="t-val">${fmt(node.depth, 2)} m</span></div>
    <div class="t-row"><span>Volume</span><span class="t-val">${Math.round(node.volume)} m³</span></div>
    <div class="t-row"><span>Flow In</span><span class="t-val">${fmt(node.flow_in, 1)} L/s</span></div>
    <div class="t-row" style="margin-top:6px;padding-top:6px;border-top:1px solid var(--b1)">
      <span>Status</span>
      <span class="t-val" style="color:${color};text-transform:capitalize">${node.status}</span>
    </div>
  `;
  tt.style.display = 'block';
  moveTooltip(event);
}

function moveTooltip(event) {
  const tt = getTooltip();
  const box = document.getElementById('network-graph').getBoundingClientRect();
  let x = event.clientX - box.left + 14;
  let y = event.clientY - box.top  - 20;
  if (x + 190 > box.width)  x -= 200;
  if (y + 150 > box.height) y -= 150;
  tt.style.left = `${x}px`;
  tt.style.top  = `${y}px`;
}

function hideTooltip() {
  const tt = getTooltip();
  tt.style.display = 'none';
}
