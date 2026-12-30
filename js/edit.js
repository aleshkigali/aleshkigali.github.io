// 改字：只有在自己电脑上用 tools/serve.py 打开时才会出现。点“编辑”，点哪行改哪行，自动存。
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return;
  try {
    if ((await fetch('edit', { cache: 'no-store' })).status !== 204) return;
  } catch {
    return;
  }
  const bar = $('#edit'),
    icon = d => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`,
    PEN = icon('M3 13l.7-2.9 7.4-7.4a1.3 1.3 0 0 1 1.9 0l.3.3a1.3 1.3 0 0 1 0 1.9L5.9 12.3 3 13zM10 3.9l2.1 2.1'),
    DONE = icon('M3.2 8.6l3 3 6.6-7'),
    PLUS = icon('M8 3.2v9.6M3.2 8h9.6'),
    BIN = icon('M3 4.6h10M6.4 4.4V3h3.2v1.4M4.4 4.8l.6 8.2h6l.6-8.2');
  bar.innerHTML = `<span class="say" role="status"></span>
    <button type="button" class="btn plus" title="加一张">${PLUS}<span>加一张</span></button>
    <button type="button" class="btn minus" title="删掉这页">${BIN}<span></span></button>
    <button type="button" class="btn pen"></button>`;
  bar.hidden = false;
  const pen = $('#edit .pen'),
    plus = $('#edit .plus'),
    minus = $('#edit .minus');
  let on = false,
    timer = 0,
    lists = false;
  const FIELDS = [
    ['#cap .where', 'where'],
    ['#cap .date', 'date'],
    ['#cap h2', 'title'],
    ['#cap p', 'text'],
  ];
  const say = s => {
    $('#edit .say').textContent = s;
    Draw.holes();
  };
  const read = el =>
    el.innerText
      .replace(/\u00a0/g, ' ')
      .replace(/\n+$/, '')
      .trim();

  function fields() {
    // 当前这页能改的字，和它们写回哪里
    const m = MOMENTS.find(q => q.id === now);
    if (m)
      return FIELDS.map(([q, key]) => [
        $(q),
        v => {
          m[key] = v;
          if (key !== 'text') lists = true;
        },
      ]);
    if (now === '')
      return [
        [
          $('#blog h1'),
          v => {
            SITE.title = v;
            lists = true;
          },
        ],
        [
          $('#foot span'),
          v => {
            SITE.foot = v;
          },
        ],
        ...[...document.querySelectorAll('#list a')].map(a => [
          a,
          v => {
            const q = MOMENTS.find(q => q.id === a.dataset.id);
            if (!v || v === q.title) delete q.name;
            else q.name = v;
          },
        ]),
      ];
    return [];
  }
  async function save() {
    clearTimeout(timer);
    timer = 0;
    say('在存…');
    try {
      const r = await fetch('save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site: SITE, moments: MOMENTS }),
      });
      if (!r.ok) throw new Error(await r.text());
      say('存好了');
      return true;
    } catch (e) {
      say('没存上：' + (e.message || '连不上').slice(0, 40));
      return false;
    }
  }
  const label = () => (now === 'all' ? '字要去别的页改' : '点哪行改哪行');
  let sure = 0;
  function calm() {
    clearTimeout(sure);
    sure = 0;
    $('#edit .minus span').textContent = '删掉这页';
    minus.classList.remove('sure');
  }
  plus.addEventListener('click', async () => {
    if (!timer || (await save())) Add.open();
  });
  minus.addEventListener('click', async () => {
    if (!sure) {
      $('#edit .minus span').textContent = '真删？再点一下';
      minus.classList.add('sure');
      Draw.holes();
      sure = setTimeout(calm, 4000);
      return;
    }
    calm();
    if (timer && !(await save())) return;
    try {
      await Add.remove(now);
    } catch (e) {
      say(e.message);
    }
  });
  // 照片直接拖进网页也行，不用先点编辑
  addEventListener('dragover', e => {
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
  });
  addEventListener('drop', async e => {
    const f = e.dataTransfer?.files[0];
    if (!f) return;
    e.preventDefault();
    if (!timer || (await save())) Add.open(f);
  });
  function arm() {
    calm();
    pen.innerHTML = on ? `${DONE}<span>完成</span>` : `${PEN}<span>编辑</span>`;
    pen.classList.toggle('main', on);
    minus.hidden = !MOMENTS.some(m => m.id === now);
    document.querySelectorAll('[contenteditable]').forEach(e => {
      e.removeAttribute('contenteditable');
      e.oninput = null;
    });
    document.body.classList.toggle('editing', on);
    if (!on) return;
    for (const [el, write] of fields()) {
      el.setAttribute('contenteditable', 'plaintext-only');
      el.spellcheck = false;
      el.oninput = () => {
        write(read(el));
        say('在改…');
        clearTimeout(timer);
        timer = setTimeout(save, 700);
        Draw.holes();
      };
    }
  }
  pen.addEventListener('click', async () => {
    if (on) {
      if (timer && !(await save())) return;
      on = false;
      arm();
      say('');
      if (lists) location.reload();
      return;
    }
    on = true;
    arm();
    say(label());
  });
  addEventListener('turned', () => {
    if (on) {
      arm();
      say(label());
    }
  });
  addEventListener(
    'click',
    e => {
      if (on && e.target.isContentEditable && e.target.closest('a')) e.preventDefault();
    },
    true,
  );
  addEventListener('beforeunload', e => {
    if (timer) e.preventDefault();
  });
  arm();
  Draw.holes();
})();
