import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';

const PORT = Number(process.env.PORT) || 8000;
const ROOT = process.cwd();
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
};

function getLanIps() {
  const ips = [];
  const nets = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const a of addrs) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) {
        const prio = /wi-?fi|wlan|wireless/i.test(name) ? 0 : /eth|lan/i.test(name) ? 1 : 2;
        ips.push({ ip: a.address, name, prio });
      }
    }
  }
  ips.sort((a, b) => a.prio - b.prio);
  return ips.map((x) => x.ip);
}

// ===== Minimal RFC 6455 WebSocket Frame Helpers (zero npm deps) =====
function wsEncode(text, opcode = 0x1) {
  const payload = Buffer.isBuffer(text) ? text : Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function wsSend(client, data) {
  if (!client || client.closed || client.socket.destroyed) return;
  try {
    const str = typeof data === 'string' ? data : JSON.stringify(data);
    client.socket.write(wsEncode(str));
  } catch {
    cleanupClient(client);
  }
}

// ===== In-Memory WiFi LAN Room Registry =====
// ponytail: single-process in-memory Map, fine for local WiFi LAN; replace with Redis if ever scaled across servers.
const rooms = new Map();
const clients = new Set();

function listOpenRooms() {
  const out = [];
  for (const [code, r] of rooms) {
    if (r.host && !r.guest) {
      out.push({ code, hostChar: r.hostChar, diff: r.diff || 'normal' });
    }
  }
  return out;
}

function broadcastRoomList() {
  const msg = JSON.stringify({ type: 'rooms', rooms: listOpenRooms() });
  for (const c of clients) {
    if (!c.roomCode) wsSend(c, msg);
  }
}

function makeRoomCode() {
  for (let i = 0; i < 60; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function leaveRoom(client, notifyPeer = true) {
  const code = client.roomCode;
  if (!code) return;
  client.roomCode = null;
  client.role = null;
  const r = rooms.get(code);
  if (!r) return;
  if (r.host === client) {
    if (notifyPeer && r.guest) {
      r.guest.roomCode = null;
      r.guest.role = null;
      wsSend(r.guest, { type: 'peer_left', reason: 'Host menutup room.' });
    }
    rooms.delete(code);
  } else if (r.guest === client) {
    r.guest = null;
    r.guestReady = false;
    if (notifyPeer && r.host) {
      wsSend(r.host, { type: 'peer_left', reason: 'Player 2 keluar dari room.' });
    }
  }
  broadcastRoomList();
}

function cleanupClient(client) {
  if (client.closed) return;
  client.closed = true;
  leaveRoom(client, true);
  clients.delete(client);
  if (!client.socket.destroyed) client.socket.destroy();
}

function handleMessage(client, rawText) {
  let msg;
  try { msg = JSON.parse(rawText); } catch { return; }
  const t = msg?.type;
  if (!t) return;

  if (t === 'list') {
    wsSend(client, { type: 'rooms', rooms: listOpenRooms(), ips: getLanIps(), port: PORT });
    return;
  }
  if (t === 'create') {
    leaveRoom(client, true);
    const code = makeRoomCode();
    const hostChar = typeof msg.charId === 'string' ? msg.charId : 'kaizan';
    rooms.set(code, { code, host: client, guest: null, hostChar, guestChar: 'shura', guestReady: false });
    client.roomCode = code;
    client.role = 'host';
    wsSend(client, { type: 'created', code, hostChar, ips: getLanIps(), port: PORT });
    broadcastRoomList();
    return;
  }
  if (t === 'join') {
    const code = String(msg.code || '').trim();
    const r = rooms.get(code);
    if (!r || !r.host) {
      wsSend(client, { type: 'err', message: `Room ${code || '(kosong)'} tidak ditemukan di WiFi ini.` });
      return;
    }
    if (r.guest && r.guest !== client) {
      wsSend(client, { type: 'err', message: `Room ${code} sudah penuh (2 pemain).` });
      return;
    }
    leaveRoom(client, true);
    r.guest = client;
    r.guestChar = typeof msg.charId === 'string' ? msg.charId : 'shura';
    r.guestReady = false;
    client.roomCode = code;
    client.role = 'guest';
    const payload = { type: 'joined', code, hostChar: r.hostChar, guestChar: r.guestChar };
    wsSend(r.host, { ...payload, role: 'host' });
    wsSend(r.guest, { ...payload, role: 'guest' });
    broadcastRoomList();
    return;
  }
  if (t === 'leave') {
    leaveRoom(client, true);
    wsSend(client, { type: 'left' });
    return;
  }

  // Relay all in-room gameplay & select messages directly to peer
  const r = client.roomCode ? rooms.get(client.roomCode) : null;
  if (!r) return;
  if (t === 'pick' && typeof msg.charId === 'string') {
    if (client === r.host) { r.hostChar = msg.charId; if (!r.guest) broadcastRoomList(); }
    else if (client === r.guest) r.guestChar = msg.charId;
  }
  const peer = client === r.host ? r.guest : r.host;
  if (peer) wsSend(peer, rawText);
}

// ===== HTTP Static + LAN Discovery API Server =====
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/lan-info') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, lanServer: true, port: PORT, ips: getLanIps(), rooms: listOpenRooms() }));
    return;
  }

  const rel = decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath);
  const fullPath = path.resolve(ROOT, '.' + rel);
  if (!fullPath.startsWith(ROOT)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' || ext === '.js' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(fullPath).pipe(res);
  });
});

// ===== WebSocket Upgrade Handler (/ws) =====
server.on('upgrade', (req, socket) => {
  const urlPath = (req.url || '/').split('?')[0];
  const key = req.headers['sec-websocket-key'];
  if (urlPath !== '/ws' || !key) {
    socket.destroy(); return;
  }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  socket.setNoDelay(true);

  const client = { socket, buf: Buffer.alloc(0), roomCode: null, role: null, closed: false };
  clients.add(client);

  socket.on('data', (chunk) => {
    client.buf = Buffer.concat([client.buf, chunk]);
    while (client.buf.length >= 2) {
      const b0 = client.buf[0];
      const b1 = client.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (client.buf.length < 4) return;
        len = client.buf.readUInt16BE(2); off = 4;
      } else if (len === 127) {
        if (client.buf.length < 10) return;
        len = Number(client.buf.readBigUInt64BE(2)); off = 10;
      }
      if (len > 1024 * 1024) { cleanupClient(client); return; }
      const total = off + (masked ? 4 : 0) + len;
      if (client.buf.length < total) return;

      let payload;
      if (masked) {
        const mask = client.buf.subarray(off, off + 4);
        payload = Buffer.allocUnsafe(len);
        const src = client.buf.subarray(off + 4, total);
        for (let i = 0; i < len; i++) payload[i] = src[i] ^ mask[i & 3];
      } else {
        payload = client.buf.subarray(off, total);
      }
      client.buf = client.buf.subarray(total);

      if (opcode === 0x8) { cleanupClient(client); return; }
      if (opcode === 0x9) { socket.write(wsEncode(payload, 0xA)); continue; }
      if (opcode === 0x1) handleMessage(client, payload.toString('utf8'));
    }
  });

  socket.on('close', () => cleanupClient(client));
  socket.on('error', () => cleanupClient(client));
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLanIps();
  console.log(`\n================================================`);
  console.log(`  KAIZAN VS SHURA 3D - SERVER WIFI LAN AKTIF`);
  console.log(`================================================`);
  console.log(`  PC ini     : http://localhost:${PORT}`);
  if (ips.length > 0) {
    ips.forEach((ip, idx) => console.log(`  WiFi LAN ${idx + 1} : http://${ip}:${PORT}`));
    console.log(`\n  Bagikan alamat WiFi LAN di atas ke HP/Laptop teman`);
    console.log(`  yang terhubung ke jaringan WiFi yang sama!`);
  } else {
    console.log(`  (Tidak ditemukan IP WiFi lokal selain localhost)`);
  }
  console.log(`  Tekan Ctrl+C untuk berhenti.\n`);
});
