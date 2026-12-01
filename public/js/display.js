const evtSource = new EventSource('/events');

function updateDisplay(state) {
  const statusEl = document.getElementById('reg-status');
  if (state.registrationOpen) {
    statusEl.textContent = 'Registration Open | 開放登記';
    statusEl.className = 'status open';
  } else {
    statusEl.textContent = 'Registration Closed | 登記已結束';
    statusEl.className = 'status closed';
  }

  const sessionEl = document.getElementById('session-label');
  if (sessionEl && state.sessionLabel) {
    sessionEl.textContent = state.sessionLabel;
  }
  const playerCountEl = document.getElementById('player-count');
  if (playerCountEl) {
    const count = state.playersCount || 0;
    playerCountEl.textContent = `Players Joined: ${count} | 已參加人數：${count}`;
  }

  const called = state.calledHistory || [];
  const current = state.currentNumber;

  const numEl = document.getElementById('current-number');
  const newNum = current || '—';
  if (String(numEl.textContent) !== String(newNum)) {
    numEl.textContent = newNum;
    numEl.classList.add('pulse');
    setTimeout(() => numEl.classList.remove('pulse'), 500);
  }

  const historyEl = document.getElementById('history-list');
  if (called.length === 0) {
    historyEl.innerHTML = '<span style="color:#A0AEC0;font-size:0.85rem;">Awaiting first number... | 等待抽出首個號碼...</span>';
  } else {
    historyEl.innerHTML = called.map((n, i) => {
      const isLatest = n === current && i === called.length - 1;
      return `<span class="chip${isLatest ? ' latest' : ''}">${n}</span>`;
    }).join('');
  }

  const winners = state.winners || [];
  const grandEl = document.getElementById('grand-winners');
  const mediumEl = document.getElementById('medium-winners');

  let grandHtml = '';
  for (let r = 1; r <= 3; r++) {
    const w = winners.find(x => x.rank === r);
    if (w) {
      grandHtml += `<div class="winner-slot grand"><span class="rank">${String(r).padStart(2, '0')}</span><span class="name">${escapeHtml(w.name)}</span></div>`;
    } else {
      grandHtml += `<div class="winner-slot grand empty"><span class="rank">${String(r).padStart(2, '0')}</span><span class="name">—</span></div>`;
    }
  }
  grandEl.innerHTML = grandHtml;

  let mediumHtml = '';
  for (let r = 4; r <= 25; r++) {
    const w = winners.find(x => x.rank === r);
    if (w) {
      mediumHtml += `<div class="winner-slot"><span class="rank">${String(r).padStart(2, '0')}</span><span class="name">${escapeHtml(w.name)}</span></div>`;
    } else {
      mediumHtml += `<div class="winner-slot empty"><span class="rank">${String(r).padStart(2, '0')}</span><span class="name">—</span></div>`;
    }
  }
  mediumEl.innerHTML = mediumHtml;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

evtSource.addEventListener('publicState', (e) => {
  updateDisplay(JSON.parse(e.data));
});

fetch('/api/public-state').then(r => r.json()).then(updateDisplay).catch(() => {});

function generateQR() {
  const registerUrl = window.location.origin + '/register.html';
  const qrEl = document.getElementById('qr-code');
  if (typeof QRCode !== 'undefined') {
    const div = document.createElement('div');
    new QRCode(div, {
      text: registerUrl,
      width: 220,
      height: 220,
      correctLevel: QRCode.CorrectLevel.H
    });
    setTimeout(() => {
      const img = div.querySelector('img');
      if (img) qrEl.src = img.src;
    }, 100);
  } else {
    qrEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(registerUrl)}`;
  }
}

generateQR();

// ===== Lucky Draw =====
const spinBtn = document.getElementById('spin-btn');
const statusEl = document.getElementById('slot-status');
const reels = [
  document.querySelector('#reel-1 .digit'),
  document.querySelector('#reel-2 .digit'),
  document.querySelector('#reel-3 .digit')
];

let isSpinning = false;

spinBtn.addEventListener('click', async () => {
  if (isSpinning) return;
  isSpinning = true;
  spinBtn.disabled = true;

  const spinIntervals = reels.map((digitEl, i) => {
    return setInterval(() => {
      digitEl.textContent = Math.floor(Math.random() * 10);
    }, 50 + i * 15);
  });

  setTimeout(async () => {
    spinIntervals.forEach(clearInterval);

    try {
      const res = await fetch('/api/spin-draw', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Draw failed');

      const drawn = data.number;
      const padded = String(drawn).padStart(3, '0');

      reels[0].textContent = padded[0];
      reels[1].textContent = padded[1];
      reels[2].textContent = padded[2];

      setTimeout(() => {
        isSpinning = false;
        spinBtn.disabled = false;
      }, 1500);

    } catch (err) {
      isSpinning = false;
      spinBtn.disabled = false;
    }
  }, 1500);
});