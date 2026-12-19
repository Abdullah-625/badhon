(() => {
'use strict';
const C = window.APP_CONFIG || {};
const $ = id => document.getElementById(id);
const TZ = 'Asia/Dhaka';
const BN = '০১২৩৪৫৬৭৮৯';
const bn = n => String(n).replace(/\d/g, d => BN[d]);
const hasBangla = s => /[\u0980-\u09FF]/.test(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem('bd_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bd_' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('bd_' + k); } catch (e) {} },
};
const S = { staff: [], donors: [], gap: 120, certEvery: 5, sGroup: '', eGroup: '', sel: null, extra: {}, busy: false, loadedAt: 0 };

/* ---------- helpers ---------- */
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
  return e;
}
const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const dmy = s => s ? s.split('-').reverse().join('/') : '';
function dayDiff(a, b) {
  const f = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((f(b) - f(a)) / 864e5);
}
function ago(days) {
  if (days === null) return 'রেকর্ড নেই';
  if (days < 1) return 'আজ';
  if (days < 30) return bn(days) + ' দিন আগে';
  if (days < 365) return bn(Math.floor(days / 30)) + ' মাস আগে';
  return bn(Math.floor(days / 365)) + ' বছর আগে';
}
function normPhone(p) {
  let s = String(p || '').replace(/[০-৯]/g, c => String(c.charCodeAt(0) - 0x09E6)).replace(/\D/g, '');
  if (s.indexOf('880') === 0) s = '0' + s.slice(3);
  if (s.length === 10 && s[0] === '1') s = '0' + s;
  return s;
}
const validLink = l => /^https:\/\//.test(l || '') && !/PASTE/i.test(l);
function status(d) {
  const days = d.last ? dayDiff(d.last, todayStr()) : null;
  const available = days === null || days >= S.gap;
  return { days, available, left: available ? 0 : S.gap - days };
}
function prep(d) {
  d.lname = d.name.toLowerCase().replace(/[.,]/g, ' ');
  d.words = d.lname.split(/\s+/).filter(Boolean);
  return d;
}
function tokens(q) { return q.toLowerCase().replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean); }
function matches(d, tk, digits) {
  if (tk.length && tk.every(t => d.lname.indexOf(t) >= 0)) return true;
  return digits.length >= 3 && d.phones.some(p => p.indexOf(digits) >= 0);
}
function rank(d, tk) { return tk.every(t => d.words.some(w => w.indexOf(t) === 0)) ? 0 : 1; }
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = el('textarea', { readonly: true, class: 'offscreen' });
    ta.value = t; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
    ta.remove(); return ok;
  }
}
function flash(btn, text, back) { btn.textContent = text; setTimeout(() => { btn.textContent = back; }, 1500); }

/* ---------- API ---------- */
async function http(url, opts) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(url, Object.assign({ signal: ctl.signal, redirect: 'follow', cache: 'no-store' }, opts));
    return await r.json();
  } finally { clearTimeout(t); }
}
const apiReady = () => /^https:\/\//.test(C.API_URL || '') && !/PASTE/.test(C.API_URL);
const apiGet = a => http(C.API_URL + '?action=' + a + '&_=' + Date.now());
const apiPost = body => http(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });

function setData(data) {
  S.donors = (data.donors || []).map(prep);
  S.staff = data.staff || S.staff || [];
  S.gap = data.gap || 120; S.certEvery = data.certEvery || 5; S.loadedAt = data.t || Date.now();
  renderSearch();
}
function setFresh(ok) {
  const t = new Date(S.loadedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  $('fresh').textContent = ok ? '✓ ' + t : '⚠ অফলাইন · ' + t;
}
async function loadDonors(force) {
  const cached = store.get('donors', null);
  if (cached && !S.donors.length) { setData(cached); setFresh(false); }
  if (!apiReady()) { $('cfgErr').hidden = false; return; }
  if (!force && cached && Date.now() - cached.t < 30000) { setFresh(true); return; }
  try {
    const r = await apiGet('donors');
    if (!r.ok) throw new Error(r.error || 'error');
    const data = { t: Date.now(), donors: r.donors, gap: r.gap, certEvery: r.certEvery, staff: r.staff || [] };
    store.set('donors', data); setData(data); setFresh(true);
    if (!$('sugg').hidden) showSugg($('f_name').value);
  } catch (e) { if (S.donors.length) setFresh(false); else $('results').replaceChildren(el('div', { class: 'notice err', text: 'তালিকা লোড হয়নি। ইন্টারনেট দেখে ↻ চাপুন।' })); }
}

/* ---------- chips / tabs ---------- */
function mkChips(id, onPick) {
  const box = $(id);
  box.replaceChildren(...(C.GROUPS || []).map(g => el('button', { type: 'button', class: 'chip', 'data-g': g, text: g })));
  box.addEventListener('click', e => { const g = e.target.dataset && e.target.dataset.g; if (g) onPick(g); });
}
function markChips(id, g) { document.querySelectorAll('#' + id + ' .chip').forEach(c => c.classList.toggle('on', c.dataset.g === g)); }
function showTab(name) {
  $('tab-search').hidden = name !== 'search';
  $('tab-entry').hidden = name !== 'entry';
  $('navSearch').classList.toggle('on', name === 'search');
  $('navEntry').classList.toggle('on', name === 'entry');
  if (name === 'entry') applyCalled();
}

/* ---------- খোঁজা ---------- */
function markCalled(d, phone) {
  store.set('called', { id: d.id, name: d.name, phone: phone, group: d.group, t: Date.now() });
  updateDot();
}
function getCalled() {
  const c = store.get('called', null);
  if (c && Date.now() - c.t > 12 * 3600 * 1000) { store.del('called'); return null; }
  return c;
}
function updateDot() { $('dot').hidden = !getCalled(); }

function donorCard(d, waiting) {
  const st = status(d);
  const sub = bn(d.count) + ' বার · শেষ: ' + (d.last ? ago(st.days) + ' (' + dmy(d.last) + ')' : 'রেকর্ড নেই') +
    (waiting ? ' · ' + bn(st.left) + ' দিন পরে available' : '');
  const phone = d.phones[0] || '';
  const callRow = phone && el('div', { class: 'callrow' },
    el('span', { class: 'num', text: phone }),
    el('a', { class: 'btn call', href: 'tel:' + phone, onclick: () => markCalled(d, phone), text: '📞 কল' }),
    el('button', { type: 'button', class: 'btn ghost', text: 'কপি', onclick: async e => {
      const b = e.currentTarget; markCalled(d, phone);
      flash(b, (await copyText(phone)) ? '✓' : '✗', 'কপি');
    } }));
  const more = d.phones.length > 1 && el('details', null, el('summary', { text: 'আরও ' + bn(d.phones.length - 1) + 'টি নম্বর' }),
    d.phones.slice(1).map(p => el('div', { class: 'callrow' },
      el('span', { class: 'num', text: p }),
      el('a', { class: 'btn call', href: 'tel:' + p, onclick: () => markCalled(d, p), text: '📞 কল' }))));
  return el('div', { class: 'card' + (waiting ? ' rest' : '') },
    el('div', { class: 'row' }, el('div', null, el('div', { class: 'name', text: d.name }), el('div', { class: 'sub', text: sub })),
      el('span', { class: 'badge', text: d.group })),
    callRow, more);
}
function renderSearch() {
  const q = $('q').value.trim();
  $('qWarn').hidden = !hasBangla(q);
  const box = $('results');
  if (!S.sGroup && !q) { box.replaceChildren(el('div', { class: 'empty', text: 'রক্তের গ্রুপ বাছুন' })); return; }
  const tk = tokens(q), dg = q.replace(/\D/g, '');
  const list = S.donors.filter(d => (!S.sGroup || d.group === S.sGroup) && (!q || matches(d, tk, dg)));
  const avail = [], wait = [];
  list.forEach(d => { const st = status(d); (st.available ? avail : wait).push({ d, st }); });
  avail.sort((a, b) => (b.st.days === null ? 1e9 : b.st.days) - (a.st.days === null ? 1e9 : a.st.days));
  wait.sort((a, b) => a.st.left - b.st.left);
  const out = [el('h3', { text: '✅ Available (' + bn(avail.length) + ' জন)' })];
  if (avail.length) avail.slice(0, 80).forEach(x => out.push(donorCard(x.d, false)));
  else out.push(el('div', { class: 'empty', text: 'এখন কেউ available নেই' }));
  if (wait.length) out.push(el('details', null, el('summary', { text: '⏳ এখনো available নয় (' + bn(wait.length) + ' জন)' }),
    wait.slice(0, 80).map(x => donorCard(x.d, true))));
  box.replaceChildren(...out);
}

/* ---------- এন্ট্রি: নাম সাজেশন ---------- */
function clearSel() { S.sel = null; $('selInfo').hidden = true; }
function selectDonor(d, phone) {
  S.sel = d;
  $('f_name').value = d.name;
  $('f_phone').value = phone || d.phones[0] || '';
  S.eGroup = d.group; markChips('eChips', d.group);
  const st = status(d);
  $('selInfo').textContent = '✓ আগের ডোনার · ' + bn(d.count) + ' বার · শেষ: ' + ago(st.days) + (st.available ? '' : ' · ⏳ ' + bn(st.left) + ' দিন পরে available');
  $('selInfo').hidden = false;
  $('nameWarn').hidden = true;
  $('sugg').hidden = true;
}
function showSugg(v) {
  const box = $('sugg');
  v = v.trim();
  if (v.length < 2 || hasBangla(v)) { box.hidden = true; return; }
  const tk = tokens(v), dg = v.replace(/\D/g, '');
  const list = S.donors.filter(d => d !== S.sel && matches(d, tk, dg))
    .sort((a, b) => rank(a, tk) - rank(b, tk) || a.name.localeCompare(b.name)).slice(0, 6);
  if (!list.length) { box.hidden = true; return; }
  box.replaceChildren(...list.map(d => {
    const st = status(d);
    const li = el('li', { role: 'option' },
      el('div', { class: 'n', text: d.name }),
      el('div', { class: 'm', text: d.group + ' · ' + (d.phones[0] || '') + ' · ' + bn(d.count) + ' বার · ' + (st.available ? '✅' : '⏳ ' + bn(st.left) + ' দিন') }));
    li.addEventListener('mousedown', e => e.preventDefault());
    li.addEventListener('click', () => { selectDonor(d); $('f_name').blur(); });
    return li;
  }));
  box.hidden = false;
}
function applyCalled() {
  updateDot();
  const c = getCalled();
  const ban = $('calledBanner');
  if (!c) { ban.hidden = true; return; }
  if (!S.sel && !$('f_name').value.trim() && !$('f_phone').value.trim()) {
    const d = S.donors.find(x => x.id === c.id);
    if (d) selectDonor(d, c.phone);
    else { $('f_name').value = c.name; $('f_phone').value = c.phone; S.eGroup = c.group; markChips('eChips', c.group); }
  }
  ban.replaceChildren(el('span', { text: '📞 শেষ কল: ' + c.name }),
    el('button', { type: 'button', class: 'link', text: 'বাদ দিন', onclick: () => { store.del('called'); resetForm(); applyCalled(); } }));
  ban.hidden = false;
}
function resetForm() {
  $('f_name').value = ''; $('f_phone').value = '';
  S.eGroup = ''; markChips('eChips', ''); clearSel(); S.extra = {};
  $('nameWarn').hidden = true; $('sugg').hidden = true;
  $('f_date').value = todayStr(); $('f_date').hidden = true; $('dateLabel').textContent = 'আজ';
}

/* ---------- এন্ট্রি: কর্মী বাছাই ---------- */
function findStaff(v) {
  const k = String(v || '').trim().toLowerCase();
  return k ? S.staff.find(s => s.en.toLowerCase() === k || s.bn === v.trim()) : null;
}
function showStaff(v) {
  const box = $('staffSugg');
  const tk = tokens(v || '');
  const list = S.staff.filter(s => !tk.length || tk.every(t => (s.en + ' ' + s.bn).toLowerCase().indexOf(t) >= 0)).slice(0, 12);
  if (!list.length || (list.length === 1 && findStaff(v))) { box.hidden = true; return; }
  box.replaceChildren(...list.map(s => {
    const li = el('li', { role: 'option' }, el('div', { class: 'n', text: s.en || s.bn }),
      el('div', { class: 'm', text: [s.bn, s.post].filter(Boolean).join(' · ') }));
    li.addEventListener('mousedown', e => e.preventDefault());
    li.addEventListener('click', () => { $('f_by').value = s.en || s.bn; box.hidden = true; $('nameWarn').hidden = true; });
    return li;
  }));
  box.hidden = false;
}

/* ---------- এন্ট্রি: সেভ ---------- */
function notice(cls, text, actions) {
  $('notice').replaceChildren(el('div', { class: 'notice ' + cls }, el('div', { text: text }),
    (actions || []).map(a => el('button', { type: 'button', class: 'btn ' + (a.cls || 'ghost'), text: a.label, onclick: a.fn }))));
}
const clearNotice = () => $('notice').replaceChildren();
function hallInfo() {
  const halls = C.HALLS || [];
  if (!halls.length) return { name: '', link: '' };
  const h = halls.length === 1 ? halls[0] : (halls[Number($('f_hall').value)] || halls[0]);
  return { name: h.name, link: validLink(h.link) ? h.link : '' };
}
async function submit() {
  clearNotice();
  const name = $('f_name').value.trim().replace(/\s+/g, ' ');
  const phone = normPhone($('f_phone').value);
  const by = $('f_by').value.trim().replace(/\s+/g, ' ');
  if (!name) return notice('err', 'ডোনারের নাম লিখুন');
  if (hasBangla(name) || (hasBangla(by) && !findStaff(by))) return notice('err', 'নাম ইংরেজিতে লিখুন');
  if (!/^01[3-9]\d{8}$/.test(phone)) return notice('err', 'ফোন নম্বর ঠিক নয় (যেমন 01712345678)');
  if (!S.eGroup) return notice('err', 'রক্তের গ্রুপ বাছুন');
  if (!by) return notice('err', 'কে নিয়ে গেছে সেই কর্মীর নাম লিখুন');
  let pin = store.get('pin', '');
  if (!pin) {
    pin = $('f_pin').value.trim();
    if (!pin) { $('pinWrap').hidden = false; $('f_pin').focus(); return notice('err', 'কর্মী PIN দিন'); }
  }
  const hall = hallInfo();
  const body = Object.assign({
    action: 'add', pin: pin, name: name, phone: phone, group: S.eGroup, by: by,
    ref: $('f_ref').value, date: $('f_date').value || todayStr(), link: S.sel ? S.sel.id : undefined,
  }, S.extra);
  setBusy(true);
  try {
    const r = await apiPost(body);
    if (!r.ok) {
      if (r.code === 'pin') { store.del('pin'); $('pinWrap').hidden = false; }
      notice('err', r.error || 'সমস্যা হয়েছে');
    } else if (r.status === 'ok') { store.set('pin', pin); done(r, { by, hall }); }
    else if (r.status === 'similar') {
      notice('', '⚠️ একই রকম নামে আগে ডোনার আছে। একই ব্যক্তি হলে বাছুন:', r.candidates.map(c => ({
        label: c.name + ' · ' + (c.phones[0] || '') + ' · ' + bn(c.count) + ' বার (এই ব্যক্তিই)',
        fn: () => { S.extra.link = c.id; submit(); } })).concat([{ label: 'না, এটা নতুন ডোনার', cls: 'call', fn: () => { S.extra.link = 'new'; submit(); } }]));
    } else if (r.status === 'too_soon') {
      notice('', '⚠️ ' + r.name + ' সর্বশেষ ' + bn(r.gap) + ' দিন আগে রক্ত দিয়েছেন (' + bn(r.gapDays) + ' দিনের কম)। তবুও এন্ট্রি করবেন?', [
        { label: 'হ্যাঁ, এন্ট্রি করুন', cls: 'call', fn: () => { S.extra.confirm = true; submit(); } },
        { label: 'বাতিল', fn: clearNotice }]);
    } else if (r.status === 'group_diff') {
      notice('', '⚠️ ' + r.name + '-এর গ্রুপ আগে ' + r.saved + ' সেভ করা আছে, আপনি ' + r.given + ' দিয়েছেন।', [
        { label: 'গ্রুপ ' + r.given + ' করে আপডেট করুন', cls: 'call', fn: () => { S.extra.fixGroup = true; submit(); } },
        { label: 'আগেরটাই (' + r.saved + ') রাখুন', fn: () => { S.eGroup = r.saved; markChips('eChips', r.saved); submit(); } }]);
    } else notice('err', r.message || 'সমস্যা হয়েছে');
  } catch (e) { notice('err', 'ইন্টারনেট সমস্যা। আবার চেষ্টা করুন (সেভ হয়েছে কি না নিশ্চিত না হলে আগে খুঁজে দেখুন)।'); }
  setBusy(false);
}
function setBusy(b) { S.busy = b; $('saveBtn').disabled = b; $('saveBtn').textContent = b ? 'সেভ হচ্ছে…' : 'সেভ করুন'; }

const toBn = s => String(s == null ? '' : s).replace(/\d/g, d => BN[d]);
const groupBn = g => String(g).replace('+', '(+ve)').replace('-', '(-ve)');
function buildMessage(v) {
  return String(C.MESSAGE_TEMPLATE || '').replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? '' : v[k])).replace(/[ \t]+$/gm, '');
}
function done(r, ctx) {
  store.set('by', ctx.by); store.set('ref', $('f_ref').value);
  store.del('called'); updateDot(); $('pinWrap').hidden = true;
  const info = r.info || {};
  const staff = findStaff(ctx.by);
  const dateVal = $('f_date').value || todayStr();
  const isNew = r.count === 1;
  const fixed = { date: toBn(dmy(dateVal)), phone: toBn(r.phone), group: groupBn(r.group), comment: $('f_ref').value, hall: ctx.hall.name };
  const FIELDS = [
    ['name', 'রক্তদাতার নাম', info.name || r.name, true],
    ['faculty', 'অনুষদ', info.faculty || '', false],
    ['level', 'লেভেল', info.level || '', false],
    ['room', 'রুম নং', info.room || '', false],
    ['medium', 'মাধ্যম', '', false],
    ['purpose', 'রক্তদানের কারণ', C.DEFAULT_PURPOSE || '', false],
    ['manager', 'ম্যানেজ (কর্মী)', staff ? staff.bn || staff.en : ctx.by, true],
  ];
  const inputs = {};
  const pre = el('pre', { class: 'msg' });
  const current = () => {
    const v = Object.assign({}, fixed);
    FIELDS.forEach(f => { v[f[0]] = inputs[f[0]].value.trim(); });
    v.name = v.name + (isNew ? '(নতুন)' : '');
    v.room = toBn(v.room); v.level = toBn(v.level);
    return buildMessage(v);
  };
  const refresh = () => {
    FIELDS.forEach(f => inputs[f[0]].classList.toggle('missing', !inputs[f[0]].value.trim()));
    pre.textContent = current();
  };
  const grid = el('div', { class: 'fgrid' }, FIELDS.map(f => {
    const inp = el('input', { type: 'text', lang: 'bn', autocomplete: 'off', value: f[2], list: f[0] === 'purpose' ? 'purposeList' : false });
    inp.value = f[2]; inp.addEventListener('input', refresh); inputs[f[0]] = inp;
    return el('div', { class: f[3] ? 'wide' : '' }, el('label', { text: f[1] }), inp);
  }));
  const dl = el('datalist', { id: 'purposeList' }, (C.PURPOSES || []).map(p => el('option', { value: p })));
  const hint = !r.info ? el('div', { class: 'hint', text: 'ℹ️ এই নম্বর Info তালিকায় নেই — হলুদ ঘরগুলো নিজে পূরণ করুন।' }) : null;
  const title = '✅ ' + r.name + ' — ' + bn(r.count) + ' নম্বর রক্তদান' + (r.cert ? ' · 🏅 সার্টিফিকেটের যোগ্য!' : '');
  const box = $('done');
  box.replaceChildren(
    el('div', { class: 'title', text: title }), hint, grid, dl,
    el('div', { class: 'sub', text: 'Messenger-এ পাঠানোর মেসেজ:' }), pre,
    el('div', { class: 'dbtns' },
      el('button', { type: 'button', class: 'btn ghost', text: '📋 কপি', onclick: async e => { const b = e.currentTarget; flash(b, (await copyText(current())) ? '✓ কপি হয়েছে' : '✗ হয়নি', '📋 কপি'); } }),
      ctx.hall.link && el('a', { class: 'btn call', href: ctx.hall.link, target: '_blank', rel: 'noopener noreferrer', text: '💬 Open Messenger', onclick: () => { copyText(current()); } })),
    el('button', { type: 'button', class: 'primary btn full', text: '＋ নতুন এন্ট্রি', onclick: () => { box.hidden = true; $('entryForm').hidden = false; clearNotice(); applyCalled(); } }));
  refresh();
  $('entryForm').hidden = true; box.hidden = false; clearNotice();
  resetForm();
  loadDonors(true);
}

/* ---------- init ---------- */
function init() {
  mkChips('sChips', g => { S.sGroup = S.sGroup === g ? '' : g; markChips('sChips', S.sGroup); renderSearch(); });
  mkChips('eChips', g => { S.eGroup = g; markChips('eChips', g); });
  $('q').addEventListener('input', renderSearch);

  $('navSearch').addEventListener('click', () => showTab('search'));
  $('navEntry').addEventListener('click', () => showTab('entry'));
  $('refresh').addEventListener('click', () => loadDonors(true));

  const refs = C.REFERENCES || [];
  $('refWrap').hidden = !refs.length;
  $('f_ref').replaceChildren(el('option', { value: '', text: '— বাছুন —' }), ...refs.map(r => el('option', { value: r, text: r })));
  $('f_ref').value = store.get('ref', '');
  const halls = C.HALLS || [];
  if (halls.length > 1) {
    $('hallWrap').hidden = false;
    $('f_hall').replaceChildren(...halls.map((h, i) => el('option', { value: String(i), text: h.name })));
    $('f_hall').value = store.get('hall', '0');
  }
  $('f_by').value = store.get('by', '');
  if (!store.get('pin', '')) $('pinWrap').hidden = false;
  $('f_date').value = todayStr(); $('f_date').max = todayStr();
  $('dateToggle').addEventListener('click', () => { $('f_date').hidden = false; $('dateToggle').hidden = true; });
  $('f_date').addEventListener('change', () => { $('dateLabel').textContent = dmy($('f_date').value); });

  const nameIn = $('f_name');
  nameIn.addEventListener('input', () => {
    const v = nameIn.value;
    $('nameWarn').hidden = !hasBangla(v);
    if (S.sel && v.trim() !== S.sel.name) clearSel();
    showSugg(v);
  });
  $('f_by').addEventListener('input', e => { $('nameWarn').hidden = !hasBangla(nameIn.value); showStaff(e.target.value); });
  $('f_by').addEventListener('focus', e => showStaff(e.target.value));
  $('f_phone').addEventListener('input', e => { const v = e.target.value; const n = v.replace(/[০-৯]/g, c => String(c.charCodeAt(0) - 0x09E6)); if (n !== v) e.target.value = n; });
  document.addEventListener('click', e => { document.querySelectorAll('.sugg').forEach(u => { if (!u.parentElement.contains(e.target)) u.hidden = true; }); });
  $('entryForm').addEventListener('submit', e => { e.preventDefault(); if (S.busy) return; S.extra = {}; submit(); });


  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('install').hidden = false; });
  $('install').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('install').hidden = true; });
  window.addEventListener('appinstalled', () => { $('install').hidden = true; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { loadDonors(false); updateDot(); } });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  renderSearch(); updateDot(); loadDonors(false);
}
init();
})();
