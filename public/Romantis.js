// Muat SETELAH app.js
document.head.insertAdjacentHTML(
  'beforeend',
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;1,600&family=Dancing+Script:wght@700&display=swap">'
);

document.querySelector('.app-container').insertAdjacentHTML(
  'afterbegin',
  '<div class="hero"><h1>Simpan momen kalian berdua</h1><p>Berpose, pilih kolase, lalu bawa pulang kenangannya.</p></div>'
);

document.querySelector('.editor-tools').insertAdjacentHTML(
  'afterbegin',
  `
  <div class="tool-block">
    <label>Model Kolase (8 Gaya)</label>
    <div class="filter-row" id="layoutButtons">
      <button class="chip active" data-layout="strip">🎞️ Strip Klasik</button>
      <button class="chip" data-layout="grid">💞 Kotak 2x2</button>
      <button class="chip" data-layout="polaroid">💌 Polaroid</button>
      <button class="chip" data-layout="heart">❤️ Hati</button>
      <button class="chip" data-layout="story">🌹 Cerita Cinta</button>
      <button class="chip" data-layout="filmroll">🎬 Film 35mm</button>
      <button class="chip" data-layout="magazine">📖 Majalah</button>
      <button class="chip" data-layout="scrapbook">✂️ Scrapbook</button>
    </div>
  </div>`
);

let layout = 'strip';
document.querySelectorAll('#layoutButtons .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#layoutButtons .chip').forEach((b) => b.classList.toggle('active', b === btn));
    layout = btn.dataset.layout;
    renderStrip();
  });
});

// Warna frame tambahan
FRAME_COLORS.wine = { bg: '#5c1a33', text: '#ffe3ea', border: '#7a2a47' };
FRAME_COLORS.lilac = { bg: '#e6d9f5', text: '#3d2a5c', border: '#d2bfea' };
FRAME_COLORS.gold = { bg: '#f6ebd8', text: '#5c4318', border: '#e2cfa8' };
FRAME_COLORS.navy = { bg: '#132238', text: '#e8f1f5', border: '#233b5d' };
FRAME_COLORS.blush = { bg: '#ffe5ec', text: '#7a1c38', border: '#ffc2d1' };

[
  ['wine', 'Merah Anggur'],
  ['lilac', 'Lilac'],
  ['gold', 'Champagne Gold'],
  ['navy', 'Midnight Navy'],
  ['blush', 'Blush Rose'],
].forEach(([name, title]) => {
  const btn = document.createElement('button');
  btn.className = 'swatch';
  btn.dataset.frame = name;
  btn.title = title;
  btn.style.background = FRAME_COLORS[name].bg;
  btn.addEventListener('click', () => {
    document.querySelectorAll('#frameSwatches .swatch').forEach((b) => b.classList.toggle('active', b === btn));
    stripSettings.frame = name;
    renderStrip();
  });
  document.getElementById('frameSwatches').appendChild(btn);
});

function getLayout(name, n) {
  const slots = [];
  if (name === 'grid') {
    const rows = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const wide = n % 2 === 1 && i === n - 1;
      slots.push({
        x: wide ? 24 : 24 + (i % 2) * 308,
        y: 24 + Math.floor(i / 2) * 308,
        w: wide ? 600 : 292,
        h: 292,
      });
    }
    return { W: 648, H: 48 + rows * 308 + 76, slots };
  }

  if (name === 'polaroid') {
    const tilt = [-0.06, 0.05, 0.04, -0.05, -0.04, 0.05];
    const rows = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const isLastOdd = n % 2 === 1 && i === n - 1;
      const x = isLastOdd ? 196 : 40 + (i % 2) * 312;
      slots.push({
        x,
        y: 40 + Math.floor(i / 2) * 320,
        w: 256,
        h: 224,
        r: tilt[i % tilt.length],
        card: true,
      });
    }
    return { W: 648, H: 60 + rows * 320 + 70, slots };
  }

  if (name === 'heart') {
    if (n === 2) {
      slots.push({ x: 24, y: 40, w: 298, h: 570 }, { x: 326, y: 40, w: 298, h: 570 });
    } else if (n === 3) {
      slots.push({ x: 24, y: 40, w: 298, h: 270 }, { x: 326, y: 40, w: 298, h: 270 }, { x: 24, y: 314, w: 600, h: 300 });
    } else {
      const cols = 2;
      const rows = Math.ceil(n / cols);
      const cellH = Math.floor(570 / rows);
      for (let i = 0; i < n; i++) {
        slots.push({
          x: 24 + (i % 2) * 302,
          y: 40 + Math.floor(i / 2) * (cellH + 4),
          w: 298,
          h: cellH,
        });
      }
    }
    return { W: 648, H: 724, slots, heart: true };
  }

  if (name === 'story') {
    slots.push({ x: 24, y: 24, w: 600, h: 440 });
    const rest = Math.max(1, n - 1);
    const w = (600 - (rest - 1) * 12) / rest;
    for (let i = 0; i < rest; i++) {
      slots.push({ x: 24 + i * (w + 12), y: 478, w, h: 220 });
    }
    return { W: 648, H: 808, slots };
  }

  if (name === 'filmroll') {
    for (let i = 0; i < n; i++) {
      slots.push({ x: 56, y: 28 + i * 260, w: 348, h: 238 });
    }
    return { W: 460, H: 56 + n * 260 - 22 + 84, slots, filmroll: true };
  }

  if (name === 'magazine') {
    slots.push({ x: 24, y: 92, w: 600, h: 400 });
    const rest = Math.max(1, n - 1);
    const w = (600 - (rest - 1) * 12) / rest;
    for (let i = 0; i < rest; i++) {
      slots.push({ x: 24 + i * (w + 12), y: 506, w, h: 200 });
    }
    return { W: 648, H: 810, slots, magazine: true };
  }

  if (name === 'scrapbook') {
    const tilt = [-0.04, 0.05, -0.03, 0.04, -0.05, 0.03];
    const rows = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const isLastOdd = n % 2 === 1 && i === n - 1;
      const x = isLastOdd ? 174 : 36 + (i % 2) * 296;
      slots.push({
        x,
        y: 36 + Math.floor(i / 2) * 290,
        w: 280,
        h: 250,
        r: tilt[i % tilt.length],
        tape: true,
      });
    }
    return { W: 648, H: 50 + rows * 290 + 70, slots };
  }

  // Default: strip klasik
  for (let i = 0; i < n; i++) {
    slots.push({ x: 24, y: 24 + i * 264, w: 372, h: 248 });
  }
  return { W: 420, H: 48 + n * 264 - 16 + 84, slots };
}

function heartPath() {
  ctx.beginPath();
  ctx.moveTo(324, 610);
  ctx.bezierCurveTo(120, 480, 24, 350, 24, 220);
  ctx.bezierCurveTo(24, 40, 250, 0, 324, 150);
  ctx.bezierCurveTo(398, 0, 624, 40, 624, 220);
  ctx.bezierCurveTo(624, 350, 528, 480, 324, 610);
  ctx.closePath();
}

// Potong foto agar mengisi kotak tanpa gepeng
function drawCover(img, x, y, w, h) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

function drawFilmSprockets(W, H) {
  ctx.save();
  ctx.fillStyle = '#111114';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f4f4f6';
  for (let y = 18; y < H - 18; y += 34) {
    ctx.beginPath();
    ctx.roundRect(14, y, 22, 16, 3);
    ctx.roundRect(W - 36, y, 22, 16, 3);
    ctx.fill();
  }
  ctx.restore();
}

// Menggantikan renderStrip bawaan
renderStrip = function () {
  const { W, H, slots, heart, filmroll, magazine } = getLayout(layout, stripSettings.poses);
  stripCanvas.width = W;
  stripCanvas.height = H;
  const theme = FRAME_COLORS[stripSettings.frame] || FRAME_COLORS.white;

  if (filmroll) {
    drawFilmSprockets(W, H);
  } else {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
  }

  if (magazine) {
    ctx.save();
    ctx.fillStyle = theme.text;
    ctx.font = 'italic 700 44px "Cormorant Garamond", serif';
    ctx.textAlign = 'center';
    ctx.fillText('POTOBOX EDITION', W / 2, 62);
    ctx.restore();
  }

  slots.forEach((s, i) => {
    const photo = capturedPhotos[i];
    let { x, y } = s;
    ctx.save();
    if (heart) {
      heartPath();
      ctx.clip();
    }
    if (s.r) {
      ctx.translate(x + s.w / 2, y + s.h / 2);
      ctx.rotate(s.r);
      x = -s.w / 2;
      y = -s.h / 2;
    }
    ctx.textAlign = 'center';
    if (s.card) {
      ctx.shadowColor = 'rgba(40,0,20,0.3)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#fffdfb';
      ctx.fillRect(x - 12, y - 12, s.w + 24, s.h + 56);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#c2305f';
      ctx.font = '22px sans-serif';
      ctx.fillText('♥', x + s.w / 2, y + s.h + 30);
    }
    if (s.tape) {
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 8, y - 8, s.w + 16, s.h + 16);
      ctx.shadowColor = 'transparent';
    }
    if (photo) {
      ctx.filter = stripSettings.filter;
      drawCover(photo, x, y, s.w, s.h);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = filmroll ? '#27272a' : theme.border;
      ctx.fillRect(x, y, s.w, s.h);
      ctx.fillStyle = filmroll ? '#a1a1aa' : theme.text;
      if (s.card) ctx.fillStyle = '#590d22';
      ctx.font = '600 18px Outfit, sans-serif';
      ctx.fillText(`Pose ${i + 1}`, x + s.w / 2, y + s.h / 2 + 6);
    }
    if (s.tape) {
      ctx.fillStyle = 'rgba(255, 235, 180, 0.72)';
      ctx.fillRect(x + s.w / 2 - 34, y - 18, 68, 20);
    }
    ctx.textAlign = 'start';
    if (stripSettings.sticker !== 'none') drawStickers(x, y, s.w, s.h, stripSettings.sticker);
    ctx.restore();
  });

  const caption =
    stripSettings.caption.trim() ||
    `Kita, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  ctx.fillStyle = filmroll ? '#f4f4f6' : theme.text;
  ctx.font = '700 32px "Dancing Script", cursive';
  ctx.textAlign = 'center';
  ctx.fillText(caption, W / 2, H - 30, W - 40);
};

document.fonts.addEventListener('loadingdone', () => renderStrip());
renderStrip();
