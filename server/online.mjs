import { networkInterfaces } from 'node:os';
import { WebSocketServer } from 'ws';
import { online, trafficLevels } from '../src/config.ts';
import { Sessions } from './sessions.mjs';

export const PATH = '/online';
export const ROADS = ['motorway', 'gt-road']; // the ids in src/sim/maps.ts; a test compares them

/** This computer's address on the Wi-Fi, for links that friends in the same house can open. */
function wifiAddress(http) {
  const at = http.address();
  if (!at || typeof at === 'string' || !['0.0.0.0', '::'].includes(at.address)) return null; // only listening to this computer
  const found = Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal);
  return found ? `http://${found.address}:${at.port}` : null;
}

/** Adds the co-op sessions to a web server: the one in index.mjs, or Vite's own while you are working on the game. */
export function attachOnline(http, alone = false) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 16384 });
  const send = (link, message) => { if (link.readyState === 1 && link.bufferedAmount < 64000) link.send(JSON.stringify(message)); };
  const sessions = new Sessions(online, ROADS, Object.keys(trafficLevels), send);

  http.on('upgrade', (request, socket, head) => {
    if (new URL(request.url ?? '/', 'http://x').pathname !== PATH) return alone ? socket.destroy() : undefined; // Vite has a connection of its own
    if (sockets.clients.size >= online.mostSessions * 2) return socket.destroy();
    sockets.handleUpgrade(request, socket, head, (link) => sockets.emit('connection', link, request));
  });
  sockets.on('connection', (link, request) => {
    link.alive = true;
    let spare = 100; // messages somebody may still send; fills up again below
    let last = Date.now();
    if (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(request.headers.host ?? '')) send(link, { t: 'wifi', address: wifiAddress(http) });
    link.on('pong', () => { link.alive = true; });
    link.on('error', () => link.terminate());
    link.on('close', () => sessions.drop(link));
    link.on('message', (data, binary) => {
      const now = Date.now();
      spare = Math.min(100, spare + ((now - last) / 1000) * 50);
      last = now;
      if (binary || --spare < 0) return link.close(1008, 'too many messages');
      let m;
      try { m = JSON.parse(String(data)); } catch { return; }
      sessions.receive(link, m);
    });
  });

  const tick = setInterval(() => sessions.tick(), 200);
  const check = setInterval(() => {
    for (const link of sockets.clients) {
      if (!link.alive) { link.terminate(); continue; }
      link.alive = false;
      link.ping();
    }
  }, 10000);
  http.on('close', () => { clearInterval(tick); clearInterval(check); });
  return { sessions, close: () => { clearInterval(tick); clearInterval(check); for (const link of sockets.clients) link.terminate(); sockets.close(); } };
}
