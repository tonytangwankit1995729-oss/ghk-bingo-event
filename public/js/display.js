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

  const numEl = document.getElementById('current-number');
  const newNum = current || '—';
  if (String(numEl.textContent) !== String(newNum)) {
    numEl.textContent = newNum;
    numEl.classList.add('pulse');
    setTimeout(() => numEl.classList.remove('pulse'), 500);
  }

  const historyEl = document.getElementById('history-list');
  if (called.length === 0) {
    historyEl.innerHTML = '<span style="color:#A0AEC0;font-size:0.85rem;">Awaiting first number...</span>';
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
