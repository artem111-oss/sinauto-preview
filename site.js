/* Sin Auto: движение страницы. Всё содержимое видно и без этого файла. */
(() => {
  const d = document, root = d.documentElement;
  const $ = (s, c = d) => c.querySelector(s), $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desktop = matchMedia('(min-width: 900px)');
  const canHover = matchMedia('(hover: hover)').matches;
  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const motion = hasGsap && !reduce;
  root.classList.add('js');
  if (motion) { root.classList.add('motion'); gsap.registerPlugin(ScrollTrigger); ScrollTrigger.config({ ignoreMobileResize: true }); }

  /* --- открыто ли сейчас (время Уфы, UTC+5). Часы — из <meta name="box-hours">, их пишет сборка из data/shop.json --- */
  let hours = { week: Array(7).fill(['10:00', '20:00']), special: {} };
  try { const m = $('meta[name="box-hours"]'); if (m) hours = JSON.parse(m.content); } catch (e) { /* остаются часы по умолчанию */ }
  const toMin = (t) => { const [h, mm] = t.split(':'); return +h * 60 + +mm; };
  const iso = (x) => x.toISOString().slice(0, 10);
  const ufaAt = (dayShift) => { const x = new Date(Date.now() + 300 * 60000); x.setUTCDate(x.getUTCDate() + dayShift); return x; };
  const hoursOn = (x) => {
    const key = iso(x);
    if (Object.prototype.hasOwnProperty.call(hours.special || {}, key)) return hours.special[key];
    return hours.week[(x.getUTCDay() + 6) % 7];
  };
  const DAYS = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'];
  const nowUfa = ufaAt(0), mins = nowUfa.getUTCHours() * 60 + nowUfa.getUTCMinutes();
  const today = hoursOn(nowUfa);
  const open = !!today && mins >= toMin(today[0]) && mins < toMin(today[1]);
  let next = '';
  if (!open) {
    if (today && mins < toMin(today[0])) next = `откроемся в ${today[0]}`;
    else for (let i = 1; i <= 14; i++) {
      const day = ufaAt(i), h = hoursOn(day);
      if (h) { next = `откроемся ${i === 1 ? 'завтра' : DAYS[day.getUTCDay()]} в ${h[0]}`; break; }
    }
  }
  $$('[data-open]').forEach((el) => { el.textContent = open ? `открыто до ${today[1]}` : next; el.hidden = !el.textContent; el.classList.toggle('is-closed', !open); });
  $$('[data-open-long]').forEach((el) => { el.textContent = open ? 'Сейчас открыто.' : 'Сейчас закрыто, сообщение прочитаем, когда откроемся.'; });

  /* --- видео: источник подставляется по требованию, вне экрана пауза --- */
  /* На телефоне клип сначала скачивается целиком (по одному за раз, нужный сейчас — без очереди) и играет из памяти:
     сеть проседает — он не замирает посреди показа, до готовности стоит заставка. Экономия трафика или 2G — только заставки. */
  const net = navigator.connection || {};
  const lite = !!net.saveData || /2g/.test(net.effectiveType || '');
  const whole = !desktop.matches && !!window.fetch && !!window.URL && !!URL.createObjectURL;
  // На телефоне — кусок кадра под форму блока (tools/encode_mobile.py): узкий -p, около 4:5 -s, широкий -w.
  // Пропорция берётся у самого видео: object-fit: cover показывает из кадра ровно её.
  const cut = (v) => { const r = ((v && v.clientWidth) || innerWidth) / ((v && v.clientHeight) || innerHeight); return r <= 0.6 ? 'p' : r <= 0.9 ? 's' : 'w'; };
  const sized = (u, v) => (desktop.matches || /-[psw]\.mp4$/.test(u) ? u : u.replace('.mp4', '-' + (/\/zero-[^/]*$/.test(u) ? 'w' : cut(v)) + '.mp4'));
  const blobs = new Map(), queue = []; let loading = false, hold = false;
  const start = (v) => { const p = v.play(); if (p) p.catch(() => {}); };
  const put = (v, u, src) => { if (v._u !== u) return; v.src = src; if (v._want) start(v); };
  const pump = () => {
    if (loading || hold) return;
    const job = queue.shift(); if (!job) return;
    const [v, u] = job;
    if (v._u !== u) { pump(); return; }                    // за время ожидания ролику назначили другой клип
    if (blobs.has(u)) { put(v, u, blobs.get(u)); pump(); return; }
    loading = true;
    fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then((b) => { const o = URL.createObjectURL(b); blobs.set(u, o); put(v, u, o); }, () => put(v, u, u))
      .then(() => { loading = false; pump(); });
  };
  const guard = (v) => { if (v._guard) return; v._guard = true; v.addEventListener('error', () => { if (v._u && /^blob:/.test(v.src)) { v.src = v._u; if (v._want) start(v); } }); };   // клип из памяти не пошёл — обычная загрузка
  const feed = (v, u, urgent) => {
    if (lite || v._u === u) return;
    v._u = u;
    if (!whole) { v.src = u; return; }
    guard(v);
    if (blobs.has(u)) { v.src = blobs.get(u); return; }
    if (v.getAttribute('src')) { v.removeAttribute('src'); v.load(); }   // пока грузится новый клип — заставка
    if (urgent) queue.unshift([v, u]); else queue.push([v, u]);
    pump();
  };
  const arm = (v, urgent) => { if (v.dataset.src) feed(v, sized(v.dataset.src, v), urgent); };
  const play = (v) => { v._want = true; arm(v, true); if (v.getAttribute('src')) start(v); };
  const stop = (v) => { v._want = false; v.pause(); };
  const lazyVideo = new IntersectionObserver((es) => es.forEach((e) => { e.isIntersecting ? play(e.target) : stop(e.target); }), { rootMargin: '160px' });
  const nearVideo = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { arm(e.target); nearVideo.unobserve(e.target); } }), { rootMargin: '900px' });
  $$('video[data-autoplay]').forEach((v) => { lazyVideo.observe(v); if (whole) nearVideo.observe(v); });   // и при «уменьшении движения»: видео остаются, отключаются только выезды и сдвиги (решение владельца)

  /* --- герой: слова по очереди, под каждое свой кадр --- */
  const hero = $('[data-hero]'), pin = $('[data-hero-pin]');
  const words = $$('.hero__title .w'), clips = $$('[data-film] video'), caps = $$('.hero__caps li');
  let active = 0, timer = null;
  const setWord = (i) => {
    active = i;
    words.forEach((w, k) => w.classList.toggle('is-on', k === i));
    caps.forEach((c, k) => c.classList.toggle('is-on', k === i));
    clips.forEach((v, k) => { v.classList.toggle('is-on', k === i); if (k === i) play(v); else { v._want = false; setTimeout(() => { if (active !== k) v.pause(); }, 950); } });
  };
  const cycle = (on) => { clearInterval(timer); if (on) timer = setInterval(() => setWord((active + 1) % words.length), 4200); };
  if (hero && words.length) {
    setWord(0);
    if (clips[0]) guard(clips[0]);
    if (whole && clips[0] && clips[0]._u && !clips[0].getAttribute('src')) {   // первый клип героя качает разметка: остальные ждут его, чтобы не делить канал
      hold = true;
      const free = () => { if (hold) { hold = false; pump(); } };
      clips[0].addEventListener('loadeddata', free, { once: true }); clips[0].addEventListener('error', free, { once: true }); setTimeout(free, 8000);
    }
    const warm = () => clips.forEach((v) => { v.preload = 'auto'; arm(v); });
    if (clips[0]) clips[0].addEventListener('playing', warm, { once: true });
    new IntersectionObserver(([e]) => { cycle(e.isIntersecting); if (e.isIntersecting) play(clips[active]); else clips.forEach(stop); }, { threshold: 0.05 }).observe(hero);
    if (canHover) words.forEach((w, k) => w.addEventListener('mouseenter', () => { setWord(k); cycle(true); }));
  }

  /* --- герой: видео во весь экран, без закрепления прокрутки --- */
  const ap = $('[data-aperture]'), film = $('[data-film]');

  if (motion && ap) {
    /* вступление: кадр проявляется, слова выезжают */
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .from(film, { scale: 1.12, opacity: 0, duration: 1.8 }, 0)
      .from('.hero__title .w i', { yPercent: 108, duration: 1.1, stagger: 0.12 }, 0.2)
      .from('.hero__bar > *', { opacity: 0, y: 18, duration: 0.7, stagger: 0.08 }, 0.8)
      .from('.hero__caps', { opacity: 0, duration: 0.7 }, 1.1)
      .fromTo('.nav', { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.6, clearProps: 'transform,opacity' }, 0.8);   // конец задан явно и стиль снят: иначе шапка остаётся на −16px и не прячется при прокрутке
    /* прокрутка: кадр слегка отстаёт от страницы, одна прокрутка уводит дальше */
    gsap.to(ap, { yPercent: 14, ease: 'none', scrollTrigger: { trigger: pin, start: 'top top', end: 'bottom top', scrub: true } });
  }

  /* --- шапка: фон после прокрутки, прячется при движении вниз --- */
  const nav = $('[data-nav]'); let last = 0;
  addEventListener('scroll', () => {
    const y = scrollY;
    nav.classList.toggle('is-solid', y > innerHeight * 0.7);
    nav.classList.toggle('is-away', y > innerHeight * 0.4 && y > last + 4);
    if (y < last - 4) nav.classList.remove('is-away');
    last = y;
  }, { passive: true });

  /* --- появление блоков --- */
  const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); seen.unobserve(e.target); } }), { threshold: 0.2 });
  $$('[data-reveal]').forEach((el) => seen.observe(el));

  /* --- слово: текст проявляется по мере прокрутки --- */
  const say = $('[data-say]');
  if (say && motion) {
    say.innerHTML = say.textContent.trim().split(/[ \t\r\n]+/).map((w) => `<span>${w}</span>`).join(' ');   // \s делил бы и по неразрывному пробелу: «с ней» и «о чём» рвались бы по строкам
    gsap.to($$('span', say), { opacity: 1, ease: 'none', stagger: 0.12, scrollTrigger: { trigger: say, start: 'top 82%', end: 'bottom 52%', scrub: 0.4 } });
  }

  /* --- работы: строка переключает кадр --- */
  const works = $$('[data-work]'), screen = $('[data-screen]');
  if (works.length && screen) {
    const vid = $('video', screen), no = $('[data-screen-no]', screen), name = $('[data-screen-name]', screen);
    let cur = works[0].dataset.work, busy = null;
    const base = 'assets/stock/';
    const show = (li) => {
      const key = li.dataset.work;
      works.forEach((w) => { const on = w === li; w.classList.toggle('is-active', on); $('button', w).setAttribute('aria-pressed', on); });
      if (key === cur && vid.getAttribute('src')) return;
      cur = key;
      const swap = () => { vid.poster = base + key + '.jpg'; feed(vid, sized(base + key + '.mp4', vid), true); no.textContent = $('.work__no', li).textContent; name.textContent = $('.work__name', li).textContent; play(vid); };
      if (motion) {
        if (busy) busy.kill();
        busy = gsap.timeline().to(screen, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.3, ease: 'power3.in' }).add(swap).fromTo(screen, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.65, ease: 'expo.out' }).fromTo(vid, { scale: 1.18 }, { scale: 1, duration: 1.1, ease: 'expo.out' }, '<');
      } else swap();
    };
    works.forEach((li) => {
      const b = $('button', li);
      b.addEventListener('click', () => show(li)); b.addEventListener('focus', () => show(li));
      if (canHover) b.addEventListener('mouseenter', () => show(li));
    });
    new IntersectionObserver(([e]) => { if (e.isIntersecting) { feed(vid, sized(base + cur + '.mp4', vid), true); play(vid); } else stop(vid); }, { rootMargin: whole ? '700px' : '100px' }).observe(screen);
    const grid = screen.parentElement;
    const place = () => { const on = $('.work.is-active') || works[0]; if (desktop.matches) grid.appendChild(screen); else on.appendChild(screen); };
    works.forEach((li) => $('button', li).addEventListener('click', () => { if (!desktop.matches) li.appendChild(screen); }));
    place(); desktop.addEventListener('change', place);
  }

  if (motion) {
    const mm = gsap.matchMedia();
    /* визит: горизонтальная лента на закреплённом экране (только широкий экран) */
    mm.add('(min-width: 900px)', () => {
      const vp = $('.visit__pin'), track = $('[data-visit-track]'), bar = $('[data-visit-bar]');
      if (!vp || !track) return;
      const dist = () => Math.max(0, track.scrollWidth - innerWidth);
      const move = gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: vp, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.6, invalidateOnRefresh: true, onUpdate: (s) => { if (bar) bar.style.transform = `scaleX(${0.25 + s.progress * 0.75})`; } } });
      $$('.step__no').forEach((n) => gsap.fromTo(n, { xPercent: 30 }, { xPercent: -8, ease: 'none', scrollTrigger: { trigger: n, containerAnimation: move, start: 'left right', end: 'right left', scrub: true } }));
      gsap.utils.toArray('.work').forEach((w, i) => gsap.from(w, { opacity: 0, y: 36, duration: 0.8, ease: 'expo.out', delay: i * 0.06, scrollTrigger: { trigger: '.works__list', start: 'top 80%' } }));
    });
    /* цифры «0 ₽» выезжают сбоку, оценка и подпись в подвале плывут */
    if (desktop.matches) $$('.zero__glyph').forEach((g, i) => gsap.from(g, { xPercent: i ? 22 : -22, ease: 'none', scrollTrigger: { trigger: g, start: 'top bottom', end: 'top 35%', scrub: 0.5 } }));
    gsap.to('.reviews__num', { yPercent: -12, ease: 'none', scrollTrigger: { trigger: '.reviews', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('[data-crew] video', { scale: 1.25 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '[data-crew]', start: 'top bottom', end: 'bottom bottom', scrub: true } });
    gsap.from('[data-crew] h2', { yPercent: 60, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '[data-crew]', start: 'top 45%' } });
    gsap.from('.book__phone span', { yPercent: 105, duration: 1, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: '.book__phone', start: 'top 88%' } });
    addEventListener('load', () => ScrollTrigger.refresh());
  }

  /* --- оценка: счёт до 5,0 --- */
  const score = $('[data-score]');
  if (score && !reduce) {
    new IntersectionObserver(([e], o) => {
      if (!e.isIntersecting) return; o.disconnect();
      const t0 = performance.now(), dur = 1400;
      const step = (t) => { const k = Math.min(1, (t - t0) / dur), v = 5 * (1 - Math.pow(1 - k, 4)); score.textContent = v.toFixed(1).replace('.', ','); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }, { threshold: 0.4 }).observe(score);
  }

  /* --- нижняя панель на телефоне уходит, когда виден блок записи --- */
  const dock = $('.dock'), book = $('#book');
  if (dock && book) {
    const off = new Set();
    const io = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting) off.add(e.target); else off.delete(e.target); }); dock.classList.toggle('is-off', off.size > 0); }, { threshold: 0.15 });
    io.observe(book); if (pin) io.observe(pin);
  }

  /* --- меню на телефоне: закрывается по Escape и при переходе по ссылке --- */
  const menu = $('[data-menu]');
  if (menu) {
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus(); } });
    $$('a', menu).forEach((a) => a.addEventListener('click', () => { menu.open = false; }));
  }

  /* --- форма: проверяет поля; адрес отправки ещё не подключён --- */
  const form = $('[data-form]');
  if (form) {
    const note = $('[data-form-note]', form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let bad = null;
      $$('input[required]', form).forEach((i) => { const ok = i.type === 'checkbox' ? i.checked : i.value.trim().length > 1; i.setAttribute('aria-invalid', !ok); if (!ok && !bad) bad = i; });
      if (bad) { note.textContent = bad.name === 'agree' ? 'Отметьте согласие, без него мы не можем перезвонить.' : 'Заполните имя и телефон.'; bad.focus(); return; }
      note.textContent = 'Форма пока не подключена к сервису. Позвоните или напишите в Telegram: +7 993 133-93-36.';
    });
  }

  /* --- Метрика: цели и уведомление о cookies (только в боевой сборке, где есть <meta name="box-metrika">) --- */
  const mId = +(($('meta[name="box-metrika"]') || {}).content || 0);
  if (mId) {
    const goal = (name) => { try { if (window.ym) window.ym(mId, 'reachGoal', name); } catch (e) { /* без Метрики сайт работает */ } };
    d.addEventListener('click', (e) => {
      const a = e.target.closest('a[href]');
      if (!a) return;
      const h = a.getAttribute('href');
      if (h.startsWith('tel:')) goal('phone_click');
      else if (/t\.me\//.test(h)) goal('tg_click');
      else if (/max\.ru\//.test(h)) goal('max_click');
    }, true);
    if (/\/zapis\/?$/.test(location.pathname)) goal('zapis_open');

    let seen = false;
    try { seen = localStorage.getItem('sa-cookies') === '1'; } catch (e) { seen = false; }
    if (!seen) {
      const root = location.pathname.replace(/[^/]*$/, '').split('/').filter(Boolean).length;
      const bar = d.createElement('div');
      bar.className = 'cookies';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Cookies');
      bar.innerHTML = '<p>Сайт использует cookies и Яндекс Метрику, чтобы понимать, что людям удобно. '
        + '<a href="' + '../'.repeat(root) + 'politika/">Подробнее</a></p><button type="button" class="btn btn--gold">Понятно</button>';
      bar.querySelector('button').addEventListener('click', () => {
        try { localStorage.setItem('sa-cookies', '1'); } catch (e) { /* в приватном окне спросим снова */ }
        bar.remove();
      });
      d.body.appendChild(bar);
    }
  }

  /* --- текст по ширине без больших пробелов ---
     Блоки помечает CSS (--just: 1). Слова не переносятся. Выключку включает только атрибут data-fit, который ставит
     этот скрипт после проверки абзаца: пока проверки не было, абзац стоит по левому краю, так что дыр не бывает и при сбое.
     Скрипт меряет пробелы в строках (в em от кегля). Самый широкий в норме — data-fit="ok". Больше нормы — абзац
     разбивается на строки заново: из всех разбивок берётся та, где пробелы ближе всего к обычным, а остаток места
     строки уходит в её трекинг (от −3,5 до +3,5 %); каждая строка — span[data-ln] без переноса внутри, data-fit="lines".
     Строка, которую без дыр не растянуть (узкая колонка, длинное слово), остаётся короткой: после неё ставится
     br[data-ln], и браузер её не выключает. Короткой строка бывает, только если заполнена на три четверти, не две подряд
     и не больше одной на пять строк абзаца. Не вышло — data-fit="left", абзац целиком по левому краю.
     Соседние абзацы одного блока не смешиваются: если больше четверти из них не вышло, весь блок идёт по левому краю.
     Расчёт повторяется, когда меняется ширина блока или окна, догружается шрифт, вкладка становится видимой.
     Пока какой-то шрифт грузится (data-fonts-busy у html), выключка снята со всех абзацев. */
  {
    const NBSP = String.fromCharCode(160);
    const GAP_OK = 0.5, GAP_LINE = 0.42;
    const LIMITS = [{ gap: 0.52, min: -0.03, max: 0.035 }, { gap: 0.52, min: -0.035, max: 0.035, rag: true }];   // обычные допуски; запасные — с короткими строками
    const RAG = 6, RAG_FILL = 0.75, RAG_PER = 5;            // цена короткой строки (дороже любой выключенной), её наименьшая заполненность, одна на столько строк
    const textNodes = (el) => { const w = d.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w.nextNode())) out.push(n); return out; };
    const glue = (el) => {                                 // последнее короткое слово абзаца не остаётся в строке одно
      const last = textNodes(el).filter((n) => n.data.trim()).pop();
      const m = last && last.data.match(/^([\s\S]*\S) (\S{1,12})(\s*)$/);
      if (!m) return;
      const tail = m[1].match(/[^ \n\t\r]*$/)[0].length + 1 + m[2].length;   // неразрывный хвост вместе с уже приклеенными словами (не&nbsp;навязывают)
      const fs = parseFloat(getComputedStyle(el).fontSize) || 16, cap = el.clientWidth / (fs * 0.55);   // знаков в строке, примерно
      if (cap && tail > cap * 0.6) return;                 // хвост больше полстроки уедет вниз целиком и оставит короткую строку выше
      last.data = m[1] + NBSP + m[2] + m[3];
    };
    const range = d.createRange();
    const rect = (n, a, b) => { range.setStart(n, a); range.setEnd(n, b); return range.getBoundingClientRect(); };
    const isBreak = (c) => c === 32 || c === 10 || c === 9 || c === 13;      // пробел, по которому строка может перейти
    const isSpace = (c) => c === 160 || isBreak(c);
    const sq = (x) => x * x;
    const scan = (el, fs) => {                             // строки абзаца, кроме последней: самый широкий пробел в em
      const lines = [];
      const line = (top) => { let L = lines.find((x) => Math.abs(x.top - top) < fs * 0.6); if (!L) { L = { top, g: 0 }; lines.push(L); } return L; };
      for (const n of textNodes(el)) {
        const t = n.data;
        for (let i = 0; i < t.length;) {
          const sp = isSpace(t.charCodeAt(i));
          let j = i + 1;
          while (j < t.length && isSpace(t.charCodeAt(j)) === sp) j++;
          if (!sp) { const r = rect(n, i, i + 1); if (r.height) line(r.top); }
          else for (let k = i; k < j; k++) { const r = rect(n, k, k + 1); if (r.width > 0.5) { const L = line(r.top); if (r.width / fs > L.g) L.g = r.width / fs; } }
          i = j;
        }
      }
      lines.sort((a, b) => a.top - b.top).pop();           // последняя строка не выключается
      return lines;
    };
    const unwrap = (el) => {
      const spans = $$('span[data-ln]', el);
      if (!spans.length) return;
      $$('br[data-ln]', el).forEach((x) => x.remove());
      spans.forEach((x) => x.replaceWith(d.createTextNode(x.textContent)));
      el.normalize();
    };
    const compose = (el, fs, base, W, lim) => {            // своя разбивка на строки; возвращает число строк или 0
      const words = [];                                    // слово: куски в текстовых узлах, края, число знаков и неразрывных пробелов
      let cur = null, gap = null;
      for (const n of textNodes(el)) {
        const t = n.data;
        for (let i = 0; i < t.length;) {
          const br = isBreak(t.charCodeAt(i));
          let j = i + 1;
          while (j < t.length && isBreak(t.charCodeAt(j)) === br) j++;
          if (br) { if (cur && !gap) gap = { n, a: i, b: i + 1 }; cur = null; }
          else {
            if (!cur) { cur = { segs: [], glyphs: 0, nb: 0 }; words.push(cur); }
            cur.segs.push({ n, a: i, b: j }); cur.glyphs += j - i;
            for (let k = i; k < j; k++) if (t.charCodeAt(k) === 160) cur.nb++;
          }
          i = j;
        }
      }
      if (words.length < 4 || !gap) return 0;
      el.style.whiteSpace = 'nowrap';                      // в одну строку: края слов и ширина пробела без выключки
      for (const w of words) { const a = w.segs[0], b = w.segs[w.segs.length - 1]; w.x = rect(a.n, a.a, a.a + 1).left; w.r = rect(b.n, b.b - 1, b.b).right; }
      const s0 = rect(gap.n, gap.a, gap.b).width;
      el.style.whiteSpace = '';
      const m = words.length, INF = 1e9, room = W - 0.75;
      const cost = new Array(m + 1).fill(INF), prev = new Array(m + 1).fill(-1), lsOf = new Array(m + 1).fill(0), ragOf = new Array(m + 1).fill(false);
      const short = (free) => RAG + sq(free / room) * 60;  // короткая строка: чем полнее, тем лучше
      const canRag = (i, free) => lim.rag && free <= room * (1 - RAG_FILL) && !ragOf[i];   // заполнена на три четверти и не следом за короткой
      cost[0] = 0;
      for (let j = 1; j <= m; j++) {                       // лучшая разбивка слов 0…j−1, если строка кончается перед словом j
        let G = -1, n = -1;                                // число знаков и растяжимых пробелов в строке
        for (let i = j - 1; i >= 0; i--) {
          const w = words[i];
          G += w.glyphs + 1; n += 1 + w.nb;
          const N = words[j - 1].r - w.x;                  // ширина строки без выключки
          if (N + lim.min * G * fs > room) break;          // не влезет даже с ужатием
          if (cost[i] >= INF) continue;
          const free = room - N;
          let ls = 0, c, rag = false;
          if (free < 0) { ls = (free - 1) / Math.max(1, G - 4) / fs; if (ls < lim.min) continue; c = sq(ls / lim.min) * 1.5 + 0.1; }   // ужать строку, с запасом на стыки кусков
          else if (j === m) c = m > 6 && (i === j - 1 || N < room * 0.12) ? 2.5 : 0;       // последняя строка — как есть; одно слово в ней хуже
          else if (!n) { ls = free / G / fs; if (ls <= lim.max) c = sq(ls / lim.max) * 2; else if (canRag(i, free)) { ls = 0; rag = true; c = short(free); } else continue; }   // одно слово: если заполняет строку
          else {
            let g = (s0 + free / n) / fs;
            if (g > GAP_OK) { ls = Math.min(lim.max, (g - GAP_LINE) * n / G); g += ls - ls * G / n; }
            if (g <= lim.gap) c = sq((g - s0 / fs) / 0.2) + sq(ls / lim.max);
            else if (canRag(i, free)) { ls = 0; rag = true; c = short(free); }             // без дыр не растянуть — строка останется короткой
            else continue;
          }
          if (cost[i] + c < cost[j]) { cost[j] = cost[i] + c; prev[j] = i; lsOf[j] = ls; ragOf[j] = rag; }
        }
      }
      if (cost[m] >= INF) return 0;
      let total = 0, rags = 0;
      for (let j = m; j > 0; j = prev[j]) { total++; if (ragOf[j]) rags++; }
      if (rags > Math.max(1, Math.floor(total / RAG_PER))) return 0;   // коротких строк слишком много — абзацу лучше левый край
      let count = 0;
      for (let j = m; j > 0; j = prev[j], count++) {       // оборачиваем строки с конца, чтобы не сбить позиции в узлах
        const byNode = new Map();
        for (let k = prev[j]; k < j; k++) for (const s of words[k].segs) { const r = byNode.get(s.n); if (r) r.b = s.b; else byNode.set(s.n, { n: s.n, a: s.a, b: s.b }); }
        let tail = ragOf[j];                               // после короткой строки — принудительный разрыв: такую строку браузер не выключает
        for (const s of [...byNode.values()].reverse()) {
          const mid = s.a ? s.n.splitText(s.a) : s.n;
          if (s.b - s.a < mid.length) mid.splitText(s.b - s.a);
          const span = d.createElement('span');
          span.setAttribute('data-ln', '');
          if (lsOf[j]) span.style.letterSpacing = (base + lsOf[j]).toFixed(4) + 'em';
          mid.replaceWith(span); span.appendChild(mid);
          if (tail) { const br = d.createElement('br'); br.setAttribute('data-ln', ''); span.after(br); tail = false; }
        }
      }
      return count;
    };
    const fit = (el) => {
      unwrap(el);
      el.removeAttribute('data-fit');
      if (!el.offsetParent) return;
      const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize) || 16;
      const px = (v) => parseFloat(v) || 0;
      const worst = () => Math.max(0, ...scan(el, fs).map((L) => L.g));
      const k = fs >= 24 ? 0.75 : 1;                       // в крупном тексте тот же пробел в em выглядит шире — допуск строже
      el.style.textAlign = 'justify';                      // меряем с выключкой; на странице её включает только data-fit
      try {
        if (worst() <= GAP_OK * k) { el.setAttribute('data-fit', 'ok'); return; }   // браузер справился сам
        const W = el.getBoundingClientRect().width - px(cs.paddingLeft) - px(cs.paddingRight) - px(cs.borderLeftWidth) - px(cs.borderRightWidth);
        const plain = !$$('*', el).some((c) => c.tagName === 'BR' || getComputedStyle(c).display !== 'inline');   // только строчные вложения
        for (const base of plain ? LIMITS : []) {
          const lim = k === 1 ? base : Object.assign({}, base, { gap: base.gap * k });
          const n = compose(el, fs, px(cs.letterSpacing) / fs, W, lim);
          if (n && scan(el, fs).length === n - 1 && worst() <= lim.gap + 0.03) { el.setAttribute('data-fit', 'lines'); return; }
          unwrap(el);
        }
        el.setAttribute('data-fit', 'left');
      } finally { el.style.textAlign = ''; }
    };
    const marked = (el) => !!el && getComputedStyle(el).getPropertyValue('--just').trim() === '1';
    const just = $$('p, li, span, dd, figcaption').filter((el) => marked(el) && !marked(el.parentElement));
    if (just.length) {
      just.forEach((el) => { glue(el); el.setAttribute('data-just', ''); });
      let queue = [], timer = 0, spent = 0, height = root.scrollHeight;
      const width = (el) => Math.round(el.getBoundingClientRect().width * 10) / 10;
      const kin = (el) => el.closest('.doc__body, table, section, main') || d.body;   // блок, в котором абзацы — соседи
      const tall = (el) => { const cs = getComputedStyle(el); return el.getBoundingClientRect().height > (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5) * 1.5; };
      const settle = () => {                               // в одном блоке выключка и левый край не смешиваются
        const groups = new Map();
        for (const el of just) {
          if (!el.hasAttribute('data-fit') || !tall(el)) continue;
          const k = kin(el), kind = k.matches('.doc__body') ? '' : el.className || el.tagName;
          let g = groups.get(k); if (!g) groups.set(k, g = new Map());
          let list = g.get(kind); if (!list) g.set(kind, list = []);
          list.push(el);
        }
        groups.forEach((g) => g.forEach((list) => {
          const left = list.filter((el) => el.getAttribute('data-fit') === 'left').length;
          if (list.length < 2 || !left || left / list.length <= 0.25) return;
          list.forEach((el) => { if (el.getAttribute('data-fit') !== 'left') { unwrap(el); el.setAttribute('data-fit', 'left'); } });
        }));
      };
      const pump = () => {                                 // порциями, чтобы не подвешивать страницу
        timer = 0;
        const t0 = performance.now();
        while (queue.length && performance.now() - t0 < 12) {
          const el = queue.shift();
          try { fit(el); } catch (e) { unwrap(el); el.style.textAlign = ''; el.setAttribute('data-fit', 'left'); }   // сбой на одном абзаце не останавливает остальные
          el._w = width(el);
        }
        spent += performance.now() - t0;
        if (queue.length) { timer = setTimeout(pump, 0); return; }
        try { settle(); } catch (e) { /* блок остаётся как посчитан */ }
        busy();
        root.setAttribute('data-just-ms', Math.round(spent));
        if (motion && root.scrollHeight !== height) { height = root.scrollHeight; ScrollTrigger.refresh(); }   // высота страницы изменилась
      };
      const all = () => {                                  // пересчитать все абзацы
        just.forEach((el) => { if (!queue.includes(el)) queue.push(el); });
        if (queue.length && !timer) { root.removeAttribute('data-just-ms'); timer = setTimeout(pump, 0); }
      };
      const fonts = d.fonts;
      const busy = () => root.toggleAttribute('data-fonts-busy', !!fonts && fonts.status === 'loading');   // пока шрифт в пути, выключка снята: строки посчитаны под другой шрифт
      busy();
      if (fonts && fonts.addEventListener) fonts.addEventListener('loading', busy);
      if (!fonts || fonts.status === 'loaded') { queue = just.slice(); pump(); }   // шрифты уже на месте — считаем сразу
      if (fonts && fonts.ready) fonts.ready.then(all);
      if (fonts && fonts.addEventListener) fonts.addEventListener('loadingdone', all);   // шрифт догрузился позже — ширины слов другие
      if ('ResizeObserver' in window) {
        const ro = new ResizeObserver((entries) => {       // скрытый блок показали или у блока сменилась ширина
          for (const e of entries) {
            if (width(e.target) === e.target._w) continue;
            if (!queue.includes(e.target)) queue.push(e.target);
          }
          if (queue.length && !timer) { root.removeAttribute('data-just-ms'); timer = setTimeout(pump, 0); }
        });
        just.forEach((el) => ro.observe(el));
      }
      let rz = 0;
      window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(all, 200); });   // окно или масштаб страницы
      window.addEventListener('load', all);
      d.addEventListener('visibilitychange', () => { if (!d.hidden) all(); });   // страница открылась в фоновой вкладке
      [1500, 5000].forEach((ms) => setTimeout(all, ms));   // страховка: шрифт без события, поздняя вёрстка
    }
  }
})();
