// Draws the shareable crab card (1200 x 1500) on a canvas.
const cache = new Map();
const DISPLAY = '"Unbounded", "Arial Black", sans-serif';
const BODY = '"Poppins", system-ui, sans-serif';

function loadImage(src, cors = false) {
  if (!src) return Promise.resolve(null);
  if (cache.has(src)) return cache.get(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  cache.set(src, p);
  return p;
}

function hexPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

function pill(ctx, x, y, w, h) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function drawCard(canvas, s) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const clan = s.clan;
  await Promise.all([
    document.fonts.load(`900 80px ${DISPLAY}`),
    document.fonts.load(`600 30px ${BODY}`),
  ]).catch(() => {});

  // Dusk sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1B1030');
  sky.addColorStop(0.45, '#5A2448');
  sky.addColorStop(0.62, clan.glow);
  sky.addColorStop(0.63, '#2A1626');
  sky.addColorStop(1, '#140B20');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Hex tiles under the crab
  ctx.save();
  for (let row = 0; row < 5; row++) {
    for (let col = -1; col < 9; col++) {
      const x = col * 150 + (row % 2) * 75, y = 960 + row * 66;
      hexPath(ctx, x, y, 74);
      ctx.fillStyle = (row + col) % 3 === 0 ? clan.dark : (row + col) % 3 === 1 ? '#3A2A36' : '#261A24';
      ctx.globalAlpha = 0.9 - row * 0.12;
      ctx.fill();
    }
  }
  ctx.restore();

  // Glow behind the crab
  const halo = ctx.createRadialGradient(W / 2, 700, 40, W / 2, 700, 520);
  halo.addColorStop(0, clan.glow + 'AA');
  halo.addColorStop(1, clan.glow + '00');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 150, W, 1100);

  // Crab
  const crab = await loadImage(s.portrait);
  if (crab) ctx.drawImage(crab, W / 2 - 470, 230, 940, 940);

  // Header
  ctx.fillStyle = 'rgba(20, 11, 32, 0.85)';
  ctx.fillRect(0, 0, W, 140);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFF4EA';
  ctx.font = `900 72px ${DISPLAY}`;
  ctx.fillText('CRABB', 70, 74);
  ctx.textAlign = 'right';
  ctx.font = `600 34px ${BODY}`;
  ctx.fillStyle = '#4BE3D3';
  ctx.fillText('SEASON 0 · ' + (s.chain || 'ELYSIUM').toUpperCase(), W - 70, 74);

  // Slot number
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `900 170px ${DISPLAY}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 20;
  ctx.strokeStyle = '#140B20';
  ctx.strokeText('#' + s.slot, 80, 380);
  const grad = ctx.createLinearGradient(80, 0, 900, 0);
  grad.addColorStop(0, '#FFC23D'); grad.addColorStop(0.5, '#E0703C'); grad.addColorStop(1, '#FF5A2E');
  ctx.fillStyle = grad;
  ctx.fillText('#' + s.slot, 80, 380);

  // Status tag
  const tag = s.joined ? 'IN THE NEST' : 'PREVIEW';
  ctx.font = `900 36px ${DISPLAY}`;
  const tw = ctx.measureText(tag).width + 70;
  pill(ctx, W - tw - 70, 190, tw, 70);
  ctx.fillStyle = s.joined ? '#4BE3D3' : '#FFF4EA';
  ctx.fill();
  ctx.fillStyle = '#140B20';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, W - tw - 35, 227);

  // Bottom panel
  ctx.fillStyle = 'rgba(20, 11, 32, 0.9)';
  ctx.fillRect(0, 1060, W, H - 1060);

  // X picture, only once it's found
  const ay = 1100, ar = 76;
  const av = s.avatarUrl ? await loadImage(s.avatarUrl, true) : null;
  let tx = 80;
  if (av) {
    ctx.save();
    ctx.beginPath(); ctx.arc(80 + ar, ay + ar, ar, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
    ctx.drawImage(av, 80, ay, ar * 2, ar * 2);
    ctx.restore();
    ctx.lineWidth = 8; ctx.strokeStyle = clan.shell;
    ctx.beginPath(); ctx.arc(80 + ar, ay + ar, ar, 0, Math.PI * 2); ctx.stroke();
    tx = 270;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFF4EA';
  let size = 70;
  const name = '@' + (s.handle || 'yourhandle');
  ctx.font = `900 ${size}px ${DISPLAY}`;
  while (ctx.measureText(name.toUpperCase()).width > W - 80 - tx && size > 34) { size -= 4; ctx.font = `900 ${size}px ${DISPLAY}`; }
  ctx.fillText(name.toUpperCase(), tx, ay + 86);
  ctx.font = `600 36px ${BODY}`;
  ctx.fillStyle = clan.shell === '#3A2E30' ? clan.dark : clan.shell;
  ctx.fillText(`${s.crabName.toUpperCase()} · ${clan.name.toUpperCase()}`, tx + 2, ay + 140);

  // Stats
  const stats = [['POS.', s.position ? String(s.position) : '—'], ['TASKS', `${s.tasks}/4`], ['XP', String(s.xp)]];
  const bw = 330, by = 1300, bh = 120;
  stats.forEach(([k, v], i) => {
    const bx = 80 + i * (bw + 25);
    pill(ctx, bx, by, bw, bh);
    ctx.fillStyle = i === 0 ? '#E0703C' : '#2A1A40';
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255, 210, 180, 0.35)'; ctx.stroke();
    ctx.fillStyle = i === 0 ? '#1B0C08' : '#FFF4EA';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 30px ${BODY}`;
    ctx.fillText(k, bx + 40, by + bh / 2 + 2);
    ctx.textAlign = 'right';
    ctx.font = `900 54px ${DISPLAY}`;
    ctx.fillText(v, bx + bw - 40, by + bh / 2 + 4);
  });

  // Footer line
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 28px ${BODY}`;
  ctx.fillStyle = 'rgba(255, 236, 220, 0.6)';
  ctx.fillText('HUNT. DODGE. SURVIVE.', W / 2, H - 30);
}
