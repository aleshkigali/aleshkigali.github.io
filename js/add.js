// 加一张、删掉这页。跟改字一样，只有在自己电脑上打开时才会出现（由 edit.js 叫起来）。
// 流程：拖进来 → 服务器缩小、去掉拍摄信息，把样子还回来 → 框路人、写字、挑特效 → 放进去。
const Add = (() => {
  const FX = [
    ['', '只有波纹'],
    ['birds', '一群鸟'],
    ['notes', '音符'],
    ['windows', '亮窗户'],
    ['plane', '飞机'],
  ];
  const box = document.createElement('dialog');
  box.id = 'new';
  box.innerHTML = `
    <div class="pic">
      <button type="button" class="pick">
        <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="6" width="24" height="20" rx="4"/><circle cx="11.5" cy="13" r="2.2"/><path d="M5 23l6.5-5.5 4 3.2 5-5.2L28 22"/></svg>
        把照片拖到这里<small>或者点一下选，iPhone 原图也行</small>
      </button>
      <div class="view" hidden><img alt="" draggable="false"></div>
      <p class="tip" hidden>有路人就在照片上拖一下框住，点一下框就取消</p>
    </div>
    <form method="dialog" autocomplete="off">
      <h2>加一张</h2>
      <div class="two">
        <label class="field">日期<input name="date" placeholder="2026.09.14" inputmode="decimal"></label>
        <label class="field">地点<input name="where"></label>
      </div>
      <label class="field">标题<input name="title"></label>
      <label class="field">正文<textarea name="text" rows="3" placeholder="可以空着"></textarea></label>
      <fieldset><legend>点一下照片会怎样</legend>${FX.map(([k, name], i) => `<label class="chip"><input type="radio" name="fx" value="${k}"${i ? '' : ' checked'}><span>${name}</span></label>`).join('')}</fieldset>
      <p class="say" role="status"></p>
      <div class="row"><button type="button" class="btn no">算了</button><button type="submit" class="btn main">放进去</button></div>
    </form>
    <input type="file" accept="image/*,.heic,.heif" hidden>`;
  const $$ = q => box.querySelector(q),
    form = $$('form'),
    view = $$('.view'),
    img = $$('img'),
    file = $$('input[type=file]');
  let token = null,
    spots = [],
    draw = null,
    busy = false;
  const say = s => {
    $$('.say').textContent = s;
  };

  async function send(path, body) {
    let r;
    try {
      r = await fetch(path, { method: 'POST', body });
    } catch {
      throw new Error('连不上本机的服务器');
    }
    const text = await r.text();
    if (!r.ok) throw new Error(text || '没成');
    return JSON.parse(text);
  }

  function open(f) {
    if (!box.isConnected) document.body.append(box);
    if (!box.open) {
      form.reset();
      clear();
      say('');
      box.showModal();
    }
    if (f) take(f);
  }
  function clear() {
    token = null;
    spots = [];
    view.querySelectorAll('i').forEach(e => e.remove());
    view.hidden = $$('.tip').hidden = true;
    $$('.pick').hidden = false;
  }
  async function take(f) {
    if (busy) return;
    if (f.size >= 1e8) return say('这张太大了，要小于 100 MB');
    clear();
    busy = true;
    say('在读照片…');
    try {
      const got = await send('photo', f);
      img.src = got.src;
      await img.decode();
      token = got.token;
      form.date.value = got.date;
      $$('.pick').hidden = true;
      view.hidden = $$('.tip').hidden = false;
      say(got.date ? '' : '照片里没写日期，自己填一下');
    } catch (e) {
      say(e.message);
    }
    busy = false;
  }

  // 框路人：框住的地方当场糊给他看，真正糊在放进去的那一刻
  const spot = e => {
    const b = img.getBoundingClientRect();
    return [clamp((e.clientX - b.left) / b.width), clamp((e.clientY - b.top) / b.height)];
  };
  function shape(s) {
    Object.assign(s.el.style, { left: s.x * 100 + '%', top: s.y * 100 + '%', width: s.w * 100 + '%', height: s.h * 100 + '%' });
  }
  view.addEventListener('pointerdown', e => {
    if (e.button || busy) return;
    if (e.target.tagName === 'I') {
      spots = spots.filter(s => s.el !== e.target);
      e.target.remove();
      return;
    }
    const [x, y] = spot(e);
    draw = { x, y, w: 0, h: 0, from: [x, y], el: document.createElement('i') };
    draw.el.title = '点一下取消';
    view.append(draw.el);
    shape(draw);
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', e => {
    if (!draw) return;
    const [x, y] = spot(e),
      [a, b] = draw.from;
    Object.assign(draw, { x: Math.min(a, x), y: Math.min(b, y), w: Math.abs(x - a), h: Math.abs(y - b) });
    shape(draw);
  });
  const done = () => {
    if (!draw) return;
    if (draw.w * img.clientWidth < 6 || draw.h * img.clientHeight < 6) draw.el.remove();
    else spots.push(draw);
    draw = null;
  };
  view.addEventListener('pointerup', done);
  view.addEventListener('pointercancel', done);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    if (!token) return say('先放一张照片');
    const v = Object.fromEntries(['date', 'where', 'title', 'text', 'fx'].map(k => [k, form[k].value.trim()]));
    if (!v.date || !v.where || !v.title) return say('日期、地点、标题要写，正文可以空着');
    busy = true;
    say('在放…');
    try {
      const { id } = await send('add', JSON.stringify({ token, ...v, spots: spots.map(s => [s.x, s.y, s.w, s.h]) }));
      leave(id);
    } catch (err) {
      say(err.message);
      busy = false;
    }
  });
  // 内容变了，整个重新打开，直接落在那一页
  function leave(id) {
    history.replaceState(null, '', '#' + id);
    location.reload();
  }

  $$('.pick').addEventListener('click', () => file.click());
  $$('.no').addEventListener('click', () => box.close());
  file.addEventListener('change', () => {
    if (file.files[0]) take(file.files[0]);
    file.value = '';
  });
  const pick = $$('.pick');
  pick.addEventListener('dragenter', () => pick.classList.add('over'));
  for (const e of ['dragleave', 'drop']) pick.addEventListener(e, () => pick.classList.remove('over'));
  box.addEventListener('wheel', e => e.stopPropagation(), { passive: true });

  return {
    open,
    async remove(id) {
      await send('remove', JSON.stringify({ id }));
      leave('all');
    },
  };
})();
