// 封面：疏疏的一片字，慢慢起伏，会躲开鼠标，点一下荡一圈。底下有只老鼠路过。
const Cover = (() => {
  const SET = ' .·:-=+*#',
    CW = 10,
    CH = 16,
    MOUSE = '~(  )8:>';
  let W,
    H,
    C,
    R,
    heat,
    t = 0,
    mx = -999,
    my = -999,
    rings = [],
    run = -12,
    squeak = null;
  const mouseX = () => run * CW,
    mouseY = () => H - 26;
  function size(w, h) {
    W = w;
    H = h;
    C = Math.ceil(W / CW);
    R = Math.ceil(H / CH);
    heat = new Float32Array(C * R);
  }
  function frame(x, look, old, m, ox, oy) {
    // m < 1 时正在换色：离点的地方近的先换
    const far = Math.hypot(W, H) + 200;
    const pick = (px, py) => (m >= 1 || m * far > Math.hypot(px - ox, py - oy) ? look : old);
    x.globalAlpha = 1;
    x.fillStyle = `rgb(${(m >= 1 ? look : old).bg})`;
    x.fillRect(0, 0, W, H);
    if (m < 1) {
      x.fillStyle = `rgb(${look.bg})`;
      x.beginPath();
      x.arc(ox, oy, m * far, 0, 7);
      x.fill();
    }
    x.font = `13px ${FONT}`;
    x.textBaseline = 'top';
    let color = '';
    for (let r = 0; r < R; r++)
      for (let k = 0; k < C; k++) {
        const i = r * C + k,
          px = k * CW,
          py = r * CH,
          v = (Math.sin(k * 0.13 + t * 0.7) + Math.sin(r * 0.27 - t * 0.5) + Math.sin((k + r) * 0.09 + t * 0.35) + 3) / 6;
        const dx = px - mx,
          dy = py - my,
          d = Math.sqrt(dx * dx + dy * dy);
        let sx = 0,
          sy = 0;
        if (d < 90) {
          const p = (90 - d) / 90;
          heat[i] = Math.max(heat[i], p);
          sx = (dx / (d || 1)) * p * 16;
          sy = (dy / (d || 1)) * p * 16;
        }
        for (const q of rings) if (Math.abs(Math.hypot(px - q.x, py - q.y) - q.r) < 16) heat[i] = 1;
        const h = (heat[i] *= 0.93),
          ch = SET[Math.min(SET.length - 1, Math.floor((v * 0.75 + h * 0.4) * SET.length))];
        if (ch === ' ') continue;
        const l = pick(px, py),
          c = h > 0.12 ? l.hot : l.mid;
        if (c !== color) x.fillStyle = color = c;
        x.globalAlpha = Math.min(1, 0.22 + v * 0.4 + h);
        x.fillText(ch, px + sx, py + sy);
      }
    x.globalAlpha = 1;
    x.fillStyle = look.hot;
    x.font = `500 14px ${FONT}`;
    x.fillText(MOUSE, mouseX(), mouseY());
    for (const q of rings) q.r += 11;
    rings = rings.filter(q => q.r < Math.max(W, H) * 1.2);
  }
  return {
    size,
    frame,
    step(dt) {
      t += 0.05 * dt;
      run += 0.35 * dt;
      if (run > C + 30) run = -14;
    },
    move(x, y) {
      mx = x;
      my = y;
    },
    leave() {
      mx = my = -999;
    },
    still() {
      run = 30;
    },
    down(x, y) {
      rings.push({ x, y, r: 0 });
      if (Math.abs(y - mouseY() - 8) < 24 && Math.abs(x - mouseX() - 30) < 55) {
        run += 14;
        dispatchEvent(new Event('squeak'));
      }
    },
  };
})();
