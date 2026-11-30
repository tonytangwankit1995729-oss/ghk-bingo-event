const evtSource = new EventSource('/events');

function updateDisplay(state) {
  const statusEl = document.getElementById('reg-status');
  if (state.registrationOpen) {
    statusEl.textContent = 'Registration Open';
    statusEl.className = 'status open';
  } else {
    statusEl.textContent = 'Registration Closed';
    statusEl.className = 'status closed';
  }

  const sessionEl = document.getElementById('session-label');
  if (sessionEl && state.sessionLabel) {
    sessionEl.textContent = state.sessionLabel;
  }
  const playerCountEl = document.getElementById('player-count');
  if (playerCountEl) {
    playerCountEl.textContent = `Players joined: ${state.playersCount || 0}`;
  }

  const called = state.calledHistory || [];
  const current = state.currentNumber;

  // Latest number
  const numEl = document.getElementById('current-number');
  const newNum = current || '—';
  if (String(numEl.textContent) !== String(newNum)) {
    numEl.textContent = newNum;
    numEl.classList.add('pulse');
    setTimeout(() => numEl.classList.remove('pulse'), 500);
  }

  // All called numbers as compact chips (latest highlighted)
  const historyEl = document.getElementById('history-list');
  if (called.length === 0) {
    historyEl.innerHTML = '<span style="color:#A0AEC0;font-size:0.85rem;">Awaiting first number...</span>';
  } else {
    // Show most recent first, or chronological — chronological is clearer for "all called"
    historyEl.innerHTML = called.map((n, i) => {
      const isLatest = n === current && i === called.length - 1;
      return `<span class="chip${isLatest ? ' latest' : ''}">${n}</span>`;
    }).join('');
  }

  // Winners — always show 3 grand + 22 second-prize slots
  const winners = state.winners || [];
  const grandEl = document.getElementById('grand-winners');
  const mediumEl = document.getElementById('medium-winners');

  // Grand: slots 1–3
  let grandHtml = '';
  for (let r = 1; r <= 3; r++) {
    const w = winners.find(x => x.rank === r);
    if (w) {
      grandHtml += `
        <div class="winner-slot grand">
          <span class="rank">${String(r).padStart(2, '0')}</span>
          <span class="name">${escapeHtml(w.name)}</span>
        </div>`;
    } else {
      grandHtml += `
        <div class="winner-slot grand empty">
          <span class="rank">${String(r).padStart(2, '0')}</span>
          <span class="name">—</span>
        </div>`;
    }
  }
  grandEl.innerHTML = grandHtml;

  // Second prize: slots 4–25 in 2-column grid
  let mediumHtml = '';
  for (let r = 4; r <= 25; r++) {
    const w = winners.find(x => x.rank === r);
    if (w) {
      mediumHtml += `
        <div class="winner-slot">
          <span class="rank">${String(r).padStart(2, '0')}</span>
          <span class="name">${escapeHtml(w.name)}</span>
        </div>`;
    } else {
      mediumHtml += `
        <div class="winner-slot empty">
          <span class="rank">${String(r).padStart(2, '0')}</span>
          <span class="name">—</span>
        </div>`;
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

// Initial load
fetch('/api/public-state').then(r => r.json()).then(updateDisplay).catch(() => {});

// QR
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

// ===== Slot Machine Draw =====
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
  statusEl.textContent = 'Spinning...';
  statusEl.classList.add('spinning');

  // Start rapid spinning animation
  const spinIntervals = reels.map((digitEl, i) => {
    return setInterval(() => {
      digitEl.textContent = Math.floor(Math.random() * 10);
    }, 50 + i * 15);
  });

  // Spin visually for 1.5 seconds, then request the number
  setTimeout(async () => {
    spinIntervals.forEach(clearInterval);

    try {
      const res = await fetch('/api/spin-draw', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Draw failed');

      const drawn = data.number;
      const padded = String(drawn).padStart(3, '0');

      // Land on the correct digits
      reels[0].textContent = padded[0];
      reels[1].textContent = padded[1];
      reels[2].textContent = padded[2];

      statusEl.textContent = `Drawn: ${drawn}`;
      statusEl.classList.remove('spinning');

      // SSE updates the called numbers and e-bingo cards now
      setTimeout(() => {
        isSpinning = false;
        spinBtn.disabled = false;
        statusEl.textContent = 'Ready to spin';
      }, 1500);

    } catch (err) {
      statusEl.textContent = err.message || 'Error — try again';
      statusEl.classList.remove('spinning');
      isSpinning = false;
      spinBtn.disabled = false;
    }
  }, 1500);
});