const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const url = require('url');

// In-memory state
const SESSIONS = [
  { id: 1, time: '12:15', label: 'Session 1 · 12:15' },
  { id: 2, time: '13:15', label: 'Session 2 · 13:15' },
  { id: 3, time: '14:15', label: 'Session 3 · 14:15' }
];

const state = {
  currentSession: 1,
  registrationOpen: true,
  players: new Map(),
  cardKeys: new Set(),
  calledNumbers: [],
  pendingNumber: null,
  auditLog: [],
  winners: [],
  maxWinners: 25
};

const MC_PASSWORD = 'GHKBingo2026';

function generateUniqueCard() {
  const ranges = [[1,15],[16,30],[31,45],[46,60],[61,75]];
  let attempts = 0;
  while (attempts < 2000) {
    const card = Array.from({length: 5}, () => Array(5).fill(null));
    const used = new Set();
    for (let col = 0; col < 5; col++) {
      const [min, max] = ranges[col];
      const colNums = [];
      for (let r = 0; r < 5; r++) {
        if (col === 2 && r === 2) {
          colNums.push('FREE');
          continue;
        }
        let num;
        do {
          num = Math.floor(Math.random() * (max - min + 1)) + min;
        } while (used.has(num));
        used.add(num);
        colNums.push(num);
      }
      for (let r = 0; r < 5; r++) card[r][col] = colNums[r];
    }
    const key = JSON.stringify(card);
    if (!state.cardKeys.has(key)) {
      state.cardKeys.add(key);
      return card;
    }
    attempts++;
  }
  throw new Error('Failed to generate unique card');
}

function hasBingo(card, called) {
  const calledSet = new Set(called);
  const marked = (v) => v === 'FREE' || calledSet.has(v);
  // rows
  for (let r = 0; r < 5; r++) if (card[r].every(marked)) return true;
  // cols
  for (let c = 0; c < 5; c++) if ([0,1,2,3,4].every(r => marked(card[r][c]))) return true;
  // diags
  if ([0,1,2,3,4].every(i => marked(card[i][i]))) return true;
  if ([0,1,2,3,4].every(i => marked(card[i][4-i]))) return true;
  return false;
}

// SSE clients
const sseClients = new Set();

function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try { res.write(msg); } catch (e) { sseClients.delete(res); }
  }
}

function getPublicState() {
  const session = SESSIONS.find(s => s.id === state.currentSession) || SESSIONS[0];
  return {
    registrationOpen: state.registrationOpen,
    currentNumber: state.calledNumbers.at(-1) || null,
    calledHistory: state.calledNumbers,
    winners: state.winners.map(w => ({ rank: w.rank, name: w.name, prize: w.prize, timestamp: w.timestamp })),
    playersCount: state.players.size,
    currentSession: state.currentSession,
    sessionLabel: session.label,
    sessionTime: session.time
  };
}

function broadcastPublic() {
  broadcast('publicState', getPublicState());
}

function broadcastMC() {
  const mcData = {
    ...getPublicState(),
    pendingNumber: state.pendingNumber,
    calledNumbers: state.calledNumbers,
    winners: state.winners,
    auditLog: state.auditLog.slice(-40)
  };
  broadcast('mcState', mcData);
}

function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); } catch { resolve({}); }
    });
  });
}

function serveStatic(req, res, filePath) {
  const ext = path.extname(filePath);
  const types = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.png': 'image/png',
    '.jpg': 'image/jpeg'
  };
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': types[ext] || 'text/plain' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;

  // CORS for demo
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // SSE
  if (pathname === '/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });
    res.write(`event: publicState\ndata: ${JSON.stringify(getPublicState())}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // API
  if (pathname === '/api/state' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(getPublicState()));
    return;
  }

  if (pathname === '/api/register' && req.method === 'POST') {
    const body = await parseBody(req);
    if (!state.registrationOpen) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Registration is closed' }));
      return;
    }
    const name = (body.name || '').trim();
    if (name.length < 2) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Full name required' }));
      return;
    }
    const playerId = crypto.randomUUID();
    const card = generateUniqueCard();
    state.players.set(playerId, {
      id: playerId,
      name,
      card,
      hasClaimed: false,
      won: false,
      registeredAt: Date.now()
    });
    broadcastPublic();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ playerId, name, card }));
    return;
  }

  if (pathname === '/api/mc/login' && req.method === 'POST') {
    const body = await parseBody(req);
    const ok = body.password === MC_PASSWORD;
    res.writeHead(ok ? 200 : 401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(ok ? { success: true } : { error: 'Invalid password' }));
    return;
  }

  if (pathname === '/api/mc/enter-number' && req.method === 'POST') {
    const body = await parseBody(req);
    if (body.password !== MC_PASSWORD) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
    const num = parseInt(body.number, 10);
    if (isNaN(num) || num < 1 || num > 75 || state.calledNumbers.includes(num) || state.pendingNumber === num) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid or duplicate number' }));
      return;
    }
    state.pendingNumber = num;
    state.auditLog.push({ type: 'pending', number: num, time: Date.now() });
    broadcastMC();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ pending: num }));
    return;
  }

  if (pathname === '/api/mc/confirm-number' && req.method === 'POST') {
    const body = await parseBody(req);
    if (body.password !== MC_PASSWORD || state.pendingNumber === null) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'No pending or unauthorized' }));
      return;
    }
    const num = state.pendingNumber;
    state.calledNumbers.push(num);
    state.pendingNumber = null;
    state.auditLog.push({ type: 'confirmed', number: num, time: Date.now() });
    broadcastPublic();
    broadcastMC();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ confirmed: num }));
    return;
  }

  if (pathname === '/api/mc/correct-latest' && req.method === 'POST') {
    const body = await parseBody(req);
    if (body.password !== MC_PASSWORD || state.calledNumbers.length === 0) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Cannot correct' }));
      return;
    }
    const oldNum = state.calledNumbers.pop();
    const num = parseInt(body.newNumber, 10);
    if (isNaN(num) || num < 1 || num > 75 || state.calledNumbers.includes(num)) {
      state.calledNumbers.push(oldNum);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid new number' }));
      return;
    }
    state.calledNumbers.push(num);
    state.auditLog.push({ type: 'corrected', from: oldNum, to: num, time: Date.now() });
    broadcastPublic();
    broadcastMC();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ corrected: { from: oldNum, to: num } }));
    return;
  }

  if (pathname === '/api/mc/close-registration' && req.method === 'POST') {
    const body = await parseBody(req);
    if (body.password !== MC_PASSWORD) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
    state.registrationOpen = false;
    state.auditLog.push({ type: 'registration_closed', time: Date.now() });
    broadcastPublic();
    broadcastMC();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ closed: true }));
    return;
  }

  if (pathname === '/api/spin-draw' && req.method === 'POST') {
    // Public slot machine draw — picks random unused number 1-75 and publishes it
    const available = [];
    for (let n = 1; n <= 75; n++) {
      if (!state.calledNumbers.includes(n)) available.push(n);
    }
    if (available.length === 0) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'All numbers have been called' }));
      return;
    }
    const num = available[Math.floor(Math.random() * available.length)];
    state.calledNumbers.push(num);
    state.auditLog.push({ type: 'slot_drawn', number: num, time: Date.now() });
    broadcastPublic();
    broadcastMC();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ number: num }));
    return;
  }

  if (pathname === '/api/claim' && req.method === 'POST') {
    const body = await parseBody(req);
    const player = state.players.get(body.playerId);
    if (!player) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Player not found — please re-register' }));
      return;
    }
    if (player.won) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'You already have a prize' }));
      return;
    }
    if (state.winners.length >= state.maxWinners) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'All 25 prizes are taken' }));
      return;
    }
    if (!hasBingo(player.card, state.calledNumbers)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'No valid Bingo with confirmed numbers' }));
      return;
    }
    const timestamp = Date.now();
    state.winners.push({
      rank: state.winners.length + 1,
      name: player.name,
      prize: state.winners.length < 3 ? 'Grand Prize' : 'Second Prize',
      timestamp,
      playerId: player.id
    });
    player.won = true;
    player.hasClaimed = true;
    // Re-sort and re-rank by server timestamp
    state.winners.sort((a, b) => a.timestamp - b.timestamp);
    state.winners.forEach((w, i) => {
      w.rank = i + 1;
      w.prize = w.rank <= 3 ? 'Grand Prize' : 'Second Prize';
    });
    state.auditLog.push({ type: 'auto_approved', name: player.name, rank: state.winners.find(w => w.playerId === player.id).rank, timestamp });
    broadcastPublic();
    broadcastMC();
    const rank = state.winners.find(w => w.playerId === player.id).rank;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, rank, timestamp, prize: rank <= 3 ? 'Grand Prize' : 'Second Prize' }));
    return;
  }

  if (pathname === '/api/mc/select-session' && req.method === 'POST') {
    const body = await parseBody(req);
    if (body.password !== MC_PASSWORD) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
    const sid = parseInt(body.sessionId, 10);
    if (sid < 1 || sid > 3) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid session' }));
      return;
    }
    state.currentSession = sid;
    state.calledNumbers = [];
    state.pendingNumber = null;
    state.winners = [];
    state.players.forEach(p => { p.won = false; p.hasClaimed = false; });
    state.auditLog.push({ type: 'select_session', session: sid, time: Date.now() });
    broadcastPublic();
    broadcastMC();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ session: state.currentSession }));
    return;
  }

  if (pathname === '/api/mc/refresh-session' && req.method === 'POST') {
    const body = await parseBody(req);
    if (body.password !== MC_PASSWORD) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
    state.calledNumbers = [];
    state.pendingNumber = null;
    state.winners = [];
    state.players.forEach(p => { p.won = false; p.hasClaimed = false; });
    state.auditLog.push({ type: 'refresh_session', session: state.currentSession, time: Date.now() });
    broadcastPublic();
    broadcastMC();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ refreshed: true }));
    return;
  }

  // Static files
  let filePath = path.join(__dirname, 'public', pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(path.join(__dirname, 'public'))) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  serveStatic(req, res, filePath);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Bingo Event Server running on http://localhost:${PORT}`);
  console.log(`Public Display: http://localhost:${PORT}/`);
  console.log(`Registration: http://localhost:${PORT}/register.html`);
  console.log(`MC Dashboard: http://localhost:${PORT}/mc.html  (password: ${MC_PASSWORD})`);
});