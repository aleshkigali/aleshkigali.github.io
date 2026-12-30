// 照片：用它自己的颜色填成字，鼠标划过露出原来的照片，点一下各有各的特效。
const Photo = (() => {
  const canvas = $('#photo'),
    x = canvas.getContext('2d');
  const layer = () => {
    const c = document.createElement('canvas');
    return [c, c.getContext('2d')];
  };
  const [text, tx] = layer(),
    [real, rx] = layer(),
    [lens, lx] = layer();
  const HOLD = 320,
    BG = '#0d0b0e',
    cache = {};
  let W = 0,
    H = 0,
    A,
    B = 8.4,
    C,
    R,
    img,
    fx,
    box,
    cells = [],
    grid = [],
    effects = [],
    t = 0;
  let mx = -999,
    my = -999,
    cx = 0,
    cy = 0,
    rad = 0,
    downAt = 0,
    open = false;

  function load(name) {
    return (cache[name] ||= new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => {
        delete cache[name];
        no(new Error(name));
      };
      i.src = `photos/${name}.jpg`;
    }));
  }

  function size() {
    const d = Math.min(2, devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    for (const c of [canvas, text, real, lens]) {
      c.width = W * d;
      c.height = H * d;
      c.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
    }
    if (img) build();
  }

  function place() {
    const ratio = img.width / img.height;
    if (W < 760) {
      const w = W,
        h = w / ratio;
      return { x: 0, y: h > H * 0.68 ? 0 : 50, w, h };
    }
    const left = 440,
      room = W - left;
    let h = H,
      w = h * ratio;
    if (w > room) {
      w = room;
      h = w / ratio;
      if (h < H) {
        h = H;
        w = h * ratio;
      }
    }
    return { x: left + Math.max(0, (room - w) / 2), y: (H - h) / 2, w, h };
  }

  function build() {
    box = place();
    rx.clearRect(0, 0, W, H);
    rx.drawImage(img, box.x, box.y, box.w, box.h);
    tx.font = `600 ${B}px ${FONT}`;
    tx.textBaseline = 'top';
    A = tx.measureText('0000000000').width / 10;
    C = Math.ceil(W / A);
    R = Math.ceil(H / B);
    const [s, g] = layer();
    s.width = C;
    s.height = R;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, box.x / A, box.y / B, box.w / A, box.h / B);
    const d = g.getImageData(0, 0, C, R).data,
      k0 = Math.ceil(box.x / A),
      k1 = Math.min(C - 1, Math.floor((box.x + box.w) / A) - 1),
      r1 = Math.min(R - 1, Math.floor((box.y + box.h) / B) - 1),
      r0 = Math.max(0, Math.ceil(box.y / B));
    const lum = new Float32Array(C * R),
      sorted = [];
    for (let r = r0; r <= r1; r++)
      for (let k = k0; k <= k1; k++) {
        const i = r * C + k;
        lum[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
        sorted.push(lum[i]);
      }
    sorted.sort((a, b) => a - b);
    const lo = sorted[Math.floor(sorted.length * 0.01)],
      hi = sorted[Math.floor(sorted.length * 0.99)];
    cells = [];
    grid = new Array(C * R);
    tx.globalAlpha = 1;
    tx.fillStyle = BG;
    tx.fillRect(0, 0, W, H);
    for (let r = 0; r < R; r++)
      for (let k = 0; k < C; k++) {
        // 照片边上的字一点点散进黑里
        const out = Math.max(k0 - k, k - k1, r0 - r, r - r1, 0),
          fade = Math.exp(-out / 9);
        if (out && Math.random() > fade * 0.8) continue;
        const kk = Math.max(k0, Math.min(k1, k < k0 ? k0 + (out % 7) : k > k1 ? k1 - (out % 7) : k)),
          rr = Math.max(r0, Math.min(r1, r)),
          i = rr * C + kk;
        const at = (a, b) => lum[Math.max(r0, Math.min(r1, rr + a)) * C + Math.max(k0, Math.min(k1, kk + b))];
        const n = clamp((lum[i] - lo) / (hi - lo || 1));
        const gx = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1);
        const gy = (at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1)) * 0.8;
        let l = clamp(0.1 + Math.pow(n, 0.72) * 0.72 + (lum[i] - (at(-1, 0) + at(1, 0) + at(0, -1) + at(0, 1)) / 4) * 1.6),
          ch = glyph(l);
        if (Math.hypot(gx, gy) > 0.34) {
          // 轮廓用斜线、竖线描
          const deg = ((Math.atan2(gy, gx) * 180) / Math.PI + 180) % 180;
          ch = deg < 22 || deg > 158 ? '|' : deg < 68 ? '/' : deg < 112 ? (gy > 0 ? '_' : '-') : '\\';
          l = Math.max(l, 0.5);
        }
        const c = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]],
          mean = (c[0] + c[1] + c[2]) / 3,
          top = Math.max(...c, 1),
          lift = Math.max(top, 34 + Math.sqrt(n) * 225) / top;
        const ink = c.map(e => Math.round(Math.max(0, Math.min(255, (mean + (e - mean) * 1.25) * lift))));
        const cell = { x: k * A, y: r * B, c, ink, l, ch, n };
        if (out) {
          tx.globalAlpha = fade;
          tx.fillStyle = `rgb(${ink})`;
          if (ch !== ' ') tx.fillText(ch, cell.x, cell.y);
        } else {
          paint(cell, ch);
          cells.push(cell);
          grid[r * C + k] = cell;
        }
      }
    tx.globalAlpha = 1;
  }

  function paint(e, ch) {
    tx.globalAlpha = 1;
    tx.fillStyle = BG;
    tx.fillRect(e.x, e.y, A + 0.2, B + 0.2);
    tx.globalAlpha = 0.5;
    tx.fillStyle = `rgb(${e.c})`;
    tx.fillRect(e.x, e.y, A + 0.6, B + 0.6);
    tx.globalAlpha = 1;
    tx.fillStyle = `rgb(${e.ink})`;
    if (ch !== ' ') tx.fillText(ch, e.x, e.y);
  }

  const put = (color, ch, px, py, alpha = 1) => {
    x.globalAlpha = alpha;
    x.fillStyle = color;
    x.fillText(ch, px, py);
  };
  const cellAt = (px, py) => grid[Math.floor(py / B) * C + Math.floor(px / A)];
  // 交给特效用的：画布、每个字、照片的位置。值会变，所以现取。
  const stage = {
    x,
    put,
    cellAt,
    BG,
    get cells() {
      return cells;
    },
    get box() {
      return box;
    },
    get A() {
      return A;
    },
    get B() {
      return B;
    },
    get H() {
      return H;
    },
    get t() {
      return t;
    },
  };

  function frame() {
    x.globalAlpha = 1;
    x.clearRect(0, 0, W, H);
    x.drawImage(text, 0, 0, W, H);
    if (rad > 4) {
      lx.globalCompositeOperation = 'source-over';
      lx.clearRect(0, 0, W, H);
      lx.drawImage(real, 0, 0, W, H);
      lx.globalCompositeOperation = 'destination-in';
      const g = lx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, '#000');
      g.addColorStop(0.62, '#000');
      g.addColorStop(1, '#0000');
      lx.fillStyle = g;
      lx.fillRect(0, 0, W, H);
      x.drawImage(lens, 0, 0, W, H);
    }
    x.textBaseline = 'top';
    effects = effects.filter(go => {
      x.font = `600 ${B}px ${FONT}`;
      return go();
    });
    x.globalAlpha = 1;
  }

  return {
    canvas,
    load,
    size,
    frame,
    async show(m) {
      const next = await load(m.photo);
      return () => {
        img = next;
        fx = m.fx;
        effects = [];
        rad = 0;
        downAt = 0;
        open = false;
        build();
        frame();
      };
    },
    step() {
      t += 0.05;
      for (let j = 0; j < 130; j++) {
        const e = cells[Math.floor(Math.random() * cells.length)];
        if (e && e.l > 0.12) paint(e, Math.random() < 0.5 ? e.ch : glyph(clamp(e.l + rnd(-0.08, 0.08))));
      }
      // 按住：字一直化开，直到整张原图露出来；松手再合上
      const over = mx >= box.x - 30 && my <= box.y + box.h,
        all = open || (downAt && performance.now() - downAt > HOLD);
      const goal = all ? Math.hypot(W, H) * 1.7 : over ? 115 : 0;
      rad += (goal - rad) * (all ? 0.045 : rad > 200 ? 0.09 : 0.16);
      if (over && !all) {
        cx += (mx - cx) * 0.35;
        cy += (my - cy) * 0.35;
      }
      frame();
    },
    move(px, py) {
      if (rad < 4) {
        cx = px;
        cy = py;
      }
      mx = px;
      my = py;
    },
    leave() {
      mx = my = -999;
      downAt = 0;
    },
    get open() {
      return open;
    },
    reveal(yes) {
      open = yes;
      if (yes) {
        cx = box.x + box.w / 2;
        cy = H / 2;
      }
      if (STILL) {
        rad = yes ? 9999 : 0;
        frame();
      }
    },
    down(px, py) {
      if (px < box.x - 20 || py > box.y + box.h) return;
      downAt = performance.now();
    },
    up(px, py) {
      const held = performance.now() - downAt;
      if (!downAt) return;
      downAt = 0;
      if (held > HOLD) return;
      effects.push(...Effects.ring(stage, px, py), ...(Effects[fx]?.(stage, px, py) ?? []));
      if (effects.length > 160) effects.splice(0, effects.length - 160);
    },
    wheel() {},
  };
})();
