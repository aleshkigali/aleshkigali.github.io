// 换页：地址栏的 # 决定在哪一页，新的一页从点的地方漫开。
const under = $('#under'),
  ux = under.getContext('2d');
const ALL = { id: 'all', draw: 'flow' };
let now = null,
  engine = Draw,
  token = 0,
  at = [innerWidth / 2, innerHeight / 2],
  last = 0;

// 封面的小卡片：只列最近 7 页，更早的去“全部”里找；停在哪个上面就说一句它是哪儿的
$('#blog h1').textContent = $('#home a').textContent = SITE.title;
$('#foot span').textContent = SITE.foot;
const hint = MOMENTS.length > 7 ? `最近 7 页，一共 ${MOMENTS.length} 页` : `${MOMENTS.length} 页，点一个进去`;
$('#post').textContent = hint;
MOMENTS.slice(-7).forEach(m => {
  const a = document.createElement('a');
  a.href = '#' + m.id;
  a.dataset.id = m.id;
  a.textContent = m.name || m.title;
  a.setAttribute('aria-label', m.title);
  const tell = () => {
      $('#post').textContent = `${m.where}\n${m.date}`;
    },
    hush = () => {
      $('#post').textContent = hint;
    };
  a.addEventListener('pointerenter', tell);
  a.addEventListener('focus', tell);
  a.addEventListener('pointerleave', hush);
  a.addEventListener('blur', hush);
  $('#list').append(a);
});
addEventListener('squeak', () => {
  $('#post').textContent = '吱。';
});

function fill(m) {
  $('#cap .where').textContent = m.where;
  $('#cap .date').textContent = m.date;
  $('#cap h2').textContent = m.title;
  $('#cap p').textContent = m.text;
  $('#hold').hidden = !m.photo;
  $('#hold').setAttribute('aria-pressed', false);
}

async function go() {
  const mine = ++token,
    id = decodeURIComponent(location.hash.slice(1)),
    m = id === 'all' ? ALL : MOMENTS.find(q => q.id === id) || null,
    [px, py] = at;
  if (now !== null && now === (m ? m.id : '')) return;
  let ready;
  if (m?.photo) {
    try {
      ready = await Photo.show(m);
    } catch {
      location.hash = '';
      return;
    }
    if (mine !== token) return;
  }
  const first = now === null,
    was = now,
    next = m?.photo ? Photo : Draw,
    wave = !first && next === Draw && engine === Draw && !!was && !!m;
  now = m ? m.id : '';
  if (!wave) {
    under.width = engine.canvas.width;
    under.height = engine.canvas.height;
    if (!first) ux.drawImage(engine.canvas, 0, 0);
  }
  document.querySelectorAll('.ui').forEach(e => e.classList.add('off'));
  const plain = !m || m === ALL;
  document.body.classList.toggle('dark', !plain);
  Tint.dress(plain);
  if (m === ALL) Flow.aim(was);
  if (ready) ready();
  else {
    Draw.show(m ? m.draw : 'cover', wave, px, py);
    Draw.holes();
  }
  if (!wave) {
    engine.leave();
    next.canvas.hidden = false;
    if (next !== engine) engine.canvas.hidden = true;
    engine = next;
    engine.frame();
    if (!first && !STILL) {
      const far = Math.hypot(innerWidth, innerHeight);
      next.canvas.animate([{ clipPath: `circle(0px at ${px}px ${py}px)` }, { clipPath: `circle(${far}px at ${px}px ${py}px)` }], {
        duration: 1000,
        easing: 'cubic-bezier(.45,0,.3,1)',
      });
    }
  }
  setTimeout(
    () => {
      if (mine !== token) return;
      const one = m && m !== ALL;
      if (one) fill(m);
      document.title = one ? `${m.title} · ${SITE.title}` : SITE.title;
      $('#blog').classList.toggle('off', !!m);
      $('#home').classList.toggle('off', !m);
      $('#cap').classList.toggle('off', !one);
      $('#axis').classList.toggle('off', !one);
      $('#edit').classList.remove('off');
      $('#tint').classList.toggle('off', !!one);
      $('#home .all').toggleAttribute('data-on', m === ALL);
      Flow.show(m === ALL, was);
      if (one) Axis.set(MOMENTS.indexOf(m), !was || was === 'all');
      Draw.holes();
      if (STILL) engine.frame();
      dispatchEvent(new Event('turned'));
      const i = MOMENTS.indexOf(m);
      for (const q of [MOMENTS[i + 1], MOMENTS[i - 1]]) if (q?.photo) Photo.load(q.photo).catch(() => {});
    },
    first || STILL ? 0 : 520,
  );
}

// 翻到某一页，从 (x, y) 漫开
function turn(id, x, y) {
  at = [x, y];
  location.hash = id;
}
function jump(step) {
  const n = MOMENTS.length,
    i = MOMENTS.findIndex(m => m.id === now);
  turn(MOMENTS[i < 0 ? (step > 0 ? 0 : n - 1) : (i + step + n) % n].id, step > 0 ? innerWidth : 0, innerHeight / 2);
}
addEventListener(
  'click',
  e => {
    if (e.target.closest('a') && (e.clientX || e.clientY)) at = [e.clientX, e.clientY];
  },
  true,
);
addEventListener('hashchange', go);
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.isContentEditable || document.querySelector('dialog[open]')) return;
  const way = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
  if (way) now === 'all' ? Flow.hop(way) : jump(way);
  if (e.key === 'Escape') turn(now && now !== 'all' ? 'all' : '', 80, 50);
});
function toggle(yes) {
  Photo.reveal(yes);
  $('#hold').setAttribute('aria-pressed', yes);
}
$('#hold').addEventListener('click', () => toggle(!Photo.open));
for (const E of [Draw, Photo]) {
  E.canvas.addEventListener('pointermove', e => {
    E.move(e.clientX, e.clientY);
    if (STILL) E.frame();
  });
  E.canvas.addEventListener('pointerleave', () => E.leave());
  E.canvas.addEventListener('pointerdown', e => {
    E.canvas.setPointerCapture(e.pointerId);
    E.move(e.clientX, e.clientY);
    E.down(e.clientX, e.clientY);
    if (E === Photo && Photo.open) toggle(false);
  });
  E.canvas.addEventListener('pointerup', e => {
    E.up(e.clientX, e.clientY);
    if (e.pointerType === 'touch') E.leave();
  });
  E.canvas.addEventListener('pointercancel', () => E.leave());
  E.canvas.addEventListener('contextmenu', e => e.preventDefault());
}
addEventListener('wheel', e => engine.wheel(e.deltaY, e.deltaX), { passive: true });
function size() {
  Draw.size();
  Flow.lay(Draw.grid);
  Flow.show(now === 'all');
  Draw.holes();
  Photo.size();
  Axis.lay();
}
let wait;
addEventListener('resize', () => {
  clearTimeout(wait);
  wait = setTimeout(() => {
    size();
    engine.frame();
  }, 120);
});

function tick(z) {
  const gap = Flow.moving ? 15 : engine === Draw ? 45 : 30;
  if (z - last > gap) {
    const dt = engine === Draw ? Math.min(1.5, (z - last) / 50) : 1;
    last = z;
    engine.step(dt);
  }
  requestAnimationFrame(tick);
}
Draw.skin(Tint.look);
size();
go().then(() => {
  if (!STILL) requestAnimationFrame(tick);
});
