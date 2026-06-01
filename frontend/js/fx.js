// Visual juice: toasts, coin float-ups, confetti.
const layer = () => document.getElementById('fx-layer');

export function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  layer().appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

export function coinFloat(x, y, text = '+10 🪙') {
  const el = document.createElement('div');
  el.className = 'coin-float';
  el.textContent = text;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  layer().appendChild(el);
  setTimeout(() => el.remove(), 1000);
}

export function confetti() {
  const colors = ['#ffd54a', '#3a7bd5', '#2ecc71', '#e74c3c', '#8e44ad', '#00d2ff'];
  for (let i = 0; i < 80; i++) {
    const c = document.createElement('div');
    c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 1.6 + Math.random() * 1.4 + 's';
    c.style.animationDelay = Math.random() * 0.4 + 's';
    layer().appendChild(c);
    setTimeout(() => c.remove(), 3200);
  }
}
