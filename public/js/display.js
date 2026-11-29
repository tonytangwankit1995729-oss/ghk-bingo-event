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

  const numEl = document.getElementById('current-number');
  const newNum = state.currentNumber || '—';
  if (String(numEl.textContent) !== String(newNum)) {
    numEl.textContent = newNum;
    numEl.classList.add('pulse');
    setTimeout(() => numEl.classList.remove('pulse'), 600);
  }

  const historyEl = document.getElementById('history-list');
  historyEl.innerHTML = (state.calledHistory || []).map(n => `<span>${n}</span>`).join('');

  const grandEl = document.getElementById('grand-winners');
  const mediumEl = document.getElementById('medium-winners');
  const winners = state.winners || [];
  const grand = winners.filter(w => w.rank <= 3);
  const medium = winners.filter(w => w.rank > 3);

  grandEl.innerHTML = grand.map(w => `
    <li>
      <span class="rank">${w.rank}</span>
      <span class="name">${escapeHtml(w.name)}</span>
      <span class="prize-badge">${w.prize}</span>
    </li>
  `).join('') || '<li style="opacity:0.6">Awaiting winners...</li>';

  mediumEl.innerHTML = medium.map(w => `
    <li>
      <span class="rank">${w.rank}</span>
      <span class="name">${escapeHtml(w.name)}</span>
      <span class="prize-badge">${w.prize}</span>
    </li>
  `).join('') || '<li style="opacity:0.6">Awaiting winners...</li>';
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

// QR code using client-side library
function generateQR() {
  const registerUrl = window.location.origin + '/register.html';
  const qrEl = document.getElementById('qr-code');
  // Use qrcodejs from CDN if available, fallback to simple
  if (typeof QRCode !== 'undefined') {
    const div = document.createElement('div');
    new QRCode(div, {
      text: registerUrl,
      width: 280,
      height: 280,
      correctLevel: QRCode.CorrectLevel.H
    });
    setTimeout(() => {
      const img = div.querySelector('img');
      if (img) qrEl.src = img.src;
    }, 100);
  } else {
    // Fallback: use a public QR API (for demo)
    qrEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(registerUrl)}`;
  }
}

generateQR();
