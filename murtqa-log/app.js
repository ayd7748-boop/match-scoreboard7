/* دوري مرتقى — الإحصائيات والسجل (عام + لوحة المسؤولين) */
(function(){
'use strict';
const SITES = [
  { id:'match-scoreboard6', name:'الناشئين', prog:['junior'], joker:false, url:'murtqa-juniors.vercel.app' },
  { id:'match-scoreboard7', name:'الناشئين', prog:['junior'], joker:true, url:'murtqa-juniors-joker.vercel.app' },
  { id:'match-scoreboard8', name:'البرنامجين', prog:['youth','junior'], joker:false, url:'murtqa-programs.vercel.app' },
  { id:'match-scoreboard9', name:'البرنامجين', prog:['youth','junior'], joker:true, url:'murtqa-programs-joker.vercel.app' },
];
const SLUG = { 'juniors':'match-scoreboard6', 'juniors-joker':'match-scoreboard7', 'programs':'match-scoreboard8', 'programs-joker':'match-scoreboard9' };
const FIXED = SLUG[location.pathname.replace(/^\/+|\/+$/g, '')] || '';
const MERGED = { 'match-scoreboard6':'https://murtqa-juniors.vercel.app', 'match-scoreboard7':'https://murtqa-juniors-joker.vercel.app', 'match-scoreboard8':'https://murtqa-programs.vercel.app', 'match-scoreboard9':'https://murtqa-programs-joker.vercel.app' };
// opened on its own (not inside the match link) -> go to the merged link, which shows the same stats + sign-in
if (FIXED && window.top === window && !/[?&]standalone/.test(location.search)) { location.replace(MERGED[FIXED] + '/'); }
const LOC = 'ar-SA-u-nu-latn', DLOC = 'ar-SA-u-ca-gregory-nu-latn';
const ROLE_NAME = { admin:'مسؤول النظام', manager:'إدارة الدوري', operator:'مشغّل المباريات' };
const RANK = { operator:1, manager:2, admin:3 };
const A = window.MURTQA_ASSETS || { logos:{}, league:'' };
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ss = { get(k){ try{ return sessionStorage.getItem(k); }catch(e){ return null; } }, set(k,v){ try{ v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k,v); }catch(e){} } };

const S = { site:'', tab:'matches', tour:'', matches:[], cfg:null, fixtures:[], counts:{}, role:null, token:ss.get('mlog-tok'), q:'', filt:'', priv:false, tpl:'scorer', fmt:'post' };
const can = (need) => !!S.role && RANK[S.role] >= RANK[need];

/* ---------------- api ---------------- */
async function api(path, opt){
  opt = opt || {};
  const h = {};
  if (S.token) h.authorization = 'Bearer ' + S.token;
  if (opt.body !== undefined) h['content-type'] = 'application/json';
  const r = await fetch('/api/' + path, { method: opt.method || 'GET', headers: h, body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined, cache:'no-store' });
  let j = {}; try{ j = await r.json(); }catch(e){}
  if (r.status === 401 && S.token && !opt.noLogout){ logout(true); }
  if (!r.ok) throw Object.assign(new Error(j.error || ('HTTP ' + r.status)), { status: r.status, data: j });
  return j;
}
const toast = (m, ms) => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), ms || 3000); };

/* ---------------- helpers ---------------- */
const photoURL = (id) => id ? '/api/photo?id=' + encodeURIComponent(id) : '';
function teamInfo(n){ return (S.cfg && S.cfg.teams && S.cfg.teams[n]) || null; }
function teamLogoSrc(n){ const t = teamInfo(n); return (t && t.logo) ? photoURL(t.logo) : (A.logos[n] || ''); }
function logo(n, cls){ const s = teamLogoSrc(n); return s ? `<img class="lg ${cls||''}" src="${s}" alt="">` : `<span class="badge ${cls||''}">${esc(String(n||'?').replace(/^ال/,'').charAt(0))}</span>`; }
function findPlayer(name, team){
  if (!S.cfg) return null;
  const teams = team ? [team] : Object.keys(S.cfg.teams);
  for (const t of teams){ const p = ((S.cfg.teams[t] || {}).players || []).find(x => x.name === name); if (p) return Object.assign({ team: t }, p); }
  const f = (S.cfg.free || []).find(x => x.name === name); if (f) return Object.assign({ team: '' }, f);
  return null;
}
function avatar(name, team, cls){
  const p = findPlayer(name, team);
  if (p && p.photo) return `<img class="av ${cls||''}" src="${photoURL(p.photo)}" alt="">`;
  const ini = String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('');
  return `<span class="av ${cls||''}">${esc(ini)}</span>`;
}
const dateKey = (d) => { const x = new Date(d); return isNaN(x) ? 'بدون تاريخ' : x.toLocaleDateString(DLOC, { weekday:'long', year:'numeric', month:'long', day:'numeric' }); };
const timeOf = (d, noTime) => { if (noTime) return ''; const x = new Date(d); return isNaN(x) ? '' : x.toLocaleTimeString(LOC, { hour:'numeric', minute:'2-digit' }); };
const fxEnd = (f) => new Date(f.date).getTime() + (f.noTime ? 864e5 : 3 * 3600e3);
const dateOnly = (d) => { const x = d ? new Date(d) : new Date(); const p = (n) => String(n).padStart(2, '0'); return isNaN(x) ? '' : `${x.getFullYear()}-${p(x.getMonth()+1)}-${p(x.getDate())}`; };
const hhmm = (d) => { const x = new Date(d); const p = (n) => String(n).padStart(2, '0'); return isNaN(x) ? '' : `${p(x.getHours())}:${p(x.getMinutes())}`; };
function statusChip(m){
  if (m.status === 'finished') return '<span class="chip st-fin">انتهت</span>' + (m.edited ? ' <span class="chip st-edit">معدّلة</span>' : '');
  const stale = Date.now() - new Date(m.updated || m.date).getTime() > 3 * 3600e3;
  return stale ? '<span class="chip st-open">لم تُغلق</span>' : '<span class="chip st-live"> مباشرة</span>';
}
const matchesF = () => S.matches.filter(m => !S.tour || m.tournament === S.tour);
const finished = () => matchesF().filter(m => m.status === 'finished');
const pts = () => (S.cfg && S.cfg.points) || { w:1, d:1, l:0 };

function standings(){
  const P = pts(), T = {};
  const row = (n) => T[n] || (T[n] = { team:n, p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0, form:[] });
  (S.cfg ? (S.cfg.order || Object.keys(S.cfg.teams)) : []).forEach(row);
  finished().slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(m => {
    const a = row(m.t1), b = row(m.t2);
    a.p++; b.p++; a.gf += m.s1; a.ga += m.s2; b.gf += m.s2; b.ga += m.s1;
    if (m.s1 > m.s2){ a.w++; b.l++; a.pts += P.w; b.pts += P.l; a.form.push('W'); b.form.push('L'); }
    else if (m.s2 > m.s1){ b.w++; a.l++; b.pts += P.w; a.pts += P.l; b.form.push('W'); a.form.push('L'); }
    else { a.d++; b.d++; a.pts += P.d; b.pts += P.d; a.form.push('D'); b.form.push('D'); }
  });
  return Object.values(T).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.team.localeCompare(y.team, 'ar'));
}
function playerStats(){
  const P = {};
  const row = (name, team) => P[name + '|' + team] || (P[name + '|' + team] = { name, team, g:0, y:0, r:0, star:0, mp:new Set(), pts:0 });
  finished().forEach(m => (m.events || []).forEach(e => {
    if (!e.player) return;
    const team = e.teamName || (e.team === 2 ? m.t2 : m.t1);
    const r = row(e.player, team); r.mp.add(m.id);
    if (e.type === 'goal') r.g += 1;
    else if (e.type === 'yellow') r.y++;
    else if (e.type === 'red') r.r++;
    else if (e.type === 'card' && e.star) r.star++;
  }));
  return Object.values(P).map(p => Object.assign(p, { mp: p.mp.size, score: p.g * 3 + p.star * 2 - p.y - p.r * 3 }));
}
function bestPlayer(){
  const b = S.cfg && S.cfg.best;
  if (b && b.name) { const st = playerStats().find(p => p.name === b.name) || { g:0, star:0, mp:0 }; return Object.assign({ chosen:true }, st, b); }
  return playerStats().filter(p => p.score > 0).sort((a, c) => c.score - a.score)[0] || null;
}

/* ---------------- auth ---------------- */
function renderAuth(){
  const b = $('#auth-btn');
  if (S.role){ b.className = 'auth on'; b.innerHTML = `👤 ${ROLE_NAME[S.role]} • خروج`; }
  else { b.className = 'auth'; b.innerHTML = '🔒 دخول المسؤولين'; }
}
async function okHash(s){ try{ const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('murtqa|' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }catch(e){ return ''; } }
function logout(expired){
  try{ if (window.parent !== window) window.parent.postMessage({ type:'murtqa-logout' }, '*'); }catch(e){}
  S.role = null; S.token = null; ss.set('mlog-tok', null); renderAuth(); renderTabs();
  if (['designs','admin'].includes(S.tab)) S.tab = 'matches';
  if (expired) toast('انتهت الجلسة — سجّل الدخول من جديد');
  if (S.site) load();
}
function loginDialog(){
  const sh = sheet2(`<div style="text-align:center"><div style="font-size:2.2rem">🔐</div><h2 style="margin:6px 0 0">دخول المسؤولين</h2>
    <p class="note" id="lmsg">أدخل الرمز السري (مسؤول النظام أو إدارة الدوري أو مشغّل المباريات)</p>
    <input id="lcode" class="code-in" type="password" autocomplete="off" inputmode="text">
    <div class="row" style="justify-content:center"><button class="btn gold" id="lok">دخول</button><button class="btn" data-close>إلغاء</button></div></div>`);
  const inp = $('#lcode', sh); setTimeout(() => inp.focus(), 60);
  const go = async () => {
    const code = inp.value.trim(); if (!code) return;
    $('#lok', sh).disabled = true;
    try{
      const j = await api('auth', { method:'POST', body:{ code }, noLogout:true });
      try{ if (window.parent !== window) window.parent.postMessage({ type:'murtqa-auth', token:j.token, role:j.role, exp:j.exp, okh: await okHash(code) }, '*'); }catch(e){}
      S.role = j.role; S.token = j.token; ss.set('mlog-tok', j.token);
      closeSheet2(); renderAuth(); renderTabs(); toast('✓ مرحبًا — ' + ROLE_NAME[j.role]);
      if (S.site) load();
    }catch(e){
      $('#lmsg', sh).textContent = e.status === 429 ? 'محاولات كثيرة — انتظر 10 دقائق.' : e.status === 401 ? 'الرمز غير صحيح.' : 'تعذر الدخول: ' + e.message;
      inp.select();
    }finally{ const b = $('#lok', sh); if (b) b.disabled = false; }
  };
  $('#lok', sh).onclick = go; inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
}
$('#auth-btn').onclick = () => S.role ? logout() : loginDialog();

/* ---------------- overlays ---------------- */
function sheet(html){ const ov = $('#ov'), sh = $('#sheet'); sh.innerHTML = html; ov.classList.add('show'); ov.scrollTop = 0; bindClose(sh, closeSheet); return sh; }
function closeSheet(){ $('#ov').classList.remove('show'); $('#sheet').innerHTML = ''; if (S.site) history.replaceState(null, '', FIXED ? '#' + S.tab : '#' + S.site + '/' + S.tab); }
function sheet2(html){ const ov = $('#ov2'), sh = $('#sheet2'); sh.innerHTML = html; ov.classList.add('show'); bindClose(sh, closeSheet2); return sh; }
function closeSheet2(){ $('#ov2').classList.remove('show'); $('#sheet2').innerHTML = ''; }
function bindClose(sh, fn){ $$('[data-close]', sh).forEach(b => b.onclick = fn); }
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov') closeSheet(); });
$('#ov2').addEventListener('click', e => { if (e.target.id === 'ov2') closeSheet2(); });
addEventListener('keydown', e => { if (e.key === 'Escape'){ if ($('#ov2').classList.contains('show')) closeSheet2(); else closeSheet(); } });
function confirmBox(title, text, yes){
  return new Promise(res => {
    const sh = sheet2(`<h2 style="margin:0 0 8px">${title}</h2><p style="line-height:1.8">${text}</p><div class="row"><button class="btn red" id="cy">${yes}</button><button class="btn" id="cn">إلغاء</button></div>`);
    $('#cy', sh).onclick = () => { closeSheet2(); res(true); }; $('#cn', sh).onclick = () => { closeSheet2(); res(false); };
  });
}

/* ---------------- image upload (square crop -> webp) ---------------- */
function pickImage(size){
  return new Promise((res) => {
    const inp = $('#file'); inp.value = '';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return res(null);
      const img = new Image(); const url = URL.createObjectURL(f);
      img.onload = async () => {
        const s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = size || 400;
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2 * 0.6, s, s, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let data = c.toDataURL('image/webp', .84); if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/jpeg', .84);
        try{ const j = await api('photo', { method:'POST', body:{ data } }); res(j.id); }catch(e){ toast('تعذر رفع الصورة: ' + e.message); res(null); }
      };
      img.onerror = () => { toast('الملف ليس صورة'); res(null); };
      img.src = url;
    };
    inp.click();
  });
}

/* ---------------- sites & tabs ---------------- */
function siteBadge(s){
  // no program logo / joker mark on the cards; the joker links get a small text tag so the cards stay distinguishable
  return s.joker ? '<div class="tag">مع الكروت الخاصة</div>' : '<div class="tag plain">بدون كروت خاصة</div>';
}
function siteLabel(id){ const s = SITES.find(x => x.id === id) || {}; return s.name || ''; }
function renderSites(){
  if (!$('#sites')) return;
  $('#sites').innerHTML = SITES.map((s, i) => `<button class="site ${s.id === S.site ? 'on' : ''}" data-s="${s.id}" style="animation-delay:${i*.06}s">
    <div class="cnt">${S.counts[s.id] ?? '·'}<small>مباراة</small></div>${siteBadge(s)}<div class="nm">${esc(s.name)}</div><div class="sub">${s.url}</div></button>`).join('');
  $$('#sites [data-s]').forEach(b => b.onclick = () => choose(b.dataset.s));
}
const TABS = [['matches','⚽ المباريات'],['table','🏆 الترتيب'],['stats','📊 الإحصائيات'],['teams','👥 الفرق'],['fixtures','📅 القادمة'],['designs','🎨 التصاميم','manager'],['admin','⚙️ الإدارة','manager']];
function renderTabs(){
  $('#tabs').hidden = !S.site;
  $('#tab-row').innerHTML = TABS.filter(t => !t[2] || can(t[2])).map(t => `<button class="tab ${t[2] ? 'priv' : ''} ${S.tab === t[0] ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('');
  $$('#tab-row [data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; history.replaceState(null, '', FIXED ? '#' + S.tab : '#' + S.site + '/' + S.tab); renderTabs(); render(); });
  const tours = [...new Set(S.matches.map(m => m.tournament).filter(Boolean))];
  $('#tour').innerHTML = '<option value="">كل البطولات</option>' + tours.map(t => `<option ${t === S.tour ? 'selected' : ''}>${esc(t)}</option>`).join('');
}
$('#tour').onchange = () => { S.tour = $('#tour').value; render(); };

async function choose(id, tab){
  S.site = id; if (tab) S.tab = tab;
  history.replaceState(null, '', FIXED ? '#' + S.tab : '#' + id + '/' + S.tab);
  if (!FIXED) renderSites(); renderTabs();
  $('#view').innerHTML = '<div class="hint">جاري التحميل...</div>';
  await load();
}
async function loadCfg(){
  if (!S.site) return;
  try{ const j = await api('config?site=' + encodeURIComponent(S.site)); S.cfg = j.cfg; S.fixtures = j.fixtures || []; if (j.role && S.token) S.role = j.role; else if (!j.role && S.token) { S.role = null; } renderAuth(); }catch(e){}
}
async function load(){
  if (!S.site) return;
  try{
    const [j] = await Promise.all([api('matches?site=' + encodeURIComponent(S.site)), loadCfg()]);
    S.matches = j.matches || []; S.priv = !!j.private;
    S.counts[S.site] = S.matches.length; renderSites(); renderTabs(); render();
  }catch(e){ $('#view').innerHTML = `<div class="empty">تعذر التحميل.<br><small>${esc(e.message)}</small></div>`; }
}

/* ---------------- views ---------------- */
function render(){
  if (!S.site) return;
  if (['designs','admin'].includes(S.tab) && !can('manager')){ S.tab = 'matches'; renderTabs(); }
  ({ matches:vMatches, table:vTable, stats:vStats, teams:vTeams, fixtures:vFixtures, designs:vDesigns, admin:vAdmin })[S.tab]();
}

function vMatches(){
  let ms = matchesF().filter(m => !S.filt || (S.filt === 'live' ? m.status !== 'finished' : m.status === 'finished'));
  if (S.q){ const k = S.q.toLowerCase(); ms = ms.filter(m => [m.t1, m.t2, m.tournament, ...(m.events||[]).map(e => e.player)].join(' ').toLowerCase().includes(k)); }
  let html = `<div class="bar"><input type="search" id="q" placeholder="ابحث باسم فريق أو لاعب..." value="${esc(S.q)}">
    <button class="pill ${!S.filt ? 'on' : ''}" data-f="">الكل</button><button class="pill ${S.filt === 'finished' ? 'on' : ''}" data-f="finished">منتهية</button><button class="pill ${S.filt === 'live' ? 'on' : ''}" data-f="live">مباشرة</button>
    ${can('manager') ? '<button class="btn gold sm" id="add-m">➕ إضافة مباراة</button>' : ''}</div>`;
  if (!ms.length) html += `<div class="empty">${S.matches.length ? 'لا توجد نتائج مطابقة.' : 'لا توجد مباريات مسجلة لهذا الرابط بعد.<br>تُضاف كل مباراة هنا تلقائيًا من لحظة بدايتها.'}</div>`;
  let last = '';
  ms.forEach((m, i) => {
    const d = dateKey(m.date); if (d !== last){ html += `<div class="day">📅 ${esc(d)}</div>`; last = d; }
    html += `<button class="match" data-id="${esc(m.id)}" style="animation-delay:${Math.min(i, 12) * .035}s">
      <div class="tm">${logo(m.t1)}<span>${esc(m.t1)}</span></div><div class="sc">${m.s2} - ${m.s1}${m.pens ? `<small>ترجيح ${m.pens[0]}-${m.pens[1]}</small>` : ''}</div>
      <div class="tm l"><span>${esc(m.t2)}</span>${logo(m.t2)}</div><div class="meta">${statusChip(m)}<br>${esc(timeOf(m.date))}${m.tournament ? ' • ' + esc(m.tournament) : ''}</div></button>`;
  });
  $('#view').innerHTML = html;
  const q = $('#q'); q.oninput = () => { S.q = q.value.trim(); const pos = q.selectionStart; vMatches(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  $$('[data-f]').forEach(b => b.onclick = () => { S.filt = b.dataset.f; vMatches(); });
  $$('.match').forEach(b => b.onclick = () => openMatch(b.dataset.id));
  const am = $('#add-m'); if (am) am.onclick = () => editMatch(null);
}

const ICON = { goal:'⚽', yellow:'🟨', red:'🟥', penalty:'🎯', foul:'⚠️', card:'🎴' };
function evText(e){ return e.type === 'goal' ? (e.pts > 1 ? 'هدف مضاعف (x2)' : 'هدف') : e.type === 'card' ? (e.label || 'كرت') : e.type === 'yellow' ? 'بطاقة صفراء' : e.type === 'red' ? 'بطاقة حمراء' : e.type === 'penalty' ? 'ركلة جزاء' : e.type === 'foul' ? 'خطأ' : (e.label || e.type); }
function openMatch(id){
  const m = S.matches.find(x => x.id === id); if (!m) return;
  history.replaceState(null, '', FIXED ? '#matches/' + id : '#' + S.site + '/matches/' + id);
  const evs = (m.events || []).slice().sort((a, b) => (a.half - b.half) || (a.min - b.min));
  let tl = '', h = 0;
  evs.forEach((e, i) => {
    if (e.half !== h){ h = e.half; tl += `<div class="ev"><div class="half"><span>${h === 2 ? 'الشوط الثاني' : 'الشوط الأول'}</span></div></div>`; }
    tl += `<div class="ev ${e.team === 2 ? 't2' : 't1'} ${e.type}" style="animation-delay:${Math.min(i, 20) * .03}s"><div class="m">${e.min ? e.min + "'" : '—'}</div>
      <div class="c">${ICON[e.type] || '•'} ${esc(evText(e))}${e.player ? `<small>${esc(e.player)}${e.star ? ' ⭐' : ''}</small>` : `<small>${esc(e.teamName || '')}</small>`}</div></div>`;
  });
  const w = m.s1 > m.s2 ? m.t1 : m.s2 > m.s1 ? m.t2 : (m.pens ? (m.pens[0] > m.pens[1] ? m.t1 : m.t2) : '');
  let logHtml;
  if (S.priv){
    const raw = (m.log || []).slice().reverse().map(l => { const x = /^\[([^\]]+)\]\s*(.*)$/.exec(l) || [0, '', l]; return `<div><span>${esc(x[2])}</span><span>${esc(x[1])}</span></div>`; }).join('');
    logHtml = raw ? `<div class="raw">${raw}</div>` : '<div class="empty" style="padding:16px">السجل فارغ.</div>';
  } else logHtml = `<div class="lock">🔒 السجل الكامل للمباراة (${m.logCount || 0} حدث) متاح للمسؤولين فقط</div>`;
  const sh = sheet(`<div class="sh-top"><div><b>${esc(m.tournament || 'مباراة')}</b> ${statusChip(m)}</div><button class="x" data-close>✕</button></div>
    <div class="big"><div class="t">${logo(m.t1)}<span>${esc(m.t1)}</span></div><div class="n">${m.s2} - ${m.s1}</div><div class="t">${logo(m.t2)}<span>${esc(m.t2)}</span></div></div>
    <div class="info"><span>📅 <b>${esc(dateKey(m.date))}</b></span><span>🕒 <b>${esc(timeOf(m.date))}</b></span>
      ${w ? `<span>🏆 الفائز: <b>${esc(w)}</b></span>` : (m.status === 'finished' ? '<span>🤝 <b>تعادل</b></span>' : '')}
      ${m.pens ? `<span>🥅 ترجيح <b>${m.pens[0]}-${m.pens[1]}</b></span>` : ''}${m.program ? `<span>📌 <b>${esc(m.program)}</b></span>` : ''}</div>
    <h3>⚡ مجريات المباراة</h3>${tl ? `<div class="tl">${tl}</div>` : '<div class="empty" style="padding:16px">لا توجد أحداث مسجلة.</div>'}
    <h3>📜 السجل الكامل</h3>${logHtml}
    <div class="acts">${can('manager') ? `<div class="row"><button class="btn gold" id="ed">✏️ تعديل المباراة</button><button class="btn" id="dz">🎨 تصميم النتيجة</button></div><button class="btn red" id="del">🗑 حذف</button>` : '<span></span>'}<button class="btn" data-close>رجوع</button></div>`);
  if (can('manager')){
    $('#ed', sh).onclick = () => editMatch(m);
    $('#dz', sh).onclick = () => { closeSheet(); S.tab = 'designs'; S.tpl = 'result'; S.dzMatch = m.id; renderTabs(); render(); };
    $('#del', sh).onclick = async () => {
      if (!(await confirmBox('حذف المباراة', `حذف <b>${esc(m.t1)} ${m.s1} - ${m.s2} ${esc(m.t2)}</b> من السجل؟ تبقى نسخة في سلة المحذوفات (الإدارة) يمكن استرجاعها.`, 'حذف'))) return;
      try{ await api(`matches?site=${encodeURIComponent(S.site)}&id=${encodeURIComponent(m.id)}`, { method:'DELETE' }); closeSheet(); toast('✓ تم الحذف'); load(); }catch(e){ toast('تعذر الحذف: ' + e.message); }
    };
  }
}

/* ---------------- match editor ---------------- */
function teamOptions(sel, withCustom){
  const names = S.cfg ? (S.cfg.order || Object.keys(S.cfg.teams)) : [];
  const all = [...new Set([...names, sel].filter(Boolean))];
  return all.map(n => `<option value="${esc(n)}" ${n === sel ? 'selected' : ''}>${esc(n)}${(teamInfo(n) || {}).custom ? ' ⭐' : ''}</option>`).join('')
    + (withCustom && can('manager') ? '<option value="__custom__">➕ تشكيلة مخصصة من لاعبين تختارهم…</option>' : '');
}
/* build a custom lineup: pick players from any teams -> saved as a team of this link */
function buildLineup(){
  return new Promise(res => {
    let ov = $('#ov3'); if (!ov){ ov = document.createElement('div'); ov.id = 'ov3'; ov.className = 'ov'; ov.style.zIndex = 75; ov.innerHTML = '<div class="sheet glass" id="sheet3"></div>'; document.body.appendChild(ov); }
    const sh = $('#sheet3', ov);
    const real = (S.cfg.order || Object.keys(S.cfg.teams)).filter(n => !(S.cfg.teams[n] || {}).custom);
    const picked = new Map();
    const freeNew = [];
    let n = 1; while (S.cfg.teams['تشكيلة ' + n]) n++;
    sh.innerHTML = `<div class="sh-top"><h2 style="margin:0">⭐ تشكيلة مخصصة</h2><button class="x" data-x>✕</button></div>
      <p class="note" style="margin-top:0">اختر لاعبين من أي فريق — تُحفظ كتشكيلة لهذا الرابط وتظهر في المباريات والإحصائيات.</p>
      <div class="grid2"><div class="fld"><label>اسم التشكيلة</label><input id="lu-name" value="تشكيلة ${n}"></div><div class="fld"><label>اللون</label><input id="lu-color" type="color" value="#a855f7" style="height:44px;padding:4px"></div></div>
      <div class="sec-title"><h2 style="font-size:1rem">اللاعبون المختارون: <span id="lu-count">0</span></h2></div>
      ${real.map(t => `<div class="card-box"><h4 class="row">${logo(t)} ${esc(t)}</h4><div class="players">${((S.cfg.teams[t] || {}).players || []).map(p => `<button class="pl" data-t="${esc(t)}" data-p="${esc(p.name)}" style="position:relative">${avatar(p.name, t)}<div class="nb">${p.num ? '#' + p.num : ''}</div><div class="nm">${esc(p.name)}</div><span class="chk" style="position:absolute;top:8px;left:8px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-weight:900;border:2px solid var(--line)"></span></button>`).join('')}</div></div>`).join('')}
      <div class="card-box"><h4>👤 لاعبون بدون فريق</h4><div class="players" id="lu-free">${(S.cfg.free || []).map(p => `<button class="pl" data-t="" data-p="${esc(p.name)}" style="position:relative">${avatar(p.name, '')}<div class="nb">${p.num ? '#' + p.num : ''}</div><div class="nm">${esc(p.name)}</div><span class="chk" style="position:absolute;top:8px;left:8px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-weight:900;border:2px solid var(--line)"></span></button>`).join('')}</div>
        <div class="row" style="margin-top:10px"><input id="lu-new" placeholder="اسم شخص جديد (بدون فريق)" style="flex:1;min-width:180px"><button class="btn teal sm" id="lu-addnew">➕ إضافة واختيار</button></div></div>
      <div class="acts"><button class="btn gold" id="lu-ok">💾 حفظ التشكيلة</button><button class="btn" data-x>إلغاء</button></div>`;
    ov.classList.add('show'); ov.scrollTop = 0;
    const close = (v) => { ov.classList.remove('show'); sh.innerHTML = ''; res(v); };
    $$('[data-x]', sh).forEach(b => b.onclick = () => close(null));
    const toggle = (b) => {
      const k = b.dataset.t + '|' + b.dataset.p, on = !picked.has(k);
      if (on){ const src = b.dataset.t ? (S.cfg.teams[b.dataset.t].players || []) : (S.cfg.free || []).concat(freeNew); const p = src.find(x => x.name === b.dataset.p) || { name: b.dataset.p }; picked.set(k, Object.assign({}, p, { from: b.dataset.t })); } else picked.delete(k);
      const c = b.querySelector('.chk'); c.textContent = on ? '✓' : ''; c.style.background = on ? 'linear-gradient(135deg,#24e7cf,#16a894)' : ''; c.style.color = '#022622';
      b.style.borderColor = on ? 'var(--teal)' : ''; $('#lu-count', sh).textContent = picked.size;
    };
    $$('.pl', sh).forEach(b => b.onclick = () => toggle(b));
    $('#lu-addnew', sh).onclick = () => {
      const inp = $('#lu-new', sh), nm = inp.value.trim(); if (!nm) return;
      if ((S.cfg.free || []).concat(freeNew).some(p => p.name === nm)){ toast('هذا الاسم موجود'); return; }
      freeNew.push({ id:'f' + Date.now().toString(36), name:nm, num:0, pos:'', photo:'' });
      const b = document.createElement('button'); b.className = 'pl'; b.dataset.t = ''; b.dataset.p = nm; b.style.position = 'relative';
      b.innerHTML = `${avatar(nm, '')}<div class="nb"></div><div class="nm">${esc(nm)}</div><span class="chk" style="position:absolute;top:8px;left:8px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-weight:900;border:2px solid var(--line)"></span>`;
      b.onclick = () => toggle(b); $('#lu-free', sh).appendChild(b); toggle(b); inp.value = ''; inp.focus();
    };
    $('#lu-new', sh).onkeydown = (e) => { if (e.key === 'Enter') $('#lu-addnew', sh).click(); };
    $('#lu-ok', sh).onclick = async () => {
      const name = $('#lu-name', sh).value.trim();
      if (!name){ toast('اكتب اسم التشكيلة'); return; }
      if (S.cfg.teams[name]){ toast('يوجد فريق بهذا الاسم'); return; }
      if (!picked.size){ toast('اختر لاعبًا واحدًا على الأقل'); return; }
      const cfg = JSON.parse(JSON.stringify(S.cfg));
      cfg.teams[name] = { logo:'', color:$('#lu-color', sh).value, custom:true, players:[...picked.values()].map((p, i) => ({ id:'c' + Date.now().toString(36) + i, name:p.name, num:p.num || i + 1, pos:p.pos || '', photo:p.photo || '', from:p.from })) };
      cfg.order = [...(cfg.order || Object.keys(S.cfg.teams)), name];
      if (freeNew.length) cfg.free = (cfg.free || []).concat(freeNew);
      try{ const j = await api('config', { method:'PUT', body:{ site:S.site, cfg, note:'custom lineup ' + name } }); S.cfg = j.cfg; toast('✓ تم حفظ التشكيلة'); close(name); }
      catch(e){ toast('تعذر الحفظ: ' + e.message); }
    };
  });
}
function wireCustom(sh, ids, after){
  ids.forEach(id => { const s = $(id, sh); if (!s) return; let prev = s.value;
    s.addEventListener('change', async () => {
      if (s.value !== '__custom__'){ prev = s.value; return; }
      const name = await buildLineup();
      ids.forEach(j => { const o = $(j, sh); if (o){ const keep = o === s ? (name || prev) : o.value; o.innerHTML = teamOptions(keep, true); o.value = keep; } });
      prev = s.value; if (after) after();
    });
  });
}
function playerOptions(team, sel){ const ps = ((teamInfo(team) || {}).players || []).map(p => p.name); const all = [...new Set(['', ...ps, sel].filter(x => x !== undefined))]; return all.map(n => `<option value="${esc(n)}" ${n === sel ? 'selected' : ''}>${n ? esc(n) : '— بدون لاعب —'}</option>`).join(''); }
function localDT(d){ const x = d ? new Date(d) : new Date(); if (isNaN(x)) return ''; const p = (n) => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth()+1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`; }
function editMatch(m){
  const isNew = !m;
  const names = S.cfg ? (S.cfg.order || Object.keys(S.cfg.teams)) : [];
  m = JSON.parse(JSON.stringify(m || { id:'', date:new Date().toISOString(), status:'finished', tournament:(S.matches[0] || {}).tournament || 'دوري مرتقى الاحترافي', t1:names[0] || '', t2:names[1] || '', s1:0, s2:0, half:2, pens:null, events:[] }));
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">${isNew ? '➕ إضافة مباراة' : '✏️ تعديل المباراة'}</h2><button class="x" data-close>✕</button></div>
    <div class="grid4">
      <div class="fld"><label>التاريخ</label><input type="date" id="e-day" value="${dateOnly(m.date)}"></div>
      <div class="fld"><label>الوقت (اختياري)</label><input type="time" id="e-time" value="${isNew ? '' : hhmm(m.date)}"></div>
      <div class="fld"><label>البطولة</label><input id="e-tour" value="${esc(m.tournament)}" list="tours"><datalist id="tours">${[...new Set(S.matches.map(x => x.tournament).filter(Boolean))].map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      <div class="fld"><label>الحالة</label><select id="e-st">${isNew ? '<option value="upcoming" selected>📅 قادمة (موعد)</option>' : ''}<option value="finished" ${!isNew && m.status === 'finished' ? 'selected' : ''}>✅ انتهت</option><option value="live" ${!isNew && m.status !== 'finished' ? 'selected' : ''}>● مباشرة / لم تنتهِ</option></select></div>
    </div>
    <div class="grid2" style="margin-top:10px">
      <div class="fld"><label>الفريق الأول (يمين)</label><div class="row"><select id="e-t1" style="flex:1">${teamOptions(m.t1, true)}</select><input id="e-s1" type="number" min="0" value="${m.s1}" style="width:80px"></div></div>
      <div class="fld"><label>الفريق الثاني (يسار)</label><div class="row"><select id="e-t2" style="flex:1">${teamOptions(m.t2, true)}</select><input id="e-s2" type="number" min="0" value="${m.s2}" style="width:80px"></div></div>
    </div>
    <div class="row" style="margin-top:10px"><label class="note"><input type="checkbox" id="e-pen" ${m.pens ? 'checked' : ''}> ركلات ترجيح</label>
      <input id="e-p1" type="number" min="0" value="${m.pens ? m.pens[0] : 0}" style="width:70px"> - <input id="e-p2" type="number" min="0" value="${m.pens ? m.pens[1] : 0}" style="width:70px"></div>
    <div class="sec-title"><h2>⚡ الأحداث</h2><div class="row"><button class="btn sm" id="e-sync">↻ احسب النتيجة من الأهداف</button><button class="btn teal sm" id="e-add">➕ حدث</button></div></div>
    <div id="e-evs"></div>
    <div class="acts"><button class="btn gold" id="e-save">💾 حفظ</button><button class="btn" data-close>إلغاء</button></div>`);
  const evBox = $('#e-evs', sh);
  const drawEvs = () => {
    evBox.innerHTML = m.events.length ? '' : '<div class="note" style="padding:8px">لا توجد أحداث — أضف أهداف وبطاقات بالزر بالأعلى.</div>';
    m.events.forEach((e, i) => {
      const team = e.team === 2 ? $('#e-t2', sh).value : $('#e-t1', sh).value;
      const d = document.createElement('div'); d.className = 'evrow';
      d.innerHTML = `<select data-k="type">${Object.entries({ goal:'⚽ هدف', yellow:'🟨 صفراء', red:'🟥 حمراء', penalty:'🎯 جزاء', foul:'⚠️ خطأ', card:'🎴 كرت' }).map(([k, v]) => `<option value="${k}" ${e.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <select data-k="team"><option value="1" ${e.team !== 2 ? 'selected' : ''}>${esc($('#e-t1', sh).value)}</option><option value="2" ${e.team === 2 ? 'selected' : ''}>${esc($('#e-t2', sh).value)}</option></select>
        <select data-k="player">${playerOptions(team, e.player || '')}</select>
        <input data-k="min" type="number" min="0" placeholder="الدقيقة" value="${e.min || ''}">
        <select data-k="half"><option value="1" ${e.half !== 2 ? 'selected' : ''}>ش1</option><option value="2" ${e.half === 2 ? 'selected' : ''}>ش2</option></select>
        <button class="x" title="حذف">🗑</button>`;
      d.querySelectorAll('[data-k]').forEach(x => x.onchange = () => {
        const k = x.dataset.k; e[k] = ['team','min','half'].includes(k) ? +x.value : x.value;
        if (k === 'team') { e.player = ''; drawEvs(); }
      });
      d.querySelector('.x').onclick = () => { m.events.splice(i, 1); drawEvs(); };
      evBox.appendChild(d);
    });
  };
  drawEvs();
  $('#e-t1', sh).onchange = $('#e-t2', sh).onchange = () => { if ($('#e-t1', sh).value !== '__custom__' && $('#e-t2', sh).value !== '__custom__') drawEvs(); };
  wireCustom(sh, ['#e-t1', '#e-t2'], drawEvs);
  $('#e-add', sh).onclick = () => { m.events.push({ type:'goal', team:1, player:'', min:0, half:1, pts:1 }); drawEvs(); };
  $('#e-sync', sh).onclick = () => {
    const g = (t) => m.events.filter(e => e.type === 'goal' && (e.team === 2 ? 2 : 1) === t).reduce((s, e) => s + (e.pts > 1 ? e.pts : 1), 0);
    $('#e-s1', sh).value = g(1); $('#e-s2', sh).value = g(2); toast('تم حساب النتيجة من الأهداف');
  };
  $('#e-save', sh).onclick = async () => {
    const t1 = $('#e-t1', sh).value, t2 = $('#e-t2', sh).value;
    if (!t1 || !t2 || t1 === t2) { toast('اختر فريقين مختلفين'); return; }
    const day = $('#e-day', sh).value, tm = $('#e-time', sh).value;
    if (!day){ toast('حدد التاريخ'); return; }
    const dt = new Date(day + 'T' + (tm || '00:00'));
    if (!isNaN(dt)) m.date = dt.toISOString();
    m.tournament = $('#e-tour', sh).value.trim(); m.status = $('#e-st', sh).value;
    if (m.status === 'upcoming'){
      const nf = { id:'f' + Date.now(), site:S.site, date:m.date, noTime:!tm, t1:$('#e-t1', sh).value, t2:$('#e-t2', sh).value, tournament:m.tournament, program:'', venue:'', note:'' };
      if (nf.t1 === nf.t2){ toast('اختر فريقين مختلفين'); return; }
      closeSheet(); S.tab = 'fixtures'; history.replaceState(null, '', FIXED ? '#fixtures' : '#' + S.site + '/fixtures'); renderTabs(); await saveFixtures(S.fixtures.concat(nf)); return;
    }
    m.t1 = t1; m.t2 = t2; m.s1 = +$('#e-s1', sh).value || 0; m.s2 = +$('#e-s2', sh).value || 0;
    m.pens = $('#e-pen', sh).checked ? [+$('#e-p1', sh).value || 0, +$('#e-p2', sh).value || 0] : null;
    m.events.forEach(e => { e.teamName = e.team === 2 ? t2 : t1; e.half = e.half || 1; if (e.type === 'goal' && !e.pts) e.pts = 1; });
    try{ await api('matches', { method:'PUT', body:{ site:S.site, match:m } }); closeSheet(); toast('✓ تم الحفظ'); load(); }
    catch(e){ toast('تعذر الحفظ: ' + e.message); }
  };
}

/* ---------------- standings ---------------- */
function vTable(){
  const st = standings(), P = pts();
  let html = `<div class="sec-title"><h2>🏆 جدول الترتيب</h2><span class="note">الفوز ${P.w} • التعادل ${P.d} • الخسارة ${P.l} — ثم فارق الأهداف ثم الأهداف المسجلة</span></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>#</th><th style="text-align:right">الفريق</th><th>لعب</th><th>فوز</th><th>تعادل</th><th>خسارة</th><th>له</th><th>عليه</th><th>الفارق</th><th>آخر النتائج</th><th>النقاط</th></tr></thead><tbody>`;
  st.forEach((r, i) => {
    html += `<tr class="click ${i === 0 && r.p ? 'top' : ''}" data-team="${esc(r.team)}"><td>${i === 0 && r.p ? '🏆' : i + 1}</td><td class="nm"><div>${logo(r.team)}${esc(r.team)}</div></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td>
      <td><span class="form">${r.form.slice(-5).reverse().map(f => `<b class="${f}">${f === 'W' ? 'ف' : f === 'D' ? 'ت' : 'خ'}</b>`).join('')}</span></td><td class="pts">${r.pts}</td></tr>`;
  });
  html += '</tbody></table></div>';
  if (!finished().length) html += '<div class="empty">تُحسب النقاط تلقائيًا من المباريات المنتهية.</div>';
  $('#view').innerHTML = html;
  $$('[data-team]').forEach(r => r.onclick = () => openTeam(r.dataset.team));
}

/* ---------------- stats ---------------- */
function vStats(){
  const ps = playerStats();
  const top = (k) => ps.filter(p => p[k] > 0).sort((a, b) => b[k] - a[k])[0];
  const g = top('g'), s = top('star'), y = top('y'), r = top('r'), b = bestPlayer();
  const st = standings().filter(t => t.p);
  const attack = st.slice().sort((a, c) => c.gf - a.gf)[0], defence = st.slice().sort((a, c) => a.ga / a.p - c.ga / c.p)[0];
  const card = (k, p, val, unit, i) => `<div class="award" style="animation-delay:${i * .07}s">${p ? avatar(p.name, p.team) : '<span class="av">—</span>'}
    <div class="tx"><div class="k">${k}</div><div class="v">${p ? esc(p.name) : '—'}</div><div class="s">${p ? esc(p.team || '') : 'لا توجد بيانات بعد'}</div>${p && val != null ? `<div class="num">${val} <small>${unit}</small></div>` : ''}</div></div>`;
  let html = `<div class="sec-title"><h2>🌟 جوائز الدوري</h2></div><div class="awards">
    ${card('⚽ هدّاف البطولة', g, g && g.g, 'هدف', 0)}
    ${card(b && b.chosen ? '👑 أفضل لاعب (اختيار الإدارة)' : '👑 أفضل لاعب', b, b && b.g, 'هدف', 1)}
    ${card('⭐ أكثر لاعب مميز', s, s && s.star, 'مرة', 2)}
    ${card('🟨 أكثر إنذارات', y, y && y.y, 'إنذار', 3)}
    ${card('🟥 أكثر طرد', r, r && r.r, 'طرد', 4)}
    <div class="award" style="animation-delay:.35s">${attack ? logo(attack.team) : '<span class="av">—</span>'}<div><div class="k">🔥 أقوى هجوم</div><div class="v">${attack ? esc(attack.team) : '—'}</div><div class="s">${attack ? attack.gf + ' هدف' : ''}</div></div></div>
    <div class="award" style="animation-delay:.42s">${defence ? logo(defence.team) : '<span class="av">—</span>'}<div><div class="k">🛡️ أقوى دفاع</div><div class="v">${defence ? esc(defence.team) : '—'}</div><div class="s">${defence ? defence.ga + ' هدف عليه' : ''}</div></div></div>
  </div>`;
  const list = ps.slice().sort((a, c) => c.g - a.g || c.star - a.star || a.r - c.r || a.y - c.y);
  html += `<div class="sec-title"><h2>📊 إحصائيات اللاعبين</h2></div>`;
  html += list.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>#</th><th style="text-align:right">اللاعب</th><th>الفريق</th><th>مباريات</th><th>⚽</th><th>⭐</th><th>🟨</th><th>🟥</th></tr></thead><tbody>
    ${list.map((p, i) => `<tr class="click ${i === 0 && p.g ? 'top' : ''}" data-pl="${esc(p.name)}" data-tm="${esc(p.team)}"><td>${i + 1}</td><td class="nm"><div>${avatar(p.name, p.team)}${esc(p.name)}</div></td><td>${esc(p.team)}</td><td>${p.mp}</td><td class="pts">${p.g}</td><td>${p.star}</td><td>${p.y}</td><td>${p.r}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty">تظهر الإحصائيات عند تسجيل أهداف وبطاقات مع اختيار اسم اللاعب في المباراة.</div>';
  $('#view').innerHTML = html;
  $$('[data-pl]').forEach(r => r.onclick = () => openPlayer(r.dataset.pl, r.dataset.tm));
}

/* ---------------- teams & players ---------------- */
function teamRecord(n){ return standings().find(t => t.team === n) || { p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0 }; }
function vTeams(){
  const names = S.cfg ? (S.cfg.order || Object.keys(S.cfg.teams)) : [];
  const st = standings();
  let html = `<div class="sec-title"><h2>👥 فرق ${esc(siteLabel(S.site))}</h2>${can('manager') ? '<div class="row"><button class="btn sm" id="copy-t">📋 نسخ الفرق من رابط آخر</button><button class="btn gold sm" id="add-t">➕ فريق جديد</button></div>' : ''}</div><div class="teams">`;
  names.forEach((n, i) => {
    const r = teamRecord(n), rk = st.findIndex(t => t.team === n) + 1, t = teamInfo(n) || {};
    html += `<button class="team" data-team="${esc(n)}" style="--tc:${esc(t.color || '#24e7cf')}55;animation-delay:${i * .06}s"><span class="rk">#${rk}</span>${logo(n)}<div class="nm">${esc(n)}</div>
      <div class="rec">${t.custom ? '⭐ تشكيلة مخصصة • ' : ''}${(t.players || []).length} لاعب • ${r.pts} نقطة</div><div class="rec">ف ${r.w} • ت ${r.d} • خ ${r.l}</div></button>`;
  });
  html += '</div>';
  const free = S.cfg.free || [];
  html += `<div class="sec-title"><h2>👤 لاعبون بدون فريق (${free.length})</h2>${can('manager') ? '<button class="btn gold sm" id="ed-free">✏️ إضافة وتعديل</button>' : ''}</div>`;
  html += free.length ? `<div class="players">${free.map((p, i) => `<button class="pl" data-fp="${esc(p.name)}" style="animation-delay:${Math.min(i, 20) * .03}s">${avatar(p.name, '')}<div class="nb">${p.num ? '#' + p.num : ''}</div><div class="nm">${esc(p.name)}</div><div class="gs">${p.pos ? esc(p.pos) : 'بدون فريق'}</div></button>`).join('')}</div>`
    : `<div class="empty" style="padding:20px">لا يوجد لاعبون بدون فريق.${can('manager') ? '<br>أضفهم من زر «إضافة وتعديل» ثم اختَرهم في «تشكيلة مخصصة» عند إضافة مباراة.' : ''}</div>`;
  $('#view').innerHTML = html;
  $$('[data-team]').forEach(b => b.onclick = () => openTeam(b.dataset.team));
  $$('[data-fp]').forEach(b => b.onclick = () => openPlayer(b.dataset.fp, ''));
  const ef = $('#ed-free'); if (ef) ef.onclick = editFree;
  const at = $('#add-t'); if (at) at.onclick = () => editTeam(null);
  const ct = $('#copy-t'); if (ct) ct.onclick = () => {
    const others = SITES.filter(s => s.id !== S.site);
    const sh = sheet2(`<h2 style="margin:0 0 8px">📋 نسخ الفرق</h2><p class="note">تُستبدل فرق ولاعبو هذا الرابط بفرق الرابط المختار (مع الصور). المباريات لا تتأثر.</p>
      <select id="cp-src" style="width:100%">${others.map(s => `<option value="${s.id}">${esc(s.name)} — ${s.url}</option>`).join('')}</select>
      <div class="row" style="margin-top:14px"><button class="btn gold" id="cp-ok">نسخ</button><button class="btn" data-close>إلغاء</button></div>`);
    $('#cp-ok', sh).onclick = async () => {
      try{
        const src = (await api('config?site=' + encodeURIComponent($('#cp-src', sh).value))).cfg;
        const cfg = JSON.parse(JSON.stringify(S.cfg)); cfg.teams = src.teams; cfg.order = src.order;
        const j = await api('config', { method:'PUT', body:{ site:S.site, cfg, note:'copy teams from ' + $('#cp-src', sh).value } });
        S.cfg = j.cfg; closeSheet2(); toast('✓ تم نسخ الفرق'); render();
      }catch(e){ toast('تعذر النسخ: ' + e.message); }
    };
  };
}
function openTeam(n){
  const t = teamInfo(n) || { players:[] }, r = teamRecord(n), ps = playerStats();
  const sh = sheet(`<div class="sh-top"><div class="row">${logo(n)}<h2 style="margin:0">${esc(n)}</h2></div><button class="x" data-close>✕</button></div>
    <div class="info"><span>المركز <b>#${standings().findIndex(x => x.team === n) + 1}</b></span><span>النقاط <b>${r.pts}</b></span><span>لعب <b>${r.p}</b></span><span>فوز <b>${r.w}</b> • تعادل <b>${r.d}</b> • خسارة <b>${r.l}</b></span><span>الأهداف <b>${r.gf}</b> : <b>${r.ga}</b></span></div>
    <h3>👕 اللاعبون</h3><div class="players">${(t.players || []).map((p, i) => { const s = ps.find(x => x.name === p.name && x.team === n) || { g:0 };
      return `<button class="pl" data-pl="${esc(p.name)}" style="animation-delay:${i * .03}s">${avatar(p.name, n)}<div class="nb">${p.num ? '#' + p.num : ''}</div><div class="nm">${esc(p.name)}</div><div class="gs">${p.pos ? esc(p.pos) + ' • ' : ''}⚽ ${s.g}</div></button>`; }).join('') || '<div class="note">لا يوجد لاعبون.</div>'}</div>
    <div class="acts">${can('manager') ? `<div class="row"><button class="btn gold" id="et">✏️ تعديل الفريق واللاعبين</button><button class="btn" id="dzt">🎨 تصميم الفريق</button></div>` : '<span></span>'}<button class="btn" data-close>رجوع</button></div>`);
  $$('[data-pl]', sh).forEach(b => b.onclick = () => openPlayer(b.dataset.pl, n));
  if (can('manager')){ $('#et', sh).onclick = () => editTeam(n); $('#dzt', sh).onclick = () => { closeSheet(); S.tab = 'designs'; S.tpl = 'team'; S.dzTeam = n; renderTabs(); render(); }; }
}
function openPlayer(name, team){
  const p = findPlayer(name, team) || { name, team }, s = playerStats().find(x => x.name === name && x.team === team) || { g:0, y:0, r:0, star:0, mp:0 };
  const goals = [];
  finished().forEach(m => (m.events || []).forEach(e => { if (e.player === name && e.type === 'goal') goals.push({ m, e }); }));
  sheet2(`<div style="text-align:center">${avatar(name, team, '')}
    <h2 style="margin:10px 0 2px">${esc(name)}</h2><div class="note">${esc(team || '')}${p.num ? ' • #' + p.num : ''}${p.pos ? ' • ' + esc(p.pos) : ''}</div>
    <div class="info" style="margin-top:12px"><span>مباريات <b>${s.mp}</b></span><span>⚽ <b>${s.g}</b></span><span>⭐ <b>${s.star}</b></span><span>🟨 <b>${s.y}</b></span><span>🟥 <b>${s.r}</b></span></div>
    ${goals.length ? `<div class="raw" style="text-align:right">${goals.map(x => `<div><span>⚽ ضد ${esc(x.e.team === 2 ? x.m.t1 : x.m.t2)} ${x.e.min ? `(د ${x.e.min})` : ''}</span><span>${esc(new Date(x.m.date).toLocaleDateString(DLOC))}</span></div>`).join('')}</div>` : ''}
    <div class="row" style="justify-content:center;margin-top:12px">${can('manager') ? '<button class="btn gold" id="dzp">🎨 تصميم للاعب</button>' : ''}<button class="btn" data-close>إغلاق</button></div></div>`);
  const sh = $('#sheet2'); sh.querySelector('.av').style.cssText = 'width:110px;height:110px;font-size:2.2rem;margin:0 auto';
  const d = $('#dzp', sh); if (d) d.onclick = () => { closeSheet2(); closeSheet(); S.tab = 'designs'; S.tpl = 'player'; S.dzPlayer = { name, team }; renderTabs(); render(); };
}
/* players without a team: add / rename / number / photo / delete */
function editFree(){
  const cfg = JSON.parse(JSON.stringify(S.cfg)); cfg.free = cfg.free || [];
  const list = cfg.free;
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">👤 لاعبون بدون فريق</h2><button class="x" data-close>✕</button></div>
    <p class="note" style="margin-top:0">أشخاص لا ينتمون لأي فريق — تستطيع اختيارهم في «تشكيلة مخصصة» عند إضافة مباراة. اضغط على الصورة لرفع صورة.</p>
    <div class="row" style="margin-bottom:8px"><button class="btn teal sm" id="fr-add">➕ شخص جديد</button></div><div id="fr-list"></div>
    <div class="acts"><button class="btn gold" id="fr-save">💾 حفظ</button><button class="btn" data-close>إلغاء</button></div>`);
  const box = $('#fr-list', sh);
  const draw = () => {
    box.innerHTML = list.length ? '' : '<div class="note" style="padding:8px">لا يوجد أحد بعد.</div>';
    list.forEach((p, i) => {
      const d = document.createElement('div'); d.className = 'prow';
      d.innerHTML = `${p.photo ? `<img class="av" src="${photoURL(p.photo)}" title="تغيير الصورة">` : `<span class="av" title="رفع صورة">📷</span>`}
        <input data-k="name" value="${esc(p.name)}" placeholder="الاسم"><input data-k="num" type="number" min="0" max="99" value="${p.num || ''}" placeholder="الرقم">
        <input data-k="pos" value="${esc(p.pos || '')}" placeholder="المركز (اختياري)">
        ${p.photo ? '<button class="btn sm" data-a="rmph">بدون صورة</button>' : '<span></span>'}<button class="x" data-a="del">🗑</button>`;
      d.querySelectorAll('[data-k]').forEach(x => x.oninput = () => { p[x.dataset.k] = x.dataset.k === 'num' ? +x.value : x.value; });
      d.querySelector('.av').onclick = async () => { const id = await pickImage(400); if (id){ p.photo = id; draw(); } };
      const rm = d.querySelector('[data-a=rmph]'); if (rm) rm.onclick = () => { p.photo = ''; draw(); };
      d.querySelector('[data-a=del]').onclick = () => { list.splice(i, 1); draw(); };
      box.appendChild(d);
    });
  };
  draw();
  $('#fr-add', sh).onclick = () => { list.push({ id:'f' + Date.now().toString(36), name:'', num:0, pos:'', photo:'' }); draw(); box.lastChild.querySelector('input').focus(); };
  $('#fr-save', sh).onclick = async () => {
    cfg.free = list.filter(p => String(p.name || '').trim());
    try{ const j = await api('config', { method:'PUT', body:{ site:S.site, cfg, note:'players without team' } }); S.cfg = j.cfg; closeSheet(); toast('✓ تم الحفظ'); render(); }
    catch(e){ toast('تعذر الحفظ: ' + e.message); }
  };
}
function editTeam(n){
  const isNew = !n;
  const cfg = JSON.parse(JSON.stringify(S.cfg));
  const t = isNew ? { logo:'', color:'#24e7cf', players:[] } : cfg.teams[n];
  let name = n || '';
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">${isNew ? '➕ فريق جديد' : '✏️ ' + esc(n)}</h2><button class="x" data-close>✕</button></div>
    <div class="grid3"><div class="fld"><label>اسم الفريق</label><input id="t-name" value="${esc(name)}"></div>
      <div class="fld"><label>لون الفريق</label><input id="t-color" type="color" value="${esc(t.color || '#24e7cf')}" style="height:44px;padding:4px"></div>
      <div class="fld"><label>الشعار</label><div class="row"><span id="t-logo">${t.logo ? `<img class="lg" src="${photoURL(t.logo)}">` : logo(name)}</span><button class="btn sm" id="t-up">📷 رفع شعار</button>${t.logo ? '<button class="btn sm red" id="t-rm">إزالة</button>' : ''}</div></div></div>
    ${!isNew ? '<p class="note">⚠️ تغيير اسم الفريق لا يغيّر اسمه في المباريات السابقة.</p>' : ''}
    <div class="sec-title"><h2>👕 اللاعبون</h2><button class="btn teal sm" id="p-add">➕ لاعب</button></div>
    <div class="note" style="margin-bottom:8px">اضغط على الصورة لرفع صورة اللاعب (تُقص مربعة تلقائيًا).</div>
    <div id="p-list"></div>
    <div class="acts"><button class="btn gold" id="t-save">💾 حفظ</button>${!isNew ? '<button class="btn red" id="t-del">🗑 حذف الفريق</button>' : ''}<button class="btn" data-close>إلغاء</button></div>`);
  const list = $('#p-list', sh);
  const draw = () => {
    list.innerHTML = '';
    t.players.forEach((p, i) => {
      const d = document.createElement('div'); d.className = 'prow';
      d.innerHTML = `${p.photo ? `<img class="av" src="${photoURL(p.photo)}" title="تغيير الصورة">` : `<span class="av" title="رفع صورة">📷</span>`}
        <input data-k="name" value="${esc(p.name)}" placeholder="اسم اللاعب"><input data-k="num" type="number" min="0" max="99" value="${p.num || ''}" placeholder="الرقم">
        <input data-k="pos" value="${esc(p.pos || '')}" placeholder="المركز (اختياري)">
        ${p.photo ? '<button class="btn sm" data-a="rmph">بدون صورة</button>' : '<span></span>'}<button class="x" data-a="del">🗑</button>`;
      d.querySelectorAll('[data-k]').forEach(x => x.oninput = () => { p[x.dataset.k] = x.dataset.k === 'num' ? +x.value : x.value; });
      d.querySelector('.av').onclick = async () => { const id = await pickImage(400); if (id){ p.photo = id; draw(); } };
      const rm = d.querySelector('[data-a=rmph]'); if (rm) rm.onclick = () => { p.photo = ''; draw(); };
      d.querySelector('[data-a=del]').onclick = () => { t.players.splice(i, 1); draw(); };
      list.appendChild(d);
    });
  };
  draw();
  $('#p-add', sh).onclick = () => { t.players.push({ id:'p' + Date.now().toString(36), name:'', num:t.players.length + 1, pos:'', photo:'' }); draw(); list.lastChild.querySelector('input').focus(); };
  $('#t-up', sh).onclick = async () => { const id = await pickImage(320); if (id){ t.logo = id; $('#t-logo', sh).innerHTML = `<img class="lg" src="${photoURL(id)}">`; } };
  const rmL = $('#t-rm', sh); if (rmL) rmL.onclick = () => { t.logo = ''; $('#t-logo', sh).innerHTML = logo(name); };
  $('#t-save', sh).onclick = async () => {
    const nn = $('#t-name', sh).value.trim(); if (!nn){ toast('اكتب اسم الفريق'); return; }
    if (nn !== n && cfg.teams[nn]){ toast('يوجد فريق بهذا الاسم'); return; }
    t.color = $('#t-color', sh).value; t.players = t.players.filter(p => p.name.trim());
    if (!isNew && nn !== n){ delete cfg.teams[n]; cfg.order = (cfg.order || []).map(x => x === n ? nn : x); }
    cfg.teams[nn] = t; if (!(cfg.order || []).includes(nn)) cfg.order = [...(cfg.order || []), nn];
    try{ const j = await api('config', { method:'PUT', body:{ site:S.site, cfg, note: 'team ' + nn } }); S.cfg = j.cfg; closeSheet(); toast('✓ تم حفظ الفريق'); render(); }
    catch(e){ toast('تعذر الحفظ: ' + e.message); }
  };
  const del = $('#t-del', sh); if (del) del.onclick = async () => {
    if (!(await confirmBox('حذف الفريق', `حذف <b>${esc(n)}</b> ولاعبيه من القائمة؟ المباريات السابقة لا تتأثر.`, 'حذف'))) return;
    delete cfg.teams[n]; cfg.order = (cfg.order || []).filter(x => x !== n);
    try{ const j = await api('config', { method:'PUT', body:{ site:S.site, cfg, note: 'delete team ' + n } }); S.cfg = j.cfg; closeSheet(); toast('✓ تم الحذف'); render(); }catch(e){ toast('تعذر الحذف: ' + e.message); }
  };
}

/* ---------------- fixtures ---------------- */
function vFixtures(){
  const now = Date.now();
  const fx = S.fixtures.filter(f => !f.site || f.site === S.site).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const played = new Set(S.matches.map(m => m.fixture).filter(Boolean));
  const up = fx.filter(f => !played.has(f.id) && fxEnd(f) > now), past = fx.filter(f => !up.includes(f));
  const card = (f, i) => `<div class="fx" style="animation-delay:${i * .05}s"><div class="tm">${logo(f.t1)}<span>${esc(f.t1)}</span></div><div class="vs">VS<div class="note" style="font-family:Tajawal">${esc(dateKey(f.date))}<br>${f.noTime ? 'الوقت يُحدد لاحقًا' : esc(timeOf(f.date))}</div></div>
    <div class="tm l"><span>${esc(f.t2)}</span>${logo(f.t2)}</div><div class="cd" data-cd="${esc(f.date)}" data-nt="${f.noTime ? 1 : ''}"></div>
    ${f.tournament || f.program || f.venue || f.note ? `<div class="note" style="grid-column:1/-1;text-align:center">${[f.program, f.tournament, f.venue && '📍 ' + f.venue, f.note].filter(Boolean).map(esc).join(' • ')}${played.has(f.id) ? ' • ✅ لُعبت' : ''}</div>` : ''}
    ${can('manager') ? `<div class="row" style="grid-column:1/-1;justify-content:center"><button class="btn sm" data-ef="${esc(f.id)}">✏️ تعديل</button><button class="btn sm" data-df="${esc(f.id)}">🎨 ملصق</button><button class="btn sm red" data-xf="${esc(f.id)}">🗑</button></div>` : ''}</div>`;
  let html = `<div class="sec-title"><h2>📅 المباريات القادمة</h2>${can('manager') ? '<button class="btn gold sm" id="add-f">➕ موعد مباراة</button>' : ''}</div>`;
  html += up.length ? up.map(card).join('') : '<div class="empty">لا توجد مواعيد قادمة.</div>';
  if (past.length && can('manager')) html += `<div class="sec-title"><h2 style="font-size:1rem">مواعيد سابقة</h2></div>` + past.slice(-6).map(card).join('');
  $('#view').innerHTML = html;
  tickCountdowns();
  const af = $('#add-f'); if (af) af.onclick = () => editFixture(null);
  $$('[data-ef]').forEach(b => b.onclick = () => editFixture(S.fixtures.find(f => f.id === b.dataset.ef)));
  $$('[data-df]').forEach(b => b.onclick = () => { S.tab = 'designs'; S.tpl = 'vs'; S.dzFixture = b.dataset.df; renderTabs(); render(); });
  $$('[data-xf]').forEach(b => b.onclick = async () => { if (!(await confirmBox('حذف الموعد', 'حذف هذا الموعد؟', 'حذف'))) return; await saveFixtures(S.fixtures.filter(f => f.id !== b.dataset.xf)); });
}
function tickCountdowns(){
  $$('[data-cd]').forEach(el => {
    if (el.dataset.nt){
      const t = new Date(el.dataset.cd); t.setHours(0, 0, 0, 0); const n = new Date(); n.setHours(0, 0, 0, 0);
      const days = Math.round((t - n) / 864e5);
      el.textContent = days > 10 ? `بعد ${days} يومًا` : days > 2 ? `بعد ${days} أيام` : days === 2 ? 'بعد يومين' : days === 1 ? 'غدًا' : days === 0 ? 'اليوم' : ''; return;
    }
    const d = new Date(el.dataset.cd).getTime() - Date.now();
    if (d <= 0){ el.textContent = d > -3 * 3600e3 ? 'الآن' : ''; return; }
    const D = Math.floor(d / 864e5), H = Math.floor(d % 864e5 / 36e5), M = Math.floor(d % 36e5 / 6e4), Sx = Math.floor(d % 6e4 / 1e3);
    el.textContent = (D ? D + 'ي ' : '') + String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0') + ':' + String(Sx).padStart(2, '0');
  });
}
setInterval(tickCountdowns, 1000);
async function saveFixtures(list){
  try{ const j = await api('fixtures', { method:'PUT', body:{ fixtures:list } }); S.fixtures = j.fixtures; toast('✓ تم الحفظ'); render(); }catch(e){ toast('تعذر الحفظ: ' + e.message); }
}
function editFixture(f){
  const isNew = !f; const names = S.cfg ? (S.cfg.order || Object.keys(S.cfg.teams)) : [];
  f = Object.assign({ id:'', site:S.site, date:new Date(Date.now() + 864e5).toISOString(), t1:names[0], t2:names[1], tournament:(S.matches[0] || {}).tournament || '', venue:'', note:'' }, f || {});
  const sh = sheet2(`<h2 style="margin:0 0 12px">${isNew ? '➕ موعد مباراة' : '✏️ تعديل الموعد'}</h2>
    <div class="grid2"><div class="fld"><label>التاريخ</label><input type="date" id="f-day" value="${dateOnly(f.date)}"></div><div class="fld"><label>الوقت (اختياري)</label><input type="time" id="f-time" value="${f.noTime || isNew ? '' : hhmm(f.date)}"></div></div>
    <p class="note" style="margin:6px 0 0">اترك الوقت فارغًا إذا لم يُحدد بعد — يظهر التاريخ فقط.</p>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>الفريق الأول</label><select id="f-t1">${teamOptions(f.t1, true)}</select></div><div class="fld"><label>الفريق الثاني</label><select id="f-t2">${teamOptions(f.t2, true)}</select></div></div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>البطولة</label><input id="f-tour" value="${esc(f.tournament)}"></div>
      ${(SITES.find(s => s.id === (f.site || S.site)) || {}).prog.length > 1 ? `<div class="fld"><label>البرنامج</label><select id="f-prog">${['مرتقى الشباب','مرتقى الناشئين'].map(p => `<option ${f.program === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>` : '<div></div>'}</div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>الملعب (اختياري)</label><input id="f-venue" value="${esc(f.venue)}"></div><div class="fld"><label>ملاحظة (اختياري)</label><input id="f-note" value="${esc(f.note)}"></div></div>
    <div class="row" style="margin-top:14px"><button class="btn gold" id="f-save">💾 حفظ</button><button class="btn" data-close>إلغاء</button></div>`);
  wireCustom(sh, ['#f-t1', '#f-t2']);
  $('#f-save', sh).onclick = async () => {
    const t1 = $('#f-t1', sh).value, t2 = $('#f-t2', sh).value; if (t1 === t2){ toast('اختر فريقين مختلفين'); return; }
    const day = $('#f-day', sh).value, tm = $('#f-time', sh).value; const d = new Date(day + 'T' + (tm || '00:00')); if (!day || isNaN(d)){ toast('حدد التاريخ'); return; }
    const nf = Object.assign({}, f, { id: f.id || ('f' + Date.now()), date:d.toISOString(), noTime:!tm, t1, t2, tournament:$('#f-tour', sh).value.trim(), program:($('#f-prog', sh) || {}).value || '', venue:$('#f-venue', sh).value.trim(), note:$('#f-note', sh).value.trim(), site:f.site || S.site });
    const list = S.fixtures.filter(x => x.id !== nf.id).concat(nf);
    closeSheet2(); await saveFixtures(list);
  };
}

/* ---------------- admin ---------------- */
async function vAdmin(){
  const P = pts(), allPlayers = [];
  Object.entries(S.cfg.teams).forEach(([t, v]) => (v.players || []).forEach(p => allPlayers.push({ t, n:p.name })));
  const best = S.cfg.best || {};
  let html = `<p class="note" style="margin-top:0">⚙️ أفضل لاعب والنقاط والخصوصية خاصة بهذا الرابط (${esc(siteLabel(S.site))} — ${esc((SITES.find(s => s.id === S.site) || {}).url || '')}). الرموز السرية واحدة لكل الروابط.</p><div class="card-box"><h4>👑 أفضل لاعب في الدوري</h4><p class="note">اتركه "تلقائي" ليُحسب من الأهداف والمميز والبطاقات، أو اختر لاعبًا بنفسك.</p>
    <div class="row"><select id="a-best" style="flex:1;min-width:200px"><option value="">تلقائي</option>${allPlayers.map(p => `<option value="${esc(p.t + '|' + p.n)}" ${best.name === p.n && best.team === p.t ? 'selected' : ''}>${esc(p.n)} — ${esc(p.t)}</option>`).join('')}</select>
    <input id="a-bnote" placeholder="سبب الاختيار (اختياري)" value="${esc(best.note || '')}" style="flex:1;min-width:180px"><button class="btn gold" id="a-bsave">حفظ</button></div></div>`;
  if (can('admin')){
    html += `<div class="card-box"><h4>🔐 الرموز السرية</h4><p class="note">رمزك الرئيسي (DELETE_PIN في Vercel) يعمل دائمًا كمسؤول نظام ولا يُقفل الحساب. الرموز هنا تُحفظ مشفّرة ولا يمكن عرضها بعد الحفظ.</p>
      <div id="codes-st" class="note">...</div>
      ${[['manager','إدارة الدوري','يدخل لوحة الإدارة ويعدّل المباريات واللاعبين والتصاميم'],['operator','مشغّل المباريات','يبدأ المباريات في المواقع الأربعة فقط'],['admin','مسؤول نظام إضافي','صلاحيات كاملة مثل رمزك']].map(([r, n, d]) =>
        `<div class="row" style="margin-top:10px"><div style="flex:1;min-width:180px"><b>${n}</b><div class="note">${d}</div></div><input type="text" id="c-${r}" placeholder="رمز جديد (3 أحرف على الأقل)" autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore inputmode="text" style="width:210px"><button class="btn teal sm" data-code="${r}">حفظ</button><button class="btn sm red" data-clear="${r}">إلغاء الرمز</button></div>`).join('')}</div>
    <div class="card-box"><h4>🏆 نظام النقاط</h4><div class="row"><label>الفوز <input id="pw" type="number" min="0" value="${P.w}" style="width:70px"></label><label>التعادل <input id="pd" type="number" min="0" value="${P.d}" style="width:70px"></label><label>الخسارة <input id="pl" type="number" min="0" value="${P.l}" style="width:70px"></label><button class="btn gold" id="p-save">حفظ</button></div></div>
    <div class="card-box"><h4>🖼️ الخصوصية</h4><label class="row"><input type="checkbox" id="a-ph" ${S.cfg.showPhotos !== false ? 'checked' : ''}> إظهار صور اللاعبين للزوار (بدون رمز)</label><p class="note">عند الإلغاء تظهر الصور للمسؤولين فقط.</p></div>
    <div class="card-box"><h4>💾 النسخ الاحتياطي</h4><div class="row"><button class="btn teal" id="bk">⬇ تنزيل نسخة كاملة</button><button class="btn" id="rs">⬆ استرجاع من نسخة</button></div></div>
    <div class="card-box"><h4>🗑️ سلة المحذوفات</h4><div id="trash" class="audit note">...</div></div>
    <div class="card-box"><h4>🕵️ سجل نشاط المسؤولين</h4><div id="audit" class="audit note">...</div></div>`;
  }
  $('#view').innerHTML = html;
  $('#a-bsave').onclick = async () => {
    const v = $('#a-best').value, cfg = JSON.parse(JSON.stringify(S.cfg));
    cfg.best = v ? { team:v.split('|')[0], name:v.split('|').slice(1).join('|'), note:$('#a-bnote').value.trim() } : null;
    try{ const j = await api('config', { method:'PUT', body:{ site:S.site, cfg, note:'best player' } }); S.cfg = j.cfg; toast('✓ تم الحفظ'); }catch(e){ toast('تعذر الحفظ: ' + e.message); }
  };
  if (!can('admin')) return;
  const loadCodes = async () => { try{ const j = await api('admin?what=codes'); $('#codes-st').innerHTML = `الحالة: إدارة الدوري ${j.set.manager ? '✅ مضبوط' : '— غير مضبوط'} • مشغّل المباريات ${j.set.operator ? '✅ مضبوط' : '— غير مضبوط'} • مسؤول نظام إضافي ${j.set.admin ? '✅ مضبوط' : '— غير مضبوط'}<br>بعد الحفظ جرّب كل رمز من زر الدخول: يظهر اسم الصلاحية على الزر.`; }catch(e){} };
  loadCodes();
  $$('[data-code]').forEach(b => b.onclick = async () => {
    const r = b.dataset.code, v = $('#c-' + r).value.trim(); if (v.length < 3){ toast('الرمز قصير — 3 أحرف على الأقل'); return; }
    try{ await api('admin', { method:'POST', body:{ op:'code', role:r, code:v } }); $('#c-' + r).value = ''; toast('✓ تم حفظ رمز ' + ({ manager:'إدارة الدوري', operator:'مشغّل المباريات', admin:'مسؤول النظام الإضافي' }[r])); loadCodes(); }
    catch(e){ toast(e.message === 'code-in-use' ? '⚠️ هذا الرمز مستخدم لصلاحية أخرى — اختر رمزًا مختلفًا' : 'تعذر الحفظ: ' + e.message, 4500); }
  });
  $$('[data-clear]').forEach(b => b.onclick = async () => {
    if (!(await confirmBox('إلغاء الرمز', 'إلغاء هذا الرمز؟ من يستخدمه لن يستطيع الدخول.', 'إلغاء الرمز'))) return;
    try{ await api('admin', { method:'POST', body:{ op:'code', role:b.dataset.clear, code:'' } }); toast('✓ تم'); loadCodes(); }catch(e){ toast(e.message); }
  });
  $('#p-save').onclick = async () => {
    const cfg = JSON.parse(JSON.stringify(S.cfg)); cfg.points = { w:+$('#pw').value || 0, d:+$('#pd').value || 0, l:+$('#pl').value || 0 };
    try{ const j = await api('config', { method:'PUT', body:{ site:S.site, cfg, note:'points' } }); S.cfg = j.cfg; toast('✓ تم حفظ نظام النقاط'); }catch(e){ toast(e.message); }
  };
  $('#a-ph').onchange = async () => {
    const cfg = JSON.parse(JSON.stringify(S.cfg)); cfg.showPhotos = $('#a-ph').checked;
    try{ const j = await api('config', { method:'PUT', body:{ site:S.site, cfg, note:'photos visibility' } }); S.cfg = j.cfg; toast('✓ تم'); }catch(e){ toast(e.message); }
  };
  $('#bk').onclick = async () => {
    try{ const j = await api('admin?what=backup'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1)], { type:'application/json' })); a.download = `murtqa-backup-${new Date().toISOString().slice(0,10)}.json`; a.click(); }catch(e){ toast(e.message); }
  };
  $('#rs').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try{ const d = JSON.parse(await f.text());
      if (!(await confirmBox('استرجاع نسخة', 'تُدمج المباريات من النسخة وتُستبدل إعدادات الفرق والمواعيد. متابعة؟', 'استرجاع'))) return;
      const j = await api('admin', { method:'POST', body:{ op:'restore', data:d } }); toast(`✓ تم استرجاع ${j.matches} مباراة`); load(); }catch(e){ toast('الملف غير صالح: ' + e.message); } };
    inp.click();
  };
  try{
    const t = await api('admin?what=trash');
    $('#trash').innerHTML = t.trash.length ? t.trash.map((x, i) => `<div><span>${esc(x.m.t1)} ${x.m.s1}-${x.m.s2} ${esc(x.m.t2)} <small>(${esc(siteLabel(x.site))})</small></span><span>${new Date(x.t).toLocaleString(DLOC)} <button class="btn sm teal" data-ut="${i}">استرجاع</button></span></div>`).join('') : 'فارغة';
    $$('[data-ut]').forEach(b => b.onclick = async () => { try{ await api('admin', { method:'POST', body:{ op:'untrash', index:+b.dataset.ut } }); toast('✓ تم الاسترجاع'); load(); }catch(e){ toast(e.message); } });
    const a = await api('admin?what=audit');
    const AN = { login:'دخول', 'edit-match':'تعديل مباراة', 'add-match':'إضافة مباراة', 'delete-match':'حذف مباراة', 'edit-config':'تعديل الفرق/الإعدادات', 'edit-fixtures':'تعديل المواعيد', 'set-code':'تغيير رمز', backup:'نسخة احتياطية', restore:'استرجاع', 'restore-match':'استرجاع مباراة' };
    $('#audit').innerHTML = a.audit.length ? a.audit.map(x => `<div><span>${esc(ROLE_NAME[x.role] || x.role)} — ${esc(AN[x.action] || x.action)} <small>${esc(x.detail)}</small></span><span>${new Date(x.t).toLocaleString(DLOC)}</span></div>`).join('') : 'لا يوجد نشاط بعد';
  }catch(e){}
}

/* ================= DESIGNS (canvas posters) ================= */
const FMT = { post:[1080,1350,'منشور 4:5'], story:[1080,1920,'ستوري 9:16'], square:[1080,1080,'مربع 1:1'] };
const TPL = [
  ['scorer','⚽','هدّاف البطولة','اللاعب الأكثر تسجيلًا'],
  ['best','👑','أفضل لاعب','اختيار الإدارة أو التلقائي'],
  ['top5','🏅','ترتيب الهدافين','أفضل 5 هدافين'],
  ['player','🌟','بطاقة لاعب','أي لاعب مع إحصائياته'],
  ['team','🛡️','بطاقة فريق','الشعار واللاعبون والسجل'],
  ['vs','⚔️','مواجهة قادمة','ملصق الفريقين المتنافسين'],
  ['result','📢','نتيجة مباراة','النتيجة والهدافون'],
  ['table','🏆','جدول الترتيب','الترتيب الحالي'],
];
function vDesigns(){
  if (!S.dzTheme) S.dzTheme = document.documentElement.classList.contains('light') ? 'light' : 'dark';
  const names = S.cfg.order || Object.keys(S.cfg.teams);
  const allP = []; names.forEach(t => ((S.cfg.teams[t] || {}).players || []).forEach(p => allP.push({ t, n:p.name })));
  const fx = S.fixtures.filter(f => !f.site || f.site === S.site);
  const opts = {
    player:`<div class="fld"><label>اللاعب</label><select id="d-pl">${allP.map(p => `<option value="${esc(p.t + '|' + p.n)}" ${S.dzPlayer && S.dzPlayer.name === p.n ? 'selected' : ''}>${esc(p.n)} — ${esc(p.t)}</option>`).join('')}</select></div>`,
    team:`<div class="fld"><label>الفريق</label><select id="d-tm">${names.map(n => `<option ${S.dzTeam === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`,
    vs:`<div class="fld"><label>من المواعيد</label><select id="d-fx"><option value="">— اختيار يدوي —</option>${fx.map(f => `<option value="${esc(f.id)}" ${S.dzFixture === f.id ? 'selected' : ''}>${esc(f.t1)} × ${esc(f.t2)} — ${esc(dateKey(f.date))}</option>`).join('')}</select></div>
      <div class="grid2"><div class="fld"><label>الفريق الأول</label><select id="d-v1">${teamOptions(names[0])}</select></div><div class="fld"><label>الفريق الثاني</label><select id="d-v2">${teamOptions(names[1])}</select></div></div>
      <div class="fld"><label>الموعد</label><input type="datetime-local" id="d-vd" value="${localDT(new Date(Date.now() + 864e5))}"></div>`,
    result:`<div class="fld"><label>المباراة</label><select id="d-m">${matchesF().map(m => `<option value="${esc(m.id)}" ${S.dzMatch === m.id ? 'selected' : ''}>${esc(m.t1)} ${m.s1}-${m.s2} ${esc(m.t2)} — ${esc(new Date(m.date).toLocaleDateString(DLOC))}</option>`).join('')}</select></div>`,
  };
  $('#view').innerHTML = `<div class="dz"><div class="dz-side">
      ${TPL.map(t => `<button class="tpl ${S.tpl === t[0] ? 'on' : ''}" data-tpl="${t[0]}"><span style="font-size:1.4rem">${t[1]}</span><span>${t[2]}<small>${t[3]}</small></span></button>`).join('')}
    </div><div class="glass" style="padding:16px"><div class="row" style="margin-bottom:10px;justify-content:space-between"><div class="row">${Object.entries(FMT).map(([k, v]) => `<button class="pill ${S.fmt === k ? 'on' : ''}" data-fmt="${k}">${v[2]}</button>`).join('')}</div><div class="row"><button class="pill ${S.dzTheme !== 'light' ? 'on' : ''}" data-dth="dark">🌙 ليلي</button><button class="pill ${S.dzTheme === 'light' ? 'on' : ''}" data-dth="light">☀️ نهاري</button></div></div>
      <div id="d-opts" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">${opts[S.tpl] || ''}</div>
      <div class="dz-prev"><canvas id="cv"></canvas><div class="row"><button class="btn gold" id="d-dl">⬇ تنزيل PNG</button><button class="btn teal" id="d-sh">📤 مشاركة</button></div></div></div></div>`;
  $$('[data-tpl]').forEach(b => b.onclick = () => { S.tpl = b.dataset.tpl; vDesigns(); });
  $$('[data-fmt]').forEach(b => b.onclick = () => { S.fmt = b.dataset.fmt; vDesigns(); });
  $$('[data-dth]').forEach(b => b.onclick = () => { S.dzTheme = b.dataset.dth; vDesigns(); });
  $$('#d-opts select, #d-opts input').forEach(x => x.onchange = () => {
    if (x.id === 'd-fx'){ const f = S.fixtures.find(y => y.id === x.value); S.dzFixture = x.value; if (f){ $('#d-v1').value = f.t1; $('#d-v2').value = f.t2; $('#d-vd').value = localDT(f.date); } }
    if (x.id === 'd-pl'){ const v = x.value.split('|'); S.dzPlayer = { team:v[0], name:v.slice(1).join('|') }; }
    if (x.id === 'd-tm') S.dzTeam = x.value; if (x.id === 'd-m') S.dzMatch = x.value;
    drawDesign();
  });
  if (S.tpl === 'vs' && S.dzFixture){ const f = S.fixtures.find(y => y.id === S.dzFixture); if (f){ $('#d-v1').value = f.t1; $('#d-v2').value = f.t2; $('#d-vd').value = localDT(f.date); } }
  $('#d-dl').onclick = () => { const c = $('#cv'); const a = document.createElement('a'); a.download = `murtqa-${S.tpl}-${S.fmt}.png`; a.href = c.toDataURL('image/png'); a.click(); };
  $('#d-sh').onclick = () => $('#cv').toBlob(async b => {
    try{ const f = new File([b], `murtqa-${S.tpl}.png`, { type:'image/png' });
      if (navigator.canShare && navigator.canShare({ files:[f] })) await navigator.share({ files:[f], title:'دوري مرتقى' }); else { $('#d-dl').click(); toast('تم التنزيل — المشاركة غير مدعومة هنا'); } }catch(e){}
  }, 'image/png');
  drawDesign();
}
const imgCache = {};
function loadImg(src){ if (!src) return Promise.resolve(null); if (imgCache[src]) return imgCache[src];
  return (imgCache[src] = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; })); }
function rr(x, X, Y, W, H, R){ x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
function fit(x, img, cx, cy, box){ if (!img) return; const s = box / Math.max(img.width, img.height); x.drawImage(img, cx - img.width * s / 2, cy - img.height * s / 2, img.width * s, img.height * s); }
const PAL_DARK = { light:false, fg:'#ffffff', sub:'#93bcc6', accent:'#5ff2de', panel:'rgba(255,255,255,.07)', faint:'rgba(255,255,255,.55)', av1:'#12476b', av2:'#061a2d', shadow:'rgba(0,0,0,.55)' };
const PAL_LIGHT = { light:true, fg:'#12302a', sub:'#5d7a78', accent:'#0e9f8c', panel:'rgba(16,60,70,.07)', faint:'rgba(16,60,70,.5)', av1:'#e7f4f2', av2:'#cfe7e4', shadow:'rgba(16,60,70,.16)' };
let PAL = PAL_DARK;
function circleImg(x, img, cx, cy, r, ring, initials){
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.closePath();
  const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, PAL.av1); g.addColorStop(1, PAL.av2); x.fillStyle = g; x.fill(); x.clip();
  if (img){ const s = Math.max(2 * r / img.width, 2 * r / img.height); x.drawImage(img, cx - img.width * s / 2, cy - img.height * s / 2, img.width * s, img.height * s); }
  else { x.fillStyle = PAL.accent; x.font = `900 ${Math.round(r * .8)}px Tajawal`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initials || '?', cx, cy + r * .06); }
  x.restore();
  if (ring){ x.lineWidth = Math.max(4, r * .06); const rg = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); rg.addColorStop(0, '#fff1c2'); rg.addColorStop(.5, '#f5c95c'); rg.addColorStop(1, '#a8781a'); x.strokeStyle = rg; x.beginPath(); x.arc(cx, cy, r + x.lineWidth / 2, 0, Math.PI * 2); x.stroke(); }
}
function bgLux(x, W, H, accent){
  const L = PAL.light;
  const g = x.createLinearGradient(0, 0, W, H);
  if (L){ g.addColorStop(0, '#fbfefd'); g.addColorStop(.55, '#eef6f4'); g.addColorStop(1, '#dcebe8'); } else { g.addColorStop(0, '#0c3556'); g.addColorStop(.5, '#06192c'); g.addColorStop(1, '#020b14'); }
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r1 = x.createRadialGradient(W * .5, H * .36, 10, W * .5, H * .36, W * .75); r1.addColorStop(0, (accent || 'rgba(36,231,207,') + (L ? '.22)' : '.30)')); r1.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r1; x.fillRect(0, 0, W, H);
  // light beams
  x.save(); x.globalCompositeOperation = L ? 'source-over' : 'lighter';
  [[.15, -.05], [.85, -.05]].forEach(([px, py]) => { const b = x.createLinearGradient(W * px, H * py, W * .5, H * .6); b.addColorStop(0, L ? 'rgba(245,201,92,.16)' : 'rgba(255,240,200,.16)'); b.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = b; x.beginPath(); x.moveTo(W * px - 30, 0); x.lineTo(W * px + 30, 0); x.lineTo(W * .5 + W * .25, H * .75); x.lineTo(W * .5 - W * .25, H * .75); x.closePath(); x.fill(); });
  x.restore();
  // pitch lines at bottom
  x.strokeStyle = L ? 'rgba(14,159,140,.16)' : 'rgba(120,255,235,.08)'; x.lineWidth = 3; x.beginPath(); x.ellipse(W / 2, H * .93, W * .42, H * .1, 0, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(0, H * .93); x.lineTo(W, H * .93); x.stroke();
  // grain dots
  x.fillStyle = L ? 'rgba(16,60,70,.035)' : 'rgba(255,255,255,.035)'; for (let i = 0; i < 400; i++) x.fillRect((i * 9301 + 49297) % W, (i * 233280 + 1237) % H, 2, 2);
  // gold frame
  x.strokeStyle = L ? 'rgba(183,133,22,.55)' : 'rgba(245,201,92,.45)'; x.lineWidth = 3; rr(x, 28, 28, W - 56, H - 56, 34); x.stroke();
}
function gold(x, y0, y1){ const g = x.createLinearGradient(0, y0, 0, y1); if (PAL.light){ g.addColorStop(0, '#e0a93a'); g.addColorStop(.5, '#b07f1c'); g.addColorStop(1, '#7a540c'); } else { g.addColorStop(0, '#fff3c9'); g.addColorStop(.45, '#f5c95c'); g.addColorStop(1, '#b07f1c'); } return g; }
function txt(x, s, X, Y, font, fill, opt){
  opt = opt || {}; x.font = font; x.textAlign = opt.align || 'center'; x.textBaseline = 'alphabetic'; x.direction = opt.dir || 'rtl';
  if (opt.shadow !== false){ x.shadowColor = PAL.shadow; x.shadowBlur = opt.blur || 18; x.shadowOffsetY = 6; }
  x.fillStyle = fill; let str = String(s);
  if (opt.max){ while (x.measureText(str).width > opt.max && str.length > 2) str = str.slice(0, -2) + '…'; }
  x.fillText(str, X, Y); x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
}
async function header(x, W, top, title, sub){
  const lg = await loadImg(PAL.light && A.leagueDark ? A.leagueDark : A.league);
  fit(x, lg, W / 2, top + 48, 96);
  txt(x, 'دوري مرتقى الاحترافي', W / 2, top + 140, '900 34px Tajawal', PAL.fg);
  txt(x, title, W / 2, top + 220, '900 76px Tajawal', gold(x, top + 160, top + 230), { blur:30 });
  if (sub) txt(x, sub, W / 2, top + 270, '800 30px Tajawal', PAL.accent);
}
function footer(x, W, H){ txt(x, siteLabel(S.site) + ' • ' + (S.tour || 'كل البطولات') + ' • ' + new Date().toLocaleDateString(DLOC, { year:'numeric', month:'long', day:'numeric' }), W / 2, H - 62, '700 24px Tajawal', PAL.faint, { shadow:false }); }
const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('');
async function playerImg(name, team){ const p = findPlayer(name, team); return p && p.photo ? loadImg(photoURL(p.photo)) : null; }
async function teamImg(n){ return loadImg(teamLogoSrc(n)); }

async function drawDesign(){
  const c = $('#cv'); if (!c) return;
  const [W, H] = FMT[S.fmt]; c.width = W; c.height = H;
  const x = c.getContext('2d');
  PAL = S.dzTheme === 'light' ? PAL_LIGHT : PAL_DARK;
  try{ await document.fonts.load('900 40px Tajawal'); await document.fonts.load('700 40px "Chakra Petch"'); }catch(e){}
  const tall = H / W, cy = (f) => H * f;
  const ps = playerStats(), st = standings();
  const T = S.tpl;
  if (T === 'scorer' || T === 'best' || T === 'player'){
    let p, title, big, unit;
    if (T === 'scorer'){ p = ps.filter(q => q.g > 0).sort((a, b) => b.g - a.g)[0]; title = 'هدّاف البطولة'; big = p && p.g; unit = 'هدف'; }
    else if (T === 'best'){ p = bestPlayer(); title = 'أفضل لاعب'; big = p && p.g; unit = 'هدف'; }
    else { const v = ($('#d-pl') || {}).value || ''; const [t, ...n] = v.split('|'); const nm = n.join('|'); p = Object.assign({ name:nm, team:t, g:0, star:0, y:0, r:0, mp:0 }, ps.find(q => q.name === nm && q.team === t) || {}); title = 'نجم الفريق'; big = p.g; unit = 'هدف'; }
    bgLux(x, W, H, T === 'best' ? 'rgba(245,201,92,' : null);
    await header(x, W, 40, title, p && T === 'best' && p.chosen ? 'اختيار إدارة الدوري' : (S.tour || ''));
    if (!p){ txt(x, 'لا توجد بيانات بعد', W / 2, H / 2, '800 44px Tajawal', PAL.fg); return footer(x, W, H); }
    const r = Math.min(W * .27, H * (tall > 1.5 ? .2 : .155)), py = 330 + r + (tall > 1.5 ? 120 : 24);
    // halo
    const hl = x.createRadialGradient(W / 2, py, r * .6, W / 2, py, r * 1.9); hl.addColorStop(0, 'rgba(245,201,92,.35)'); hl.addColorStop(1, 'rgba(245,201,92,0)'); x.fillStyle = hl; x.beginPath(); x.arc(W / 2, py, r * 1.9, 0, Math.PI * 2); x.fill();
    circleImg(x, await playerImg(p.name, p.team), W / 2, py, r, true, initials(p.name));
    const tl = await teamImg(p.team); if (tl){ x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 20; fit(x, tl, W / 2 + r * .78, py + r * .72, r * .62); x.restore(); }
    let y = py + r + 84;
    txt(x, p.name, W / 2, y, '900 64px Tajawal', PAL.fg, { max:W - 140 }); y += 56;
    txt(x, p.team || '', W / 2, y, '800 36px Tajawal', PAL.accent); y += (tall > 1.5 ? 200 : 158);
    if (big != null){ txt(x, String(big), W / 2, y, '700 140px "Chakra Petch"', gold(x, y - 130, y), { blur:40 }); txt(x, unit, W / 2, y + 50, '900 38px Tajawal', PAL.fg); y += 84; }
    const chips = [['مباريات', p.mp || 0], ['⭐ مميز', p.star || 0], ['🟨', p.y || 0], ['🟥', p.r || 0]];
    const cw = 190, gap = 18, sx = W / 2 + (chips.length * cw + (chips.length - 1) * gap) / 2;
    if (y + 100 < H - 80) chips.forEach((ch, i) => { const X = sx - (i + 1) * cw - i * gap; x.fillStyle = PAL.panel; rr(x, X, y, cw, 100, 22); x.fill();
      txt(x, String(ch[1]), X + cw / 2, y + 52, '700 44px "Chakra Petch"', PAL.fg, { shadow:false }); txt(x, ch[0], X + cw / 2, y + 86, '800 24px Tajawal', PAL.sub, { shadow:false }); });
    if (T === 'best' && p.note) txt(x, '“' + p.note + '”', W / 2, H - 120, '700 30px Tajawal', '#f5c95c', { max:W - 160 });
    return footer(x, W, H);
  }
  if (T === 'top5'){
    bgLux(x, W, H); await header(x, W, 40, 'ترتيب الهدافين', S.tour || '');
    const list = ps.filter(q => q.g > 0).sort((a, b) => b.g - a.g).slice(0, tall > 1.5 ? 7 : 5);
    if (!list.length){ txt(x, 'لا توجد أهداف مسجلة بعد', W / 2, H / 2, '800 44px Tajawal', PAL.fg); return footer(x, W, H); }
    const rowH = Math.min(170, (H - 470) / list.length);
    for (let i = 0; i < list.length; i++){
      const p = list[i], y = 340 + i * rowH;
      x.fillStyle = i === 0 ? 'rgba(245,201,92,.16)' : PAL.panel; rr(x, 70, y, W - 140, rowH - 18, 28); x.fill();
      if (i === 0){ x.strokeStyle = 'rgba(245,201,92,.6)'; x.lineWidth = 3; rr(x, 70, y, W - 140, rowH - 18, 28); x.stroke(); }
      const mid = y + (rowH - 18) / 2;
      txt(x, String(i + 1), W - 120, mid + 22, '700 60px "Chakra Petch"', i === 0 ? gold(x, mid - 30, mid + 30) : PAL.accent, { shadow:false });
      circleImg(x, await playerImg(p.name, p.team), W - 240, mid, (rowH - 18) * .38, i === 0, initials(p.name));
      txt(x, p.name, W - 320, mid - 2, '900 40px Tajawal', PAL.fg, { align:'right', max:W - 640, shadow:false });
      txt(x, p.team, W - 320, mid + 40, '800 26px Tajawal', PAL.sub, { align:'right', shadow:false });
      const tl = await teamImg(p.team); fit(x, tl, 300, mid, (rowH - 18) * .55);
      txt(x, String(p.g), 160, mid + 26, '700 72px "Chakra Petch"', i === 0 ? gold(x, mid - 40, mid + 30) : PAL.fg, { shadow:false });
    }
    return footer(x, W, H);
  }
  if (T === 'team'){
    const n = ($('#d-tm') || {}).value || (S.cfg.order || [])[0]; const t = teamInfo(n) || { players:[] }; const r = teamRecord(n), rk = st.findIndex(q => q.team === n) + 1;
    bgLux(x, W, H, null);
    const tl = await teamImg(n); const ly = tall > 1.5 ? 330 : 250;
    const hl = x.createRadialGradient(W / 2, ly, 20, W / 2, ly, 260); hl.addColorStop(0, (t.color || '#24e7cf') + '88'); hl.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = hl; x.fillRect(0, 0, W, ly + 300);
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 40; x.shadowOffsetY = 20; fit(x, tl, W / 2, ly, 300); x.restore();
    let y = ly + 210; txt(x, n, W / 2, y, '900 78px Tajawal', gold(x, y - 70, y), { blur:30 }); y += 60;
    txt(x, `المركز #${rk || '-'} • ${r.pts} نقطة • ف${r.w} ت${r.d} خ${r.l} • ${r.gf}:${r.ga}`, W / 2, y, '800 30px Tajawal', PAL.accent); y += 50;
    const pl = (t.players || []).slice(0, tall > 1.5 ? 15 : 12), cols = pl.length > 9 ? 4 : 3, cw = (W - 160) / cols, rad = Math.min(62, cw * .26), rh = rad * 2 + 86;
    for (let i = 0; i < pl.length; i++){
      const col = i % cols, row = Math.floor(i / cols), X = W - 80 - cw * (col + .5), Y = y + 30 + row * rh + rad;
      if (Y + rad + 60 > H - 100) break;
      circleImg(x, await playerImg(pl[i].name, n), X, Y, rad, false, initials(pl[i].name));
      if (pl[i].num){ x.fillStyle = '#f5c95c'; x.beginPath(); x.arc(X + rad * .75, Y - rad * .75, 22, 0, Math.PI * 2); x.fill(); txt(x, String(pl[i].num), X + rad * .75, Y - rad * .75 + 9, '700 24px "Chakra Petch"', '#2a1c00', { shadow:false }); }
      txt(x, pl[i].name.split(/\s+/).slice(0, 2).join(' '), X, Y + rad + 40, '800 26px Tajawal', PAL.fg, { max:cw - 16, shadow:false });
    }
    return footer(x, W, H);
  }
  if (T === 'vs' || T === 'result'){
    let t1, t2, line1, line2, m = null;
    if (T === 'vs'){ t1 = $('#d-v1').value; t2 = $('#d-v2').value; const d = new Date($('#d-vd').value); line1 = isNaN(d) ? '' : dateKey(d); line2 = isNaN(d) ? '' : timeOf(d);
      const f = S.fixtures.find(y => y.id === S.dzFixture); if (f && f.noTime && f.id === S.dzFixture && localDT(f.date) === $('#d-vd').value) line2 = ''; if (f && f.venue) line2 += (line2 ? ' • ' : '') + f.venue; }
    else { m = S.matches.find(y => y.id === ($('#d-m') || {}).value) || matchesF()[0]; if (!m){ bgLux(x, W, H); txt(x, 'لا توجد مباريات', W / 2, H / 2, '800 44px Tajawal', PAL.fg); return; } t1 = m.t1; t2 = m.t2; line1 = dateKey(m.date); line2 = m.tournament || ''; }
    bgLux(x, W, H, T === 'vs' ? 'rgba(245,201,92,' : null);
    await header(x, W, 40, T === 'vs' ? 'مواجهة قادمة' : (m.status === 'finished' ? 'النتيجة النهائية' : 'مباشر الآن'), T === 'vs' ? (S.tour || '') : '');
    const midY = tall > 1.5 ? H * .42 : H * .5, box = Math.min(330, W * .3);
    const [i1, i2] = await Promise.all([teamImg(t1), teamImg(t2)]);
    // diagonal split glow
    const c1 = (teamInfo(t1) || {}).color || '#24e7cf', c2 = (teamInfo(t2) || {}).color || '#f5c95c';
    const g1 = x.createRadialGradient(W * .75, midY, 10, W * .75, midY, 420); g1.addColorStop(0, c1 + '66'); g1.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g1; x.fillRect(0, 0, W, H);
    const g2 = x.createRadialGradient(W * .25, midY, 10, W * .25, midY, 420); g2.addColorStop(0, c2 + '66'); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.fillRect(0, 0, W, H);
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 40; x.shadowOffsetY = 18; fit(x, i1, W * .74, midY, box); fit(x, i2, W * .26, midY, box); x.restore();
    txt(x, t1, W * .74, midY + box / 2 + 70, '900 52px Tajawal', PAL.fg, { max:W * .44 }); txt(x, t2, W * .26, midY + box / 2 + 70, '900 52px Tajawal', PAL.fg, { max:W * .44 });
    if (T === 'vs') txt(x, 'VS', W / 2, midY + 50, '700 150px "Chakra Petch"', gold(x, midY - 80, midY + 50), { blur:40 });
    else { txt(x, `${m.s2} - ${m.s1}`, W / 2, midY + 50, '700 140px "Chakra Petch"', PAL.fg, { blur:40, dir:'ltr' });
      if (m.pens) txt(x, `ترجيح ${m.pens[0]} - ${m.pens[1]}`, W / 2, midY + 110, '800 32px Tajawal', '#f5c95c'); }
    let y = midY + box / 2 + 160;
    txt(x, line1, W / 2, y, '800 40px Tajawal', '#f5c95c'); y += 54; if (line2) txt(x, line2, W / 2, y, '700 32px Tajawal', PAL.sub);
    if (T === 'result'){
      y += 80; const goals = (m.events || []).filter(e => e.type === 'goal');
      const col = (team, X) => { let yy = y; goals.filter(e => (e.team === 2 ? 2 : 1) === team).slice(0, 6).forEach(e => { txt(x, `⚽ ${e.player || 'هدف'}${e.min ? '  ' + e.min + "'" : ''}`, X, yy, '800 30px Tajawal', PAL.fg, { max:W * .42, shadow:false }); yy += 46; }); };
      col(1, W * .74); col(2, W * .26);
    }
    return footer(x, W, H);
  }
  if (T === 'table'){
    bgLux(x, W, H); await header(x, W, 40, 'جدول الترتيب', S.tour || '');
    const rows = st.slice(0, 10), top = 330, rowH = Math.min(120, (H - top - 140) / Math.max(rows.length, 1));
    txt(x, 'لعب', 470, top - 14, '800 24px Tajawal', PAL.sub, { shadow:false }); txt(x, 'ف/ت/خ', 350, top - 14, '800 24px Tajawal', PAL.sub, { shadow:false });
    txt(x, 'الفارق', 230, top - 14, '800 24px Tajawal', PAL.sub, { shadow:false }); txt(x, 'النقاط', 120, top - 14, '800 24px Tajawal', PAL.sub, { shadow:false });
    for (let i = 0; i < rows.length; i++){
      const r = rows[i], y = top + i * rowH;
      x.fillStyle = i === 0 ? 'rgba(245,201,92,.16)' : PAL.panel; rr(x, 60, y, W - 120, rowH - 14, 22); x.fill();
      const mid = y + (rowH - 14) / 2;
      txt(x, String(i + 1), W - 100, mid + 16, '700 46px "Chakra Petch"', i === 0 ? gold(x, mid - 24, mid + 24) : PAL.accent, { shadow:false });
      fit(x, await teamImg(r.team), W - 190, mid, (rowH - 14) * .7);
      txt(x, r.team, W - 250, mid + 14, '900 38px Tajawal', PAL.fg, { align:'right', max:W - 820, shadow:false });
      txt(x, String(r.p), 470, mid + 14, '700 36px "Chakra Petch"', PAL.fg, { shadow:false });
      txt(x, `${r.w}/${r.d}/${r.l}`, 350, mid + 14, '700 34px "Chakra Petch"', PAL.fg, { shadow:false, dir:'ltr' });
      txt(x, (r.gf - r.ga > 0 ? '+' : '') + (r.gf - r.ga), 230, mid + 14, '700 36px "Chakra Petch"', PAL.fg, { shadow:false, dir:'ltr' });
      txt(x, String(r.pts), 120, mid + 18, '700 50px "Chakra Petch"', i === 0 ? gold(x, mid - 30, mid + 30) : PAL.accent, { shadow:false });
    }
    const P = pts(); txt(x, `الفوز ${P.w} • التعادل ${P.d} • الخسارة ${P.l}`, W / 2, H - 110, '700 26px Tajawal', PAL.faint, { shadow:false });
    return footer(x, W, H);
  }
}

/* ---------------- day / night ---------------- */
function applyTheme(mode, save){
  const light = mode === 'light';
  document.documentElement.classList.toggle('light', light);
  const b = $('#theme-btn'); if (b) b.innerHTML = light ? '🌙 ليلي' : '☀️ نهاري';
  const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.content = light ? '#f4fbfa' : '#071b32';
  const lg = $('#lg'); if (lg && A.league) lg.src = (light && A.leagueDark) ? A.leagueDark : A.league;
  if (save){ try{ localStorage.setItem('mlog-theme', mode); }catch(e){} }
}
applyTheme(document.documentElement.classList.contains('light') ? 'light' : 'dark');
$('#theme-btn').onclick = () => applyTheme(document.documentElement.classList.contains('light') ? 'dark' : 'light', true);
matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => { let saved = null; try{ saved = localStorage.getItem('mlog-theme'); }catch(err){} if (!saved) applyTheme(e.matches ? 'light' : 'dark'); });

/* ---------------- boot ---------------- */
if (A.league) $('#lg').src = A.league; else $('#lg').remove();
renderSites(); renderAuth();
(async () => {
  try{ const j = await api('matches'); S.counts = j.counts || {}; renderSites(); }catch(e){}
  await loadCfg();
  const h = decodeURIComponent(location.hash.slice(1)).split('/');
  if (FIXED){
    const s = SITES.find(x => x.id === FIXED);
    $('#sites').remove();
    $('.ttl h1').textContent = s.name;
    document.title = 'دوري مرتقى — ' + s.name + (s.joker ? ' (الكروت الخاصة)' : '');
    S.tab = (h[0] && TABS.some(t => t[0] === h[0])) ? h[0] : 'stats';
    await choose(FIXED);
    if (h[0] === 'matches' && h[1]) openMatch(h[1]);
    return;
  }
  if (SITES.some(s => s.id === h[0])){
    if (h[1] && TABS.some(t => t[0] === h[1])) S.tab = h[1];
    await choose(h[0]);
    if (h[1] === 'matches' && h[2]) openMatch(h[2]);
  }
})();
setInterval(() => { if (document.hidden || $('#ov').classList.contains('show') || $('#ov2').classList.contains('show') || ['designs','admin'].includes(S.tab)) return; if (S.site) load(); }, 20000);
})();
