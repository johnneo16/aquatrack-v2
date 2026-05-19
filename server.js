'use strict';

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const sim = require('./simulator');

const PORT = process.env.PORT || 3000;
const TICK_INTERVAL_MS = 5000;

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/nodes', (_req, res) => {
  res.json(sim.getNodes());
});

app.get('/api/history/:nodeId', (req, res) => {
  const history = sim.getHistory(req.params.nodeId, 60);
  if (!history) return res.status(404).json({ error: 'Node not found' });
  res.json(history);
});

app.get('/api/history', (_req, res) => {
  res.json(sim.getAllHistory());
});

app.get('/api/config', (_req, res) => {
  res.json({ nodes: sim.getNodeConfig(), pipes: sim.getPipes() });
});

function broadcast(data) {
  const payload = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  });
}

wss.on('connection', ws => {
  const initPayload = {
    type: 'init',
    nodes: sim.getNodes(),
    history: sim.getAllHistory(),
    pipes: sim.getPipes(),
    config: sim.getNodeConfig(),
    alerts: sim.getAlerts(),
  };
  ws.send(JSON.stringify(initPayload));
});

console.log('Prewarming simulation...');
sim.prewarm(120);
console.log('Simulation ready.');

setInterval(() => {
  const update = sim.tick();
  broadcast(update);
}, TICK_INTERVAL_MS);

server.listen(PORT, () => {
  console.log(`AquaTrack v2 running at http://localhost:${PORT}`);
});
