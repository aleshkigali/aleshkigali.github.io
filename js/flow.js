// 数据流：一行是一天，日期后面的字一直在流。留下过什么的那天是亮的，最底下停在今天，光标在等下一行。
const Flow = (() => {
  const box = $('#flow'),
    HEX = '0123456789abcdef',
    DAY = 864e5,
    BEFORE = 5;
  let W = 0,
    H = 0,
    A,
    B,
    C,
    R,
    rows = [],
    left = 0,
    open = false;
  let cam = 0,
    goal = null,
    speed = 0,
    drag = null,
    shown = null,
    base = 0;

  const parse = s => {
    const [y, m = 1, d = 1] = s.split('.').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const write = t => {
    const d = new Date(t),
      two = n => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}.${two(d.getUTCMonth() + 1)}.${two(d.getUTCDate())}`;
  };

  // 中间空了很久的日子收成一行，两头各留几天。空得越久留得越多，但涨得很慢：一周以内不收，空 10 天留 3 天，100 天留 7 天，一年留 9 天。
  // 每次都按现有的时刻重新算，所以往空档里添一条，那几天自己就回来了。
  function fill(from, to) {
    const n = Math.round((to - from) / DAY) + 1;
    if (n < 1) return;
    const keep = Math.round(Math.log2(n)),
      fold = n - keep,
      top = n > 7 ? Math.ceil(keep / 2) : n;
    for (let i = 0; i < top; i++) rows.push({ date: write(from + i * DAY) });
    if (top === n) return;
    const s = `··· ${fold} ···`,
      pad = Math.max(0, 10 - s.length) >> 1;
    rows.push({ date: (' '.repeat(pad) + s).padEnd(10), fold });
    for (let i = top + fold; i < n; i++) rows.push({ date: write(from + i * DAY) });
  }

  function lay(g) {
    ({ W, H, A, B, C, R } = g);
    left = Math.ceil((W < 760 ? 24 : 56) / A);
    rows = [];
    box.replaceChildren();
    const now = new Date(),
      today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
      times = MOMENTS.map(m => parse(m.date)),
      last = Math.max(today, ...times);
    const days = [...new Set(times)].sort((a, b) => a - b);
    let t = days[0] - BEFORE * DAY;
    for (const day of days) {
      fill(t, day - DAY);
      t = day + DAY;
      MOMENTS.filter((m, i) => times[i] === day).forEach((m, i) => rows.push({ date: i ? '' : write(day), m }));
    }
    fill(t, last);
    rows.push({ end: true });
    rows.forEach((q, i) => {
      q.seed = (i * 7) % 251;
      q.speed = 2.5 + hash(i, 9) * 7;
      if (!q.m) return;
      const a = document.createElement('a'),
        b = document.createElement('b'),
        s = document.createElement('span');
      a.className = 'line ui';
      a.href = '#' + q.m.id;
      a.draggable = false;
      a.dataset.id = q.m.id;
      a.dataset.soft = 14;
      a.setAttribute('aria-label', `${q.m.date} ${q.m.where} ${q.m.title}`);
      s.textContent = q.m.where;
      b.textContent = q.m.title;
      a.append(s, b);
      a.style.left = (left + 13) * A + 'px';
      a.style.top = i * 2 * B - B * 0.55 + 'px';
      a.style.height = B * 2 + 'px';
      a.style.lineHeight = B * 2 + 'px';
      a.addEventListener('pointerenter', () => {
        q.hot = true;
      });
      a.addEventListener('pointerleave', () => {
        q.hot = false;
      });
      a.addEventListener('focus', () => {
        if (!drag && a.matches(':focus-visible')) goal = center(i);
      });
      box.append(a);
      q.a = a;
    });
    shown = null;
    place();
  }
  const center = i => i * 2 * B - H * 0.45,
    bottom = () => Math.max(-H * 0.3, (rows.length - 1) * 2 * B - H * 0.72);

  const api = { char: '', hot: false };
  function light(k, r, t) {
    api.char = ' ';
    api.hot = false;
    const n = r + base;
    if (n & 1) return 0;
    const q = rows[n >> 1];
    if (!q) return 0;
    const c = k - left;
    if (c < 0) return 0;
    if (q.end) {
      if (c === 0) {
        api.char = '$';
        return 0.8;
      }
      if (c === 2 && (t * 1.6) % 1 < 0.55) {
        api.char = '█';
        api.hot = true;
        return 1;
      }
      return 0;
    }
    if (c < 10) {
      if (!q.date) return 0;
      api.char = q.date[c] || ' ';
      api.hot = !!q.hot;
      return q.m ? 1 : 0.42;
    }
    if (c < 13 || q.fold) return 0;
    const K = c + t * q.speed,
      on = smooth(clamp((noise(K * 0.05, q.seed) - 0.4) / 0.16));
    if (on < 0.05) return 0;
    const wave = (Math.sin(k * 0.07 + t * 0.5) + Math.sin(r * 0.16 - t * 0.4) + Math.sin((k + r) * 0.05 + t * 0.3) + 3) / 6;
    api.char = HEX[Math.floor(hash(Math.floor(K), q.seed) * 16)];
    api.hot = !!q.hot;
    return clamp(on * (q.m ? 0.5 + wave * 0.45 : 0.07 + wave * wave * 0.62));
  }

  // 按整格走，像终端那样一格一格地翻
  function place() {
    const n = Math.round(cam / B);
    if (shown === n) return false;
    shown = base = n;
    box.style.transform = `translate3d(0, ${-n * B}px, 0)`;
    rows.forEach((q, i) => {
      if (q.a) q.a.style.visibility = (i * 2 - n) * B < 80 ? 'hidden' : '';
    }); // 不和顶上的名字叠在一起
    return true;
  }
  function step() {
    if (!open) return false;
    if (!drag) {
      if (goal !== null) {
        cam += (goal - cam) * 0.1;
        if (Math.abs(goal - cam) < 0.5) {
          cam = goal;
          goal = null;
        }
        speed = 0;
      } else {
        cam += speed;
        speed *= 0.93;
        if (Math.abs(speed) < 0.1) speed = 0;
        const over = cam < -H * 0.3 ? -H * 0.3 - cam : cam > bottom() ? bottom() - cam : 0;
        if (over) {
          cam += over * 0.16;
          speed *= 0.7;
          if (Math.abs(over) < 0.5) cam += over * 0.84;
        }
      }
    }
    return place();
  }

  addEventListener('pointerdown', e => {
    if (!open || e.button || !(e.target.id === 'draw' || box.contains(e.target))) return;
    drag = { id: e.pointerId, y: e.clientY, cam, far: 0, last: e.clientY, when: e.timeStamp };
    goal = null;
    speed = 0;
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = e.clientY - drag.y;
    drag.far = Math.max(drag.far, Math.abs(d));
    if (drag.far < 5) return;
    document.body.classList.add('dragging');
    cam = drag.cam - d;
    const gap = Math.max(8, e.timeStamp - drag.when);
    speed = Math.max(-40, Math.min(40, speed * 0.5 + ((drag.last - e.clientY) / gap) * 8));
    drag.last = e.clientY;
    drag.when = e.timeStamp;
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    if (e.timeStamp - d.when > 90) speed = 0;
    document.body.classList.remove('dragging');
    setTimeout(() => {
      if (drag === d) drag = null;
    });
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  addEventListener(
    'click',
    e => {
      if (drag?.far >= 5) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );

  return Object.assign(api, {
    lay,
    light,
    step,
    get moving() {
      return open && (!!drag || goal !== null || speed !== 0);
    },
    wheel(d) {
      goal = null;
      cam = Math.max(-H * 0.3, Math.min(bottom() + 30, cam + d));
    },
    hop(n) {
      const at = (goal ?? cam) + H * 0.45,
        list = rows.map((q, i) => (q.m ? i * 2 * B : null)).filter(v => v !== null),
        to = n > 0 ? list.find(v => v > at + 4) : list.findLast(v => v < at - 4);
      goal = to === undefined ? (n > 0 ? bottom() : -H * 0.1) : to - H * 0.45;
    },
    // 从某一天退出来就停在那天；从封面进来，日子从头一路刷到今天
    aim(id) {
      const i = rows.findIndex(q => q.m?.id === id);
      speed = 0;
      if (i >= 0 || STILL) {
        goal = null;
        cam = i >= 0 ? center(i) : bottom();
      } else {
        cam = center(rows.findIndex(q => q.m));
        goal = bottom();
      }
      place();
    },
    show(yes, id) {
      open = yes;
      box.querySelectorAll('.ui').forEach(e => {
        e.classList.toggle('off', !yes);
        if (id !== undefined) e.toggleAttribute('data-on', e.dataset.id === id);
      });
      rows.forEach(q => {
        q.hot = false;
      });
    },
  });
})();
