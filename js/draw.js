// 画出来的场景：先给每个格子算一个明暗，再挑一个差不多深浅的字填进去。
const Draw = (() => {
  const canvas = $('#draw'),
    x = canvas.getContext('2d', { alpha: false });
  let W,
    H,
    A,
    B,
    C,
    R,
    heat,
    mask,
    t = 0;
  let scene = 'cover',
    from = 'cover',
    mix = 1,
    ox = 0,
    oy = 0,
    mx = -999,
    my = -999,
    rings = [];
  let zoom = 0,
    zoomTo = 0.45;

  const LOOK = {
    sun: { bg: [28, 15, 24], hot: '#f0997b', ink: ['#43223a', '#6b2f48', '#99434e', '#c9624c', '#ec8e4e', '#fbbd6b', '#fff0c4'] },
    earth: { bg: [7, 9, 16], hot: '#f0997b', ink: ['#17203a', '#22355c', '#2f5680', '#4c84a0', '#86b4b8', '#cfdccb', '#fff3d6'] },
  };

  // 每个场景：u、v 是以屏高为 1 的位置，k、r 是第几列第几行，返回 0 到 1 的明暗。
  const LIGHT = {
    flow: (u, v, k, r) => Flow.light(k, r, t),

    sun(u, v) {
      const horizon = 0.57,
        cx = (W / H) * (W < 760 ? 0.5 : 0.68),
        cy = horizon - 0.075 + Math.sin(t * 0.25) * 0.018;
      if (v < horizon) {
        const d = Math.hypot(u - cx, v - cy);
        if (d < 0.125) return 0.9 + 0.1 * noise(u * 30, v * 30);
        const cloud = fbm(u * 1.7 + t * 0.02, v * 8, 5);
        return clamp(0.12 + 0.62 * Math.exp(-d * 2.6) + (cloud - 0.47) * (0.5 + Math.exp(-d * 2) * 1.1) - (horizon - v) * 0.12);
      }
      const y = v - horizon + 0.012,
        z = 0.15 / y,
        wx = (u - cx) * z;
      const wave = fbm(wx * 5 + t * 0.12, z * 7 + t * 0.5, 3) + 0.17 * Math.sin(z * 16 + t * 1.4 + noise(wx * 3, z * 2) * 5);
      const path = Math.exp(-Math.pow((u - cx) / (0.13 + y * 0.6), 2));
      return clamp(0.1 + 0.34 * clamp(wave - 0.22) + path * Math.pow(clamp(wave * 1.35), 2.1) * (1.5 - y * 1.9));
    },

    earth(u, v, k, r) {
      const near = Math.pow(1 - zoom, 3),
        cx = (W / H) * (W < 760 ? 0.5 : 0.64),
        cy = 0.47 + near * 2.4,
        rad = 0.085 + near * 2.75;
      const a = (u - cx) / rad,
        b = (v - cy) / rad,
        d = a * a + b * b;
      if (d < 1) {
        const z = Math.sqrt(1 - d),
          day = clamp(a * -0.55 + b * -0.5 + z * 0.55);
        const la = (a / (z + 0.5)) * 2.1 + t * 0.02,
          lo = (b / (z + 0.5)) * 2.1;
        const land = clamp((fbm(la + 3, lo + 3, 6) - 0.47) * 14),
          cloud = clamp((fbm(la * 2.2 + t * 0.05 + 40, lo * 3.4, 5) - 0.5) * 3.2);
        const city = day < 0.3 && noise(la * 26, lo * 26) > 0.74 ? land * 0.75 * (1 - day * 3.3) : 0;
        return clamp(
          0.07 + day * (0.26 + land * (0.3 + fbm(la * 7, lo * 7, 3) * 0.35) + cloud * 0.75) + city + Math.pow(1 - z, 3) * 0.3,
        );
      }
      const star = hash(k * 7 + r, r * 13 + k * 3),
        band = Math.exp(-Math.pow((v - 0.75 + u * 0.4) / 0.16, 2)) * fbm(u * 4, v * 4, 4) * 0.4 * zoom;
      return clamp(
        Math.exp(-(Math.sqrt(d) - 1) * 14) * 0.4 +
          band +
          (star > 0.984 ? 0.35 + 0.5 * Math.sin(t * (1 + star * 3) + star * 4000) ** 2 : 0),
      );
    },
  };

  // 换色：旧颜色留一份当“上一页”，新颜色照样从点的地方漫过去
  const skin = look => {
    LOOK.cover = LOOK.flow = look;
  };

  function size() {
    const d = Math.min(2, devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    canvas.width = W * d;
    canvas.height = H * d;
    x.setTransform(d, 0, 0, d, 0, 0);
    B = Math.max(9, Math.sqrt((W * H) / (17000 * 0.6)));
    x.font = `${B}px ${FONT}`;
    x.textBaseline = 'top';
    A = x.measureText('0000000000').width / 10;
    C = Math.ceil(W / A);
    R = Math.ceil(H / B);
    heat = new Float32Array(C * R);
    mask = new Float32Array(C * R);
    Cover.size(W, H);
    if (STILL) Cover.still();
    holes();
  }

  // 有字的地方，画面让开。
  function holes() {
    mask.fill(1);
    for (const el of document.querySelectorAll('.ui:not(.off)')) {
      const b = el.getBoundingClientRect(),
        soft = +el.dataset.soft || 70,
        pad = soft < 70 ? 3 : 14;
      const far = pad + soft,
        k0 = Math.max(0, Math.floor((b.left - far) / A)),
        k1 = Math.min(C - 1, Math.ceil((b.right + far) / A)),
        r0 = Math.max(0, Math.floor((b.top - far) / B)),
        r1 = Math.min(R - 1, Math.ceil((b.bottom + far) / B));
      for (let r = r0; r <= r1; r++)
        for (let k = k0; k <= k1; k++) {
          const dx = Math.max(b.left - pad - k * A, 0, k * A - b.right - pad),
            dy = Math.max(b.top - pad - r * B, 0, r * B - b.bottom - pad);
          mask[r * C + k] = Math.min(mask[r * C + k], clamp(Math.hypot(dx, dy) / soft));
        }
    }
  }

  function frame() {
    if (scene === 'cover') return Cover.frame(x, LOOK.cover, LOOK.before || LOOK.cover, mix, ox, oy);
    const a = LOOK[from],
      b = LOOK[scene],
      m0 = smooth(clamp(mix)),
      reach = Math.hypot(W, H) + 260;
    x.globalAlpha = 1;
    x.fillStyle = `rgb(${a.bg.map((q, i) => Math.round(q + (b.bg[i] - q) * m0))})`;
    x.fillRect(0, 0, W, H);
    x.font = `${B}px ${FONT}`;
    x.textBaseline = 'top';
    let color = '',
      run = '',
      rx = 0,
      ry = 0;
    const flush = () => {
      if (run) x.fillText(run, rx, ry);
      run = '';
    };
    for (let r = 0; r < R; r++) {
      flush();
      for (let k = 0; k < C; k++) {
        const i = r * C + k,
          px = k * A,
          py = r * B,
          u = px / H,
          v = py / H;
        let l,
          look = b,
          name = scene;
        if (mix < 1) {
          const m = clamp((mix * reach - Math.hypot(px - ox, py - oy)) / 260);
          l =
            m <= 0
              ? LIGHT[from](u, v, k, r)
              : m >= 1
                ? LIGHT[scene](u, v, k, r)
                : LIGHT[from](u, v, k, r) * (1 - m) + LIGHT[scene](u, v, k, r) * m;
          if (m < 0.5) {
            look = a;
            name = from;
          }
          if (m > 0 && m < 1) heat[i] = Math.max(heat[i], Math.sin(m * Math.PI) * 0.75);
        } else l = LIGHT[scene](u, v, k, r);
        let sx = 0,
          sy = 0;
        const dx = px - mx,
          dy = py - my,
          d = Math.sqrt(dx * dx + dy * dy);
        if (d < 110) {
          const p = 1 - d / 110;
          heat[i] = Math.max(heat[i], p * 0.8);
          sx = (dx / (d || 1)) * p * 18;
          sy = (dy / (d || 1)) * p * 18;
        }
        for (const q of rings) {
          const e = Math.abs(Math.hypot(px - q.x, py - q.y) - q.r);
          if (e < 16) heat[i] = Math.max(heat[i], q.a * (1 - e / 16));
        }
        heat[i] *= 0.9;
        l = clamp(l + heat[i] * 0.3) * mask[i];
        const data = name === 'flow' || (name === 'before' && scene === 'flow'),
          g = data ? (l > 0.04 ? Flow.char : ' ') : glyph(Math.pow(l, 0.85));
        if (g === ' ') {
          if (run) run += ' ';
          continue;
        }
        const c = heat[i] * mask[i] > 0.3 || (data && Flow.hot) ? look.hot : look.ink[Math.min(6, Math.floor(l * 7))];
        if (c !== color) {
          flush();
          x.fillStyle = color = c;
        }
        if (sx || sy) {
          flush();
          x.fillText(g, px + sx, py + sy);
        } else {
          if (!run) {
            rx = px;
            ry = py;
          }
          run += g;
        }
      }
    }
    flush();
    for (const q of rings) {
      q.r += 12;
      q.a *= 0.965;
    }
    rings = rings.filter(q => q.a > 0.06);
  }

  return {
    canvas,
    size,
    holes,
    frame,
    step(dt) {
      t += 0.05 * dt;
      if (scene === 'cover') Cover.step(dt);
      if (mix < 1) mix = Math.min(1, mix + 0.032 * dt);
      zoom += (zoomTo - zoom) * 0.05;
      if (scene === 'flow' && Flow.step()) holes();
      frame();
    },
    // wave 为真时，新画面从 (px, py) 漫过去；否则直接换。
    show(name, wave, px, py) {
      from = wave ? scene : name;
      scene = name;
      mix = wave && !STILL ? 0 : 1;
      ox = px;
      oy = py;
      rings = [];
      if (name === 'earth') {
        zoom = STILL ? 0.45 : 0;
        zoomTo = 0.45;
      }
      if (!wave) heat.fill(0);
    },
    get grid() {
      return { W, H, A, B, C, R };
    },
    skin,
    tint(look, px, py) {
      LOOK.before = LOOK.cover;
      LIGHT.before = LIGHT[scene];
      skin(look);
      from = 'before';
      mix = STILL ? 1 : 0;
      ox = px;
      oy = py;
      if (STILL) frame();
    },
    move(px, py) {
      mx = px;
      my = py;
      Cover.move(px, py);
    },
    leave() {
      mx = my = -999;
      Cover.leave();
    },
    down(px, py) {
      if (scene === 'cover') Cover.down(px, py);
      else rings.push({ x: px, y: py, r: 0, a: 1 });
    },
    up() {},
    wheel(dy, dx) {
      if (scene === 'flow') Flow.wheel(dy);
      if (scene === 'earth') zoomTo = clamp(zoomTo + dy * 0.0012);
    },
  };
})();
