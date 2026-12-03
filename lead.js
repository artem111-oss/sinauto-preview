/* Sin Auto: заявка на запись. Сервис сам перезванивает и ставит время.
   Адрес API — data-api формы: "/api" (тот же сайт), полный адрес или "demo" (макет без сервера).
   Если сервер не отвечает, форма честно предлагает позвонить или написать. */
(() => {
  const d = document;
  const form = d.querySelector('[data-lead]');
  if (!form) return;
  const $ = (s, c = d) => c.querySelector(s), $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const api = (form.dataset.api || '').replace(/\/+$/, '');
  const tz = form.dataset.tz || 'Asia/Yekaterinburg';
  const offline = $('[data-offline]'), done = $('[data-done]');
  const note = $('[data-note]', form), submit = $('[data-submit]', form);
  const dateWrap = $('[data-date-wrap]', form), dateIn = $('[data-date]', form);

  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const addDays = (iso, n) => { const x = new Date(iso + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  dateIn.min = todayIso; dateIn.max = addDays(todayIso, 60);

  if (api === 'demo') {
    const bar = d.createElement('p');
    bar.className = 'booking__demo';
    bar.setAttribute('role', 'note');
    bar.textContent = 'Демонстрация: заявка в сервис не уходит.';
    form.prepend(bar);
  }

  /* работа из ссылки: zapis/?service=alignment&need=… */
  const q = new URLSearchParams(location.search);
  const want = q.get('service');
  if (want) { const r = $$('input[name="service"]', form).find((x) => x.value === want); if (r) r.checked = true; }
  const need = q.get('need');
  if (need) $('[data-comment]', form).value = need.slice(0, 200);

  $$('input[name="day"]', form).forEach((r) => r.addEventListener('change', () => {
    const custom = r.value === 'date' && r.checked;
    dateWrap.hidden = !custom;
    if (custom) dateIn.focus();
  }));

  const val = (name) => { const el = form.elements[name]; return el && el.value !== undefined ? String(el.value).trim() : ''; };
  const fail = (el, text) => { note.textContent = text; if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); } };
  form.addEventListener('input', (e) => { if (e.target.removeAttribute) e.target.removeAttribute('aria-invalid'); note.textContent = ''; });

  const goOffline = () => {
    form.hidden = true;
    if (offline) { offline.hidden = false; offline.focus({ preventScroll: true }); offline.scrollIntoView({ block: 'start' }); }
  };

  const demoPromise = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const m = +p.hour * 60 + +p.minute;
    return m >= 600 && m < 1185 ? 'Перезвоним в течение 15 минут.' : (m < 600 ? 'Сейчас мы закрыты. Перезвоним сегодня после 10:00.' : 'Сейчас мы закрыты. Перезвоним завтра после 10:00.');
  };

  const send = async (body) => {
    if (api === 'demo') { await new Promise((r) => setTimeout(r, 300)); return { status: 201, data: { id: 0, status: 'new', promise: demoPromise() } }; }
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 10000);
    try {
      const res = await fetch(api + '/leads', { method: 'POST', signal: ctl.signal, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (res.status >= 500 || !data) return null;
      return { status: res.status, data };
    } catch (e) { return null; } finally { clearTimeout(t); }
  };

  let busy = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const name = form.elements.name, phone = form.elements.phone, consent = form.elements.consent_pd;
    if (!val('name')) return fail(name, 'Напишите, как к вам обращаться.');
    if (val('phone').replace(/\D/g, '').length < 10) return fail(phone, 'Проверьте номер телефона: нужно 10–11 цифр.');
    const dayMode = val('day');
    if (dayMode === 'date' && !dateIn.value) return fail(dateIn, 'Выберите день или отметьте «Как можно скорее».');
    if (!consent.checked) return fail(consent, 'Отметьте согласие: без него мы не можем вам перезвонить.');
    const day = dayMode === 'today' ? todayIso : dayMode === 'tomorrow' ? addDays(todayIso, 1) : dayMode === 'date' ? dateIn.value : '';
    const body = {
      name: val('name'), phone: val('phone'), service: val('service'), when_day: day, when_part: val('when_part') || 'any',
      car: val('car'), comment: val('comment'), consent_pd: true, consent_text_version: form.dataset.consentVersion || '',
      website: val('website'),
    };
    busy = true; submit.disabled = true; form.classList.add('is-loading'); note.textContent = 'Отправляем…';
    const r = await send(body);
    busy = false; submit.disabled = false; form.classList.remove('is-loading');
    if (!r) return goOffline();
    if (r.status === 201) {
      const svc = $$('input[name="service"]', form).find((x) => x.checked);
      $('[data-done-promise]').textContent = r.data.promise || 'Перезвоним в рабочее время.';
      $('[data-done-what]').textContent = (svc ? svc.dataset.name : 'Заявка') + '. Звонок с номера сервиса — возьмите трубку.';
      form.hidden = true; done.hidden = false; done.focus({ preventScroll: true }); done.scrollIntoView({ block: 'start' });
      try { if (window.ym) { const m = +((d.querySelector('meta[name="box-metrika"]') || {}).content || 0); if (m) window.ym(m, 'reachGoal', 'lead'); } } catch (err) { /* без Метрики работает */ }
      return;
    }
    const field = { bad_phone: phone, bad_name: name, consent_required: consent, bad_date: dateIn }[r.data.error];
    fail(field || null, r.data.message || 'Не получилось отправить. Позвоните нам.');
  });
})();
