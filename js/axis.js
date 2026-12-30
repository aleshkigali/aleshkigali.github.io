// 时间轴是个转盘：当前的一格停在正中，其余的带着日期滑过去，首尾相接。
const Axis = (() => {
  const el = $('#axis'),
    GAP = 84,
    n = MOMENTS.length;
  let pos = 0,
    goal = 0,
    moving = false,
    drag = null;
  const items = MOMENTS.map(m => {
    const a = document.createElement('a');
    a.href = '#' + m.id;
    a.draggable = false;
    a.title = m.title;
    a.setAttribute('aria-label', `${m.date} ${m.where} ${m.title}`);
    const date = document.createElement('span');
    date.textContent = m.date;
    a.append(document.createElement('b'), date);
    el.append(a);
    return a;
  });
  const wrap = d => (((d % n) + n * 1.5) % n) - n / 2;
  function lay() {
    const half = el.clientWidth / 2;
    items.forEach((a, i) => {
      const px = wrap(i - pos) * GAP,
        near = 1 - Math.abs(px) / (half + 10);
      a.style.transform = `translateX(${half + px}px)`;
      a.style.opacity = clamp(near * 1.7);
      a.style.visibility = near > 0 ? 'visible' : 'hidden';
      a.toggleAttribute('data-on', Math.abs(px) < GAP / 2);
    });
  }
  function run() {
    pos += (goal - pos) * 0.16;
    if (Math.abs(goal - pos) < 0.002) {
      pos = goal;
      moving = false;
    }
    lay();
    if (moving) requestAnimationFrame(run);
  }
  function glide() {
    if (STILL) {
      pos = goal;
      lay();
    } else if (!moving) {
      moving = true;
      requestAnimationFrame(run);
    }
  }
  function settle() {
    goal = Math.round(pos);
    glide();
    const i = ((goal % n) + n) % n;
    turn(MOMENTS[i].id, innerWidth / 2, innerHeight);
  }
  el.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, pos, far: 0, id: e.pointerId };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = e.clientX - drag.x;
    drag.far = Math.max(drag.far, Math.abs(d));
    if (drag.far > 5) {
      pos = goal = drag.pos - d / GAP;
      lay();
    }
  });
  addEventListener('pointerup', () => {
    if (!drag) return;
    const far = drag.far;
    setTimeout(() => {
      drag = null;
    });
    if (far > 5) settle();
  });
  addEventListener('pointercancel', () => {
    drag = null;
  });
  el.addEventListener(
    'click',
    e => {
      if (drag?.far > 5) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
  let rest;
  el.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      e.stopPropagation();
      pos = goal = pos + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / 240;
      lay();
      clearTimeout(rest);
      rest = setTimeout(settle, 180);
    },
    { passive: false },
  );
  return {
    lay,
    set(i, hop) {
      goal = pos + wrap(i - pos);
      if (hop) pos = goal;
      lay();
      glide();
      items.forEach((a, j) => a.setAttribute('aria-current', j === i));
    },
  };
})();
