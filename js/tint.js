// 封面和“全部”的颜色。一种颜色只要三样：底、最深的字、一点亮色，中间的深浅自己算。
const TINTS = [
  { name: '夜', bg: '#0f0e11', fg: '#d8cfc4', hot: '#f0997b' },
  { name: '纸', bg: '#f1ede4', fg: '#2e2a22', hot: '#c8532b' },
  { name: '海', bg: '#0b1722', fg: '#a9d3d6', hot: '#f2b66d' },
  { name: '苔', bg: '#10170f', fg: '#bccb9e', hot: '#e9a15b' },
  { name: '酒', bg: '#1c0f14', fg: '#e3b3a6', hot: '#f3c26b' },
];
const Tint = (() => {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
    mix = (a, b, m) => a.map((v, i) => Math.round(v + (b[i] - v) * m));
  const css = c => `rgb(${c})`,
    box = $('#tint');
  let i = 0;
  try {
    i = Math.max(
      0,
      TINTS.findIndex(t => t.name === localStorage.getItem('tint')),
    );
  } catch {}
  const look = t => {
    const a = rgb(t.bg),
      b = rgb(t.fg);
    return {
      bg: a,
      hot: t.hot,
      mid: css(mix(a, b, 0.62)),
      ink: [0.09, 0.15, 0.22, 0.31, 0.42, 0.54, 0.68].map(m => css(mix(a, b, m))),
    };
  };
  function dress(on) {
    // 时刻页有自己的颜色，封面和“全部”才穿这一身
    const t = TINTS[i],
      a = rgb(t.bg),
      b = rgb(t.fg),
      s = document.body.style;
    for (const [k, v] of Object.entries({
      '--ink': css(mix(a, b, 0.96)),
      '--sub': css(mix(a, b, 0.6)),
      '--line': css(mix(a, b, 0.24)),
      '--hot': t.hot,
      '--paper': t.bg,
    }))
      on ? s.setProperty(k, v) : s.removeProperty(k);
    box.querySelectorAll('button').forEach((e, j) => e.setAttribute('aria-pressed', j === i));
  }
  TINTS.forEach((t, j) => {
    const e = document.createElement('button');
    e.type = 'button';
    e.title = t.name;
    e.setAttribute('aria-label', `换成${t.name}色`);
    e.style.background = `linear-gradient(135deg, ${t.bg} 50%, ${t.fg} 50%)`;
    e.addEventListener('click', q => {
      if (i === j) return;
      i = j;
      try {
        localStorage.setItem('tint', t.name);
      } catch {}
      dress(true);
      const b = e.getBoundingClientRect();
      Draw.tint(look(t), q.clientX || b.left, q.clientY || b.top);
    });
    box.append(e);
  });
  return {
    dress,
    get look() {
      return look(TINTS[i]);
    },
  };
})();
