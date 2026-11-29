const http = require('http');

const BASE = 'http://localhost:3000';

function post(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request(BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
    }, (res) => {
      let chunks = '';
      res.on('data', c => chunks += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(chunks) }); }
        catch { resolve({ status: res.statusCode, body: chunks }); }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function simulate(count = 500) {
  console.log(`Simulating ${count} unique player registrations...`);
  const players = [];
  const cardKeys = new Set();
  for (let i = 1; i <= count; i++) {
    const name = `Virtual Player ${String(i).padStart(3, '0')}`;
    try {
      const res = await post('/api/register', { name });
      if (res.status === 200 && res.body.playerId) {
        const key = JSON.stringify(res.body.card);
        if (cardKeys.has(key)) {
          console.error('DUPLICATE CARD DETECTED!');
        }
        cardKeys.add(key);
        players.push(res.body);
        if (i % 100 === 0) console.log(`  Registered ${i} players (all cards unique so far)`);
      } else {
        console.log(`Failed at ${i}:`, res.body);
        break;
      }
    } catch (err) {
      console.error('Error:', err.message);
      break;
    }
  }
  console.log(`\nCompleted: ${players.length} players registered.`);
  console.log(`Unique cards confirmed: ${cardKeys.size === players.length ? 'YES' : 'NO'}`);
  return players;
}

if (require.main === module) {
  console.log('Make sure the server is running on port 3000 first (node server.js)');
  simulate(500).then(() => {
    console.log('\nSimulation finished. Check the public display and MC dashboard.');
    process.exit(0);
  }).catch(console.error);
}

module.exports = { simulate };
