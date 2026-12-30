// 点一下照片放出来的特效。加一个新的：在 Effects 里写个名字，再到 moments.js 那条的 fx 填上它。
// s 是照片那边递过来的：x 画布，put 写一个字，cells 每个字（位置、颜色、明暗 n），box 照片在哪，A、B 一个字的宽和高，t 时间。
// 每个特效返回一串函数，每一帧各叫一次，返回 false 就算放完。
const Effects = (() => {
  // 每张都有的：一圈波纹把字推开
  const ring = (s, px, py) => {
    const { x, put, BG } = s;
    let r = 0,
      a = 1;
    return [
      () => {
        r += 8;
        a *= 0.965;
        for (const e of s.cells) {
          const dx = e.x - px,
            dy = e.y - py,
            d = Math.sqrt(dx * dx + dy * dy),
            q = 1 - Math.abs(d - r) / 22;
          if (q <= 0 || d < 2) continue;
          const f = q * a,
            warm = e.ink.map((v, i) => Math.round(v + ([255, 190, 140][i] - v) * f * 0.8));
          x.globalAlpha = f;
          x.fillStyle = BG;
          x.fillRect(e.x, e.y, s.A + 0.4, s.B + 0.4);
          put(`rgb(${warm})`, e.ch === ' ' ? '.' : e.ch, e.x + (dx / d) * f * 13, e.y + (dy / d) * f * 13);
        }
        return a > 0.05;
      },
    ];
  };

  // 屋顶：惊起一群鸟
  const birds = (s, px, py) =>
    Array.from({ length: 22 }, () => {
      let X = px + rnd(-45, 45),
        Y = py + rnd(-20, 20),
        vy = rnd(-3.4, -0.8),
        a = 1.3;
      const vx = rnd(-4, 4),
        q = rnd(0, 9);
      return () => {
        X += vx;
        Y += vy;
        vy -= 0.025;
        a -= 0.009;
        s.x.font = `700 15px ${FONT}`;
        const wing = Math.sin(s.t * 9 + q) > 0 ? 'v' : '^';
        s.put(s.BG, wing, X + 1, Y + 1, clamp(a));
        s.put('#fffaf0', wing, X, Y, clamp(a));
        return a > 0;
      };
    });

  // 拱门：飘起几个音符
  const notes = (s, px, py) =>
    Array.from({ length: 9 }, () => {
      const X = px + rnd(-30, 30),
        q = rnd(0, 9);
      let Y = py - rnd(0, 20),
        a = 1.3;
      return () => {
        Y -= 1.3;
        a -= 0.011;
        s.x.font = `600 19px ${FONT}`;
        s.put('#ffe2a0', q > 4.5 ? '♪' : '♫', X + Math.sin(q + s.t * 2) * 11, Y, clamp(a));
        return a > 0;
      };
    });

  // 街：暗处的窗户由近到远亮起来，再熄掉
  const windows = (s, px, py) => {
    const { x, put, cells, box } = s,
      lit = [];
    for (let j = 0; j < 2600 && lit.length < 60; j++) {
      const e = cells[Math.floor(Math.random() * cells.length)],
        v = (e.y - box.y) / box.h;
      if (e.n >= 0.33 || v <= 0.17 || v >= 0.76) continue;
      const wait = Math.hypot(e.x - px, e.y - py) / 11 + rnd(0, 16);
      lit.push({ e, wait, w: Math.random() < 0.5 ? 1 : 2, h: Math.random() < 0.5 ? 2 : 3 });
    }
    let n = 0;
    return [
      () => {
        n++;
        let on = false;
        for (const { e, wait, w, h } of lit) {
          const g = n - wait;
          if (g < 0) {
            on = true;
            continue;
          }
          const a = Math.min(1, g / 7) * clamp((230 - g) / 50);
          if (a <= 0) continue;
          on = true;
          for (let i = 0; i < w; i++)
            for (let j = 0; j < h; j++) {
              const X = e.x + i * s.A,
                Y = e.y + j * s.B;
              x.globalAlpha = a * 0.6;
              x.fillStyle = '#b8741f';
              x.fillRect(X, Y, s.A + 0.5, s.B + 0.5);
              put('#ffd985', '#', X, Y, a);
            }
        }
        return on;
      },
    ];
  };

  // 小巷：天上过一架飞机，尾迹只画在天空里
  const plane = (s, px, py) => {
    const { x, put, cellAt, box } = s;
    let y = py;
    while (y > 0 && !(cellAt(px, y)?.n > 0.7)) y -= s.B;
    if (y <= 0) {
      px = box.x + box.w * 0.5;
      y = s.H * 0.3;
    }
    const trail = [];
    let X = px - box.w * 0.3,
      Y = y + box.w * 0.12,
      a = 1;
    return [
      () => {
        if (X < box.x + box.w) {
          X += 3.1;
          Y -= 1.25;
          trail.push([X, Y]);
        } else a -= 0.012;
        trail.forEach(([p, q], i) => {
          const sky = cellAt(p, q);
          if (!sky || sky.n < 0.5) return;
          const n = trail.length - i,
            wide = Math.min(1, n / 45),
            alpha = Math.max(0, a) * (1 - (n / trail.length) * 0.45);
          if (n < 7) {
            if (n === 1) put('#2b1c1a', '✈\uFE0E', p - 4, q - 6, alpha);
            return;
          }
          x.globalAlpha = alpha * 0.8;
          x.fillStyle = '#fff';
          x.fillRect(p - 1.6, q - 1 - wide * 2.2 + Math.sin(i * 0.35) * wide, 3.6, 1.6 + wide * 4.2);
        });
        return a > 0;
      },
    ];
  };

  // 巴黎：铁塔亮灯。轮廓是 [高度, 半宽]，都是占照片的比例
  const TOWER = [
    [0.24, 0.0012],
    [0.292, 0.004],
    [0.302, 0.0115],
    [0.325, 0.0095],
    [0.4, 0.011],
    [0.5, 0.016],
    [0.555, 0.0235],
    [0.568, 0.03],
    [0.6, 0.029],
    [0.648, 0.035],
  ];
  function inTower(X, Y) {
    if (Y < 0.24 || Y > 0.648) return false;
    let i = 1;
    while (TOWER[i][0] < Y) i++;
    const [a, p] = TOWER[i - 1],
      [b, q] = TOWER[i];
    return Math.abs(X - (0.629 + (Y - 0.24) * 0.0145)) < p + ((q - p) * (Y - a)) / (b - a) + 0.002;
  }
  const tower = s => {
    const { x, put, box } = s;
    const it = s.cells.filter(e => inTower((e.x - box.x + s.A / 2) / box.w, (e.y - box.y + s.B / 2) / box.h));
    let g = 1;
    return [
      () => {
        g *= 0.99;
        for (const e of it) {
          put('#ffc451', e.ch === ' ' ? '+' : e.ch, e.x, e.y, g);
          if (Math.random() >= g * 0.22) continue;
          x.globalAlpha = 1;
          x.fillStyle = '#fff3c4';
          x.fillRect(e.x, e.y, s.A, s.B * 0.8);
        }
        return g > 0.06;
      },
    ];
  };

  return { ring, birds, notes, windows, plane, tower };
})();
