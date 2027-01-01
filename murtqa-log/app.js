/* دوري مرتقى — الإحصائيات والسجل (عام + لوحة المسؤولين) */
(function(){
'use strict';
const SITES = [
  { id:'match-scoreboard6', name:'الناشئين', prog:['junior'], joker:false, url:'murtqa-juniors.vercel.app' },
  { id:'match-scoreboard7', name:'الناشئين', prog:['junior'], joker:true, url:'murtqa-juniors-joker.vercel.app' },
  { id:'match-scoreboard8', name:'البرنامجين', prog:['youth','junior'], joker:false, url:'murtqa-programs.vercel.app' },
  { id:'match-scoreboard9', name:'البرنامجين', prog:['youth','junior'], joker:true, url:'murtqa-programs-joker.vercel.app' },
];
const ONLY = 'match-scoreboard7';   // the league the stats site shows
const SLUG = { 'juniors':'match-scoreboard6', 'juniors-joker':'match-scoreboard7', 'programs':'match-scoreboard8', 'programs-joker':'match-scoreboard9' };
const FIXED = SLUG[location.pathname.replace(/^\/+|\/+$/g, '')] || '';
const MERGED = { 'match-scoreboard6':'https://murtqa-juniors.vercel.app', 'match-scoreboard7':'https://murtqa-juniors-joker.vercel.app', 'match-scoreboard8':'https://murtqa-programs.vercel.app', 'match-scoreboard9':'https://murtqa-programs-joker.vercel.app' };
// opened on its own (not inside the match link) -> go to the merged link, which shows the same stats + sign-in
if (FIXED && window.top === window && !/[?&]standalone/.test(location.search)) { location.replace(MERGED[FIXED] + '/'); }
const LOC = 'ar-SA-u-nu-latn', DLOC = 'ar-SA-u-ca-gregory-nu-latn';
const ROLE_NAME = { admin:'مسؤول النظام', manager:'إدارة الدوري', operator:'مشغّل المباريات', team:'حساب فريق' };
// a team account token carries "team|<site>|<team>"
function setRole(r){ S.team = null; S.user = null; if (typeof r === 'string' && r.startsWith('user|')){ try{ S.user = JSON.parse(ls.get('mlog-user') || 'null'); }catch(e){} if (!S.user || S.user.id !== r.slice(5)) S.user = { id:r.slice(5), name:'' }; r = null; } if (typeof r === 'string' && r.startsWith('team|')){ const p = r.split('|'); S.team = { site:p[1], team:p.slice(2).join('|') }; r = 'team'; } S.role = r || null; }
const RANK = { operator:1, manager:2, admin:3 };
const A = window.MURTQA_ASSETS || { logos:{}, league:'' };
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ss = { get(k){ try{ return sessionStorage.getItem(k); }catch(e){ return null; } }, set(k,v){ try{ v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k,v); }catch(e){} } };
const ls = { get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set(k,v){ try{ v == null ? localStorage.removeItem(k) : localStorage.setItem(k,v); }catch(e){} } };   // member accounts stay logged in on the phone

const S = { site:'', tab:'matches', tour:'', matches:[], cfg:null, fixtures:[], counts:{}, role:null, user:null, member:false, token:ss.get('mlog-tok') || ls.get('mlog-utok'), q:'', filt:'', priv:false, tpl:'scorer', fmt:'post' };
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
  if (team){ const t = (S.cfg.transfers || []).find(x => x.player === name && x.to === team); if (t && !((S.cfg.teams[team] || {}).players || []).some(x => x.name === name)) team = t.from; }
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

function standings(by){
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
  const on = S.cfg && eco().on, BR = !on && S.cfg && Array.isArray(S.cfg.balRank) && S.cfg.balRank.length ? S.cfg.balRank : null; Object.values(T).forEach(r => { r.bal = on ? balance(r.team) : 0; });
  const bi = (n) => { const i = BR.indexOf(n); return i < 0 ? 99 : i; };
  return Object.values(T).sort((x, y) => (on && by !== 'pts' ? y.bal - x.bal : 0) || (BR && by !== 'pts' ? bi(x.team) - bi(y.team) : 0) || y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.team.localeCompare(y.team, 'ar'));
}
function playerStats(){
  const P = {};
  const row = (name, team) => P[name + '|' + team] || (P[name + '|' + team] = { name, team, g:0, y:0, r:0, b:0, star:0, mp:new Set(), pts:0 });
  finished().forEach(m => (m.events || []).forEach(e => {
    if (!e.player) return;
    const team = homeTeam(e.player, e.teamName || (e.team === 2 ? m.t2 : m.t1), m);
    const r = row(e.player, team); r.mp.add(m.id);
    if (e.type === 'goal') r.g += 1;
    else if (e.type === 'yellow') r.y++;
    else if (e.type === 'red') r.r++;
    else if (e.type === 'blue') r.b++;
    else if (e.type === 'card' && e.star) r.star++;
  }));
  return Object.values(P).map(p => Object.assign(p, { mp: p.mp.size, score: p.g * 3 + p.star * 2 - p.y - p.r * 3 - p.b * 2 }));
}
function bestPlayer(){
  const b = S.cfg && S.cfg.best;
  if (b && b.name) { const st = playerStats().find(p => p.name === b.name) || { g:0, star:0, mp:0 }; return Object.assign({ chosen:true }, st, b); }
  return playerStats().filter(p => p.score > 0).sort((a, c) => c.score - a.score)[0] || null;
}


/* ================= money, all players, one-match transfers ================= */
const eco = () => (S.cfg && S.cfg.eco) || { on:false };
const game = () => (S.cfg && S.cfg.game) || {};
const money = (n) => Math.round(+n || 0).toLocaleString('en-US');
const signed = (n) => `<bdi dir="ltr">${n >= 0 ? '+' : '-'}${money(Math.abs(n))}</bdi>`;
const NOTEAM = 'بدون فريق';
const teamNames = () => S.cfg ? (S.cfg.order || Object.keys(S.cfg.teams)) : [];
const transfers = () => (S.cfg && S.cfg.transfers) || [];
// a transfer's price: 25% to the team that gave the player, the rest to management.
// the share is saved on the transfer (back), so transfers made before this rule keep their old amounts.
const SELL_SHARE = .25;
const sellCut = (price, from) => from ? Math.round((+price || 0) * SELL_SHARE) : 0;
const splitTxt = (price, from) => { const k = sellCut(price, from); return k ? `${money(k)} لفريق ${esc(from)} (25٪) و${money(price - k)} لصندوق الاستثمارات` : `${money(price)} لصندوق الاستثمارات`; };
// a team that keeps its own player after the bidding (a.keep): it pays the whole price, but if it loses
// the match it pays only 30%, which goes to the investment fund. Until the match ends the whole price is held.
// (the same rule is in api/_lib.js)
const LOSS_SHARE = 0.3;
function keepMatch(a){
  const ms = S.matches.filter(m => m.status === 'finished');
  if (a.fixture) return ms.find(m => m.fixture === a.fixture || m.id === a.fixture) || null;
  const day = Math.floor((Date.parse(a.t) + 108e5) / 864e5) * 864e5 - 108e5;   // the start of that day in Riyadh
  return ms.filter(m => (m.t1 === a.team || m.t2 === a.team) && (m.manual ? Date.parse(m.date) >= day : String(m.date) > String(a.t))).sort((x, y) => String(x.date).localeCompare(String(y.date)))[0] || null;
}
const keepLost = (a) => { const m = keepMatch(a); return !!m && (m.t1 === a.team ? m.s1 < m.s2 : m.t2 === a.team ? m.s2 < m.s1 : false); };
const lossCut = (v) => Math.round(v * LOSS_SHARE);
const adjAmount = (a) => a.keep && keepLost(a) ? -lossCut(-a.amount) : a.amount;
const keeps = () => ((S.cfg && S.cfg.adj) || []).filter(a => a.keep);
const keepState = (a) => !keepMatch(a) ? '⏳ محجوز حتى نتيجة المباراة' : keepLost(a) ? 'خسر: دفع 30٪ فقط' : 'دفع المبلغ كاملًا';
const keepRule = (v) => `المبلغ كامل (${money(v)}) لصندوق الاستثمارات، وإذا خسر الفريق مباراته يدفع 30٪ فقط (${money(lossCut(v))})`;
const keepRow = (team, player, amount, fixture, note) => ({ id:'j' + Date.now() + Math.floor(Math.random() * 1000), t:new Date().toISOString(), team, amount:-amount, note:note || `🤝 احتفاظ بـ ${player}`, keep:true, player, fixture:fixture || '' });
const keepFx = (team, id) => { const f = S.fixtures.find(q => q.id === id); return f && (f.t1 === team || f.t2 === team) ? id : ''; };
// always edit the newest saved settings, so two admins do not overwrite each other
async function saveCfg(mut, note){
  const cfg = (await api('config?site=' + encodeURIComponent(S.site))).cfg;
  if (mut(cfg) === false) return false;
  S.cfg = (await api('config', { method:'PUT', body:{ site:S.site, cfg, note } })).cfg; return true;
}
async function trySave(mut, note, ok){ try{ const r = await saveCfg(mut, note); if (r) toast(ok || '✓ تم الحفظ'); return r; }catch(e){ toast('تعذر الحفظ: ' + e.message); return false; } }
const POSITIONS = ['حارس', 'قلب دفاع', 'ظهير أيمن', 'ظهير أيسر', 'وسط دفاعي (محور)', 'وسط', 'وسط هجومي (صانع ألعاب)', 'جناح أيمن', 'جناح أيسر', 'مهاجم'];
const posSelect = (val, attr) => `<select ${attr}><option value="">المركز</option>${POSITIONS.map(p => `<option ${p === val ? 'selected' : ''}>${p}</option>`).join('')}${val && !POSITIONS.includes(val) ? `<option selected>${esc(val)}</option>` : ''}</select>`;
function priceOf(name, team){ const p = findPlayer(name, team); if (!p) return 0; if (p.price) return p.price; if (p.from){ const q = ((teamInfo(p.from) || {}).players || []).find(x => x.name === name); return (q && q.price) || 0; } return 0; }

/* the match a transfer is for: its scheduled match, or the first match the new team finishes after it */
function trMatch(t){
  const inM = (m) => m.t1 === t.to || m.t2 === t.to;
  if (t.fixture){ const m = S.matches.find(x => x.fixture === t.fixture); if (m) return m.status === 'finished' ? m : null; if (S.fixtures.some(f => f.id === t.fixture)) return null; }
  const day = new Date(t.t); day.setHours(0, 0, 0, 0);
  return S.matches.filter(m => m.status === 'finished' && inM(m) && (m.manual ? new Date(m.date) >= day : String(m.date) > String(t.t))).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0] || null;
}
const trDone = (t) => !!trMatch(t);
const trPending = () => transfers().filter(t => !trDone(t));
function trWhen(t){ const m = trMatch(t); if (m) return `${m.t1} × ${m.t2} — ${dateKey(m.date)}`; const f = t.fixture && S.fixtures.find(x => x.id === t.fixture); return f ? `${f.t1} × ${f.t2} — ${dateKey(f.date)}` : `المباراة القادمة لفريق ${t.to}`; }
// a borrowed player's goals and cards stay on his own record
function homeTeam(name, team, m){ const t = transfers().find(x => x.player === name && x.to === team && trMatch(x) === m); return t && t.from ? t.from : team; }

function ledger(team){
  const e = eco(), L = [{ t:'', txt:'الرصيد الابتدائي', a:+e.start || 0 }];
  S.matches.filter(m => m.status === 'finished' && (m.t1 === team || m.t2 === team)).forEach(m => {
    const me = m.t1 === team ? 1 : 2, a = me === 1 ? m.s1 : m.s2, b = me === 1 ? m.s2 : m.s1, op = me === 1 ? m.t2 : m.t1;
    L.push(a > b ? { t:m.date, txt:`🏆 فوز على ${op}`, a:+e.win } : a < b ? { t:m.date, txt:`❌ خسارة من ${op}`, a:-e.loss } : { t:m.date, txt:`🤝 تعادل مع ${op}`, a:+e.draw });
    [['yellow', '🟨 كرت أصفر'], ['red', '🟥 كرت أحمر'], ['blue', '🟦 كرت أزرق']].forEach(([k, n]) => (m.events || []).filter(x => x.type === k && (x.team === 2 ? 2 : 1) === me).forEach(x => { if (+e[k]) L.push({ t:m.date, txt:`${n}${x.player ? ' — ' + x.player : ''} (ضد ${op})`, a:-e[k] }); }));
    const mine = (m.events || []).filter(x => (x.team === 2 ? 2 : 1) === me), gl = mine.filter(x => x.type === 'goal').reduce((s, x) => s + (x.pts > 1 ? x.pts : 1), 0);
    if (+e.goal && gl) L.push({ t:m.date, txt:`⚽ مكافأة ${gl} ${gl > 1 ? 'أهداف' : 'هدف'} (ضد ${op})`, a:+e.goal * gl });
    if (+e.clean && !mine.some(x => ['yellow', 'red', 'blue'].includes(x.type))) L.push({ t:m.date, txt:`🕊️ مكافأة اللعب النظيف (ضد ${op})`, a:+e.clean });
  });
  transfers().forEach(t => { if (!t.price) return;
    if (t.to === team) L.push({ t:t.t, txt:`${t.league ? '🔨' : '🔁'} ${t.player} من ${t.from || NOTEAM}${t.league ? ' بالمزاد' : ''}${t.back ? '' : ' (لصندوق الاستثمارات)'}`, a:-t.price });
    if (t.back && t.from === team) L.push({ t:t.t, txt:`💵 نسبة انتقال ${t.player} إلى ${t.to}`, a:+t.back }); });
  ((S.cfg && S.cfg.adj) || []).filter(a => a.team === team).forEach(a => L.push({ t:a.t, txt:a.keep ? `${a.note} (${keepState(a)})` : `✍️ ${a.note || 'تعديل من الإدارة'}`, a:adjAmount(a), adj:a.id }));
  return L.sort((x, y) => String(x.t).localeCompare(String(y.t)));
}
const balance = (team) => ledger(team).reduce((s, x) => s + (+x.a || 0), 0);
const ecoRules = () => { const e = eco(); return `البداية ${money(e.start)} • الفوز +${money(e.win)} • التعادل +${money(e.draw)} • الخسارة -${money(e.loss)} • 🟨 -${money(e.yellow)} • 🟥 -${money(e.red)}${game().blue !== false ? ` • 🟦 -${money(e.blue)}` : ''}${+e.goal ? ` • ⚽ +${money(e.goal)} لكل هدف` : ''}${+e.clean ? ` • 🕊️ +${money(e.clean)} بدون كروت` : ''}`; };

function vBank(){
  const list = teamNames().map(n => ({ n, b:balance(n) })).sort((a, b) => b.b - a.b), max = Math.max(1, ...list.map(x => x.b));
  $('#view').innerHTML = `<div class="sec-title"><h2>💰 أرصدة الفرق</h2></div><p class="note" style="margin-top:0">${ecoRules()}</p><div class="bank">
    ${list.map((x, i) => { const last = ledger(x.n).slice(1).slice(-1)[0]; return `<button class="bk ${i === 0 ? 'top' : ''}" data-bk="${esc(x.n)}" style="--tc:${esc((teamInfo(x.n) || {}).color || '#24e7cf')};animation-delay:${i * .05}s"><span class="rk">${i + 1}</span>${logo(x.n)}
      <div class="bx"><div class="nm">${esc(x.n)}</div><div class="bar2"><i style="width:${Math.max(3, Math.min(100, x.b / max * 100))}%"></i></div><div class="note">${last ? `آخر حركة: ${esc(last.txt)} <b class="${last.a < 0 ? 'neg' : 'pos'}">${signed(last.a)}</b>` : 'لا توجد حركات بعد'}</div></div><div class="amt ${x.b < 0 ? 'neg' : ''}"><bdi dir="ltr">${money(x.b)}</bdi></div></button>`; }).join('')}</div>`;
  $$('[data-bk]').forEach(b => b.onclick = () => openBank(b.dataset.bk));
}
function openBank(n){
  const L = ledger(n); let run = 0; L.forEach(x => { run += +x.a || 0; x.run = run; });
  const sh = sheet(`<div class="sh-top"><div class="row">${logo(n)}<h2 style="margin:0">رصيد ${esc(n)}</h2></div><button class="x" data-close>✕</button></div>
    <div class="bigamt ${run < 0 ? 'neg' : ''}"><bdi dir="ltr">${money(run)}</bdi></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th style="text-align:right">الحركة</th><th>التاريخ</th><th>المبلغ</th><th>الرصيد بعدها</th>${can('manager') ? '<th></th>' : ''}</tr></thead><tbody>
      ${L.slice().reverse().map(x => `<tr><td class="nm">${esc(x.txt)}</td><td>${x.t ? esc(new Date(x.t).toLocaleDateString(DLOC)) : '—'}</td><td class="${x.a < 0 ? 'neg' : 'pos'}">${signed(x.a)}</td><td><bdi dir="ltr">${money(x.run)}</bdi></td>${can('manager') ? `<td>${x.adj ? `<button class="x" data-xa="${esc(x.adj)}" title="حذف التعديل">🗑</button>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div>
    ${can('manager') ? `<div class="card-box" style="margin-top:14px"><h4>✍️ إضافة أو خصم من الرصيد</h4><div class="row"><input id="aj-a" type="number" min="1" placeholder="المبلغ" style="width:130px"><input id="aj-n" placeholder="السبب (اختياري)" style="flex:1;min-width:150px"><button class="btn teal" id="aj-p">➕ إضافة</button><button class="btn red" id="aj-m">➖ خصم</button></div>${+eco().duty ? `<button class="pill" id="aj-duty" style="margin-top:8px">🧹 خصم عدم أداء المهمة (${money(eco().duty)})</button>` : ''}</div>` : ''}
    <div class="acts"><span></span><button class="btn" data-close>رجوع</button></div>`);
  if (!can('manager')) return;
  const adj = async (sg) => { const v = Math.round(+$('#aj-a', sh).value); if (!(v > 0)){ toast('اكتب المبلغ'); return; } const note = $('#aj-n', sh).value.trim();
    if (await trySave(c => { (c.adj = c.adj || []).push({ id:'j' + Date.now(), t:new Date().toISOString(), team:n, amount:sg * v, note }); }, `balance ${n} ${sg * v}`)){ render(); openBank(n); } };
  $('#aj-p', sh).onclick = () => adj(1); $('#aj-m', sh).onclick = () => adj(-1);
  const du = $('#aj-duty', sh); if (du) du.onclick = () => { $('#aj-a', sh).value = eco().duty; $('#aj-n', sh).value = '🧹 عدم أداء مهمة المجموعة'; adj(-1); };
  $$('[data-xa]', sh).forEach(b => b.onclick = async () => { if (await trySave(c => { c.adj = (c.adj || []).filter(a => a.id !== b.dataset.xa); }, 'delete balance edit ' + n, '✓ تم الحذف')){ render(); openBank(n); } });
}

/* ---------- every player in one place ---------- */
function allPlayers(){
  const out = [], seen = new Set();
  teamNames().filter(t => !(teamInfo(t) || {}).custom).forEach(t => (teamInfo(t).players || []).forEach(p => { out.push({ p, name:p.name, team:t }); seen.add(p.name); }));
  (S.cfg.free || []).forEach(p => { out.push({ p, name:p.name, team:'' }); seen.add(p.name); });
  teamNames().filter(t => (teamInfo(t) || {}).custom).forEach(t => (teamInfo(t).players || []).forEach(p => { if (!seen.has(p.name)){ out.push({ p, name:p.name, team:t }); seen.add(p.name); } }));
  return out;
}
function vPlayers(){
  const st = {}; playerStats().forEach(s => { st[s.name + '|' + s.team] = s; });
  let list = allPlayers().map(x => Object.assign(x, { g:(st[x.name + '|' + x.team] || {}).g || 0, price:priceOf(x.name, x.team) }));
  const total = list.length, F = S.plF || (S.plF = { q:'', team:'*', sort:'team' });
  if (F.q) list = list.filter(x => (x.name + ' ' + x.team).includes(F.q));
  if (F.team !== '*') list = list.filter(x => x.team === F.team);
  if (F.sort === 'price') list.sort((a, b) => b.price - a.price); else if (F.sort === 'goals') list.sort((a, b) => b.g - a.g); else if (F.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const pend = trPending();
  $('#view').innerHTML = `<div class="sec-title"><h2>👤 كل اللاعبين (${total})</h2>${can('manager') ? `<div class="row"><button class="btn gold sm" id="pl-add">➕ لاعب جديد</button><button class="btn teal sm" id="pl-team">⭐ فريق من لاعبين موجودين</button>${eco().on ? '<button class="btn sm" id="pl-price">💰 أسعار اللاعبين</button>' : ''}</div>` : ''}</div>
    <div class="bar"><input type="search" id="pq" placeholder="ابحث باسم اللاعب..." value="${esc(F.q)}"><select id="pt"><option value="*">كل الفرق</option>${teamNames().map(t => `<option value="${esc(t)}" ${F.team === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}<option value="" ${F.team === '' ? 'selected' : ''}>${NOTEAM}</option></select>
      <select id="ps">${[['team', 'حسب الفريق'], ['name', 'حسب الاسم'], ['goals', 'الأكثر أهدافًا'], ...(eco().on ? [['price', 'الأعلى سعرًا']] : [])].map(([k, v]) => `<option value="${k}" ${F.sort === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    ${list.length ? `<div class="players">${list.map((x, i) => { const t = pend.find(q => q.player === x.name && q.from === x.team); return `<button class="pl" data-pl="${esc(x.name)}" data-tm="${esc(x.team)}" style="animation-delay:${Math.min(i, 20) * .02}s">${avatar(x.name, x.team)}<div class="nb">${x.p.num ? '#' + x.p.num : ''}</div><div class="nm">${esc(x.name)}</div><div class="gs">${esc(x.team || NOTEAM)}${x.g ? ' • ⚽ ' + x.g : ''}</div>${eco().on ? `<div class="price">${x.price ? '💰 ' + money(x.price) : '<span class="note">بدون سعر</span>'}</div>` : ''}${t ? `<div class="loan">🔁 مع ${esc(t.to)}</div>` : ''}</button>`; }).join('')}</div>` : '<div class="empty">لا يوجد لاعبون مطابقون.</div>'}`;
  const q = $('#pq'); q.oninput = () => { F.q = q.value.trim(); const pos = q.selectionStart; const v = q.value; vPlayers(); const n = $('#pq'); n.value = v; n.focus(); n.setSelectionRange(pos, pos); };
  $('#pt').onchange = () => { F.team = $('#pt').value; vPlayers(); }; $('#ps').onchange = () => { F.sort = $('#ps').value; vPlayers(); };
  $$('[data-pl]').forEach(b => b.onclick = () => openPlayer(b.dataset.pl, b.dataset.tm));
  if (!can('manager')) return;
  $('#pl-add').onclick = addPlayer;
  $('#pl-team').onclick = async () => { const n = await buildLineup(); if (n) render(); };
  const pp = $('#pl-price'); if (pp) pp.onclick = editPrices;
}
function addPlayer(){
  let photo = '';
  const sh = sheet2(`<h2 style="margin:0 0 12px">➕ لاعب جديد</h2>
    <div class="row" style="margin-bottom:10px"><span id="np-ph" style="cursor:pointer"><span class="av" style="width:64px;height:64px">📷</span></span><div class="fld" style="flex:1"><label>اسم اللاعب</label><input id="np-n"></div></div>
    <div class="grid2"><div class="fld"><label>الفريق</label><select id="np-t">${teamNames().map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}<option value="">${NOTEAM}</option></select></div><div class="fld"><label>الرقم</label><input id="np-no" type="number" min="0" max="99"></div></div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>المركز (اختياري)</label>${posSelect('', 'id="np-p"')}</div><div class="fld"><label>السعر</label><input id="np-c" type="number" min="0" step="1000" placeholder="0"></div></div>
    <div class="row" style="margin-top:14px"><button class="btn gold" id="np-ok">💾 حفظ</button><button class="btn" data-close>إلغاء</button></div>`);
  $('#np-ph', sh).onclick = async () => { const id = await pickImage(400); if (id){ photo = id; $('#np-ph', sh).innerHTML = `<img class="av" style="width:64px;height:64px" src="${photoURL(id)}">`; } };
  $('#np-n', sh).focus();
  $('#np-ok', sh).onclick = async () => {
    const name = $('#np-n', sh).value.trim(), team = $('#np-t', sh).value; if (!name){ toast('اكتب اسم اللاعب'); return; }
    const p = { id:'p' + Date.now().toString(36), name, num:+$('#np-no', sh).value || 0, pos:$('#np-p', sh).value.trim(), price:+$('#np-c', sh).value || 0, photo };
    const ok = await trySave(c => { const l = team ? (c.teams[team] || {}).players : (c.free = c.free || []); if (!l){ toast('الفريق غير موجود'); return false; } if (l.some(x => x.name === name)){ toast('هذا الاسم موجود في نفس الفريق'); return false; } l.push(p); }, 'add player ' + name, '✓ تمت إضافة اللاعب');
    if (ok){ closeSheet2(); render(); }
  };
}
const setPrice = (c, name, team, v) => { const l = team ? ((c.teams[team] || {}).players || []) : (c.free || []); l.filter(p => p.name === name).forEach(p => { p.price = v; }); Object.values(c.teams).forEach(t => (t.players || []).forEach(p => { if (t.custom && p.name === name && (p.from || '') === team) p.price = v; })); };
function editPrices(){
  const list = allPlayers();
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">💰 أسعار اللاعبين</h2><button class="x" data-close>✕</button></div><p class="note" style="margin-top:0">السعر هو المبلغ الذي يدفعه الفريق ليستعير اللاعب مباراة واحدة، وتقدر تغيّره وقت الانتقال.</p>
    <div class="row" style="margin-bottom:12px"><input id="pr-all" type="number" min="0" step="1000" placeholder="سعر موحد" style="width:150px"><button class="btn sm" id="pr-fill">تطبيق على كل من ليس له سعر</button></div>
    <div class="prices">${list.map((x, i) => `<label class="prc">${avatar(x.name, x.team)}<span><b>${esc(x.name)}</b><small>${esc(x.team || NOTEAM)}</small></span><input type="number" min="0" step="1000" data-i="${i}" value="${priceOf(x.name, x.team) || ''}" placeholder="0"></label>`).join('')}</div>
    <div class="acts"><button class="btn gold" id="pr-ok">💾 حفظ الأسعار</button><button class="btn" data-close>إلغاء</button></div>`);
  $('#pr-fill', sh).onclick = () => { const v = $('#pr-all', sh).value; if (v) $$('[data-i]', sh).forEach(x => { if (!+x.value) x.value = v; }); };
  $('#pr-ok', sh).onclick = async () => { const vals = $$('[data-i]', sh).map(x => Math.max(0, Math.round(+x.value || 0))); if (await trySave(c => { list.forEach((x, i) => { if (vals[i] !== priceOf(x.name, x.team)) setPrice(c, x.name, x.team, vals[i]); }); }, 'player prices', '✓ تم حفظ الأسعار')){ closeSheet(); render(); } };
}

/* ---------- transfers (one match) ---------- */
function trCard(t, i){
  const done = trDone(t);
  return `<div class="trc ${done ? 'done' : ''}" style="animation-delay:${i * .05}s"><div class="trp">${avatar(t.player, t.from)}<b>${esc(t.player)}</b></div>
    <div class="trw"><div class="trt">${t.from ? logo(t.from) : '<span class="badge">👤</span>'}<span>${esc(t.from || NOTEAM)}</span></div><div class="tra"><i></i><b>${t.price ? money(t.price) : 'مجانًا'}</b></div><div class="trt">${logo(t.to)}<span>${esc(t.to)}</span></div></div>
    <div class="trm"><span class="chip ${done ? 'st-fin' : 'st-open'}">${done ? '✓ انتهى ورجع لفريقه' : '⏳ لمباراة واحدة'}</span><div class="note">${esc(trWhen(t))}</div></div>
    ${can('manager') ? `<div class="row trb"><button class="btn sm" data-tz="${esc(t.id)}">🎨 تصميم</button><button class="btn sm red" data-tx="${esc(t.id)}">${done ? '🗑 حذف' : '↩ إلغاء'}</button></div>` : ''}</div>`;
}
function vTransfers(){
  const all = transfers().slice().sort((a, b) => String(b.t).localeCompare(String(a.t))), now = all.filter(t => !trDone(t)), old = all.filter(trDone);
  $('#view').innerHTML = `<div class="sec-title"><h2>🔁 انتقالات اللاعبين</h2>${can('manager') ? '<button class="btn gold sm" id="tr-add">➕ انتقال جديد</button>' : ''}</div><p class="note" style="margin-top:0">الانتقال لمباراة واحدة: يلعب اللاعب مع الفريق الجديد ثم يرجع لفريقه تلقائيًا بعد نهايتها.</p>
    ${now.length ? now.map(trCard).join('') : '<div class="empty">لا توجد انتقالات حالية.</div>'}${old.length ? `<div class="sec-title"><h2 style="font-size:1rem">انتقالات سابقة</h2></div>${old.map(trCard).join('')}` : ''}`;
  const a = $('#tr-add'); if (a) a.onclick = () => newTransfer();
  $$('[data-tz]').forEach(b => b.onclick = () => { S.tab = 'designs'; S.tpl = 'transfer'; S.dzTr = b.dataset.tz; renderTabs(); render(); });
  $$('[data-tx]').forEach(b => b.onclick = async () => { const t = transfers().find(x => x.id === b.dataset.tx); if (!t) return;
    if (!(await confirmBox(trDone(t) ? 'حذف الانتقال' : 'إلغاء الانتقال', `${esc(t.player)} إلى ${esc(t.to)}؟${t.price ? ` يرجع المبلغ (${money(t.price)}) لفريق ${esc(t.to)}${t.back ? `، وتُسحب نسبة ${esc(t.from)} (${money(t.back)})` : ''}.` : ''}`, 'تأكيد'))) return;
    if (await trySave(c => { c.transfers = (c.transfers || []).filter(x => x.id !== t.id); }, 'cancel transfer ' + t.player, '✓ تم')) render(); });
}
function newTransfer(name, team){
  const names = teamNames(); let from = team !== undefined ? team : names[0] || '', player = name || '';
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">🔁 انتقال لاعب لمباراة واحدة</h2><button class="x" data-close>✕</button></div><div id="tr-prev"></div>
    <div class="grid2"><div class="fld"><label>من فريق</label><select id="tr-f">${names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}<option value="">${NOTEAM}</option></select></div><div class="fld"><label>اللاعب</label><select id="tr-p"></select></div></div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>إلى فريق</label><select id="tr-t"></select></div><div class="fld"><label>المباراة</label><select id="tr-m"></select></div></div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>السعر</label><input id="tr-c" type="number" min="0" step="1000"></div><div class="fld"><label>الرصيد بعد الانتقال</label><div id="tr-b" class="note" style="line-height:1.9"></div></div></div>
    <div class="acts"><button class="btn gold" id="tr-ok">✅ إتمام الانتقال</button><button class="btn" data-close>إلغاء</button></div>`);
  const F = $('#tr-f', sh), P = $('#tr-p', sh), T = $('#tr-t', sh), M = $('#tr-m', sh), C = $('#tr-c', sh);
  F.value = from;
  const played = new Set(S.matches.map(m => m.fixture).filter(Boolean));
  const fillP = () => { const l = F.value ? ((teamInfo(F.value) || {}).players || []) : (S.cfg.free || []); P.innerHTML = l.length ? l.map(p => `<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('') : '<option value="">لا يوجد لاعبون</option>'; if (player && l.some(p => p.name === player)) P.value = player; };
  const fillT = () => { const cur = T.value; const l = names.filter(n => n !== F.value); T.innerHTML = l.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join(''); if (l.includes(cur)) T.value = cur; };
  const fillM = () => { const l = S.fixtures.filter(f => (!f.site || f.site === S.site) && !played.has(f.id) && fxEnd(f) > Date.now() && (f.t1 === T.value || f.t2 === T.value)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    M.innerHTML = l.map(f => `<option value="${esc(f.id)}">${esc(f.t1)} × ${esc(f.t2)} — ${esc(dateKey(f.date))}</option>`).join('') + '<option value="">المباراة القادمة للفريق (أي مباراة)</option>'; };
  const fillC = () => { C.value = priceOf(P.value, F.value) || 0; };
  const short = () => (+C.value || 0) > balance(T.value);
  const prev = () => { const pr = Math.max(0, Math.round(+C.value || 0)); if (!P.value || !T.value){ $('#tr-prev', sh).innerHTML = ''; return; }
    $('#tr-prev', sh).innerHTML = `<div class="trc prev"><div class="trp">${avatar(P.value, F.value)}<b>${esc(P.value)}</b></div><div class="trw"><div class="trt">${F.value ? logo(F.value) : '<span class="badge">👤</span>'}<span>${esc(F.value || NOTEAM)}</span></div><div class="tra"><i></i><b>${pr ? money(pr) : 'مجانًا'}</b></div><div class="trt">${logo(T.value)}<span>${esc(T.value)}</span></div></div></div>`;
    $('#tr-b', sh).innerHTML = `${esc(T.value)}: <bdi>${money(balance(T.value))}</bdi> ← <b class="${short() ? 'neg' : ''}"><bdi dir="ltr">${money(balance(T.value) - pr)}</bdi></b>${F.value ? `<br>${esc(F.value)}: <bdi>${money(balance(F.value))}</bdi> ← <b class="pos"><bdi dir="ltr">${money(balance(F.value) + sellCut(pr, F.value))}</bdi></b>` : ''}${pr ? `<br>${splitTxt(pr, F.value)}` : ''}${short() ? '<br><b class="neg">⚠️ الرصيد لا يكفي</b>' : ''}`; };
  fillP(); fillT(); fillM(); fillC(); prev();
  F.onchange = () => { player = ''; fillP(); fillT(); fillM(); fillC(); prev(); }; P.onchange = () => { fillC(); prev(); }; T.onchange = () => { fillM(); prev(); }; C.oninput = prev;
  $('#tr-ok', sh).onclick = async () => {
    const t = { id:'t' + Date.now(), t:new Date().toISOString(), player:P.value, from:F.value, to:T.value, price:Math.max(0, Math.round(+C.value || 0)), fixture:M.value }; t.back = sellCut(t.price, t.from);
    if (!t.player || !t.to){ toast('اختر اللاعب والفريق'); return; }
    if (((teamInfo(t.to) || {}).players || []).some(p => p.name === t.player)){ toast('اللاعب موجود أصلًا في ' + t.to); return; }
    if (trPending().some(x => x.player === t.player && x.from === t.from)){ toast('هذا اللاعب عنده انتقال لم ينته بعد'); return; }
    if (short()){ toast('رصيد ' + t.to + ' لا يكفي'); return; }
    if (await trySave(c => { (c.transfers = c.transfers || []).push(t); }, `transfer ${t.player}: ${t.from || '-'} > ${t.to}`, '✓ تم الانتقال')){ closeSheet(); S.tab = 'transfers'; renderTabs(); render(); }
  };
}

/* ---------------- auth ---------------- */
function renderAuth(){
  const b = $('#auth-btn');
  if (S.role){ b.className = 'auth on'; b.innerHTML = S.team ? `🛡️ فريق ${esc(S.team.team)} • خروج` : `👤 ${ROLE_NAME[S.role]} • خروج`; }
  else if (S.user){ b.className = 'auth on'; b.innerHTML = `👤 ${esc(String(S.user.name || 'حسابي').split(' ')[0])} ▾`; }
  else { b.className = 'auth'; b.innerHTML = '👤 دخول / حساب جديد'; }
}
async function okHash(s){ try{ const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('murtqa|' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }catch(e){ return ''; } }
function logout(expired){
  try{ if (window.parent !== window) window.parent.postMessage({ type:'murtqa-logout' }, '*'); }catch(e){}
  setRole(null); S.token = null; S.member = false; ss.set('mlog-tok', null); ls.set('mlog-utok', null); ls.set('mlog-user', null); renderAuth(); renderTabs();
  if (['designs','admin'].includes(S.tab)) S.tab = 'matches';
  if (expired) toast('انتهت الجلسة — سجّل الدخول من جديد');
  if (S.site) load();
}
function loginDialog(mode){
  if (mode !== 'code'){
    const sh = sheet2(`<div style="text-align:center"><div style="font-size:2.2rem">👤</div><h2 style="margin:6px 0 0">دخول الأعضاء</h2>
      <p class="note" id="umsg">للطلاب وأولياء الأمور بعد موافقة الإدارة على الحساب</p>
      <div class="fld" style="max-width:280px;margin:0 auto 8px"><label>اسم المستخدم</label><input id="uu" autocomplete="username" dir="auto"></div>
      <div class="fld" style="max-width:280px;margin:0 auto 10px"><label>كلمة المرور</label><input id="up" type="password" autocomplete="current-password"></div>
      <div class="row" style="justify-content:center"><button class="btn gold" id="uok">دخول</button><button class="btn teal" id="unew">✨ حساب جديد</button></div>
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn sm" id="ucode">🔒 دخول المسؤولين أو حساب فريق</button><button class="btn sm" data-close>إلغاء</button></div></div>`);
    const U = $('#uu', sh), P = $('#up', sh); setTimeout(() => U.focus(), 60);
    const go = async () => { if (!U.value.trim() || !P.value){ $('#umsg', sh).textContent = 'اكتب اسم المستخدم وكلمة المرور'; return; } $('#uok', sh).disabled = true;
      try{ const j = await api('auth', { method:'POST', body:{ op:'ulogin', user:U.value.trim(), pass:P.value }, noLogout:true });
        ls.set('mlog-utok', j.token); ls.set('mlog-user', JSON.stringify(j.user)); ss.set('mlog-tok', null); S.token = j.token; setRole(j.role); S.member = true;
        closeSheet2(); renderAuth(); renderTabs(); toast('✓ أهلًا ' + String(j.user.name).split(' ')[0] + ' 👋'); if (S.site) load(); if (j.tmp) setTimeout(() => passDialog(true), 400); }
      catch(e){ $('#umsg', sh).textContent = e.message === 'pending' ? '⏳ حسابك ينتظر موافقة الإدارة' : e.message === 'rejected' ? 'الإدارة لم توافق على هذا الحساب' : e.status === 429 ? 'محاولات كثيرة — انتظر 10 دقائق.' : e.status === 401 ? 'اسم المستخدم أو كلمة المرور غير صحيحة' : 'تعذر الدخول: ' + e.message; }
      finally{ const b = $('#uok', sh); if (b) b.disabled = false; } };
    $('#uok', sh).onclick = go; P.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    $('#unew', sh).onclick = () => signupDialog(); $('#ucode', sh).onclick = () => loginDialog('code');
    return;
  }
  const sh = sheet2(`<div style="text-align:center"><div style="font-size:2.2rem">🔐</div><h2 style="margin:6px 0 0">دخول المسؤولين</h2>
    <p class="note" id="lmsg">أدخل الرمز السري (المسؤولين أو حساب الفريق)</p>
    <input id="lcode" class="code-in" type="password" autocomplete="off" inputmode="text">
    <div class="row" style="justify-content:center"><button class="btn gold" id="lok">دخول</button><button class="btn" data-close>إلغاء</button></div></div>`);
  const inp = $('#lcode', sh); setTimeout(() => inp.focus(), 60);
  const go = async () => {
    const code = inp.value.trim(); if (!code) return;
    $('#lok', sh).disabled = true;
    try{
      const j = await api('auth', { method:'POST', body:{ code }, noLogout:true });
      try{ if (window.parent !== window) window.parent.postMessage({ type:'murtqa-auth', token:j.token, role:j.role, exp:j.exp, okh: await okHash(code) }, '*'); }catch(e){}
      setRole(j.role); S.token = j.token; ss.set('mlog-tok', j.token); ls.set('mlog-utok', null); ls.set('mlog-user', null);
      closeSheet2(); renderAuth(); renderTabs(); toast('✓ مرحبًا — ' + (S.team ? 'فريق ' + S.team.team : ROLE_NAME[S.role]));
      if (S.site) load();
    }catch(e){
      $('#lmsg', sh).textContent = e.status === 429 ? 'محاولات كثيرة — انتظر 10 دقائق.' : e.status === 401 ? 'الرمز غير صحيح.' : 'تعذر الدخول: ' + e.message;
      inp.select();
    }finally{ const b = $('#lok', sh); if (b) b.disabled = false; }
  };
  $('#lok', sh).onclick = go; inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
}
$('#auth-btn').onclick = () => (S.role || S.user) ? logout() : loginDialog();   // members get a menu (below)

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
const TABS = [['matches','⚽ المباريات'],['table','🏆 الترتيب'],['stats','📊 الإحصائيات'],['teams','👥 الفرق'],['players','👤 اللاعبين'],['bank','💰 الأرصدة','',1],['transfers','🔁 الانتقالات','',1],['fixtures','📅 القادمة'],['designs','🎨 التصاميم','manager'],['admin','⚙️ الإدارة','manager']];
function renderTabs(){
  $('#tabs').hidden = !S.site;
  $('#tab-row').innerHTML = TABS.filter(t => (!t[2] || can(t[2])) && (!t[3] || eco().on)).map(t => `<button class="tab ${t[2] ? 'priv' : ''} ${S.tab === t[0] ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('');
  $$('#tab-row [data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; history.replaceState(null, '', FIXED ? '#' + S.tab : '#' + S.site + '/' + S.tab); renderTabs(); render(); });
  const on = $('#tab-row .on'), tr = $('#tab-row'); if (on && tr.scrollWidth > tr.clientWidth) tr.scrollLeft += on.getBoundingClientRect().left - tr.getBoundingClientRect().left - (tr.clientWidth - on.offsetWidth) / 2;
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
  try{ const j = await api('config?site=' + encodeURIComponent(S.site)); S.cfg = j.cfg; S.fixtures = j.fixtures || []; S.member = !!j.member; if (j.role && S.token) setRole(j.role); else if (!j.role && S.token) { setRole(null); } renderAuth(); }catch(e){}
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
  if (['bank','transfers'].includes(S.tab) && !eco().on){ S.tab = 'matches'; renderTabs(); }
  ({ matches:vMatches, table:vTable, stats:vStats, teams:vTeams, players:vPlayers, bank:vBank, transfers:vTransfers, fixtures:vFixtures, designs:vDesigns, admin:vAdmin })[S.tab]();
}

function vMatches(){
  let ms = matchesF().filter(m => !S.filt || (S.filt === 'live' ? m.status !== 'finished' : m.status === 'finished'));
  if (S.q){ const k = S.q.toLowerCase(); ms = ms.filter(m => [m.t1, m.t2, m.tournament, ...(m.events||[]).map(e => e.player)].join(' ').toLowerCase().includes(k)); }
  let html = `<div class="bar"><input type="search" id="q" placeholder="ابحث باسم فريق أو لاعب..." value="${esc(S.q)}">
    <button class="pill ${!S.filt ? 'on' : ''}" data-f="">الكل</button><button class="pill ${S.filt === 'finished' ? 'on' : ''}" data-f="finished">منتهية</button><button class="pill ${S.filt === 'live' ? 'on' : ''}" data-f="live">مباشرة</button>
    ${can('manager') ? '<button class="btn gold sm" id="add-m">➕ إضافة مباراة</button>' : ''}</div>`;
  if (!ms.length) html += `<div class="empty">${S.matches.length ? 'لا توجد نتائج مطابقة.' : 'لا توجد مباريات مسجلة بعد.<br>تُضاف كل مباراة هنا تلقائيًا من لحظة بدايتها.'}</div>`;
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

const ICON = { goal:'⚽', yellow:'🟨', red:'🟥', blue:'🟦', penalty:'🎯', foul:'⚠️', card:'🎴' };
function evText(e){ return e.type === 'goal' ? (e.og ? 'هدف عكسي — ' + e.og : e.pts > 1 ? 'هدف مضاعف (x2)' : 'هدف') : e.type === 'card' ? (e.label || 'كرت') : e.type === 'yellow' ? 'بطاقة صفراء' : e.type === 'red' ? 'بطاقة حمراء' : e.type === 'blue' ? 'كرت أزرق' : e.type === 'penalty' ? 'ركلة جزاء' : e.type === 'foul' ? 'خطأ' : (e.label || e.type); }
function openMatch(id){
  const m = S.matches.find(x => x.id === id); if (!m) return;
  history.replaceState(null, '', FIXED ? '#matches/' + id : '#' + S.site + '/matches/' + id);
  const evs = (m.events || []).slice().sort((a, b) => (a.half - b.half) || (a.min - b.min));
  let tl = '', h = evs.some(e => e.min) ? 0 : 1;   // no minutes known: no half title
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
    ${eco().on && m.status === 'finished' ? `<div class="info">${[1, 2].map(i => { const a = [...(m.events || [])].filter(e => +eco()[e.type] > 0 && ['yellow','red','blue'].includes(e.type) && (e.team === 2 ? 2 : 1) === i).reduce((s, e) => s - eco()[e.type], 0), d = i === 1 ? m.s1 - m.s2 : m.s2 - m.s1, v = a + (d > 0 ? +eco().win : d < 0 ? -eco().loss : +eco().draw); return `<span>💰 ${esc(i === 1 ? m.t1 : m.t2)} <b class="${v < 0 ? 'neg' : 'pos'}">${signed(v)}</b></span>`; }).join('')}</div>` : ''}
    <h3>⚡ مجريات المباراة</h3>${tl ? `<div class="tl">${tl}</div>` : '<div class="empty" style="padding:16px">لا توجد أحداث مسجلة.</div>'}
    <h3>📜 السجل الكامل</h3>${logHtml}
    ${m.fixture ? '<div class="row" style="justify-content:center;margin:10px 0"><button class="btn teal" id="m-lu">🧩 تشكيلات الفريقين</button></div>' : ''}
    <div class="acts">${can('manager') ? `<div class="row"><button class="btn gold" id="ed">✏️ تعديل المباراة</button><button class="btn" id="dz">🎨 تصميم النتيجة</button></div><button class="btn red" id="del">🗑 حذف</button>` : '<span></span>'}<button class="btn" data-close>رجوع</button></div>`);
  const mlu = $('#m-lu', sh); if (mlu) mlu.onclick = () => showLineups(m.fixture);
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
      <p class="note" style="margin-top:0">اختر لاعبين من أي فريق — تُحفظ كتشكيلة في الدوري وتظهر في المباريات والإحصائيات.</p>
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
      cfg.teams[name] = { logo:'', color:$('#lu-color', sh).value, custom:true, players:[...picked.values()].map((p, i) => ({ id:'c' + Date.now().toString(36) + i, name:p.name, num:p.num || i + 1, pos:p.pos || '', photo:p.photo || '', from:p.from, price:p.price || 0 })) };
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
function playerOptions(team, sel){ const ps = ((teamInfo(team) || {}).players || []).map(p => p.name).concat(transfers().filter(t => t.to === team).map(t => t.player)); const all = [...new Set(['', ...ps, sel].filter(x => x !== undefined))]; return all.map(n => `<option value="${esc(n)}" ${n === sel ? 'selected' : ''}>${n ? esc(n) : '— بدون لاعب —'}</option>`).join(''); }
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
      d.innerHTML = `<select data-k="type">${Object.entries({ goal:'⚽ هدف', yellow:'🟨 صفراء', red:'🟥 حمراء', blue:'🟦 أزرق', penalty:'🎯 جزاء', foul:'⚠️ خطأ', card:'🎴 كرت' }).map(([k, v]) => `<option value="${k}" ${e.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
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
      closeSheet(); S.tab = 'matches'; history.replaceState(null, '', FIXED ? '#matches' : '#' + S.site + '/matches'); renderTabs(); await saveFixtures(S.fixtures.concat(nf)); return;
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
  const RB = eco().on || !!(S.cfg && (S.cfg.balRank || []).length), byP = RB && S.rankBy === 'pts', st = standings(byP ? 'pts' : ''), P = pts();
  let html = `${!eco().on && RB && !byP ? '<p class="note" style="margin:0 0 8px">🔒 مبالغ الأرصدة تظهر للأعضاء فقط.</p>' : ''}${RB ? `<div class="bar"><button class="pill ${byP ? '' : 'on'}" data-rk="">💰 الترتيب بالرصيد</button><button class="pill ${byP ? 'on' : ''}" data-rk="pts">🏆 الترتيب بالنقاط</button></div>` : ''}<div class="sec-title"><h2>${byP ? '🏆 الترتيب بالنقاط' : RB ? '💰 الترتيب بالرصيد' : '🏆 جدول الترتيب'}</h2><span class="note">${byP ? `الفوز ${P.w} • التعادل ${P.d} • الخسارة ${P.l} — ثم فارق الأهداف • بطل الدوري يتحدد بالرصيد` : RB ? '💰 صاحب أعلى رصيد هو بطل الدوري • عند التساوي: النقاط ثم فارق الأهداف' : `الفوز ${P.w} • التعادل ${P.d} • الخسارة ${P.l} — ثم فارق الأهداف ثم الأهداف المسجلة`}</span></div>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>#</th><th style="text-align:right">الفريق</th><th>لعب</th><th>فوز</th><th>تعادل</th><th>خسارة</th><th>له</th><th>عليه</th><th>الفارق</th><th>آخر النتائج</th><th>النقاط</th>${eco().on ? '<th>💰 الرصيد</th>' : ''}</tr></thead><tbody>`;
  st.forEach((r, i) => {
    html += `<tr class="click ${i === 0 && r.p ? 'top' : ''}" data-team="${esc(r.team)}"><td>${i === 0 && r.p ? (byP ? '🥇' : '🏆') : i + 1}</td><td class="nm"><div>${logo(r.team)}${esc(r.team)}</div></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td>
      <td><span class="form">${r.form.slice(-5).reverse().map(f => `<b class="${f}">${f === 'W' ? 'ف' : f === 'D' ? 'ت' : 'خ'}</b>`).join('')}</span></td>${eco().on ? (byP ? `<td class="pts">${r.pts}</td><td dir="ltr">${money(r.bal)}</td>` : `<td>${r.pts}</td><td class="pts" dir="ltr">${money(r.bal)}</td>`) : `<td class="pts">${r.pts}</td>`}</tr>`;
  });
  html += '</tbody></table></div>';
  if (!finished().length) html += '<div class="empty">تُحسب النقاط تلقائيًا من المباريات المنتهية.</div>';
  $('#view').innerHTML = html;
  $$('[data-team]').forEach(r => r.onclick = () => openTeam(r.dataset.team));
  $$('[data-rk]').forEach(b => b.onclick = () => { S.rankBy = b.dataset.rk; vTable(); });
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
    ${game().cards !== false ? card('⭐ أكثر لاعب مميز', s, s && s.star, 'مرة', 2) : ''}
    ${card('🟨 أكثر إنذارات', y, y && y.y, 'إنذار', 3)}
    ${card('🟥 أكثر طرد', r, r && r.r, 'طرد', 4)}
    <div class="award" style="animation-delay:.35s">${attack ? logo(attack.team) : '<span class="av">—</span>'}<div><div class="k">🔥 أقوى هجوم</div><div class="v">${attack ? esc(attack.team) : '—'}</div><div class="s">${attack ? attack.gf + ' هدف' : ''}</div></div></div>
    <div class="award" style="animation-delay:.42s">${defence ? logo(defence.team) : '<span class="av">—</span>'}<div><div class="k">🛡️ أقوى دفاع</div><div class="v">${defence ? esc(defence.team) : '—'}</div><div class="s">${defence ? defence.ga + ' هدف عليه' : ''}</div></div></div>
  </div>`;
  const list = ps.slice().sort((a, c) => c.g - a.g || c.star - a.star || a.r - c.r || a.y - c.y);
  html += `<div class="sec-title"><h2>📊 إحصائيات اللاعبين</h2></div>`;
  html += list.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>#</th><th style="text-align:right">اللاعب</th><th>الفريق</th><th>مباريات</th><th>⚽</th>${game().cards !== false ? '<th>⭐</th>' : ''}<th>🟨</th><th>🟥</th>${game().blue !== false ? '<th>🟦</th>' : ''}</tr></thead><tbody>
    ${list.map((p, i) => `<tr class="click ${i === 0 && p.g ? 'top' : ''}" data-pl="${esc(p.name)}" data-tm="${esc(p.team)}"><td>${i + 1}</td><td class="nm"><div>${avatar(p.name, p.team)}${esc(p.name)}</div></td><td>${esc(p.team)}</td><td>${p.mp}</td><td class="pts">${p.g}</td>${game().cards !== false ? `<td>${p.star}</td>` : ''}<td>${p.y}</td><td>${p.r}</td>${game().blue !== false ? `<td>${p.b}</td>` : ''}</tr>`).join('')}</tbody></table></div>`
    : '<div class="empty">تظهر الإحصائيات عند تسجيل أهداف وبطاقات مع اختيار اسم اللاعب في المباراة.</div>';
  $('#view').innerHTML = html;
  $$('[data-pl]').forEach(r => r.onclick = () => openPlayer(r.dataset.pl, r.dataset.tm));
}

/* ---------------- teams & players ---------------- */
function teamRecord(n){ return standings().find(t => t.team === n) || { p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0 }; }
function vTeams(){
  const names = S.cfg ? (S.cfg.order || Object.keys(S.cfg.teams)) : [];
  const st = standings();
  let html = `<div class="sec-title"><h2>👥 فرق ${esc(siteLabel(S.site))}</h2>${can('manager') ? '<div class="row"><button class="btn teal sm" id="add-lu">⭐ فريق من لاعبين موجودين</button><button class="btn gold sm" id="add-t">➕ فريق جديد</button></div>' : ''}</div><div class="teams">`;
  names.forEach((n, i) => {
    const r = teamRecord(n), rk = st.findIndex(t => t.team === n) + 1, t = teamInfo(n) || {};
    html += `<button class="team" data-team="${esc(n)}" style="--tc:${esc(t.color || '#24e7cf')}55;animation-delay:${i * .06}s"><span class="rk">#${rk}</span>${logo(n)}<div class="nm">${esc(n)}</div>
      <div class="rec">${t.custom ? '⭐ تشكيلة مخصصة • ' : ''}${(t.players || []).length} لاعب • ${r.pts} نقطة</div><div class="rec">ف ${r.w} • ت ${r.d} • خ ${r.l}</div>${eco().on ? `<div class="price">💰 <bdi dir="ltr">${money(balance(n))}</bdi></div>` : ''}</button>`;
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
  const al = $('#add-lu'); if (al) al.onclick = async () => { const n = await buildLineup(); if (n) render(); };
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
    <div class="info"><span>المركز <b>#${standings().findIndex(x => x.team === n) + 1}</b></span><span>النقاط <b>${r.pts}</b></span><span>لعب <b>${r.p}</b></span><span>فوز <b>${r.w}</b> • تعادل <b>${r.d}</b> • خسارة <b>${r.l}</b></span><span>الأهداف <b>${r.gf}</b> : <b>${r.ga}</b></span>${eco().on ? `<span>💰 الرصيد <b><bdi dir="ltr">${money(balance(n))}</bdi></b></span>` : ''}</div>
    ${eco().on ? trPending().filter(q => q.to === n || q.from === n).map(q => `<div class="loan" style="text-align:center">🔁 ${esc(q.player)} ${q.to === n ? `معنا من ${esc(q.from || NOTEAM)}` : `مع ${esc(q.to)}`} لمباراة واحدة</div>`).join('') : ''}
    <h3>👕 اللاعبون</h3><div class="players">${(t.players || []).map((p, i) => { const s = ps.find(x => x.name === p.name && x.team === n) || { g:0 };
      return `<button class="pl" data-pl="${esc(p.name)}" style="animation-delay:${i * .03}s">${avatar(p.name, n)}<div class="nb">${p.num ? '#' + p.num : ''}</div><div class="nm">${esc(p.name)}</div><div class="gs">${p.pos ? esc(p.pos) + ' • ' : ''}⚽ ${s.g}</div>${eco().on && priceOf(p.name, n) ? `<div class="price">💰 ${money(priceOf(p.name, n))}</div>` : ''}</button>`; }).join('') || '<div class="note">لا يوجد لاعبون.</div>'}</div>
    <div class="acts">${can('manager') ? `<div class="row"><button class="btn gold" id="et">✏️ تعديل الفريق واللاعبين</button><button class="btn" id="dzt">🎨 تصميم الفريق</button></div>` : '<span></span>'}<button class="btn" data-close>رجوع</button></div>`);
  $$('[data-pl]', sh).forEach(b => b.onclick = () => openPlayer(b.dataset.pl, n));
  if (can('manager')){ $('#et', sh).onclick = () => editTeam(n); $('#dzt', sh).onclick = () => { closeSheet(); S.tab = 'designs'; S.tpl = 'team'; S.dzTeam = n; renderTabs(); render(); }; }
}
function openPlayer(name, team){
  const p = findPlayer(name, team) || { name, team }, s = playerStats().find(x => x.name === name && x.team === team) || { g:0, y:0, r:0, b:0, star:0, mp:0 };
  const goals = [];
  finished().forEach(m => (m.events || []).forEach(e => { if (e.player === name && e.type === 'goal') goals.push({ m, e }); }));
  sheet2(`<div style="text-align:center">${avatar(name, team, '')}
    <h2 style="margin:10px 0 2px">${esc(name)}</h2><div class="note">${esc(team || NOTEAM)}${p.num ? ' • #' + p.num : ''}${p.pos ? ' • ' + esc(p.pos) : ''}</div>
    <div class="info" style="margin-top:12px"><span>مباريات <b>${s.mp}</b></span><span>⚽ <b>${s.g}</b></span>${game().cards !== false ? `<span>⭐ <b>${s.star}</b></span>` : ''}<span>🟨 <b>${s.y}</b></span><span>🟥 <b>${s.r}</b></span>${game().blue !== false ? `<span>🟦 <b>${s.b}</b></span>` : ''}${eco().on ? `<span>💰 السعر <b>${priceOf(name, team) ? money(priceOf(name, team)) : 'غير محدد'}</b></span>` : ''}</div>
    ${eco().on && can('manager') ? `<div class="row" style="justify-content:center;margin-bottom:10px"><input id="op-c" type="number" min="0" step="1000" value="${priceOf(name, team) || ''}" placeholder="سعر اللاعب" style="width:140px"><button class="btn teal sm" id="op-cs">💾 حفظ السعر</button><button class="btn gold sm" id="op-tr">🔁 انتقال</button></div>` : ''}
    ${goals.length ? `<div class="raw" style="text-align:right">${goals.map(x => `<div><span>⚽ ضد ${esc(x.e.team === 2 ? x.m.t1 : x.m.t2)} ${x.e.min ? `(د ${x.e.min})` : ''}</span><span>${esc(new Date(x.m.date).toLocaleDateString(DLOC))}</span></div>`).join('')}</div>` : ''}
    <div class="row" style="justify-content:center;margin-top:12px">${can('manager') ? '<button class="btn gold" id="dzp">🎨 تصميم للاعب</button>' : ''}<button class="btn" data-close>إغلاق</button></div></div>`);
  const sh = $('#sheet2'); sh.querySelector('.av').style.cssText = 'width:110px;height:110px;font-size:2.2rem;margin:0 auto';
  const cs = $('#op-cs', sh); if (cs) cs.onclick = async () => { const v = Math.max(0, Math.round(+$('#op-c', sh).value || 0)); if (await trySave(c => setPrice(c, name, p.team !== undefined ? p.team : team, v), `price ${name} ${v}`, '✓ تم حفظ السعر')){ closeSheet2(); render(); } };
  const tr = $('#op-tr', sh); if (tr) tr.onclick = () => { closeSheet2(); newTransfer(name, p.team !== undefined ? p.team : team); };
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
        ${posSelect(p.pos || '', 'data-k="pos"')}<input data-k="price" type="number" min="0" step="1000" value="${p.price || ''}" placeholder="السعر">
        ${p.photo ? '<button class="btn sm" data-a="rmph">بدون صورة</button>' : '<span></span>'}<button class="x" data-a="del">🗑</button>`;
      d.querySelectorAll('[data-k]').forEach(x => x.oninput = () => { p[x.dataset.k] = ['num','price'].includes(x.dataset.k) ? +x.value : x.value; });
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
        ${posSelect(p.pos || '', 'data-k="pos"')}<input data-k="price" type="number" min="0" step="1000" value="${p.price || ''}" placeholder="السعر">
        ${p.photo ? '<button class="btn sm" data-a="rmph">بدون صورة</button>' : '<span></span>'}<button class="x" data-a="del">🗑</button>`;
      d.querySelectorAll('[data-k]').forEach(x => x.oninput = () => { p[x.dataset.k] = ['num','price'].includes(x.dataset.k) ? +x.value : x.value; });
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
    if (!isNew && nn !== n){ (cfg.transfers || []).forEach(q => { if (q.from === n) q.from = nn; if (q.to === n) q.to = nn; }); (cfg.adj || []).forEach(q => { if (q.team === n) q.team = nn; }); delete cfg.teams[n]; cfg.order = (cfg.order || []).map(x => x === n ? nn : x); }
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
    ${eco().on ? transfers().filter(t => t.fixture === f.id).map(t => `<div class="loan" style="grid-column:1/-1;text-align:center">🔁 ${esc(t.player)} مع ${esc(t.to)} في هذه المباراة</div>`).join('') : ''}
    ${can('manager') ? `<div class="row" style="grid-column:1/-1;justify-content:center"><button class="btn sm" data-ef="${esc(f.id)}">✏️ تعديل</button><button class="btn sm" data-df="${esc(f.id)}">🎨 تصميم فخم</button><button class="btn sm red" data-xf="${esc(f.id)}">🗑</button></div>` : ''}</div>`;
  let html = `<div class="sec-title"><h2>📅 المباريات القادمة</h2>${can('manager') ? '<button class="btn gold sm" id="add-f">➕ موعد مباراة</button>' : ''}</div>`;
  html += up.length ? up.map(card).join('') : '<div class="empty">لا توجد مواعيد قادمة.</div>';
  if (past.length && can('manager')) html += `<div class="sec-title"><h2 style="font-size:1rem">مواعيد سابقة</h2></div>` + past.slice(-6).map(card).join('');
  $('#view').innerHTML = html;
  tickCountdowns();
  const af = $('#add-f'); if (af) af.onclick = () => editFixture(null);
  $$('[data-ef]').forEach(b => b.onclick = () => editFixture(S.fixtures.find(f => f.id === b.dataset.ef)));
  $$('[data-df]').forEach(b => b.onclick = () => { S.tab = 'designs'; S.tpl = 'vs'; S.vs = null; S.dzFixture = b.dataset.df; renderTabs(); render(); });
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
  let html = `<div class="card-box"><h4>👑 أفضل لاعب في الدوري</h4><p class="note">اتركه "تلقائي" ليُحسب من الأهداف والمميز والبطاقات، أو اختر لاعبًا بنفسك.</p>
    <div class="row"><select id="a-best" style="flex:1;min-width:200px"><option value="">تلقائي</option>${allPlayers.map(p => `<option value="${esc(p.t + '|' + p.n)}" ${best.name === p.n && best.team === p.t ? 'selected' : ''}>${esc(p.n)} — ${esc(p.t)}</option>`).join('')}</select>
    <input id="a-bnote" placeholder="سبب الاختيار (اختياري)" value="${esc(best.note || '')}" style="flex:1;min-width:180px"><button class="btn gold" id="a-bsave">حفظ</button></div></div>`;
  { const tv = S.cfg.tv || {}, sp = tv.sponsors || [];
    html += `<div class="card-box"><h4>📺 شاشة الجمهور</h4>
      <label class="row" style="margin-bottom:8px"><input type="checkbox" id="tv-on" ${tv.off ? '' : 'checked'}> شريط أسفل الشاشة (الترتيب، الهدافون، القادمة، الموقوفون)</label>
      <div class="fld"><label>📣 إعلان يظهر في الشريط (اختياري)</label><input id="tv-tx" maxlength="160" value="${esc(tv.ticker || '')}" placeholder="مثال: نهائي البطولة يوم الخميس — الكل مدعو"></div>
      <h4 style="margin:14px 0 8px">🤝 شعارات الرعاة</h4><div class="row" id="tv-sp" style="gap:10px">${sp.map((x, i) => `<div class="glass" style="padding:8px;display:flex;flex-direction:column;align-items:center;gap:6px;width:120px"><img src="${photoURL(x.id)}" style="width:90px;height:90px;object-fit:contain;background:#fff;border-radius:12px"><input data-spn="${i}" value="${esc(x.name || '')}" placeholder="اسم الراعي" maxlength="40" style="width:100%"><button class="pill" data-spd="${i}">🗑️ حذف</button></div>`).join('')}<button class="btn" id="tv-add">＋ إضافة شعار</button></div>
      <div class="row" style="margin-top:12px"><button class="btn gold" id="tv-save">حفظ إعدادات الشاشة</button><span class="note">تظهر الشعارات بالتناوب في زاوية شاشة الجمهور.</span></div></div>`; }
  if (can('admin')){
    const E = eco(), Gm = game();
    html += `<div class="card-box"><h4>⏱️ إعدادات المباراة</h4><div class="row"><label>مدة الشوط (دقيقة) <input id="g-half" type="number" min="1" max="90" value="${Gm.half || 12}" style="width:80px"></label><span class="note" id="g-tot">المباراة كاملة ${(Gm.half || 12) * 2} دقيقة (شوطان)</span></div>
      <div class="opts">${[['cards', '🎴 الكروت المساعدة (إضافة لاعب، x2، الجوكر...)'], ['blue', '🟦 الكرت الأزرق'], ['var', '🖥️ تقنية VAR'], ['pens', '🥅 ركلات الترجيح']].map(([k, l]) => `<label class="row"><input type="checkbox" id="g-${k}" ${Gm[k] !== false ? 'checked' : ''}> ${l}</label>`).join('')}</div>
      <div class="row" style="margin-top:8px"><label>⛔ إيقاف بعد <input id="g-sy" type="number" min="0" max="9" value="${Gm.suspY != null ? Gm.suspY : 2}" style="width:60px"> بطاقات صفراء</label><label>والأحمر يوقف <input id="g-sr" type="number" min="0" max="9" value="${Gm.suspR != null ? Gm.suspR : 1}" style="width:60px"> مباراة</label><span class="note">(0 = بدون إيقاف)</span></div>
      <p class="note">تنطبق على المباريات التي تبدأ بعد الحفظ. أثناء المباراة يقدر المشغّل يعدّل الوقت من زر ⏱️ الوقت.</p><button class="btn gold" id="g-save">حفظ إعدادات المباراة</button></div>
    <div class="card-box"><h4>💰 نظام الأرصدة</h4><label class="row" style="margin-bottom:10px"><input type="checkbox" id="k-on" ${E.on ? 'checked' : ''}> تشغيل الأرصدة والانتقالات في هذا الرابط</label>
      <div class="grid4">${[['start', 'رصيد البداية'], ['win', 'الفوز (زيادة)'], ['draw', 'التعادل (زيادة)'], ['loss', 'الخسارة (خصم)'], ['yellow', '🟨 أصفر (خصم)'], ['red', '🟥 أحمر (خصم)'], ['blue', '🟦 أزرق (خصم)'], ['goal', '⚽ مكافأة كل هدف'], ['clean', '🕊️ مكافأة بدون كروت'], ['duty', '🧹 خصم عدم أداء المهمة']].map(([k, l]) => `<div class="fld"><label>${l}</label><input id="k-${k}" type="number" min="0" value="${+E[k] || 0}"></div>`).join('')}</div>
      <p class="note">الأرصدة تُحسب تلقائيًا من المباريات المنتهية، وتغيير الأرقام هنا يعيد حساب المباريات السابقة أيضًا.</p><button class="btn gold" id="k-save">حفظ نظام الأرصدة</button></div>
    <div class="card-box"><h4>🔐 الرموز السرية</h4><p class="note">رمزك الرئيسي (DELETE_PIN في Vercel) يعمل دائمًا كمسؤول نظام ولا يُقفل الحساب. الرموز هنا تُحفظ مشفّرة ولا يمكن عرضها بعد الحفظ.</p>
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
  { const tvd = JSON.parse(JSON.stringify(S.cfg.tv || {})); tvd.sponsors = tvd.sponsors || [];
    const save = async (msg) => { tvd.off = !$('#tv-on').checked; tvd.ticker = $('#tv-tx').value.trim(); $$('[data-spn]').forEach(i => { tvd.sponsors[+i.dataset.spn].name = i.value.trim(); });
      if (await trySave(c => { c.tv = tvd; }, 'tv screen settings', msg || '✓ تم حفظ إعدادات الشاشة')) vAdmin(); };
    $('#tv-save').onclick = () => save();
    $('#tv-add').onclick = async () => { const id = await pickImage(400); if (!id) return; tvd.sponsors.push({ id, name:'' }); save('✓ تمت إضافة الشعار'); };
    $$('[data-spd]').forEach(b => b.onclick = () => { tvd.sponsors.splice(+b.dataset.spd, 1); save('✓ تم حذف الشعار'); });
  }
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
  $('#g-half').oninput = () => { $('#g-tot').textContent = `المباراة كاملة ${(+$('#g-half').value || 0) * 2} دقيقة (شوطان)`; };
  $('#g-save').onclick = async () => { const h = Math.round(+$('#g-half').value); if (!(h >= 1 && h <= 90)){ toast('مدة الشوط من 1 إلى 90 دقيقة'); return; } const g = { half:h }; ['cards','blue','var','pens'].forEach(k => { g[k] = $('#g-' + k).checked; }); g.suspY = Math.max(0, Math.round(+$('#g-sy').value || 0)); g.suspR = Math.max(0, Math.round(+$('#g-sr').value || 0)); await trySave(c => { c.game = g; }, `match settings: ${h} min`, '✓ تم حفظ إعدادات المباراة'); };
  $('#k-save').onclick = async () => { const e = { on:$('#k-on').checked }; ['start','win','draw','loss','yellow','red','blue','goal','clean','duty'].forEach(k => { e[k] = Math.max(0, Math.round(+$('#k-' + k).value || 0)); }); if (await trySave(c => { c.eco = e; }, 'balance settings', '✓ تم حفظ نظام الأرصدة')) renderTabs(); };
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
    $('#audit').innerHTML = a.audit.length ? a.audit.map(x => { const r = auditLine(x); return `<div><span>${r.who} — <b>${esc(r.what)}</b>${r.detail ? ` <small>${esc(r.detail)}</small>` : ''}</span><span title="${esc(new Date(x.t).toLocaleString(DLOC))}">${esc(agoTxt(x.t))}</span></div>`; }).join('') : 'لا يوجد نشاط بعد';
  }catch(e){}
}

/* ================= DESIGNS (canvas posters) ================= */
const FMT = { post:[1080,1350,'منشور 4:5'], story:[1080,1920,'ستوري 9:16'], square:[1080,1080,'مربع 1:1'] };
const TPL = [
  ['round','📅','المباريات القادمة','مباريات اليوم بتصميم الدوري'],
  ['results','📋','نتائج المباريات','نتائج اليوم والهدافون'],
  ['bank','💰','رصيد الأندية','صندوق مرتقى وآخر جولة'],
  ['motm','🌟','رجل المباريات','بطاقة اللاعب المميز'],
  ['notice','📣','قرار اللجنة','بطاقة صفراء أو حمراء أو إعلان'],
  ['duties','🧹','مهام المجموعات','المصلى والضيافة والجلسة والعشاء'],
  ['scorer','⚽','هدّاف البطولة','اللاعب الأكثر تسجيلًا'],
  ['best','👑','أفضل لاعب','اختيار الإدارة أو التلقائي'],
  ['top5','🏅','ترتيب الهدافين','أفضل 5 هدافين'],
  ['player','🌟','بطاقة لاعب','أي لاعب مع إحصائياته'],
  ['team','🛡️','بطاقة فريق','الشعار واللاعبون والسجل'],
  ['vs','⚔️','المباراة القادمة','ملصق فخم للمباراة اللي تختارها'],
  ['result','📢','نتيجة مباراة','النتيجة والهدافون'],
  ['table','🏆','جدول الترتيب','الترتيب الحالي'],
  ['transfer','🔁','انتقال لاعب','من فريق إلى فريق لمباراة واحدة'],
];
function vDesigns(){
  dzInit();
  if (!S.dzTheme) S.dzTheme = document.documentElement.classList.contains('light') ? 'light' : 'dark';
  const names = S.cfg.order || Object.keys(S.cfg.teams);
  const allP = []; names.forEach(t => ((S.cfg.teams[t] || {}).players || []).forEach(p => allP.push({ t, n:p.name })));
  const fx = S.fixtures.filter(f => !f.site || f.site === S.site);
  const opts = {
    player:`<div class="fld"><label>اللاعب</label><select id="d-pl">${allP.map(p => `<option value="${esc(p.t + '|' + p.n)}" ${S.dzPlayer && S.dzPlayer.name === p.n ? 'selected' : ''}>${esc(p.n)} — ${esc(p.t)}</option>`).join('')}</select></div>`,
    team:`<div class="fld"><label>الفريق</label><select id="d-tm">${names.map(n => `<option ${S.dzTeam === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`,
    vs: S.tpl === 'vs' ? vsOptions() : '',
    table: eco().on ? `<div class="fld"><label>الترتيب</label><select id="d-rk"><option value="">💰 بالرصيد</option><option value="pts" ${S.dzRank === 'pts' ? 'selected' : ''}>🏆 بالنقاط</option></select></div>` : '',
    transfer:`<div class="fld"><label>الانتقال</label><select id="d-tr">${transfers().slice().reverse().map(t => `<option value="${esc(t.id)}" ${S.dzTr === t.id ? 'selected' : ''}>${esc(t.player)}: ${esc(t.from || NOTEAM)} ← ${esc(t.to)}</option>`).join('') || '<option value="">لا توجد انتقالات</option>'}</select></div>`,
    result:`<div class="fld"><label>المباراة</label><select id="d-m">${matchesF().map(m => `<option value="${esc(m.id)}" ${S.dzMatch === m.id ? 'selected' : ''}>${esc(m.t1)} ${m.s1}-${m.s2} ${esc(m.t2)} — ${esc(new Date(m.date).toLocaleDateString(DLOC))}</option>`).join('')}</select></div>`,
  };
  $('#view').innerHTML = `<div class="dz"><div class="dz-side">
      ${TPL.filter(t => !['transfer', 'bank'].includes(t[0]) || eco().on).map(t => `<button class="tpl ${S.tpl === t[0] ? 'on' : ''}" data-tpl="${t[0]}"><span style="font-size:1.4rem">${t[1]}</span><span>${t[2]}<small>${t[3]}</small></span></button>`).join('')}
    </div><div class="glass" style="padding:16px"><div class="row" style="margin-bottom:10px;gap:6px"><b style="font-size:.85rem">نمط التصميم:</b>${DZ_STYLES.map(([k, l]) => `<button class="pill ${ST() === k ? 'on' : ''}" data-dst="${k}">${l}</button>`).join('')}</div><div class="row" style="margin-bottom:10px;justify-content:space-between"><div class="row">${Object.entries(FMT).map(([k, v]) => `<button class="pill ${S.fmt === k ? 'on' : ''}" data-fmt="${k}">${v[2]}</button>`).join('')}</div><div class="row"><button class="pill ${S.dzTheme !== 'light' ? 'on' : ''}" data-dth="dark">🌙 ليلي</button><button class="pill ${S.dzTheme === 'light' ? 'on' : ''}" data-dth="light">☀️ نهاري</button></div></div>
      <div id="d-opts" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">${opts[S.tpl] || dzOptions(S.tpl, allP)}</div>
      <div class="dz-prev"><canvas id="cv"></canvas><div class="row"><button class="btn gold" id="d-dl">⬇ تنزيل PNG</button><button class="btn teal" id="d-sh">📤 مشاركة</button></div></div></div></div>`;
  $$('[data-tpl]').forEach(b => b.onclick = () => { S.tpl = b.dataset.tpl; vDesigns(); });
  $$('[data-fmt]').forEach(b => b.onclick = () => { S.fmt = b.dataset.fmt; vDesigns(); });
  $$('[data-dth]').forEach(b => b.onclick = () => { S.dzTheme = b.dataset.dth; vDesigns(); });
  $$('#d-opts select, #d-opts input').forEach(x => x.onchange = () => {
    if (x.id === 'd-pl'){ const v = x.value.split('|'); S.dzPlayer = { team:v[0], name:v.slice(1).join('|') }; }
    if (x.id === 'd-tr') S.dzTr = x.value; if (x.id === 'd-tm') S.dzTeam = x.value; if (x.id === 'd-m') S.dzMatch = x.value; if (x.id === 'd-rk') S.dzRank = x.value;
    drawDesign();
  });
  if (S.tpl === 'vs') wireVs();
  wireDz();
  $$('[data-dst]').forEach(b => b.onclick = () => { S.dzStyle = b.dataset.dst; try{ localStorage.setItem('mlog-dzstyle', S.dzStyle); }catch(e){} vDesigns(); });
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
  else if (initials === PERSON) silhouette(x, cx, cy, r, ST() === 'murtqa' ? 'rgba(255,255,255,.92)' : PAL.light ? 'rgba(14,90,90,.45)' : 'rgba(150,220,210,.55)');
  else { x.fillStyle = PAL.accent; x.font = `900 ${Math.round(r * .8)}px Tajawal`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initials || '?', cx, cy + r * .06); }
  x.restore();
  if (ring){ x.lineWidth = Math.max(4, r * .06); const rg = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); rg.addColorStop(0, '#fff1c2'); rg.addColorStop(.5, '#f5c95c'); rg.addColorStop(1, '#a8781a'); x.strokeStyle = ST() === 'lux' ? rg : ST() === 'murtqa' ? (PAL.light ? '#1fcfb4' : '#ffffff') : gold(x, cy - r, cy + r); x.beginPath(); x.arc(cx, cy, r + x.lineWidth / 2, 0, Math.PI * 2); x.stroke(); }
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
function goldLux(x, y0, y1){ const g = x.createLinearGradient(0, y0, 0, y1); if (PAL.light){ g.addColorStop(0, '#e0a93a'); g.addColorStop(.5, '#b07f1c'); g.addColorStop(1, '#7a540c'); } else { g.addColorStop(0, '#fff3c9'); g.addColorStop(.45, '#f5c95c'); g.addColorStop(1, '#b07f1c'); } return g; }
function txt(x, s, X, Y, font, fill, opt){
  opt = opt || {}; x.font = font; x.textAlign = opt.align || 'center'; x.textBaseline = 'alphabetic'; x.direction = opt.dir || 'rtl';
  if (opt.shadow !== false){ x.shadowColor = PAL.shadow; x.shadowBlur = opt.blur || 18; x.shadowOffsetY = 6; }
  x.fillStyle = fill; let str = String(s);
  if (opt.max){ while (x.measureText(str).width > opt.max && str.length > 2) str = str.slice(0, -2) + '…'; }
  x.fillText(str, X, Y); x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
}
async function headerLux(x, W, top, title, sub){
  const lg = await loadImg(PAL.light && A.leagueDark ? A.leagueDark : A.league);
  fit(x, lg, W / 2, top + 48, 96);
  txt(x, 'دوري مرتقى الاحترافي', W / 2, top + 140, '900 34px Tajawal', PAL.fg);
  txt(x, title, W / 2, top + 220, '900 76px Tajawal', gold(x, top + 160, top + 230), { blur:30 });
  if (sub) txt(x, sub, W / 2, top + 270, '800 30px Tajawal', PAL.accent);
}
function footerLux(x, W, H){ txt(x, 'دوري مرتقى • ' + siteLabel(S.site) + (S.tour && S.tour !== 'دوري مرتقى الاحترافي' ? ' • ' + S.tour : ''), W / 2, H - 62, '700 24px Tajawal', PAL.faint, { shadow:false }); }
const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('');
const PERSON = '\u0001';
function silhouette(x, cx, cy, r, col){ x.save(); x.fillStyle = col; x.beginPath(); x.arc(cx, cy - r * .2, r * .32, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(cx, cy + r * .72, r * .62, r * .5, 0, Math.PI, 0); x.fill(); x.restore(); }
async function playerImg(name, team){ const p = findPlayer(name, team); if (!p || !p.photo) return null; const u = photoURL(p.photo); if (!PNC[u]) PNC[u] = loadImg(u).then(i => i ? personNorm(i, 640) : null); return PNC[u]; }
async function teamImg(n){ return loadImg(teamLogoSrc(n)); }

/* ---------------- next-match poster ---------------- */
function nextFixtures(){
  const played = new Set(S.matches.map(m => m.fixture).filter(Boolean)), now = Date.now();
  const all = S.fixtures.filter(f => !f.site || f.site === S.site).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const up = all.filter(f => !played.has(f.id) && fxEnd(f) > now);
  return { up, old: all.filter(f => !up.includes(f)).reverse() };
}
function vsFrom(f){ return { id:f.id, t1:f.t1, t2:f.t2, day:dateOnly(f.date), time:f.noTime ? '' : hhmm(f.date), head:'', venue:f.venue || '', cmp:S.vs ? S.vs.cmp : true }; }
function vsState(){
  const { up } = nextFixtures(), names = S.cfg.order || Object.keys(S.cfg.teams);
  if (S.dzFixture && (!S.vs || S.vs.id !== S.dzFixture)){ const f = S.fixtures.find(y => y.id === S.dzFixture); if (f) S.vs = vsFrom(f); }
  if (!S.vs) S.vs = up[0] ? vsFrom(up[0]) : { id:'', t1:names[0], t2:names[1] || names[0], day:dateOnly(new Date(Date.now() + 864e5)), time:'', head:'', venue:'', cmp:true };
  S.dzFixture = S.vs.id;
  return S.vs;
}
function vsOptions(){
  const v = vsState(), { up, old } = nextFixtures();
  const op = (f) => `<option value="${esc(f.id)}" ${v.id === f.id ? 'selected' : ''}>${esc(f.t1)} × ${esc(f.t2)} — ${esc(dateKey(f.date))}</option>`;
  return `<div class="fld"><label>⚔️ اختر المباراة</label><select id="d-fx">${up.length ? `<optgroup label="المباريات القادمة">${up.map(op).join('')}</optgroup>` : ''}<option value="" ${v.id ? '' : 'selected'}>✍️ أختار الفريقين بنفسي</option>${old.length ? `<optgroup label="مواعيد سابقة">${old.slice(0, 10).map(op).join('')}</optgroup>` : ''}</select></div>
    <div class="grid2"><div class="fld"><label>الفريق الأول</label><select data-vs="t1">${teamOptions(v.t1)}</select></div><div class="fld"><label>الفريق الثاني</label><select data-vs="t2">${teamOptions(v.t2)}</select></div></div>
    <div class="grid2"><div class="fld"><label>التاريخ</label><input type="date" data-vs="day" value="${esc(v.day)}"></div><div class="fld"><label>الوقت (اختياري)</label><input type="time" data-vs="time" value="${esc(v.time)}"></div></div>
    <div class="grid2"><div class="fld"><label>العنوان</label><input data-vs="head" maxlength="30" placeholder="المباراة القادمة" value="${esc(v.head)}"></div><div class="fld"><label>الملعب (اختياري)</label><input data-vs="venue" maxlength="40" value="${esc(v.venue)}"></div></div>
    ${S.fmt === 'square' ? '' : `<label class="row" style="gap:8px;cursor:pointer"><input type="checkbox" data-vs="cmp" ${v.cmp ? 'checked' : ''}> إظهار مقارنة الفريقين</label>`}`;
}
function wireVs(){
  const fx = $('#d-fx'); if (!fx) return;
  fx.onchange = () => { const f = S.fixtures.find(y => y.id === fx.value); if (f) S.vs = vsFrom(f); else S.vs.id = ''; S.dzFixture = S.vs.id; vDesigns(); };
  $$('[data-vs]').forEach(i => { const go = () => { const k = i.dataset.vs; S.vs[k] = k === 'cmp' ? i.checked : i.value; if (k === 't1' || k === 't2'){ S.vs.id = S.dzFixture = ''; fx.value = ''; } drawDesign(); }; i.onchange = go; if (i.dataset.vs === 'head' || i.dataset.vs === 'venue') i.oninput = go; });
}
const hex3 = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); const n = parseInt(m ? m[1] : '24e7cf', 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const mixC = (c, to, k, a) => { const p = hex3(c), q = hex3(to); return `rgba(${p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(',')},${a == null ? 1 : a})`; };
function fitTxt(x, s, X, Y, w, size, weight, fill, opt){ let z = size; do { x.font = `${weight} ${z}px Tajawal`; z -= 2; } while (x.measureText(s).width > w && z > 18); txt(x, s, X, Y, `${weight} ${z + 2}px Tajawal`, fill, opt); }
async function drawVs(x, W, H){
  if (ST() !== 'lux') return drawVsPlain(x, W, H, vsState());
  const v = vsState(), L = PAL.light, story = H / W > 1.5, sq = H === W;
  const [i1, i2, lg] = await Promise.all([teamImg(v.t1), teamImg(v.t2), loadImg(L && A.leagueDark ? A.leagueDark : A.league)]);
  let c1 = (teamInfo(v.t1) || {}).color || '#24e7cf', c2 = (teamInfo(v.t2) || {}).color || '#f5c95c'; if (c1.toLowerCase() === c2.toLowerCase()) c2 = '#f5c95c';
  const G = story ? { top:96, mid:800, box:400, name:1076, plaq:1230, ph:170, cmp:1500 } : sq ? { top:34, mid:486, box:290, name:686, plaq:784, ph:140, cmp:0 } : { top:40, mid:556, box:346, name:782, plaq:894, ph:140, cmp:1088 };
  const dx = W * .1, edge = (y) => W / 2 + dx - 2 * dx * y / H;            // the slanted line between the two sides
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const half = (one) => { x.beginPath(); if (one){ x.moveTo(edge(0), 0); x.lineTo(W, 0); x.lineTo(W, H); x.lineTo(edge(H), H); } else { x.moveTo(0, 0); x.lineTo(edge(0), 0); x.lineTo(edge(H), H); x.lineTo(0, H); } x.closePath(); };
  const base = L ? '#ffffff' : '#030812';
  // two coloured sides
  [[true, c1, i1], [false, c2, i2]].forEach(([one, c, im]) => {
    x.save(); half(one); x.clip();
    const cx = one ? W * .8 : W * .2, g = x.createRadialGradient(cx, G.mid, 40, cx, G.mid, H * .72);
    if (L){ g.addColorStop(0, mixC(c, base, .45)); g.addColorStop(.5, mixC(c, base, .74)); g.addColorStop(1, mixC(c, base, .9)); } else { g.addColorStop(0, mixC(c, base, .3)); g.addColorStop(.42, mixC(c, base, .68)); g.addColorStop(1, mixC(c, base, .94)); }
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // speed stripes, parallel to the dividing line
    for (let i = 0; i < 26; i++){ const X = rnd() * W * 1.3 - W * .15, w = 2 + rnd() * rnd() * 60, y0 = rnd() * H * .7, h = H * (.2 + rnd() * .4), k = 2 * dx / H; const sg = x.createLinearGradient(0, y0, 0, y0 + h); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, `rgba(255,255,255,${L ? .28 : .055})`); sg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sg; x.beginPath(); x.moveTo(X, y0); x.lineTo(X + w, y0); x.lineTo(X + w - k * h, y0 + h); x.lineTo(X - k * h, y0 + h); x.fill(); }
    if (im){ x.globalAlpha = L ? .1 : .07; fit(x, im, one ? W * .98 : W * .02, G.mid + H * .06, W * .98); }
    x.restore();
  });
  // dark top so the title stays readable
  const tg = x.createLinearGradient(0, 0, 0, G.top + 330); tg.addColorStop(0, L ? 'rgba(255,255,255,.88)' : 'rgba(2,7,14,.82)'); tg.addColorStop(.6, L ? 'rgba(255,255,255,.55)' : 'rgba(2,7,14,.5)'); tg.addColorStop(1, L ? 'rgba(255,255,255,0)' : 'rgba(2,7,14,0)'); x.fillStyle = tg; x.fillRect(0, 0, W, G.top + 330);
  // floodlights
  x.save(); x.globalCompositeOperation = L ? 'source-over' : 'lighter';
  [[W * .07, 1], [W * .93, -1]].forEach(([lx, d]) => {
    const b = x.createLinearGradient(lx, 0, lx + d * W * .42, H * .62); b.addColorStop(0, L ? 'rgba(255,255,255,.75)' : 'rgba(255,246,214,.30)'); b.addColorStop(1, 'rgba(255,246,214,0)'); x.fillStyle = b;
    x.beginPath(); x.moveTo(lx - 40, 40); x.lineTo(lx + 40, 40); x.lineTo(lx + d * W * .72, H * .66); x.lineTo(lx + d * W * .18, H * .66); x.fill();
    for (let r = 0; r < 2; r++) for (let i = -2; i <= 2; i++){ const X = lx + d * 26 + i * 27, Y = 66 + r * 27, q = x.createRadialGradient(X, Y, 1, X, Y, 13); q.addColorStop(0, L ? 'rgba(245,201,92,.95)' : 'rgba(255,255,255,.95)'); q.addColorStop(.35, 'rgba(255,236,180,.6)'); q.addColorStop(1, 'rgba(255,236,180,0)'); x.fillStyle = q; x.beginPath(); x.arc(X, Y, 13, 0, 7); x.fill(); }
  }); x.restore();
  // pitch in perspective
  const py = story ? H * .74 : H * .7; x.save(); const pg = x.createLinearGradient(0, py, 0, H); pg.addColorStop(0, L ? 'rgba(255,255,255,0)' : 'rgba(2,8,16,0)'); pg.addColorStop(.35, L ? 'rgba(255,255,255,.6)' : 'rgba(2,8,16,.72)'); pg.addColorStop(1, L ? 'rgba(255,255,255,.92)' : 'rgba(2,8,16,.96)'); x.fillStyle = pg; x.fillRect(0, py, W, H - py);
  x.strokeStyle = L ? 'rgba(16,60,70,.10)' : 'rgba(255,255,255,.07)'; x.lineWidth = 3; for (let i = -5; i <= 5; i++){ x.beginPath(); x.moveTo(W / 2 + i * 90, py + 30); x.lineTo(W / 2 + i * 260, H); x.stroke(); }
  x.beginPath(); x.ellipse(W / 2, H * .95, W * .44, H * .075, 0, 0, Math.PI * 2); x.stroke(); x.restore();
  // golden lightning between the sides
  const bolt = (y0, y1) => { x.beginPath(); const n = 9; for (let i = 0; i <= n; i++){ const y = y0 + (y1 - y0) * i / n, o = i === 0 || i === n ? 0 : (i % 2 ? 1 : -1) * (12 + rnd() * 20); i ? x.lineTo(edge(y) + o, y) : x.moveTo(edge(y), y); }
    x.lineJoin = 'miter'; x.shadowColor = '#f5c95c'; x.shadowBlur = 44; x.strokeStyle = 'rgba(245,201,92,.55)'; x.lineWidth = 13; x.stroke(); x.shadowBlur = 16; x.strokeStyle = L ? '#d79a22' : '#fff4cf'; x.lineWidth = 4.5; x.stroke(); x.shadowBlur = 0; x.shadowColor = 'transparent'; };
  x.save(); bolt(G.top + 290, G.mid - 96); bolt(G.mid + 96, G.plaq - 14); x.restore();
  // sparks
  x.save(); for (let i = 0; i < 130; i++){ const a = rnd() * 6.283, d = 60 + rnd() * W * .52, X = W / 2 + Math.cos(a) * d, Y = G.mid + Math.sin(a) * d * 1.15, r = .8 + rnd() * rnd() * 5; x.fillStyle = `rgba(${L ? '190,130,20' : '255,214,120'},${.15 + rnd() * .6})`; x.shadowColor = '#f5c95c'; x.shadowBlur = r * 4; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); } x.restore();
  // team crests
  const crest = (im, n, X, c) => {
    const R = G.box / 2, hl = x.createRadialGradient(X, G.mid, R * .5, X, G.mid, R * 1.55); hl.addColorStop(0, mixC(c, '#ffffff', .35, L ? .8 : .7)); hl.addColorStop(1, mixC(c, '#ffffff', .2, 0)); x.fillStyle = hl; x.beginPath(); x.arc(X, G.mid, R * 1.55, 0, 7); x.fill();
    x.save(); x.lineCap = 'round'; x.strokeStyle = gold(x, G.mid - R, G.mid + R); x.lineWidth = 5; [[-.9, .9], [2.24, 4.04]].forEach(([a, b]) => { x.beginPath(); x.arc(X, G.mid, R + 24, a, b); x.stroke(); }); x.strokeStyle = L ? mixC(c, '#000000', .1) : mixC(c, '#ffffff', .45); x.lineWidth = 3; [[1.15, 2], [4.3, 5.15]].forEach(([a, b]) => { x.beginPath(); x.arc(X, G.mid, R + 24, a, b); x.stroke(); }); x.restore();
    x.save(); x.shadowColor = L ? 'rgba(16,40,60,.4)' : 'rgba(0,0,0,.75)'; x.shadowBlur = 46; x.shadowOffsetY = 22; if (im) fit(x, im, X, G.mid, G.box); x.restore(); if (!im) circleImg(x, null, X, G.mid, R * .94, true, initials(String(n).replace(/^ال/, '')));
  };
  const X1 = W * .765, X2 = W * .235; crest(i1, v.t1, X1, c1); crest(i2, v.t2, X2, c2);
  // slanted name plates
  const plate = (n, X, c) => { const w = W * .4, h = story ? 104 : 88, s = 18, Y = G.name - h / 2; x.save(); x.beginPath(); x.moveTo(X - w / 2 + s, Y); x.lineTo(X + w / 2 + s, Y); x.lineTo(X + w / 2 - s, Y + h); x.lineTo(X - w / 2 - s, Y + h); x.closePath(); const g = x.createLinearGradient(X - w / 2, 0, X + w / 2, 0); g.addColorStop(0, mixC(c, '#020812', .62)); g.addColorStop(.5, mixC(c, '#020812', .3)); g.addColorStop(1, mixC(c, '#020812', .62)); x.shadowColor = PAL.shadow; x.shadowBlur = 26; x.shadowOffsetY = 10; x.fillStyle = g; x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = gold(x, Y, Y + h); x.lineWidth = 3; x.stroke(); x.restore(); fitTxt(x, n, X, G.name + (story ? 22 : 19), w - 60, story ? 62 : 54, 900, '#ffffff', { blur:10 }); };
  plate(v.t1, X1 - 14, c1); plate(v.t2, X2 + 14, c2);
  // VS medal
  const hexa = (r) => { x.beginPath(); for (let i = 0; i < 6; i++){ const a = Math.PI / 3 * i - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](W / 2 + Math.cos(a) * r, G.mid + Math.sin(a) * r); } x.closePath(); };
  const vr = story ? 112 : 96; x.save(); x.shadowColor = 'rgba(245,201,92,.8)'; x.shadowBlur = 50; hexa(vr); x.fillStyle = gold(x, G.mid - vr, G.mid + vr); x.fill(); x.shadowBlur = 0; hexa(vr - 9); const vg = x.createLinearGradient(0, G.mid - vr, 0, G.mid + vr); vg.addColorStop(0, '#14304c'); vg.addColorStop(1, '#030a14'); x.fillStyle = vg; x.fill(); hexa(vr - 17); x.strokeStyle = 'rgba(245,201,92,.4)'; x.lineWidth = 2; x.stroke();
  x.transform(1, 0, -.18, 1, G.mid * .18, 0); const vsz = story ? 108 : 92, yy = G.mid + vsz * .35, pv = PAL; PAL = PAL_DARK; txt(x, 'VS', W / 2, yy, `700 ${vsz}px "Chakra Petch"`, gold(x, yy - vsz * .7, yy), { blur:20, dir:'ltr' }); PAL = pv; x.restore();
  // title
  fit(x, lg, W / 2, G.top + (story ? 62 : 46), story ? 128 : 96);
  const ty = G.top + (story ? 184 : 140); txt(x, S.tour || 'دوري مرتقى الاحترافي', W / 2, ty, `900 ${story ? 38 : 32}px Tajawal`, PAL.fg); fitTxt(x, v.head || 'المباراة القادمة', W / 2, ty + (story ? 104 : 84), W - 220, story ? 100 : 82, 900, gold(x, ty + 20, ty + (story ? 110 : 90)), { blur:30 });
  // date board
  const d = new Date(v.day + 'T' + (v.time || '00:00')), ok = v.day && !isNaN(d), cells = ok ? [['اليوم', d.toLocaleDateString(DLOC, { weekday:'long' })], ['التاريخ', d.toLocaleDateString(DLOC, { day:'numeric', month:'long' })], ['الوقت', v.time ? timeOf(d) : 'يُحدد لاحقًا']] : [['الموعد', 'يُحدد لاحقًا']];
  const bw = W - 170, bx = 85, by = G.plaq, bh = G.ph; x.save(); x.shadowColor = PAL.shadow; x.shadowBlur = 34; x.shadowOffsetY = 14; rr(x, bx, by, bw, bh, 30); const bg = x.createLinearGradient(0, by, 0, by + bh); if (L){ bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#f1f7f6'); } else { bg.addColorStop(0, '#12304c'); bg.addColorStop(1, '#061322'); } x.fillStyle = bg; x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = gold(x, by, by + bh); x.lineWidth = 4; x.stroke(); x.restore();
  cells.forEach((c, i) => { const cw = bw / cells.length, X = bx + bw - cw * (i + .5); txt(x, c[0], X, by + bh * .34, `800 ${story ? 28 : 24}px Tajawal`, PAL.sub, { shadow:false }); fitTxt(x, c[1], X, by + bh * .75, cw - 36, story ? 54 : 46, 900, i === 1 || cells.length === 1 ? gold(x, by + bh * .4, by + bh * .78) : PAL.fg, { shadow:false }); if (i){ x.fillStyle = L ? 'rgba(183,133,22,.4)' : 'rgba(245,201,92,.35)'; x.fillRect(bx + bw - cw * i - 1, by + bh * .2, 2, bh * .6); } });
  if (v.venue){ if (story) fitTxt(x, '📍 ' + v.venue, W / 2, by + bh + 58, W - 240, 34, 800, PAL.fg); else fitTxt(x, '📍 ' + v.venue, W / 2, by + bh + (sq ? 42 : 38), W - 240, 28, 800, PAL.fg, { shadow:false }); }
  // side by side numbers
  if (G.cmp && v.cmp){
    const st = standings(), ps = playerStats(), row = (n) => { const r = st.find(q => q.team === n) || { pts:0, w:0, gf:0 }, p = ps.filter(q => q.team === n && q.g > 0).sort((a, b) => b.g - a.g)[0]; return { r, p }; }, a = row(v.t1), b = row(v.t2);
    const short = (p) => p ? shortName(p.name) + ' (' + p.g + ')' : '—';
    const rows = [eco().on ? ['الرصيد', money(a.r.bal), money(b.r.bal)] : ['النقاط', a.r.pts, b.r.pts], ['الأهداف', a.r.gf, b.r.gf], ['الهدّاف', short(a.p), short(b.p)]], rh = story ? 92 : 60, y0 = G.cmp + (v.venue && !story ? 6 : 0);
    rows.forEach((q, i) => { const y = y0 + i * rh, h = rh - 12, n = typeof q[1] === 'number'; x.fillStyle = L ? 'rgba(255,255,255,.75)' : 'rgba(6,20,36,.72)'; rr(x, 85, y, W - 170, h, 16); x.fill();
      if (n){ const mx = Math.max(q[1], q[2], 1), bar = W * .24; [[W / 2 + 120, q[1] / mx, c1, 1], [W / 2 - 120, q[2] / mx, c2, -1]].forEach(([s, k, c, d2]) => { x.fillStyle = PAL.panel; rr(x, d2 > 0 ? s : s - bar, y + h / 2 - 5, bar, 10, 5); x.fill(); if (k > 0){ x.fillStyle = c; const w = Math.max(12, bar * k); rr(x, d2 > 0 ? s : s - w, y + h / 2 - 5, w, 10, 5); x.fill(); } }); }
      const z = story ? 34 : 26, ym = y + h / 2 + z * .34; txt(x, q[0], W / 2, ym, `900 ${z - 2}px Tajawal`, L ? '#9a6d12' : '#f5c95c', { shadow:false });
      if (n){ const zz = story ? 46 : 36; txt(x, String(q[1]), W - 130, y + h / 2 + zz * .35, `700 ${zz}px "Chakra Petch"`, PAL.fg, { shadow:false }); txt(x, String(q[2]), 130, y + h / 2 + zz * .35, `700 ${zz}px "Chakra Petch"`, PAL.fg, { shadow:false }); }
      else { fitTxt(x, q[1], W * .755, ym, W * .34, z, 800, PAL.fg, { shadow:false }); fitTxt(x, q[2], W * .245, ym, W * .34, z, 800, PAL.fg, { shadow:false }); } });
  }
  x.strokeStyle = L ? 'rgba(183,133,22,.6)' : 'rgba(245,201,92,.5)'; x.lineWidth = 3; rr(x, 24, 24, W - 48, H - 48, 34); x.stroke();
  txt(x, 'دوري مرتقى • ' + siteLabel(S.site), W / 2, H - 46, '800 24px Tajawal', PAL.faint, { shadow:false });
}

/* ---------------- design styles: الفخم (old) / مرتقى (the league's own posts) / الهادئ (both mixed) ---------------- */
const DZ_STYLES = [['lux', '🏆 الفخم'], ['murtqa', '🟢 مرتقى'], ['calm', '✨ الهادئ']];
try{ S.dzStyle = localStorage.getItem('mlog-dzstyle') || 'lux'; }catch(e){ S.dzStyle = 'lux'; }
const ST = () => S.dzStyle || 'lux';
Object.assign(PAL_DARK, { hi:'rgba(245,201,92,.16)', hiLine:'rgba(245,201,92,.6)', gold:'#f5c95c' });
Object.assign(PAL_LIGHT, { hi:'rgba(245,201,92,.18)', hiLine:'rgba(183,133,22,.6)', gold:'#c08a1e' });
const PALS = {
  lux: [PAL_DARK, PAL_LIGHT],
  murtqa: [
    { light:false, fg:'#ffffff', sub:'#a9bdd6', accent:'#22e3c6', panel:'rgba(255,255,255,.07)', faint:'rgba(255,255,255,.5)', av1:'#2de8cc', av2:'#12b39b', shadow:'rgba(0,0,0,.3)', hi:'rgba(34,227,198,.16)', hiLine:'#22e3c6', gold:'#22e3c6' },
    { light:true, fg:'#0f1d33', sub:'#5b6b82', accent:'#0fae97', panel:'rgba(15,29,51,.06)', faint:'rgba(15,29,51,.5)', av1:'#2de8cc', av2:'#12b39b', shadow:'rgba(15,29,51,.12)', hi:'rgba(15,174,151,.14)', hiLine:'#0fae97', gold:'#0fae97' }],
  calm: [
    { light:false, fg:'#f4efe4', sub:'#9fb0c2', accent:'#86d8ca', panel:'rgba(255,255,255,.045)', faint:'rgba(244,239,228,.45)', av1:'#1d4b57', av2:'#0d2533', shadow:'rgba(0,0,0,.4)', hi:'rgba(214,184,122,.10)', hiLine:'rgba(214,184,122,.6)', gold:'#d6b87a' },
    { light:true, fg:'#1b2a3a', sub:'#6d7a86', accent:'#2a8f84', panel:'rgba(27,42,58,.05)', faint:'rgba(27,42,58,.45)', av1:'#d9ebe7', av2:'#c2dcd6', shadow:'rgba(27,42,58,.12)', hi:'rgba(176,138,62,.10)', hiLine:'rgba(169,132,58,.55)', gold:'#a9843a' }],
};
const palFor = () => (PALS[ST()] || PALS.lux)[S.dzTheme === 'light' ? 1 : 0];
function wave(x, W, y, amp, len, ph, lw, col){ x.beginPath(); for (let X = -60; X <= W + 60; X += 6){ const Y = y + Math.sin(X / len * Math.PI * 2 + ph) * amp; X === -60 ? x.moveTo(X, Y) : x.lineTo(X, Y); } x.lineWidth = lw; x.strokeStyle = col; x.lineCap = 'round'; x.stroke(); }
function BG(x, W, H, accent){
  const s = ST(), L = PAL.light;
  if (s === 'lux') return bgLux(x, W, H, accent);
  const g = x.createLinearGradient(0, 0, W * .35, H);
  if (s === 'murtqa'){
    if (L){ g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e6eff4'); } else { g.addColorStop(0, '#172a48'); g.addColorStop(1, '#0b1526'); }
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const r = x.createRadialGradient(W / 2, H * .42, 20, W / 2, H * .42, W * .85); r.addColorStop(0, L ? 'rgba(34,211,182,.10)' : 'rgba(34,227,198,.07)'); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, W, H);
    wave(x, W, 66, 62, 980, 1.25, 38, '#22f0d2');
    wave(x, W, H - 62, 66, 1100, -.4, 44, L ? '#13233f' : '#ffffff');
    return;
  }
  if (L){ g.addColorStop(0, '#fcfaf5'); g.addColorStop(1, '#eee8dc'); } else { g.addColorStop(0, '#0e1c31'); g.addColorStop(1, '#060d18'); }
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r1 = x.createRadialGradient(W / 2, H * .16, 10, W / 2, H * .16, W * .8); r1.addColorStop(0, L ? 'rgba(42,143,132,.10)' : 'rgba(95,242,222,.10)'); r1.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r1; x.fillRect(0, 0, W, H);
  const r2 = x.createRadialGradient(W / 2, H, 10, W / 2, H, W * .7); r2.addColorStop(0, L ? 'rgba(169,132,58,.10)' : 'rgba(214,184,122,.08)'); r2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r2; x.fillRect(0, 0, W, H);
  const tl = L ? 'rgba(42,143,132,.35)' : 'rgba(134,216,202,.28)', gl = L ? 'rgba(169,132,58,.4)' : 'rgba(214,184,122,.35)';
  wave(x, W, 92, 26, 1250, 1.3, 2, tl); wave(x, W, 104, 22, 1250, 1.7, 1.5, gl);
  wave(x, W, H - 96, 26, 1250, -1.1, 2, tl); wave(x, W, H - 84, 22, 1250, -.7, 1.5, gl);
  x.strokeStyle = gl; x.lineWidth = 1.5; rr(x, 40, 40, W - 80, H - 80, 30); x.stroke();
  [[W / 2, 40], [W / 2, H - 40]].forEach(([X, Y]) => { x.fillStyle = L ? '#efe9dc' : '#0b1626'; x.fillRect(X - 26, Y - 4, 52, 8); x.fillStyle = PAL.gold; x.beginPath(); x.moveTo(X, Y - 9); x.lineTo(X + 9, Y); x.lineTo(X, Y + 9); x.lineTo(X - 9, Y); x.fill(); });
}
function gold(x, y0, y1){
  const s = ST(); if (s === 'lux') return goldLux(x, y0, y1);
  const g = x.createLinearGradient(0, y0, 0, y1), L = PAL.light;
  if (s === 'murtqa'){ if (L){ g.addColorStop(0, '#16c9ad'); g.addColorStop(1, '#0b8f7b'); } else { g.addColorStop(0, '#6ffbe6'); g.addColorStop(1, '#1cc9ad'); } }
  else if (L){ g.addColorStop(0, '#c29a4f'); g.addColorStop(1, '#8a6627'); } else { g.addColorStop(0, '#f7ead0'); g.addColorStop(1, '#c9a465'); }
  return g;
}
async function header(x, W, top, title, sub){
  const s = ST(); if (s === 'lux') return headerLux(x, W, top, title, sub);
  const lg = await loadImg(PAL.light && A.leagueDark ? A.leagueDark : A.league);
  if (s === 'murtqa'){
    fit(x, lg, W / 2, top + 98, 104);
    fitTxt(x, title, W / 2, top + 236, W - 160, 84, 900, PAL.fg, { blur:14 });
    if (sub) txt(x, sub, W / 2, top + 284, '800 30px Tajawal', PAL.accent, { shadow:false });
    return;
  }
  fit(x, lg, W / 2, top + 72, 86);
  txt(x, 'دوري مرتقى الاحترافي', W / 2, top + 150, '700 26px Tajawal', PAL.gold, { shadow:false });
  fitTxt(x, title, W / 2, top + 228, W - 200, 70, 900, gold(x, top + 170, top + 232), { blur:10 });
  const y = top + 256; x.strokeStyle = PAL.hiLine; x.lineWidth = 1.5; x.beginPath(); x.moveTo(W / 2 - 150, y); x.lineTo(W / 2 - 18, y); x.moveTo(W / 2 + 18, y); x.lineTo(W / 2 + 150, y); x.stroke();
  x.fillStyle = PAL.gold; x.beginPath(); x.moveTo(W / 2, y - 7); x.lineTo(W / 2 + 7, y); x.lineTo(W / 2, y + 7); x.lineTo(W / 2 - 7, y); x.fill();
  if (sub) txt(x, sub, W / 2, top + 296, '700 28px Tajawal', PAL.accent, { shadow:false });
}
function footer(x, W, H){
  const s = ST(); if (s === 'lux') return footerLux(x, W, H);
  if (s === 'calm') txt(x, 'دوري مرتقى • ' + siteLabel(S.site), W / 2, H - 58, '700 22px Tajawal', PAL.faint, { shadow:false });
}
// a card: the league's posts use white cards with a teal border
function CARD(x, X, Y, w, h, r, hi){
  const s = ST(), L = PAL.light; x.save(); rr(x, X, Y, w, h, r);
  if (s === 'murtqa'){ x.shadowColor = L ? 'rgba(15,29,51,.14)' : 'rgba(0,0,0,.28)'; x.shadowBlur = 26; x.shadowOffsetY = 10; x.fillStyle = '#ffffff'; x.fill(); x.shadowColor = 'transparent'; x.lineWidth = 7; x.strokeStyle = hi ? '#22e3c6' : '#1fcfb4'; x.stroke(); x.restore(); return { ink:'#0f1d33', sub:'#5b6b82', acc:'#0fae97' }; }
  if (s === 'calm'){ x.fillStyle = L ? 'rgba(255,255,255,.72)' : 'rgba(255,255,255,.045)'; x.fill(); x.lineWidth = hi ? 2.5 : 1.5; x.strokeStyle = hi ? PAL.hiLine : (L ? 'rgba(169,132,58,.3)' : 'rgba(214,184,122,.24)'); x.stroke(); x.restore(); return { ink:PAL.fg, sub:PAL.sub, acc:PAL.accent }; }
  x.fillStyle = hi ? PAL.hi : PAL.panel; x.fill(); if (hi){ x.strokeStyle = PAL.hiLine; x.lineWidth = 3; x.stroke(); } x.restore(); return { ink:PAL.fg, sub:PAL.sub, acc:PAL.accent };
}
// the coloured block (score box, photo frame)
function TBOX(x, X, Y, w, h, r){
  const s = ST(), L = PAL.light; x.save(); rr(x, X, Y, w, h, r);
  if (s === 'murtqa'){ const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, '#2de8cc'); g.addColorStop(1, '#14b89e'); x.fillStyle = g; x.fill(); x.restore(); return '#ffffff'; }
  const g = x.createLinearGradient(0, Y, 0, Y + h);
  if (s === 'calm'){ g.addColorStop(0, L ? '#2a8f84' : '#1d4b57'); g.addColorStop(1, L ? '#1d6b63' : '#0f2c37'); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(214,184,122,.6)'; x.lineWidth = 2; x.stroke(); x.restore(); return '#f6efe0'; }
  g.addColorStop(0, '#14304c'); g.addColorStop(1, '#061322'); x.fillStyle = g; x.fill(); x.strokeStyle = goldLux(x, Y, Y + h); x.lineWidth = 3; x.stroke(); x.restore(); return '#f5c95c';
}
function fitTxt(x, s, X, Y, w, size, weight, fill, opt){ let z = size; x.font = `${weight} ${z}px Tajawal`; while (x.measureText(String(s)).width > w && z > 16){ z -= 2; x.font = `${weight} ${z}px Tajawal`; } txt(x, s, X, Y, `${weight} ${z}px Tajawal`, fill, opt); }
function wrapLines(x, s, maxW, font){ x.font = font; const out = []; String(s || '').split('\n').forEach(par => { let line = ''; par.split(/\s+/).filter(Boolean).forEach(w => { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line){ out.push(line); line = w; } else line = t; }); if (line) out.push(line); }); return out; }
const shortName = (n) => { const p = String(n || '').trim().split(/\s+/); if (p.length <= 2) return String(n || ''); const k = p[p.length - 2]; return p[0] + ' ' + (['آل', 'ال', 'بن', 'ابن', 'أبو', 'ابو', 'بنت'].includes(k) && p.length > 3 ? k + ' ' : '') + p[p.length - 1]; };
// "name (2)" — one line per scorer
const goalNames = (m, t) => { const c = new Map(); (m.events || []).filter(e => e.type === 'goal' && (e.team === 2 ? 2 : 1) === t).forEach(e => { const k = e.player ? shortName(e.player) : 'هدف'; c.set(k, (c.get(k) || 0) + (+e.pts > 1 ? +e.pts : 1)); }); return [...c].map(([k, n]) => n > 1 ? `${k} (${n})` : k); };
const footH = () => ST() === 'murtqa' ? 170 : 115;
const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'];
const dayLabel = (dk) => { const d = new Date(dk + 'T12:00'); return isNaN(d) ? dk : d.toLocaleDateString(DLOC, { weekday:'long', day:'numeric', month:'long' }); };
const siteFx = () => S.fixtures.filter(f => !f.site || f.site === S.site).sort((a, b) => String(a.date).localeCompare(String(b.date)));
const fxDays = () => [...new Set(siteFx().map(f => dateOnly(f.date)))];
const resDays = () => [...new Set(finished().slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(m => dateOnly(m.date)))];
const DUTIES = ['المصلى', 'الضيافة', 'الجلسة', 'العشاء'];
function dzInit(){
  const d = S.dz = S.dz || {}, names = S.cfg.order || Object.keys(S.cfg.teams), today = dateOnly(new Date());
  const fd = fxDays(); if (!d.day || !fd.includes(d.day)) d.day = fd.find(k => k >= today) || fd[fd.length - 1] || '';
  const rd = resDays(); if (!d.rday || !rd.includes(d.rday)) d.rday = rd[0] || '';
  if (d.photo == null) d.photo = '';
  const b = S.cfg.best; if (!d.mp) d.mp = b && b.name ? (b.team || '') + '|' + b.name : '';
  if (!d.mtitle) d.mtitle = 'رجل المباريات';
  if (!d.np){ const y = finished().flatMap(m => (m.events || []).filter(e => ['yellow', 'red', 'blue'].includes(e.type) && e.player).map(e => ({ e, m }))).sort((p, q) => String(q.m.date).localeCompare(String(p.m.date)))[0];
    d.np = y ? homeTeam(y.e.player, y.e.teamName || (y.e.team === 2 ? y.m.t2 : y.m.t1), y.m) + '|' + y.e.player : ''; if (y && !d.card) d.card = y.e.type; }
  if (!d.card) d.card = 'yellow'; if (!d.ntitle) d.ntitle = 'اللجنة الرياضية';
  if (!d.duties){
    // read "المهام: الأجيال الضيافة، الوطن العشاء" from the notes of the next round
    const got = {}; siteFx().filter(f => dateOnly(f.date) === d.day).forEach(f => { const m = /المهام:\s*(.+)$/.exec(f.note || ''); if (m) m[1].split(/[،,]/).forEach(part => { const p = part.trim(), t = names.find(n => p.startsWith(n)); if (t) got[p.slice(t.length).trim()] = t; }); });
    d.duties = DUTIES.map((k, i) => [k, got[k] || names[i % Math.max(names.length, 1)] || '']);
  }
}
function noticeText(){
  const d = S.dz, name = (d.np || '').split('|').slice(1).join('|') || 'اللاعب';
  const c = { yellow:'البطاقة الصفراء', red:'البطاقة الحمراء', blue:'البطاقة الزرقاء' }[d.card];
  return c ? `تعلن اللجنة الرياضية عن منح اللاعب ${name} ${c} خلال المباراة الماضية، بسبب مخالفته لقوانين اللعب.` : `تعلن اللجنة الرياضية بخصوص اللاعب ${name}: `;
}
function dzOptions(T, allP){
  const d = S.dz, names = S.cfg.order || Object.keys(S.cfg.teams), o = (v, l, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(l)}</option>`;
  const pl = (key, none) => `<select data-dz="${key}" data-re="1">${none ? o('', none, !d[key]) : ''}${allP.map(p => o(p.t + '|' + p.n, p.n + ' — ' + p.t, d[key] === p.t + '|' + p.n)).join('')}</select>`;
  const withPh = allP.filter(p => (findPlayer(p.n, p.t) || {}).photo);
  if (T === 'round') return `<div class="fld"><label>📅 اليوم</label><select data-dz="day" data-re="1">${fxDays().map(k => o(k, dayLabel(k) + ' (' + siteFx().filter(f => dateOnly(f.date) === k).length + ' مباريات)', d.day === k)).join('') || o('', 'لا توجد مواعيد — أضفها من خانة القادمة', true)}</select></div>
    <div class="grid2"><div class="fld"><label>العنوان</label><input data-dz="rtitle" maxlength="30" placeholder="المباريات القادمة" value="${esc(d.rtitle || '')}"></div><div class="fld"><label>صورة لاعب (اختياري)</label><select data-dz="photo" data-re="1">${o('', withPh.length ? 'بدون صورة' : 'لا توجد صور لاعبين بعد', !d.photo)}${withPh.map(p => o(p.t + '|' + p.n, p.n, d.photo === p.t + '|' + p.n)).join('')}</select></div></div>`;
  if (T === 'results') return `<div class="grid2"><div class="fld"><label>📅 اليوم</label><select data-dz="rday" data-re="1">${resDays().map(k => o(k, dayLabel(k), d.rday === k)).join('') || o('', 'لا توجد نتائج', true)}</select></div><div class="fld"><label>العنوان</label><input data-dz="xtitle" maxlength="30" placeholder="نتائج المباريات" value="${esc(d.xtitle || '')}"></div></div>`;
  if (T === 'bank') return `<div class="fld"><label>العنوان</label><input data-dz="btitle" maxlength="30" placeholder="رصيد الأندية" value="${esc(d.btitle || '')}"></div>`;
  if (T === 'motm') return `<div class="grid2"><div class="fld"><label>اللاعب</label>${pl('mp')}</div><div class="fld"><label>العنوان</label><input data-dz="mtitle" maxlength="30" value="${esc(d.mtitle)}"></div></div>`;
  if (T === 'notice') return `<div class="grid2"><div class="fld"><label>اللاعب</label>${pl('np', 'بدون لاعب')}</div><div class="fld"><label>القرار</label><select data-dz="card" data-re="1">${[['yellow', '🟨 بطاقة صفراء'], ['red', '🟥 بطاقة حمراء'], ['blue', '🟦 بطاقة زرقاء'], ['none', '📣 إعلان عام']].map(([v, l]) => o(v, l, d.card === v)).join('')}</select></div></div>
    <div class="fld"><label>العنوان</label><input data-dz="ntitle" maxlength="30" value="${esc(d.ntitle)}"></div>
    <div class="fld"><label>النص ${d.ntext != null ? '<button class="pill" id="d-auto" style="padding:2px 10px">↺ النص التلقائي</button>' : ''}</label><textarea data-dz="ntext" rows="3" style="width:100%">${esc(d.ntext != null ? d.ntext : noticeText())}</textarea></div>`;
  if (T === 'duties') return d.duties.map((r, i) => `<div class="grid2"><div class="fld"><label>المهمة ${i + 1}</label><input data-du="${i}" data-part="0" maxlength="20" value="${esc(r[0])}"></div><div class="fld"><label>المجموعة</label><select data-du="${i}" data-part="1">${names.map(n => o(n, n, r[1] === n)).join('')}</select></div></div>`).join('');
  return '';
}
function wireDz(){
  $$('[data-dz]').forEach(i => { const go = () => { const k = i.dataset.dz; S.dz[k] = i.value; if (k === 'np' || k === 'card') S.dz.ntext = null; if (i.dataset.re) vDesigns(); else drawDesign(); }; i.onchange = go; if (i.tagName !== 'SELECT') i.oninput = go; });
  $$('[data-du]').forEach(i => { const go = () => { S.dz.duties[+i.dataset.du][+i.dataset.part] = i.value; drawDesign(); }; i.onchange = go; if (i.tagName !== 'SELECT') i.oninput = go; });
  const a = $('#d-auto'); if (a) a.onclick = (e) => { e.preventDefault(); S.dz.ntext = null; vDesigns(); };
}
// rows of matches (fixtures or results) — the shared block of the round / results / next-match posters
async function matchRows(x, W, rows, y0, yMax, big){
  const lab = rows.some(r => r.label) ? 50 : 0, gap = 34, gl = 40, X = 80, w = W - 160;
  const ch = big ? 300 : 210, needOf = () => rows.reduce((t, r) => t + lab + ch + (r.g1 ? Math.max(r.g1.length, r.g2.length) * gl + 12 : 0) + gap, 0) - gap;
  let need = needOf();
  if ((yMax - y0) / need < .9 && rows.some(r => r.g1 && Math.max(r.g1.length, r.g2.length) > 1)){
    rows.forEach(r => { if (r.g1){ r.g1 = r.g1.length ? [r.g1.join('، ')] : []; r.g2 = r.g2.length ? [r.g2.join('، ')] : []; } }); need = needOf(); }
  const s = Math.max(.5, Math.min(big ? 1.5 : 1.55, (yMax - y0) / need)); let y = y0 + Math.max(0, (yMax - y0 - need * s) * .5);
  for (const r of rows){
    const h = ch * s;
    if (r.label) txt(x, r.label, W / 2, y + lab * s * .7, `800 ${Math.round(32 * Math.max(s, .8))}px Tajawal`, PAL.accent, { shadow:false });
    y += lab * s;
    const c = CARD(x, X, y, w, h, 34 * s, false), [i1, i2] = await Promise.all([teamImg(r.t1), teamImg(r.t2)]), ls = h * .58;
    [[i1, r.t1, X + w * .83], [i2, r.t2, X + w * .17]].forEach(([im, n, cx]) => {
      x.save(); x.shadowColor = 'rgba(0,0,0,.18)'; x.shadowBlur = 14; x.shadowOffsetY = 5; if (im) fit(x, im, cx, y + h * .41, ls); x.restore();
      if (!im) circleImg(x, null, cx, y + h * .41, ls * .46, false, initials(String(n).replace(/^ال/, '')));
      fitTxt(x, n, cx, y + h * .9, w * .3, Math.round(32 * s), 900, c.ink, { shadow:false });
    });
    const bw = (big ? 280 : 236) * s, bh = h * .5, bx = W / 2 - bw / 2, by = y + (h - bh) / 2, tc = TBOX(x, bx, by, bw, bh, 26 * s);
    const digits = /^[\d\s:-]+$/.test(r.center);
    if (digits) txt(x, r.center, W / 2, by + bh * .72, `700 ${Math.round(bh * .62)}px "Chakra Petch"`, tc, { shadow:false, dir:'ltr' });
    else fitTxt(x, r.center, W / 2, by + bh * .66, bw - 24, Math.round(bh * .42), 900, tc, { shadow:false });
    if (r.sub) txt(x, r.sub, W / 2, y + h * .93, `800 ${Math.round(22 * s)}px Tajawal`, c.sub, { shadow:false });
    y += h + 12 * s;
    if (r.g1){ const col = (list, cx) => list.forEach((g, j) => fitTxt(x, '⚽ ' + g, cx, y + (j + .75) * gl * s, w * .46, Math.round(30 * Math.min(Math.max(s, .85), 1.25)), 800, PAL.fg, { shadow:false })); col(r.g1, X + w * .76); col(r.g2, X + w * .24); y += Math.max(r.g1.length, r.g2.length) * gl * s; }
    y += gap * s;
  }
  return y;
}
async function drawRound(x, W, H){
  const d = S.dz, list = siteFx().filter(f => dateOnly(f.date) === d.day), foot = ST() === 'murtqa' ? 170 : 120;
  BG(x, W, H); await header(x, W, 40, d.rtitle || 'المباريات القادمة', '');
  if (!list.length){ txt(x, 'لا توجد مواعيد — أضفها من خانة القادمة', W / 2, H / 2, '800 40px Tajawal', PAL.fg); return footer(x, W, H); }
  let y = 352; txt(x, dayLabel(d.day), W / 2, y, '800 38px Tajawal', PAL.accent, { shadow:false }); y += 34;
  const venues = [...new Set(list.map(f => f.venue).filter(Boolean))]; if (venues.length === 1){ txt(x, '📍 ' + venues[0], W / 2, y + 16, '700 28px Tajawal', PAL.sub, { shadow:false }); y += 40; }
  const v = d.photo.split('|'), ph = d.photo ? await playerImg(v.slice(1).join('|'), v[0]) : null, rowsNeed = list.length * 300;
  if (ph && H - foot - y - 40 > rowsNeed + 330){
    const pw = 660, phh = 330, px = W / 2 - pw / 2, py = y + 30;
    if (ST() === 'murtqa'){ x.save(); rr(x, px - 8, py - 8, pw + 16, phh + 16, 46); x.fillStyle = '#ffffff'; x.fill(); x.restore(); }
    TBOX(x, px, py, pw, phh, 40); x.save(); rr(x, px, py, pw, phh, 40); x.clip(); const sc = Math.max(pw / ph.width, phh / ph.height); x.drawImage(ph, W / 2 - ph.width * sc / 2, py + phh - ph.height * sc, ph.width * sc, ph.height * sc); x.restore();
    y = py + phh + 20;
  }
  await matchRows(x, W, list.map((f, i) => ({ t1:f.t1, t2:f.t2, label: list.length > 1 ? 'المباراة ' + ORD[i] : '', center: f.noTime ? 'VS' : timeOf(f.date) })), y + 20, H - foot - 10, list.length === 1);
  return footer(x, W, H);
}
async function drawResults(x, W, H){
  const d = S.dz, list = finished().filter(m => dateOnly(m.date) === d.rday).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  BG(x, W, H); await header(x, W, 40, d.xtitle || 'نتائج المباريات', '');
  if (!list.length){ txt(x, 'لا توجد نتائج بعد', W / 2, H / 2, '800 40px Tajawal', PAL.fg); return footer(x, W, H); }
  txt(x, dayLabel(d.rday), W / 2, 352, '800 36px Tajawal', PAL.accent, { shadow:false });
  const goals = goalNames;
  await matchRows(x, W, list.map((m, i) => ({ t1:m.t1, t2:m.t2, label: list.length > 1 ? 'المباراة ' + ORD[i] : '', center:`${m.s2} - ${m.s1}`, sub: m.pens ? `ترجيح ${m.pens[1]} - ${m.pens[0]}` : '', g1:goals(m, 1), g2:goals(m, 2) })), 390, H - footH(), false);
  return footer(x, W, H);
}
async function drawBank(x, W, H){
  const d = S.dz, e = eco(), names = S.cfg.order || Object.keys(S.cfg.teams);
  BG(x, W, H); await header(x, W, 40, d.btitle || 'رصيد الأندية', 'صندوق مرتقى');
  if (!e.on){ txt(x, 'نظام الأرصدة متوقف', W / 2, H / 2, '800 40px Tajawal', PAL.fg); return footer(x, W, H); }
  const last = resDays()[0], rows = names.map(n => { const L = ledger(n).filter(q => q.t && dateOnly(q.t) === last); return { n, b: balance(n), up: L.filter(q => q.a > 0).reduce((s, q) => s + q.a, 0), dn: L.filter(q => q.a < 0).reduce((s, q) => s + q.a, 0) }; }).sort((a, b) => b.b - a.b);
  const foot = footH(), y0 = 370; let legend = 160, rh = Math.min(170, (H - y0 - legend - foot) / Math.max(rows.length, 1));
  if (rh < 96){ legend = 0; rh = Math.min(170, (H - y0 - foot) / Math.max(rows.length, 1)); }
  for (let i = 0; i < rows.length; i++){
    const r = rows[i], y = y0 + i * rh, h = rh - 24, X = 80, w = W - 160, c = CARD(x, X, y, w, h, 28, i === 0), im = await teamImg(r.n);
    if (im) fit(x, im, X + w - h * .58, y + h / 2, h * .84); else circleImg(x, null, X + w - h * .58, y + h / 2, h * .38, false, initials(r.n.replace(/^ال/, '')));
    const tx = X + w - h * 1.16;
    txt(x, r.n, tx, y + h * .38, `800 ${Math.round(Math.max(h * .22, 20))}px Tajawal`, c.sub, { align:'right', shadow:false });
    txt(x, money(r.b), tx, y + h * .82, `700 ${Math.round(h * .4)}px "Chakra Petch"`, c.ink, { align:'right', dir:'ltr', shadow:false });
    const chip = (v, cx, col1, col2) => { const cw = 200, chh = h * .6, g = x.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, col1); g.addColorStop(1, col2); x.fillStyle = g; rr(x, cx, y + (h - chh) / 2, cw, chh, 16); x.fill(); txt(x, (v > 0 ? '+' : v < 0 ? '-' : '') + money(Math.abs(v)), cx + cw / 2, y + h / 2 + chh * .17, `700 ${Math.round(chh * .42)}px "Chakra Petch"`, '#ffffff', { dir:'ltr', shadow:false }); };
    chip(r.up, X + 22, '#3ddc84', '#1ea85a'); chip(r.dn, X + 236, '#ef5350', '#c62828');
  }
  const ly = y0 + rows.length * rh + 30;
  if (legend) txt(x, last ? `🟩 الربح و 🟥 الخصم في آخر جولة (${dayLabel(last)})` : '', W / 2, ly, '700 24px Tajawal', PAL.sub, { shadow:false });
  if (legend) [[`الفوز = +${money(e.win)}`, `🟨 الأصفر = -${money(e.yellow)}`], [`التعادل = +${money(e.draw)}`, `🟥 الأحمر = -${money(e.red)}`], [`الخسارة = -${money(e.loss)}`, `🟦 الأزرق = -${money(e.blue)}`]].forEach((p, i) => { txt(x, p[0], W * .72, ly + 46 + i * 36, '700 25px Tajawal', PAL.fg, { shadow:false }); txt(x, p[1], W * .28, ly + 46 + i * 36, '700 25px Tajawal', PAL.fg, { shadow:false }); });
  return footer(x, W, H);
}
function diamond(x, cx, cy, R){ x.beginPath(); x.moveTo(cx, cy - R); x.lineTo(cx + R, cy); x.lineTo(cx, cy + R); x.lineTo(cx - R, cy); x.closePath(); }
async function drawMotm(x, W, H){
  const d = S.dz, v = (d.mp || '').split('|'), team = v[0], name = v.slice(1).join('|'), s = ST(), story = H / W > 1.5, sq = H === W;
  BG(x, W, H); await header(x, W, 40, d.mtitle || 'رجل المباريات', '');
  if (!name){ txt(x, 'اختر اللاعب', W / 2, H / 2, '800 40px Tajawal', PAL.fg); return footer(x, W, H); }
  const R = story ? 330 : sq ? 210 : 270, cy = story ? 900 : sq ? 570 : 690;
  x.save(); x.lineJoin = 'round'; diamond(x, W / 2, cy, R + 40); x.lineWidth = s === 'calm' ? 3 : 9; x.strokeStyle = s === 'murtqa' ? (PAL.light ? '#0f1d33' : '#ffffff') : s === 'calm' ? PAL.hiLine : goldLux(x, cy - R, cy + R); x.stroke(); x.restore();
  x.save(); diamond(x, W / 2, cy, R); const g = x.createLinearGradient(0, cy - R, 0, cy + R);
  if (s === 'murtqa'){ g.addColorStop(0, '#2de8cc'); g.addColorStop(1, '#12b39b'); } else if (s === 'calm'){ g.addColorStop(0, PAL.light ? '#2a8f84' : '#1d4b57'); g.addColorStop(1, PAL.light ? '#1d6b63' : '#0d2533'); } else { g.addColorStop(0, '#14304c'); g.addColorStop(1, '#061322'); }
  x.fillStyle = g; x.shadowColor = PAL.shadow; x.shadowBlur = 40; x.fill(); x.shadowColor = 'transparent'; x.clip();
  const ph = await playerImg(name, team);
  if (ph){ const sc = 2 * R * .96 / ph.height; x.drawImage(ph, W / 2 - ph.width * sc / 2, cy + R - ph.height * sc, ph.width * sc, ph.height * sc); }
  else silhouette(x, W / 2, cy + R * .12, R * .78, 'rgba(255,255,255,.88)');
  x.restore();
  const pw = 620, phh = story ? 130 : 116, py = cy + R - phh * .35, px = W / 2 - pw / 2, c = CARD(x, px, py, pw, phh, phh / 2, true), im = await teamImg(team);
  if (im) fit(x, im, px + pw - phh * .55, py + phh / 2, phh * .78);
  fitTxt(x, shortName(name), px + pw - phh * 1.08, py + phh * .5, pw - phh * 1.3, Math.round(phh * .38), 900, c.ink, { align:'right', shadow:false });
  txt(x, team ? 'مجموعة ' + team : '', px + pw - phh * 1.08, py + phh * .82, `700 ${Math.round(phh * .22)}px Tajawal`, c.sub, { align:'right', shadow:false });
  const st = playerStats().find(q => q.name === name) || { g:0, mp:0 };
  if (py + phh + 80 < H - 120) txt(x, `⚽ ${st.g} هدف • 🏟️ ${st.mp} مباراة`, W / 2, py + phh + 66, '800 30px Tajawal', PAL.sub, { shadow:false });
  return footer(x, W, H);
}
async function drawNotice(x, W, H){
  const d = S.dz, v = (d.np || '').split('|'), team = v[0], name = v.slice(1).join('|'), s = ST(), story = H / W > 1.5, sq = H === W;
  const col = { yellow:['#ffe94d', '#e0bb00'], red:['#ff6b6b', '#c62828'], blue:['#5aa9ff', '#1f5fc9'], none:['#2de8cc', '#12b39b'] }[d.card] || ['#2de8cc', '#12b39b'];
  if (s === 'murtqa'){
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; for (let i = 0; i < 22; i++){ x.beginPath(); x.arc(W * 1.15, H * .55, 300 + i * 46, Math.PI * .55, Math.PI * 1.45); x.stroke(); } x.restore();
  } else BG(x, W, H);
  const X = 100, w = W - 200, phH = story ? 560 : sq ? 300 : 440, nl = Math.min(wrapLines(x, d.ntext != null ? d.ntext : noticeText(), w - 120, story ? '700 42px Tajawal' : '700 36px Tajawal').length, sq ? 4 : 7), est = phH + 200 + nl * (story ? 66 : 56);
  const top = Math.max(story ? 250 : sq ? 60 : 110, Math.round((H - est) / 2 - (s === 'murtqa' ? 60 : 20)));
  if (s !== 'murtqa'){ const lg = await loadImg(PAL.light && A.leagueDark ? A.leagueDark : A.league); if (top > 230) fit(x, lg, W / 2, top - 110, 110); }
  // photo panel
  x.save(); rr(x, X, top, w, phH + 60, 50); x.clip(); const pg = x.createLinearGradient(0, top, 0, top + phH); pg.addColorStop(0, s === 'calm' ? (PAL.light ? '#24475a' : '#163445') : '#13233f'); pg.addColorStop(1, s === 'calm' ? '#0b1c27' : '#0b1526'); x.fillStyle = pg; x.fillRect(X, top, w, phH + 60);
  const ph = name ? await playerImg(name, team) : null;
  if (ph){ const sc = phH * .98 / ph.height; x.drawImage(ph, W / 2 - ph.width * sc / 2, top + phH + 10 - ph.height * sc, ph.width * sc, ph.height * sc); }
  else { const im = team ? await teamImg(team) : null; if (im) { x.globalAlpha = .9; fit(x, im, W / 2 + 120, top + phH / 2, phH * .6); x.globalAlpha = 1; } }
  x.restore();
  if (d.card !== 'none'){ x.save(); x.translate(ph ? X + 110 : W / 2 - 150, top + phH / 2); x.rotate(-.2); const cw = phH * .26, chh = cw * 1.38, g = x.createLinearGradient(0, -chh / 2, 0, chh / 2); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 30; x.shadowOffsetY = 12; rr(x, -cw / 2, -chh / 2, cw, chh, 14); x.fillStyle = g; x.fill(); x.restore(); }
  // text card
  const font = story ? '700 42px Tajawal' : '700 36px Tajawal', lh = story ? 66 : 56;
  const lines = wrapLines(x, d.ntext != null ? d.ntext : noticeText(), w - 120, font).slice(0, sq ? 4 : 7), ch = 150 + lines.length * lh + 50, cy = Math.min(top + phH, H - ch - (s === 'murtqa' ? 190 : 110));
  let c; if (s === 'murtqa'){ x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 30; rr(x, X, cy, w, ch, 50); x.fillStyle = '#ffffff'; x.fill(); x.restore(); c = { ink:'#0f1d33', sub:'#5b6b82' }; } else { x.save(); x.shadowColor = PAL.shadow; x.shadowBlur = 30; rr(x, X, cy, w, ch, 50); x.fillStyle = PAL.light ? '#fbf8f1' : '#0c1a2c'; x.fill(); x.restore(); c = CARD(x, X, cy, w, ch, 50, true); }
  fitTxt(x, d.ntitle || 'اللجنة الرياضية', W / 2, cy + 110, w - 80, story ? 76 : 64, 900, c.ink, { shadow:false });
  lines.forEach((l, i) => txt(x, l, W / 2, cy + 110 + 30 + (i + 1) * lh, font, s === 'murtqa' ? '#2b3a50' : c.ink, { shadow:false }));
  if (s === 'murtqa'){ const lg = await loadImg(A.leagueWhite || A.league); fit(x, lg, W / 2, H - 110, story ? 130 : 96); return; }
  return footer(x, W, H);
}
async function drawDuties(x, W, H){
  const d = S.dz, story = H / W > 1.5, sq = H === W;
  BG(x, W, H); await header(x, W, 40, 'مهام المجموعات', '');
  const n = d.duties.length, top = 350, bot = H - footH(), rh = Math.min(story ? 250 : 210, (bot - top) / Math.max(n, 1)), h = rh - (rh < 180 ? 22 : 40), w = 780, y0 = top + Math.max(0, (bot - top - n * rh) / 2) + (rh - h) / 2;
  for (let i = 0; i < n; i++){
    const [duty, team] = d.duties[i], y = y0 + i * rh, X = i % 2 ? 140 : 160, c = CARD(x, X, y, w, h, 34, false), b = h - 20, logoRight = i % 2 === 1, bx = logoRight ? X + w - b - 10 : X + 10;
    TBOX(x, bx, y + 10, b, b, 26); const im = await teamImg(team); if (im) fit(x, im, bx + b / 2, y + 10 + b / 2, b * .82);
    const cx = logoRight ? X + (w - b - 10) / 2 : X + b + 10 + (w - b - 10) / 2;
    fitTxt(x, 'مجموعة ' + duty, cx, y + h * .5, w - b - 60, Math.round(h * .3), 900, c.ink, { shadow:false });
    fitTxt(x, 'مجموعة ' + team, cx, y + h * .82, w - b - 60, Math.round(h * .19), 700, c.sub, { shadow:false });
  }
  return footer(x, W, H);
}
async function drawVsPlain(x, W, H, v){
  const story = H / W > 1.5, sq = H === W, st = ST(), L = PAL.light;
  BG(x, W, H); await header(x, W, 40, v.head || 'المباراة القادمة', S.tour && S.tour !== 'دوري مرتقى الاحترافي' ? S.tour : '');
  const [i1, i2] = await Promise.all([teamImg(v.t1), teamImg(v.t2)]), d = new Date(v.day + 'T' + (v.time || '00:00')), ok = v.day && !isNaN(d);
  const top = 340, bot = H - footH(), box = story ? 290 : sq ? 220 : 270, nameH = story ? 96 : 76, gap = story ? 64 : sq ? 30 : 44, dateH = story ? 160 : sq ? 120 : 136;
  const cmpOn = v.cmp && !sq, rh = story ? 92 : 66, cmpH = cmpOn ? 3 * rh : 0, venH = v.venue ? (story ? 64 : 50) : 0;
  const need = box + nameH + gap + dateH + venH + (cmpOn ? gap + cmpH : 0);
  let y = top + Math.max(0, (bot - top - need) / 2);
  const mid = y + box / 2, X1 = W * .75, X2 = W * .25;
  let c1 = (teamInfo(v.t1) || {}).color || '#24e7cf', c2 = (teamInfo(v.t2) || {}).color || '#f5c95c'; if (c1.toLowerCase() === c2.toLowerCase()) c2 = '#f5c95c';
  [[i1, v.t1, X1, c1], [i2, v.t2, X2, c2]].forEach(([im, n, cx, c]) => {
    const R = box * .56, hl = x.createRadialGradient(cx, mid, R * .4, cx, mid, R * 1.6); hl.addColorStop(0, mixC(c, '#ffffff', .3, L ? .45 : .4)); hl.addColorStop(1, mixC(c, '#ffffff', .3, 0)); x.fillStyle = hl; x.beginPath(); x.arc(cx, mid, R * 1.6, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(cx, mid, R, 0, 7);
    if (st === 'murtqa'){ x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = 30; x.shadowOffsetY = 12; x.fillStyle = '#ffffff'; x.fill(); x.shadowColor = 'transparent'; x.lineWidth = 9; x.strokeStyle = '#22e3c6'; x.stroke(); }
    else { x.fillStyle = L ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.04)'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = PAL.hiLine; x.stroke(); x.beginPath(); x.arc(cx, mid, R + 14, 0, 7); x.lineWidth = 1; x.stroke(); }
    x.restore();
    x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 16; x.shadowOffsetY = 6; if (im) fit(x, im, cx, mid, box * .86); x.restore();
    if (!im) circleImg(x, null, cx, mid, R * .8, false, initials(String(n).replace(/^ال/, '')));
    fitTxt(x, n, cx, mid + box / 2 + nameH * .78, W * .4, story ? 60 : 50, 900, PAL.fg, { blur:10 });
  });
  const vr = story ? 70 : sq ? 56 : 62, tc = TBOX(x, W / 2 - vr, mid - vr, vr * 2, vr * 2, vr);
  txt(x, 'VS', W / 2, mid + vr * .36, `700 ${Math.round(vr * .95)}px "Chakra Petch"`, tc, { shadow:false, dir:'ltr' });
  y += box + nameH + gap;
  const cells = ok ? [['اليوم', d.toLocaleDateString(DLOC, { weekday:'long' })], ['التاريخ', d.toLocaleDateString(DLOC, { day:'numeric', month:'long' })], ['الوقت', v.time ? timeOf(d) : 'يُحدد لاحقًا']] : [['الموعد', 'يُحدد لاحقًا']];
  const bx = 85, bw = W - 170, c = CARD(x, bx, y, bw, dateH, 30, true);
  cells.forEach((q, i) => { const cw = bw / cells.length, X = bx + bw - cw * (i + .5); txt(x, q[0], X, y + dateH * .36, `800 ${story ? 28 : 24}px Tajawal`, c.sub, { shadow:false }); fitTxt(x, q[1], X, y + dateH * .76, cw - 36, story ? 54 : 46, 900, i === 1 || cells.length === 1 ? c.acc : c.ink, { shadow:false }); if (i){ x.fillStyle = PAL.hiLine; x.fillRect(bx + bw - cw * i - 1, y + dateH * .2, 2, dateH * .6); } });
  y += dateH;
  if (v.venue){ fitTxt(x, '📍 ' + v.venue, W / 2, y + venH * .78, W - 240, story ? 34 : 28, 800, PAL.fg, { shadow:false }); y += venH; }
  if (cmpOn){
    y += gap; const stt = standings(), ps = playerStats(), row = (n) => ({ r: stt.find(q => q.team === n) || { pts:0, gf:0 }, p: ps.filter(q => q.team === n && q.g > 0).sort((a, b) => b.g - a.g)[0] }), a = row(v.t1), b = row(v.t2);
    const lab = (p) => p ? shortName(p.name) + ' (' + p.g + ')' : '—';
    [eco().on ? ['الرصيد', money(a.r.bal), money(b.r.bal)] : ['النقاط', a.r.pts, b.r.pts], ['الأهداف', a.r.gf, b.r.gf], ['الهدّاف', lab(a.p), lab(b.p)]].forEach((q, i) => {
      const yy = y + i * rh, h = rh - 12, cc = CARD(x, 85, yy, W - 170, h, 16, false), ym = yy + h / 2, z = story ? 32 : 26;
      txt(x, q[0], W / 2, ym + z * .34, `900 ${z - 2}px Tajawal`, cc.acc, { shadow:false });
      if (typeof q[1] === 'number'){ const zz = story ? 44 : 36; txt(x, String(q[1]), W - 140, ym + zz * .35, `700 ${zz}px "Chakra Petch"`, cc.ink, { shadow:false }); txt(x, String(q[2]), 140, ym + zz * .35, `700 ${zz}px "Chakra Petch"`, cc.ink, { shadow:false }); }
      else { fitTxt(x, q[1], W * .74, ym + z * .34, W * .32, z, 800, cc.ink, { shadow:false }); fitTxt(x, q[2], W * .26, ym + z * .34, W * .32, z, 800, cc.ink, { shadow:false }); }
    });
  }
  return footer(x, W, H);
}

async function drawDesign(){
  if (!$('#cv')) return;
  const my = S.drawN = (S.drawN || 0) + 1, off = document.createElement('canvas');
  await drawBody(off);
  const c = $('#cv'); if (my !== S.drawN || !c) return;
  c.width = off.width; c.height = off.height; c.getContext('2d').drawImage(off, 0, 0);
}
async function drawBody(c){
  const [W, H] = FMT[S.fmt]; c.width = W; c.height = H;
  const x = c.getContext('2d');
  PAL = palFor();
  try{ await document.fonts.load('900 40px Tajawal'); await document.fonts.load('700 40px "Chakra Petch"'); }catch(e){}
  const tall = H / W, cy = (f) => H * f;
  const ps = playerStats(), st = standings();
  const T = S.tpl;
  if (T === 'vs') return drawVs(x, W, H);
  const NEW = { round:drawRound, results:drawResults, bank:drawBank, motm:drawMotm, notice:drawNotice, duties:drawDuties }; if (NEW[T]) return NEW[T](x, W, H);
  if (T === 'scorer' || T === 'best' || T === 'player'){
    let p, title, big, unit;
    if (T === 'scorer'){ p = ps.filter(q => q.g > 0).sort((a, b) => b.g - a.g)[0]; title = 'هدّاف البطولة'; big = p && p.g; unit = 'هدف'; }
    else if (T === 'best'){ p = bestPlayer(); title = 'أفضل لاعب'; big = p && p.g; unit = 'هدف'; }
    else { const v = ($('#d-pl') || {}).value || ''; const [t, ...n] = v.split('|'); const nm = n.join('|'); p = Object.assign({ name:nm, team:t, g:0, star:0, y:0, r:0, mp:0 }, ps.find(q => q.name === nm && q.team === t) || {}); title = 'نجم الفريق'; big = p.g; unit = 'هدف'; }
    BG(x, W, H, T === 'best' ? 'rgba(245,201,92,' : null);
    await header(x, W, 40, title, (S.tour || ''));
    if (!p){ txt(x, 'لا توجد بيانات بعد', W / 2, H / 2, '800 44px Tajawal', PAL.fg); return footer(x, W, H); }
    const top = 330, avail = H - footH() - top; let chipsOn = true, r = Math.min(W * .27, (avail - 490) / 2);
    if (r < 150){ chipsOn = false; r = Math.min(W * .27, (avail - 370) / 2); } r = Math.max(r, 90);
    const py = top + Math.max(0, (avail - 2 * r - (chipsOn ? 490 : 370)) / 2) + r;
    // halo
    const hl = x.createRadialGradient(W / 2, py, r * .6, W / 2, py, r * 1.9); hl.addColorStop(0, 'rgba(245,201,92,.35)'); hl.addColorStop(1, 'rgba(245,201,92,0)'); x.fillStyle = hl; x.beginPath(); x.arc(W / 2, py, r * 1.9, 0, Math.PI * 2); x.fill();
    circleImg(x, await playerImg(p.name, p.team), W / 2, py, r, true, PERSON);
    const tl = await teamImg(p.team); if (tl){ x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 20; fit(x, tl, W / 2 + r * .78, py + r * .72, r * .62); x.restore(); }
    let y = py + r + 80;
    fitTxt(x, p.name, W / 2, y, W - 140, 64, 900, PAL.fg); y += 52;
    txt(x, p.team || '', W / 2, y, '800 36px Tajawal', PAL.accent); y += 150;
    if (big != null){ txt(x, String(big), W / 2, y, '700 130px "Chakra Petch"', gold(x, y - 120, y), { blur:40 }); txt(x, unit, W / 2, y + 48, '900 36px Tajawal', PAL.fg); y += 88; }
    const chips = [['مباريات', p.mp || 0]].concat(game().cards !== false ? [['⭐ مميز', p.star || 0]] : []).concat([['🟨', p.y || 0], ['🟥', p.r || 0]]);
    const cw = 190, gap = 18, sx = W / 2 + (chips.length * cw + (chips.length - 1) * gap) / 2;
    if (chipsOn && y + 100 < H - footH() + 10){ chips.forEach((ch, i) => { const X = sx - (i + 1) * cw - i * gap, c = CARD(x, X, y, cw, 100, 22, false);
      txt(x, String(ch[1]), X + cw / 2, y + 52, '700 44px "Chakra Petch"', c.ink, { shadow:false }); txt(x, ch[0], X + cw / 2, y + 86, '800 24px Tajawal', c.sub, { shadow:false }); }); y += 100; }
    if (T === 'best' && p.note && y + 60 < H - footH() + 20) fitTxt(x, '“' + p.note + '”', W / 2, y + 52, W - 160, 30, 700, PAL.gold, { shadow:false });
    return footer(x, W, H);
  }
  if (T === 'top5'){
    BG(x, W, H); await header(x, W, 40, 'ترتيب الهدافين', S.tour || '');
    const list = ps.filter(q => q.g > 0).sort((a, b) => b.g - a.g).slice(0, tall > 1.5 ? 7 : 5);
    if (!list.length){ txt(x, 'لا توجد أهداف مسجلة بعد', W / 2, H / 2, '800 44px Tajawal', PAL.fg); return footer(x, W, H); }
    const top = 340, bot = H - footH(), rowH = Math.min(170, (bot - top) / list.length), y0 = top + Math.max(0, (bot - top - rowH * list.length) / 2);
    for (let i = 0; i < list.length; i++){
      const p = list[i], y = y0 + i * rowH, h = rowH - 18, c = CARD(x, 70, y, W - 140, h, 28, i === 0), first = list[0].g === p.g;
      const rank = list.findIndex(q => q.g === p.g) + 1, mid = y + h / 2, z = Math.min(1, h / 130);
      txt(x, String(rank), W - 120, mid + 22 * z, `700 ${Math.round(60 * z)}px "Chakra Petch"`, first ? gold(x, mid - 30, mid + 30) : c.acc, { shadow:false });
      circleImg(x, await playerImg(p.name, p.team), W - 240, mid, h * .38, first, PERSON);
      const tl = await teamImg(p.team); if (tl) fit(x, tl, W - 330 - h * .2, mid + h * .2, h * .3);
      fitTxt(x, p.name, W - 320, mid - 4 * z, W - 640, Math.round(40 * z), 900, c.ink, { align:'right', shadow:false });
      txt(x, p.team, W - 320 - h * .52, mid + 38 * z, `800 ${Math.round(26 * z)}px Tajawal`, c.sub, { align:'right', shadow:false });
      txt(x, String(p.g), 190, mid + 24 * z, `700 ${Math.round(72 * z)}px "Chakra Petch"`, first ? gold(x, mid - 40, mid + 30) : c.ink, { shadow:false });
      txt(x, 'هدف', 110, mid + 14 * z, `800 ${Math.round(24 * z)}px Tajawal`, c.sub, { shadow:false });
    }
    return footer(x, W, H);
  }
  if (T === 'team'){
    const n = ($('#d-tm') || {}).value || (S.cfg.order || [])[0]; const t = teamInfo(n) || { players:[] }; const r = teamRecord(n), rk = st.findIndex(q => q.team === n) + 1;
    BG(x, W, H, null);
    const tl = await teamImg(n), sqr = H === W, ly = tall > 1.5 ? 330 : sqr ? 200 : 250, lsz = sqr ? 230 : 300;
    const hl = x.createRadialGradient(W / 2, ly, 20, W / 2, ly, 260); hl.addColorStop(0, (t.color || '#24e7cf') + '88'); hl.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = hl; x.fillRect(0, 0, W, ly + 300);
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 40; x.shadowOffsetY = 20; if (tl) fit(x, tl, W / 2, ly, lsz); else circleImg(x, null, W / 2, ly, lsz * .45, true, initials(String(n).replace(/^ال/, ''))); x.restore();
    let y = ly + lsz * .7; txt(x, n, W / 2, y, '900 78px Tajawal', gold(x, y - 70, y), { blur:30 }); y += 56;
    fitTxt(x, `المركز ${rk || '-'} • ${r.pts} نقطة • فوز ${r.w} • تعادل ${r.d} • خسارة ${r.l} • أهداف ${r.gf}`, W / 2, y, W - 140, 30, 800, PAL.accent); y += 34;
    const pl = (t.players || []).slice(0, 20), room = H - footH() - y - 20; let cols = 3, cw, rad, rh;
    for (cols = pl.length > 9 ? 4 : 3; cols <= 6; cols++){ cw = (W - 160) / cols; rad = Math.min(62, cw * .26); rh = rad * 2 + 80; if (Math.ceil(pl.length / cols) * rh <= room) break; }
    if (cols > 6){ cols = 6; cw = (W - 160) / cols; rh = room / Math.ceil(pl.length / cols); rad = Math.max(24, Math.min(cw * .26, (rh - 70) / 2)); }
    for (let i = 0; i < pl.length; i++){
      const col = i % cols, row = Math.floor(i / cols), X = W - 80 - cw * (col + .5), Y = y + 30 + row * rh + rad;
      if (Y + rad + 50 > H - footH() + 30) break;
      circleImg(x, await playerImg(pl[i].name, n), X, Y, rad, false, PERSON);
      if (pl[i].num){ const nr = Math.max(14, rad * .36); x.fillStyle = PAL.gold; x.beginPath(); x.arc(X + rad * .75, Y - rad * .75, nr, 0, Math.PI * 2); x.fill(); txt(x, String(pl[i].num), X + rad * .75, Y - rad * .75 + nr * .4, `700 ${Math.round(nr * 1.1)}px "Chakra Petch"`, '#2a1c00', { shadow:false }); }
      fitTxt(x, shortName(pl[i].name), X, Y + rad + 38, cw - 12, rad > 40 ? 26 : 22, 800, PAL.fg, { shadow:false });
    }
    return footer(x, W, H);
  }
  if (T === 'result'){
    let t1, t2, line1, line2, m = null;
    { m = S.matches.find(y => y.id === ($('#d-m') || {}).value) || matchesF()[0]; if (!m){ BG(x, W, H); txt(x, 'لا توجد مباريات', W / 2, H / 2, '800 44px Tajawal', PAL.fg); return; } t1 = m.t1; t2 = m.t2; line1 = dateKey(m.date); line2 = m.tournament || ''; }
    BG(x, W, H, null);
    await header(x, W, 40, m.status === 'finished' ? 'النتيجة النهائية' : 'مباشر الآن', '');
    const sqr = H === W, midY = tall > 1.5 ? H * .38 : sqr ? H * .44 : H * .43, box = sqr ? W * .21 : Math.min(290, W * .27);
    const [i1, i2] = await Promise.all([teamImg(t1), teamImg(t2)]);
    // diagonal split glow
    const c1 = (teamInfo(t1) || {}).color || '#24e7cf', c2 = (teamInfo(t2) || {}).color || PAL.gold;
    const g1 = x.createRadialGradient(W * .75, midY, 10, W * .75, midY, 420); g1.addColorStop(0, c1 + '66'); g1.addColorStop(1, c1 + '00'); x.fillStyle = g1; x.fillRect(0, 0, W, H);
    const g2 = x.createRadialGradient(W * .25, midY, 10, W * .25, midY, 420); g2.addColorStop(0, c2 + '66'); g2.addColorStop(1, c2 + '00'); x.fillStyle = g2; x.fillRect(0, 0, W, H);
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 40; x.shadowOffsetY = 18; fit(x, i1, W * .8, midY, box); fit(x, i2, W * .2, midY, box); x.restore();
    txt(x, t1, W * .8, midY + box / 2 + 70, '900 52px Tajawal', PAL.fg, { max:W * .34 }); txt(x, t2, W * .2, midY + box / 2 + 70, '900 52px Tajawal', PAL.fg, { max:W * .34 });
    { txt(x, `${m.s2} - ${m.s1}`, W / 2, midY + 50, '700 124px "Chakra Petch"', PAL.fg, { blur:40, dir:'ltr' });
      if (m.pens) txt(x, `ترجيح ${m.pens[0]} - ${m.pens[1]}`, W / 2, midY + 110, '800 32px Tajawal', PAL.gold); }
    let y = midY + box / 2 + (sqr ? 135 : 150);
    txt(x, line1, W / 2, y, '800 40px Tajawal', PAL.gold); y += 50; if (line2 && line2 !== 'دوري مرتقى الاحترافي'){ txt(x, line2, W / 2, y, '700 30px Tajawal', PAL.sub); y += 40; }
    { y += 30; const g1 = goalNames(m, 1), g2 = goalNames(m, 2), room = H - footH() - y, n = Math.max(g1.length, g2.length);
      let lh = 46, z = 30; if (n * lh > room){ lh = 38; z = 26; }
      const col = (list, X) => { let L = list; if (L.length * lh > room) L = wrapLines(x, L.join('، '), W * .4, `800 ${z}px Tajawal`); L.slice(0, Math.max(1, Math.floor(room / lh))).forEach((g, j) => fitTxt(x, (j === 0 || list.length * lh <= room ? '⚽ ' : '') + g, X, y + j * lh + z, W * .44, z, 800, PAL.fg, { shadow:false })); };
      col(g1, W * .75); col(g2, W * .25);
    }
    return footer(x, W, H);
  }
  if (T === 'transfer'){
    const t = transfers().find(q => q.id === ($('#d-tr') || {}).value) || transfers().slice(-1)[0];
    BG(x, W, H, 'rgba(245,201,92,'); await header(x, W, 40, 'انتقال لاعب', 'لمباراة واحدة');
    if (!t){ txt(x, 'لا توجد انتقالات بعد', W / 2, H / 2, '800 44px Tajawal', PAL.fg); return footer(x, W, H); }
    const G = S.fmt === 'story' ? { r:230, p:660, n:1000, l:1220, b:210, c:1500, m:1640 } : S.fmt === 'square' ? { r:106, p:436, n:624, l:738, b:120, c:884, m:958 } : { r:170, p:510, n:768, l:932, b:170, c:1130, m:1218 };
    const hl = x.createRadialGradient(W / 2, G.p, G.r * .6, W / 2, G.p, G.r * 1.9); hl.addColorStop(0, 'rgba(245,201,92,.35)'); hl.addColorStop(1, 'rgba(245,201,92,0)'); x.fillStyle = hl; x.beginPath(); x.arc(W / 2, G.p, G.r * 1.9, 0, Math.PI * 2); x.fill();
    circleImg(x, await playerImg(t.player, t.from), W / 2, G.p, G.r, true, PERSON);
    txt(x, t.player, W / 2, G.n, '900 64px Tajawal', PAL.fg, { max:W - 140 });
    const side = async (n, X) => { const im = n ? await teamImg(n) : null; if (im){ x.save(); x.shadowColor = PAL.shadow; x.shadowBlur = 24; fit(x, im, X, G.l, G.b); x.restore(); } else circleImg(x, null, X, G.l, G.b / 2, false, n ? initials(n.replace(/^ال/, '')) : '؟'); txt(x, n || NOTEAM, X, G.l + G.b / 2 + 46, '900 36px Tajawal', PAL.fg, { max:W * .34 }); };
    await side(t.from, W * .8); await side(t.to, W * .2);
    // arrow from the old team (right) to the new one (left)
    const ag = x.createLinearGradient(W * .64, 0, W * .36, 0); ag.addColorStop(0, 'rgba(245,201,92,.15)'); ag.addColorStop(1, PAL.gold); x.strokeStyle = ag; x.lineWidth = 14; x.lineCap = 'round'; x.beginPath(); x.moveTo(W * .64, G.l); x.lineTo(W * .38, G.l); x.stroke();
    x.fillStyle = PAL.gold; x.beginPath(); x.moveTo(W * .345, G.l); x.lineTo(W * .395, G.l - 34); x.lineTo(W * .395, G.l + 34); x.closePath(); x.fill();
    txt(x, t.price ? money(t.price) : 'مجانًا', W / 2, G.c, t.price ? '700 92px "Chakra Petch"' : '900 72px Tajawal', gold(x, G.c - 80, G.c), { blur:30 });
    txt(x, trWhen(t), W / 2, G.m, '800 32px Tajawal', PAL.accent, { max:W - 140 });
    return footer(x, W, H);
  }
  if (T === 'leader') return drawLeader(x, W, H);
  if (T === 'awards') return drawAwards(x, W, H);
  if (T === 'table'){
    const byP = eco().on && S.dzRank === 'pts', st = standings(byP ? 'pts' : '');
    BG(x, W, H); await header(x, W, 40, byP ? 'الترتيب بالنقاط' : eco().on ? 'الترتيب بالرصيد' : 'جدول الترتيب', S.tour || '');
    const rows = st.slice(0, 10), top = 400, bot = H - footH() - 50, rowH = Math.min(124, (bot - top) / Math.max(rows.length, 1));
    const on = eco().on, COLS = on ? [['لعب', 590], ['فوز', 520], ['تعادل', 450], ['خسارة', 380], ['النقاط', 305], ['الرصيد', 150]] : [['لعب', 560], ['فوز', 480], ['تعادل', 400], ['خسارة', 320], ['الفارق', 225], ['النقاط', 120]];
    COLS.forEach(([l, X]) => txt(x, l, X, top - 16, '800 21px Tajawal', PAL.sub, { shadow:false }));
    for (let i = 0; i < rows.length; i++){
      const r = rows[i], y = top + i * rowH, h = rowH - 14, c = CARD(x, 60, y, W - 120, h, 22, i === 0), mid = y + h / 2, z = Math.min(1, h / 96);
      txt(x, String(i + 1), W - 100, mid + 16 * z, `700 ${Math.round(46 * z)}px "Chakra Petch"`, i === 0 ? gold(x, mid - 24, mid + 24) : c.acc, { shadow:false });
      const im = await teamImg(r.team); if (im) fit(x, im, W - 190, mid, h * .7);
      fitTxt(x, r.team, W - 250, mid + 13 * z, W - 250 - (on ? 650 : 620), Math.round(38 * z), 900, c.ink, { align:'right', shadow:false });
      [r.p, r.w, r.d, r.l].forEach((v, k) => txt(x, String(v), COLS[k][1], mid + 13 * z, `700 ${Math.round(36 * z)}px "Chakra Petch"`, c.ink, { shadow:false }));
      if (on){ txt(x, String(r.pts), 305, mid + 13 * z, `700 ${Math.round(36 * z)}px "Chakra Petch"`, c.ink, { shadow:false }); txt(x, money(r.bal), 150, mid + 15 * z, `700 ${Math.round(38 * z)}px "Chakra Petch"`, i === 0 ? gold(x, mid - 24, mid + 24) : c.acc, { shadow:false, dir:'ltr' }); continue; }
      txt(x, (r.gf - r.ga > 0 ? '+' : '') + (r.gf - r.ga), 225, mid + 13 * z, `700 ${Math.round(36 * z)}px "Chakra Petch"`, c.ink, { shadow:false, dir:'ltr' });
      txt(x, String(r.pts), 120, mid + 18 * z, `700 ${Math.round(50 * z)}px "Chakra Petch"`, i === 0 ? gold(x, mid - 24, mid + 24) : c.acc, { shadow:false });
    }
    const P = pts(); txt(x, byP ? `الفوز ${P.w} • التعادل ${P.d} • الخسارة ${P.l} — بطل الدوري يتحدد بالرصيد` : on ? 'الترتيب حسب الرصيد — أعلى رصيد هو بطل الدوري' : `النقاط: الفوز ${P.w} • التعادل ${P.d} • الخسارة ${P.l}`, W / 2, top + rows.length * rowH + 30, '700 26px Tajawal', PAL.faint, { shadow:false });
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


/* ================= extras: suspensions, schedule, votes, auctions, bulk photos, ready designs, video ================= */
const suspList = () => (S.cfg && S.cfg.suspended) || [];
const warnList = () => (S.cfg && S.cfg.cardWarn) || [];
const suspOf = (n) => suspList().find(x => x.name === n);
const fxText = (id) => { const f = id && S.fixtures.find(x => x.id === id); return f ? `${f.t1} × ${f.t2} — ${dateKey(f.date)}` : 'المباراة القادمة للفريق'; };

/* ---- after every view: suspension badges + the vote banner ---- */
const _render = render;
render = function(){
  _render();
  try{ $$('#view [data-pl], #sheet [data-pl]').forEach(b => { if (suspOf(b.dataset.pl) && !b.querySelector('.susp')) b.insertAdjacentHTML('beforeend', '<span class="susp">⛔ موقوف</span>'); }); }catch(e){}
  voteBar();
};

/* ---- fixtures: who is suspended + league schedule generator ---- */
const _vFixtures = vFixtures;
vFixtures = function(){
  _vFixtures();
  const s = suspList(), w = warnList();
  if (s.length || w.length) $('#view').insertAdjacentHTML('afterbegin', `<div class="card-box sus-box">${s.length ? `<h4>⛔ موقوفون عن مباراة فريقهم القادمة</h4>${s.map(x => `<div class="row"><b>${esc(x.name)}</b><span class="note">${esc(x.team)} • ${esc(x.why)}${x.left > 1 ? ` • ${x.left} مباريات` : ''}</span></div>`).join('')}` : ''}
    ${w.length ? `<h4 style="margin-top:${s.length ? 12 : 0}px">⚠️ عليهم إنذار (البطاقة القادمة = إيقاف)</h4><div class="note">${w.map(x => esc(x.name) + ' (' + esc(x.team) + ')').join(' • ')}</div>` : ''}</div>`);
  const af = $('#add-f'); if (af && !$('#gen-f')){ af.insertAdjacentHTML('beforebegin', '<button class="btn sm" id="gen-f">🗓️ جدول الدوري</button>'); $('#gen-f').onclick = genSchedule; }
};
function genSchedule(){
  const names = teamNames().filter(n => !(teamInfo(n) || {}).custom), next = new Date(); next.setDate(next.getDate() + ((4 - next.getDay() + 7) % 7));
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">🗓️ إنشاء جدول الدوري</h2><button class="x" data-close>✕</button></div>
    <p class="note" style="margin-top:0">كل فريق يلعب مع كل الفرق. تتوزع المهام تلقائيًا بحيث يمر كل فريق على الأربع قبل أن تتكرر عليه مهمة.</p>
    <div class="fld"><label>الفرق</label><div class="opts">${names.map(n => `<label class="row"><input type="checkbox" data-gt="${esc(n)}" checked> ${esc(n)}</label>`).join('')}</div></div>
    <div class="grid2"><div class="fld"><label>تاريخ أول جولة</label><input type="date" id="g-d" value="${dateOnly(next)}"></div><div class="fld"><label>كل كم يوم جولة</label><input id="g-e" type="number" min="1" value="7"></div></div>
    <div class="grid2"><div class="fld"><label>أوقات المباريات في اليوم</label><input id="g-t" value="16:00، 16:30" dir="ltr"></div><div class="fld"><label>البطولة</label><input id="g-tour" value="دوري مرتقى الاحترافي"></div></div>
    <label class="row"><input type="checkbox" id="g-2"> ذهاب وإياب (دورين)</label>
    <label class="row"><input type="checkbox" id="g-du" checked> توزيع المهام:</label><input id="g-dn" value="${DUTIES.join('، ')}">
    <label class="row"><input type="checkbox" id="g-rp"> احذف المواعيد القادمة الحالية واستبدلها</label>
    <div id="g-prev" class="raw" style="margin-top:10px;max-height:260px;overflow:auto"></div>
    <div class="acts"><button class="btn gold" id="g-ok">💾 حفظ الجدول</button><button class="btn" data-close>إلغاء</button></div>`);
  const kept = () => { const played = new Set(S.matches.map(m => m.fixture).filter(Boolean)); return $('#g-rp', sh).checked ? S.fixtures.filter(f => (f.site && f.site !== S.site) || played.has(f.id) || fxEnd(f) <= Date.now()) : S.fixtures; };
  const build = () => {
    const T = $$('[data-gt]', sh).filter(i => i.checked).map(i => i.dataset.gt); if (T.length < 2) return [];
    const times = $('#g-t', sh).value.split(/[,،\s]+/).filter(v => /^\d{1,2}:\d{2}$/.test(v)), every = Math.max(1, +$('#g-e', sh).value || 7), duties = $('#g-dn', sh).value.split(/[,،]/).map(v => v.trim()).filter(Boolean);
    const arr = T.slice(); if (arr.length % 2) arr.push(null);
    const n = arr.length, rounds = [];
    for (let r = 0; r < n - 1; r++){ const pr = []; for (let i = 0; i < n / 2; i++){ const a = arr[i], b = arr[n - 1 - i]; if (a && b) pr.push(r % 2 ? [b, a] : [a, b]); } rounds.push(pr); arr.splice(1, 0, arr.pop()); }
    if ($('#g-2', sh).checked) rounds.push(...rounds.map(pr => pr.map(([a, b]) => [b, a])));
    const out = []; let day = new Date($('#g-d', sh).value + 'T12:00');
    rounds.forEach((pr, r) => {
      pr.forEach(([a, b], i) => {
        let tm = times[i] || times[times.length - 1] || '16:00'; if (!times[i] && times.length){ const [h, m] = tm.split(':').map(Number), add = (i - times.length + 1) * 30; tm = `${String(h + Math.floor((m + add) / 60)).padStart(2, '0')}:${String((m + add) % 60).padStart(2, '0')}`; }
        const d = new Date(dateOnly(day) + 'T' + tm.padStart(5, '0'));
        out.push({ id:'f' + (Date.now() + out.length), site:S.site, date:d.toISOString(), noTime:false, t1:a, t2:b, tournament:$('#g-tour', sh).value.trim(), program:'', venue:'', note:[`الجولة ${r + 1}`, `المباراة ${ORD[i] || i + 1}`].join(' • ') });
      });
      day = new Date(day.getTime() + every * 864e5);
    });
    if (!$('#g-du', sh).checked) return out;
    const ids = new Set(out.map(f => f.id)); return autoDuties(kept().concat(out), { days:out.map(f => dateOnly(f.date)), duties }).filter(f => ids.has(f.id));
  };
  const prev = () => { const l = build(); $('#g-prev', sh).innerHTML = l.length ? l.map(f => `<div><span>${esc(f.t1)} × ${esc(f.t2)} <small>${esc(f.note)}</small></span><span>${esc(dateKey(f.date))} ${esc(timeOf(f.date))}</span></div>`).join('') : 'اختر فريقين على الأقل'; };
  $$('input', sh).forEach(i => { i.oninput = prev; i.onchange = prev; }); prev();
  $('#g-ok', sh).onclick = async () => { const l = build(); if (!l.length){ toast('اختر فريقين على الأقل'); return; }
    const keep = kept(); closeSheet(); await saveFixtures(keep.concat(l), true); };
}

/* ---- player page: suspension, all matches, share link ---- */
const _openPlayer = openPlayer;
openPlayer = function(name, team){
  _openPlayer(name, team);
  const sh = $('#sheet2'), s = suspOf(name), w = warnList().find(x => x.name === name);
  const ms = finished().filter(m => (m.events || []).some(e => e.player === name) || [m.t1, m.t2].includes(team)).slice(0, 12);
  const info = sh.querySelector('.info');
  if (info) info.insertAdjacentHTML('afterend', `${s ? `<div class="loan" style="text-align:center">⛔ موقوف عن المباراة القادمة — ${esc(s.why)}</div>` : w ? `<div class="loan" style="text-align:center">⚠️ عليه إنذار: البطاقة الصفراء القادمة تعني إيقاف</div>` : ''}
    ${ms.length ? `<div class="raw" style="text-align:right;margin-bottom:10px">${ms.map(m => { const me = m.t1 === team ? 1 : 2, a = me === 1 ? m.s1 : m.s2, b = me === 1 ? m.s2 : m.s1, ev = (m.events || []).filter(e => e.player === name).map(e => ICON[e.type] || '•').join(' ');
      return `<div><span>${a > b ? '🟢' : a < b ? '🔴' : '⚪'} ${esc(m.t1)} ${m.s1}-${m.s2} ${esc(m.t2)} ${ev}</span><span>${esc(new Date(m.date).toLocaleDateString(DLOC))}</span></div>`; }).join('')}</div>` : ''}`);
  const row = sh.querySelector('.row:last-child'); if (row){ row.insertAdjacentHTML('afterbegin', '<button class="btn teal" id="op-share">🔗 مشاركة</button>');
    $('#op-share', sh).onclick = () => shareLink((FIXED ? '#player/' : '#' + S.site + '/player/') + encodeURIComponent(team || '') + '/' + encodeURIComponent(name), name); }
};
async function shareLink(hash, title){
  const url = location.origin + location.pathname + location.search.replace(/[?&]standalone=1/, '') + hash;
  try{ if (navigator.share){ await navigator.share({ title:'دوري مرتقى — ' + title, url }); return; } }catch(e){ return; }
  try{ await navigator.clipboard.writeText(url); toast('✓ تم نسخ الرابط'); }catch(e){ prompt('انسخ الرابط', url); }
}

/* ---- audience vote for the man of the match ---- */
const devId = () => { let d = ''; try{ d = localStorage.getItem('mlog-dev') || ''; if (!d){ d = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('mlog-dev', d); } }catch(e){ d = 'x' + Math.random().toString(36).slice(2, 14); } return d; };
async function loadVote(){ try{ S.vote = await api('vote?site=' + encodeURIComponent(S.site)); }catch(e){ S.vote = null; } voteBar(); }
const _load = load;
load = async function(){ await _load(); loadVote(); };
function voteBar(){
  let bar = $('#vote-bar'); if (!bar){ $('#view').insertAdjacentHTML('beforebegin', '<div id="vote-bar"></div>'); bar = $('#vote-bar'); }
  const v = S.vote && S.vote.open && S.vote.vote;
  bar.innerHTML = v ? `<button class="vote-bar" id="vb-go"><span>🗳️ التصويت مفتوح: رجل مباراة <b>${esc(v.t1)} × ${esc(v.t2)}</b></span><b class="go">صوّت الآن</b></button>` : '';
  const b = $('#vb-go'); if (b) b.onclick = openVote;
}
async function openVote(){
  await loadVote(); const j = S.vote || {}, v = j.vote;
  if (!v){ toast('لا يوجد تصويت مفتوح الآن'); return; }
  let mine = ''; try{ mine = localStorage.getItem('mlog-voted-' + v.match) || ''; }catch(e){}
  const res = (c, total) => { const rows = Object.entries(c).sort((a, b) => b[1] - a[1]); return rows.length ? rows.map(([p, n], i) => `<div class="vres ${p === mine ? 'me' : ''}"><span>${i === 0 ? '🏆 ' : ''}${esc(p)}</span><i style="width:${Math.round(n / Math.max(total, 1) * 100)}%"></i><b>${Math.round(n / Math.max(total, 1) * 100)}%</b></div>`).join('') + `<p class="note" style="text-align:center">${total} صوت</p>` : '<p class="note">لا توجد أصوات بعد</p>'; };
  const players = (t) => ((teamInfo(t) || {}).players || []).filter(p => !suspOf(p.name));
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">🗳️ رجل المباراة</h2><button class="x" data-close>✕</button></div>
    <div class="note" style="text-align:center;margin-bottom:10px">${esc(v.t1)} × ${esc(v.t2)}${j.open ? ` • يُغلق ${esc(new Date(v.until).toLocaleTimeString(LOC, { hour:'numeric', minute:'2-digit' }))}` : ' • انتهى التصويت'}</div>
    <div id="vt-body">${mine || !j.open ? res(j.counts || {}, j.total || 0) : [v.t1, v.t2].map(t => `<h3 class="row">${logo(t)} ${esc(t)}</h3><div class="players">${players(t).map(p => `<button class="pl" data-vp="${esc(p.name)}">${avatar(p.name, t)}<div class="nm">${esc(p.name)}</div></button>`).join('')}</div>`).join('')}</div>
    <div class="acts"><button class="btn teal" id="vt-share">🔗 مشاركة رابط التصويت</button><button class="btn" data-close>إغلاق</button></div>`);
  $('#vt-share', sh).onclick = () => shareLink(FIXED ? '#vote' : '#' + S.site + '/vote', 'تصويت رجل المباراة');
  $$('[data-vp]', sh).forEach(b => b.onclick = async () => {
    if (!(await confirmBox('تأكيد التصويت', `تصوت لـ <b>${esc(b.dataset.vp)}</b>؟ ما تقدر تغيّر صوتك بعدين.`, 'صوّت'))) return;
    let r; try{ r = await api('vote', { method:'POST', body:{ site:S.site, player:b.dataset.vp, dev:devId() } }); }catch(e){ r = e.data || {}; if (!r.counts){ toast(e.message === 'closed' ? 'انتهى التصويت' : 'تعذر التصويت: ' + e.message); return; } }
    mine = r.mine || b.dataset.vp; try{ localStorage.setItem('mlog-voted-' + v.match, mine); }catch(e){}
    $('#vt-body', sh).innerHTML = res(r.counts || {}, r.total || 0); toast(r.ok ? '✓ تم تسجيل صوتك' : 'صوتك مسجل من قبل');
  });
}
const _openMatch = openMatch;
openMatch = function(id){
  _openMatch(id);
  const m = S.matches.find(x => x.id === id); if (!m || m.status !== 'finished' || !can('manager')) return;
  const sh = $('#sheet'), acts = sh.querySelector('.acts'); if (!acts) return;
  const v = S.vote && S.vote.vote, on = v && v.match === id && S.vote.open;
  acts.insertAdjacentHTML('beforebegin', `<div class="card-box"><h4>🗳️ تصويت الجمهور لرجل المباراة</h4><div id="mv-res" class="note">...</div>
    <div class="row" style="margin-top:8px">${on ? '<button class="btn red sm" id="mv-close">⏹ إغلاق التصويت</button>' : `<select id="mv-h"><option value="1">ساعة</option><option value="3" selected>3 ساعات</option><option value="24">يوم كامل</option></select><button class="btn teal sm" id="mv-open">▶ فتح التصويت</button>`}<button class="btn gold sm" id="mv-ok">👑 اعتماد الفائز كرجل المباريات</button></div></div>`);
  api('vote?site=' + encodeURIComponent(S.site) + '&match=' + encodeURIComponent(id)).then(j => { const rows = Object.entries(j.counts || {}).sort((a, b) => b[1] - a[1]); sh.dataset.win = rows[0] ? rows[0][0] : '';
    const r = $('#mv-res', sh); if (r) r.innerHTML = rows.length ? rows.slice(0, 5).map(([p, n]) => `${esc(p)}: <b>${n}</b>`).join(' • ') + ` (المجموع ${j.total})` : 'لا توجد أصوات بعد'; }).catch(() => {});
  const op = $('#mv-open', sh); if (op) op.onclick = async () => { const h = +$('#mv-h', sh).value; if (await trySave(c => { c.vote = { match:id, t1:m.t1, t2:m.t2, until:new Date(Date.now() + h * 3600e3).toISOString() }; }, 'open vote ' + m.t1 + ' x ' + m.t2, '✓ فُتح التصويت — شارك الرابط مع الجمهور')){ await loadVote(); closeSheet(); openMatch(id); shareLink(FIXED ? '#vote' : '#' + S.site + '/vote', 'تصويت رجل المباراة'); } };
  const cl = $('#mv-close', sh); if (cl) cl.onclick = async () => { if (await trySave(c => { c.vote = null; }, 'close vote', '✓ أُغلق التصويت')){ await loadVote(); closeSheet(); openMatch(id); } };
  $('#mv-ok', sh).onclick = async () => { const w = sh.dataset.win; if (!w){ toast('لا توجد أصوات'); return; } const t = [m.t1, m.t2].find(n => ((teamInfo(n) || {}).players || []).some(p => p.name === w)) || '';
    if (await trySave(c => { c.best = { name:w, team:t, note:'رجل المباراة — تصويت الجمهور' }; }, 'best from vote ' + w, `✓ ${w} رجل المباريات`)) render(); };
};

/* ---- auctions: a team asks for a player of another team → management approves with a deadline →
        only the asking team and the player's team bid; only management and those two teams see it ---- */
const auctions = () => (S.cfg && S.cfg.auctions) || [];
const aucEnd = (a) => a.until ? Date.parse(a.until) : 0;
const aucLive = (a) => a.open && (!a.until || aucEnd(a) > Date.now());
const aucTop = (a) => (a.bids || []).slice().sort((x, y) => y.amount - x.amount)[0];
const aucTeams = (a) => a.by ? [a.by, a.from] : teamNames().filter(n => n !== a.from && !(teamInfo(n) || {}).custom);
const aucLeft = (a) => { const d = aucEnd(a) - Date.now(); if (d <= 0) return ''; const D = Math.floor(d / 864e5), h = Math.floor(d % 864e5 / 36e5), m = Math.floor(d % 36e5 / 6e4); return (D ? D + ' يوم ' : '') + (h ? h + ' س ' : '') + m + ' د'; };
const DUR = [[1, 'ساعة'], [3, '3 ساعات'], [6, '6 ساعات'], [12, '12 ساعة'], [24, 'يوم'], [48, 'يومين'], [72, '3 أيام']];
const fxOpts = (from, sel) => { const played = new Set(S.matches.map(m => m.fixture).filter(Boolean));
  return S.fixtures.filter(f => (!f.site || f.site === S.site) && !played.has(f.id) && fxEnd(f) > Date.now() && f.t1 !== from && f.t2 !== from).sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .reduce((h, f) => h + `<option value="${esc(f.id)}" ${sel === f.id ? 'selected' : ''}>${esc(f.t1)} × ${esc(f.t2)} — ${esc(dateKey(f.date))}</option>`, '<option value="">المباراة القادمة للفائز</option>'); };
const _vTransfers = vTransfers;
vTransfers = function(){
  _vTransfers();
  const staff = can('manager'), me = S.role === 'team' && S.team && S.team.site === S.site ? S.team.team : '';
  if (!staff && !me) return;                                   // the public never sees auctions
  const L = auctions(), reqs = L.filter(a => a.req), open = L.filter(a => a.open), done = L.filter(a => !a.open && !a.req && a.winner).slice(-6).reverse();
  const KP = keeps().filter(a => staff || a.team === me).slice(-8).reverse();
  const card = (a) => { const t = aucTop(a), live = aucLive(a), mineTop = t && t.team === me, canBid = me && a.open && live && aucTeams(a).includes(me);
    return `<div class="auc ${a.open ? 'on' : ''}" data-au="${esc(a.id)}"><div class="row" style="justify-content:space-between"><div class="row">${avatar(a.player, a.from)}<div><b>${esc(a.player)}</b>
        <div class="note">من ${esc(a.from || NOTEAM)}${a.by ? ` • طلب ${esc(a.by)}` : ''}${a.open || a.winner ? ' • ' + esc(fxText(a.fixture)) : ''}</div></div></div>
      <div class="auc-top">${a.req ? '⏳<br><small>بانتظار موافقة الإدارة</small>' : a.open ? (t ? `أعلى عرض<br><b>${money(t.amount)}</b><br><small>${esc(t.team)}</small>` : `يبدأ من<br><b>${money(a.min)}</b>`) : `🏁 ${esc(a.winner)}<br><b>${money(a.price)}</b>${a.kept ? '<br><small>بقي مع فريقه</small>' : ''}`}</div></div>
      ${a.open ? `<div class="note" style="margin-top:6px">${live ? (a.until ? `⏰ ينتهي بعد ${aucLeft(a)}` : '⏰ بدون وقت محدد') : (a.auto ? '⏰ انتهى الوقت — تتم الترسية تلقائيًا خلال دقيقة' : '⏰ انتهى الوقت — بانتظار ترسية الإدارة')}${a.auto && live ? ' • 🤖 ترسية تلقائية' : ''}${a.by ? ` • المزايدة بين ${esc(a.by)} و${esc(a.from)} فقط` : ''}</div>` : ''}
      ${(a.bids || []).length ? `<div class="note" style="margin-top:4px">${a.bids.slice().reverse().slice(0, 8).map(b => `${esc(b.team)}: ${money(b.amount)}`).join(' • ')}</div>` : ''}
      ${a.req && staff ? `<div class="row" style="margin-top:8px"><select data-ar-m="${esc(a.id)}" style="max-width:240px">${fxOpts(a.from, '')}</select><input data-ar-min="${esc(a.id)}" type="number" min="0" step="1000" value="${priceOf(a.player, a.from) || ''}" placeholder="أقل سعر" style="width:120px"><select data-ar-d="${esc(a.id)}">${DUR.map(([h, l]) => `<option value="${h}" ${h === 24 ? 'selected' : ''}>${l}</option>`).join('')}</select><label class="note" style="display:flex;gap:4px;align-items:center"><input type="checkbox" data-ar-auto="${esc(a.id)}" checked>🤖 ترسية تلقائية</label><button class="btn teal sm" data-ar-ok="${esc(a.id)}">✅ موافقة وفتح</button><button class="btn sm red" data-ax="${esc(a.id)}">❌ رفض</button></div>` : ''}
      ${a.req && me === a.by ? `<div class="row" style="margin-top:8px"><button class="btn sm" data-arc="${esc(a.id)}">↩️ إلغاء طلبي</button></div>` : ''}
      ${a.open && staff ? `<div class="row" style="margin-top:8px"><select data-ab="${esc(a.id)}">${aucTeams(a).map(n => `<option>${esc(n)}</option>`).join('')}</select><input data-aa="${esc(a.id)}" type="number" min="0" step="1000" placeholder="المبلغ" style="width:120px"><button class="btn teal sm" data-abid="${esc(a.id)}">➕ عرض</button><button class="btn gold sm" data-awin="${esc(a.id)}">🏁 ترسية</button><button class="btn sm" data-ax="${esc(a.id)}">✖ إلغاء</button></div>` : ''}
      ${canBid ? `<div class="row" style="margin-top:8px">${mineTop ? '<span class="note">✅ عرضكم هو الأعلى الآن</span>' : ''}<input data-tba="${esc(a.id)}" type="number" min="0" step="1000" placeholder="${t ? 'أعلى من ' + money(t.amount) : 'من ' + money(a.min)}" style="width:150px"><button class="btn gold sm" data-tb="${esc(a.id)}">🔨 زاود</button></div>` : ''}</div>`; };
  $('#view').insertAdjacentHTML('afterbegin', `${me ? `<div class="card-box" style="text-align:center;margin-bottom:12px">🛡️ أنت داخل بحساب فريق <b>${esc(me)}</b> — رصيدكم <b dir="ltr">${money(balance(me))}</b><div class="row" style="justify-content:center;margin-top:8px"><button class="btn gold sm" id="au-req">🔨 اطلب مزاد على لاعب</button></div></div>` : ''}
    <div class="sec-title"><h2>🔨 المزادات</h2>${staff ? '<div class="row"><button class="btn sm" id="kp-add">🤝 لاعب بقي مع فريقه</button><button class="btn gold sm" id="au-add">➕ مزاد جديد</button></div>' : ''}</div>
    ${reqs.length ? `<h4 style="margin:4px 0 8px">📨 طلبات بانتظار الموافقة (${reqs.length})</h4>${reqs.map(card).join('')}` : ''}
    ${open.length ? open.map(card).join('') : `<div class="note" style="margin-bottom:10px">لا يوجد مزاد مفتوح. ${me ? 'اختر لاعب من فريق ثاني واطلب مزاد عليه — بعد موافقة الإدارة تتزاودون أنتم وفريقه فقط.' : 'المزادات تظهر للإدارة والفريقين المعنيين فقط.'}</div>`}${done.map(card).join('')}
    ${KP.length ? `<div class="card-box" style="margin-bottom:12px"><h4>🤝 لاعبون احتفظت بهم فرقهم</h4>${KP.map(a => `<div class="vres"><span><b>${esc(a.player)}</b> مع ${esc(a.team)} بـ ${money(-a.amount)}<br><small>${esc(keepState(a))}</small></span><b dir="ltr">${money(-adjAmount(a))}</b>${staff ? `<button class="x" data-kx="${esc(a.id)}" title="حذف">🗑</button>` : ''}</div>`).join('')}</div>` : ''}`);
  const ka = $('#kp-add'); if (ka) ka.onclick = keepDialog;
  $$('[data-kx]').forEach(b => b.onclick = async () => { const a = keeps().find(x => x.id === b.dataset.kx); if (!a || !(await confirmBox('حذف الاحتفاظ', `يرجع ${money(-adjAmount(a))} إلى رصيد ${esc(a.team)}؟`, 'حذف'))) return; if (await trySave(c => { c.adj = (c.adj || []).filter(x => x.id !== a.id); }, 'delete keep ' + a.player, '✓ تم الحذف')) render(); });
  const ad = $('#au-add'); if (ad) ad.onclick = () => newAuction();
  const rq = $('#au-req'); if (rq) rq.onclick = requestAuction;
  const bidOk = async (a, team, amount) => { const t = aucTop(a);
    if (amount < (t ? t.amount + 1 : a.min)){ toast(t ? 'العرض لازم يكون أعلى من ' + money(t.amount) : 'أقل عرض ' + money(a.min)); return false; }
    if (amount > balance(team)){ toast('رصيد ' + team + ' لا يكفي'); return false; } return true; };
  $$('[data-abid]').forEach(b => b.onclick = async () => { const id = b.dataset.abid, a = auctions().find(x => x.id === id), team = $(`[data-ab="${id}"]`).value, amount = Math.round(+$(`[data-aa="${id}"]`).value || 0);
    if (!(await bidOk(a, team, amount))) return;
    if (await trySave(c => { const x = (c.auctions || []).find(q => q.id === id); if (!x || !x.open) return false; (x.bids = x.bids || []).push({ team, amount, t:new Date().toISOString() }); }, `bid ${team} ${amount} on ${a.player}`, '✓ تم تسجيل العرض')) render(); });
  $$('[data-ar-ok]').forEach(b => b.onclick = async () => { const id = b.dataset.arOk, a = auctions().find(x => x.id === id), hrs = +$(`[data-ar-d="${id}"]`).value || 24, min = Math.max(0, Math.round(+$(`[data-ar-min="${id}"]`).value || 0)), fx = $(`[data-ar-m="${id}"]`).value;
    if (await trySave(c => { const x = (c.auctions || []).find(q => q.id === id); if (!x || !x.req) return false; x.req = false; x.open = true; x.min = min; x.fixture = fx; x.until = new Date(Date.now() + hrs * 36e5).toISOString(); x.t = new Date().toISOString(); x.auto = !!($(`[data-ar-auto="${id}"]`) || {}).checked; x.warned = false; }, `approve auction ${a.player}`, `✓ فُتح المزاد لمدة ${DUR.find(d => d[0] === hrs)[1]}`)) render(); });
  $$('[data-arc]').forEach(b => b.onclick = async () => { try{ const j = await api('bid', { method:'POST', body:{ site:S.site, op:'cancel', auction:b.dataset.arc } }); S.cfg.auctions = j.auctions; toast('✓ تم إلغاء الطلب'); render(); }catch(e){ toast('تعذر: ' + e.message); } });
  $$('[data-awin]').forEach(b => b.onclick = async () => { const a = auctions().find(x => x.id === b.dataset.awin), t = aucTop(a); if (!t){ toast('لا توجد عروض'); return; }
    const keep = t.team === a.from;
    if (!(await confirmBox('ترسية المزاد', keep ? `${esc(a.player)} يبقى مع فريقه <b>${esc(a.from)}</b> ويُخصم ${money(t.amount)} من رصيد ${esc(a.from)}. ${keepRule(t.amount)}.` : `${esc(a.player)} يلعب مع <b>${esc(t.team)}</b> في ${esc(fxText(a.fixture))} مقابل ${money(t.amount)} تُخصم من ${esc(t.team)}: ${splitTxt(t.amount, a.from)}؟`, 'ترسية'))) return;
    if (await trySave(c => { const x = (c.auctions || []).find(q => q.id === a.id); if (!x || !x.open) return false; x.open = false; x.winner = t.team; x.price = t.amount; x.kept = keep;
      if (keep) (c.adj = c.adj || []).push(keepRow(a.from, a.player, t.amount, keepFx(a.from, a.fixture), `🔨 احتفاظ بـ ${a.player} في المزاد`));
      else { const f = S.fixtures.find(q => q.id === a.fixture), fx = f && (f.t1 === t.team || f.t2 === t.team) ? a.fixture : '';
        (c.transfers = c.transfers || []).push({ id:'t' + Date.now(), t:new Date().toISOString(), player:a.player, from:a.from, to:t.team, price:t.amount, back:sellCut(t.amount, a.from), fixture:fx, league:true }); } }, `auction ${a.player} > ${t.team} ${t.amount}`, '✓ تمت الترسية')) render(); });
  $$('[data-ax]').forEach(b => b.onclick = async () => { const rq = (auctions().find(x => x.id === b.dataset.ax) || {}).req; if (!(await confirmBox(rq ? 'رفض الطلب' : 'إلغاء المزاد', rq ? 'رفض طلب المزاد هذا؟' : 'إلغاء هذا المزاد؟', rq ? 'رفض' : 'إلغاء المزاد'))) return; if (await trySave(c => { c.auctions = (c.auctions || []).filter(q => q.id !== b.dataset.ax); }, rq ? 'reject auction request' : 'cancel auction', '✓ تم')) render(); });
  $$('[data-tb]').forEach(b => b.onclick = async () => {
    const id = b.dataset.tb, a = auctions().find(x => x.id === id), amount = Math.round(+$(`[data-tba="${id}"]`).value || 0); if (!amount){ toast('اكتب المبلغ'); return; }
    if (!(await bidOk(a, me, amount))) return;
    if (!(await confirmBox('تأكيد المزايدة', `تزاود بـ <b>${money(amount)}</b> باسم فريق ${esc(me)}؟${a.from === me ? '<br><small>لو رسى عليكم يبقى اللاعب معكم ويُخصم المبلغ من رصيدكم. وإذا خسرتم المباراة تدفعون 30٪ فقط.</small>' : `<br><small>لو رسى عليكم يُخصم المبلغ من رصيدكم: ${splitTxt(amount, a.from)}.</small>`}`, 'زاود'))) return;
    b.disabled = true;
    try{ const j = await api('bid', { method:'POST', body:{ site:S.site, auction:id, amount } }); S.cfg.auctions = j.auctions; toast('✓ تم تسجيل عرضكم'); render(); }
    catch(e){ b.disabled = false; const d = e.data || {}; toast(e.message === 'week-player' ? AUC_WEEK : e.message === 'low' ? (d.top ? 'لازم يكون أعلى من ' + money(d.top) : 'أقل عرض ' + money(d.min)) : e.message === 'balance' ? 'رصيدكم لا يكفي' : e.message === 'ended' ? 'انتهى وقت المزاد' : e.message === 'closed' ? 'المزاد مقفل' : 'تعذر: ' + e.message); }
  });
};
/* a bidding that was held face to face and ended with the player staying: the staff enter it here */
function keepDialog(){
  const teams = realTeams(), sh = sheet(`<div class="sh-top"><h2 style="margin:0">🤝 لاعب بقي مع فريقه</h2><button class="x" data-close>✕</button></div>
    <p class="note" style="margin-top:0">سجّل آخر مبلغ وصل له فريق اللاعب بعد ما رفض الفريق الثاني الزيادة.</p>
    <div class="grid2"><div class="fld"><label>فريق اللاعب</label><select id="kp-f">${teams.map(n => `<option>${esc(n)}</option>`).join('')}</select></div><div class="fld"><label>اللاعب</label><select id="kp-p"></select></div></div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>المبلغ</label><input id="kp-a" type="number" min="1" step="1000"></div><div class="fld"><label>المباراة</label><select id="kp-m"></select></div></div>
    <div class="note" id="kp-r" style="margin-top:8px;line-height:1.9"></div>
    <div class="acts"><button class="btn gold" id="kp-ok">💾 حفظ</button><button class="btn" data-close>إلغاء</button></div>`);
  const F = $('#kp-f', sh), P = $('#kp-p', sh), A = $('#kp-a', sh), M = $('#kp-m', sh), amt = () => Math.max(0, Math.round(+A.value || 0));
  const fill = () => { const t = F.value; P.innerHTML = ((teamInfo(t) || {}).players || []).map(p => `<option>${esc(p.name)}</option>`).join('');
    M.innerHTML = keepGames(t).map(([id, l]) => `<option value="${esc(id)}">${esc(l)}</option>`).join(''); };
  const prev = () => { const v = amt(); $('#kp-r', sh).innerHTML = v ? `${keepRule(v)}.<br>رصيد ${esc(F.value)}: ${money(balance(F.value))}${v > balance(F.value) ? ' <b class="neg">⚠️ لا يكفي</b>' : ''}` : ''; };
  F.onchange = () => { fill(); prev(); }; A.oninput = prev; fill();
  $('#kp-ok', sh).onclick = async () => { const v = amt(), t = F.value, p = P.value, m = M.value; if (!p || !v){ toast('اختر اللاعب واكتب المبلغ'); return; } if (v > balance(t)){ toast('رصيد ' + t + ' لا يكفي'); return; }
    if (await trySave(c => { (c.adj = c.adj || []).push(keepRow(t, p, v, m)); }, `keep ${p} ${t} ${v}`, '✓ تم التسجيل')){ closeSheet(); render(); } };
}
// the matches a kept player can be counted for: the coming ones, the next one, or one of the last three
const keepGames = (t) => [...upFx().filter(f => f.t1 === t || f.t2 === t).map(f => [f.id, `${fxName(f)} — ${dateKey(f.date)}`]), ['', 'المباراة القادمة للفريق'],
  ...S.matches.filter(m => m.status === 'finished' && (m.t1 === t || m.t2 === t)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3).map(m => [m.id, `انتهت: ${mName(m)} — ${dateKey(m.date)}`])];
function requestAuction(){
  const me = S.team.team, teams = teamNames().filter(n => n !== me && !(teamInfo(n) || {}).custom);
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">🔨 طلب مزاد على لاعب</h2><button class="x" data-close>✕</button></div>
    <p class="note" style="margin-top:0">اختر لاعب من فريق ثاني. الإدارة توافق وتحدد وقت المزاد، وبعدها تتزاودون أنتم وفريق اللاعب فقط — لو رسى عليكم يلعب معكم مباراة واحدة، و25٪ من المبلغ لفريقه والباقي لصندوق الاستثمارات. اللاعب اللي أخذتوه ما تقدرون تطلبونه مرة ثانية إلا بعد ما تلعبون مباراة بدونه.</p>
    <div class="grid2"><div class="fld"><label>الفريق</label><select id="rq-f">${teams.map(n => `<option>${esc(n)}</option>`).join('')}</select></div><div class="fld"><label>اللاعب</label><select id="rq-p"></select></div></div>
    <div class="acts"><button class="btn gold" id="rq-ok">📨 إرسال الطلب</button><button class="btn" data-close>إلغاء</button></div>`);
  const F = $('#rq-f', sh), P = $('#rq-p', sh), busy = new Set(auctions().filter(a => a.open || a.req).map(a => a.player));
  const cool = (name) => { const g = transfers().filter(t => t.player === name && t.to === me).sort((x, y) => String(y.t).localeCompare(String(x.t)))[0]; return !!g && finished().filter(m => (m.t1 === me || m.t2 === me) && String(m.date) > String(g.t)).length < 2; };
  const fill = () => { P.innerHTML = ((teamInfo(F.value) || {}).players || []).map(p => { const c = cool(p.name), bz = busy.has(p.name); return `<option value="${esc(p.name)}" ${bz || c ? 'disabled' : ''}>${esc(p.name)}${bz ? ' (عليه مزاد)' : c ? ' (بعد مباراة بدونه)' : ''}${priceOf(p.name, F.value) ? ' — ' + money(priceOf(p.name, F.value)) : ''}</option>`; }).join(''); };
  F.onchange = fill; fill();
  $('#rq-ok', sh).onclick = async () => { if (!P.value){ toast('اختر اللاعب'); return; }
    try{ const j = await api('bid', { method:'POST', body:{ site:S.site, op:'request', player:P.value, from:F.value } }); S.cfg.auctions = j.auctions; closeSheet(); toast('✓ وصل طلبك للإدارة'); render(); }
    catch(e){ toast(e.message === 'cooldown' ? 'أخذتوا هذا اللاعب قبل — تقدرون تطلبونه بعد ما تلعبون مباراة بدونه' : e.message === 'req-time' ? '⏰ ' + AUC_TIME : e.message === 'week-player' ? AUC_WEEK : e.message === 'busy' ? 'هذا اللاعب عليه مزاد أو طلب' : e.message === 'too-many-requests' ? 'عندكم 3 طلبات بانتظار الموافقة' : 'تعذر الإرسال: ' + e.message); } };
}
function newAuction(){
  const names = teamNames();
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">🔨 مزاد على لاعب لمباراة واحدة</h2><button class="x" data-close>✕</button></div>
    <div class="grid2"><div class="fld"><label>من فريق</label><select id="au-f">${names.map(n => `<option>${esc(n)}</option>`).join('')}<option value="">${NOTEAM}</option></select></div><div class="fld"><label>اللاعب</label><select id="au-p"></select></div></div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>الفريق المنافس</label><select id="au-by"></select></div><div class="fld"><label>مدة المزاد</label><select id="au-d">${DUR.map(([h, l]) => `<option value="${h}" ${h === 24 ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>المباراة</label><select id="au-m"></select></div><div class="fld"><label>أقل سعر</label><input id="au-min" type="number" min="0" step="1000"></div></div>
    <label class="note" style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="au-auto" checked>🤖 ترسية تلقائية على أعلى عرض لما يخلص الوقت</label>
    <div class="acts"><button class="btn gold" id="au-ok">▶ فتح المزاد</button><button class="btn" data-close>إلغاء</button></div>`);
  const F = $('#au-f', sh), P = $('#au-p', sh), M = $('#au-m', sh), C = $('#au-min', sh), B = $('#au-by', sh);
  const fill = () => { const l = F.value ? ((teamInfo(F.value) || {}).players || []) : (S.cfg.free || []); P.innerHTML = l.map(p => `<option>${esc(p.name)}</option>`).join('') || '<option value="">لا يوجد لاعبون</option>';
    B.innerHTML = '<option value="">كل الفرق</option>' + names.filter(n => n !== F.value && !(teamInfo(n) || {}).custom).map(n => `<option>${esc(n)}</option>`).join('');
    M.innerHTML = fxOpts(F.value, ''); C.value = priceOf(P.value, F.value) || 0; };
  F.onchange = fill; P.onchange = () => { C.value = priceOf(P.value, F.value) || 0; }; fill();
  $('#au-ok', sh).onclick = async () => { if (!P.value){ toast('اختر اللاعب'); return; }
    if (auctions().some(a => (a.open || a.req) && a.player === P.value)){ toast('عليه مزاد أو طلب'); return; }
    const hrs = +$('#au-d', sh).value || 24;
    if (await trySave(c => { (c.auctions = c.auctions || []).push({ id:'u' + Date.now(), t:new Date().toISOString(), player:P.value, from:F.value, by:B.value, fixture:M.value, min:Math.max(0, Math.round(+C.value || 0)), open:true, until:new Date(Date.now() + hrs * 36e5).toISOString(), auto:$('#au-auto', sh).checked, bids:[] }); }, 'auction ' + P.value, '✓ فُتح المزاد')){ closeSheet(); render(); } };
}

/* ---- many player photos at once (square crop, optional background removal) ---- */
const _openTeam = openTeam;
openTeam = function(n){
  _openTeam(n);
  const row = $('#sheet .acts .row'); if (row && can('manager')){ row.insertAdjacentHTML('beforeend', '<button class="btn teal" id="bph">📸 صور اللاعبين دفعة وحدة</button>'); $('#bph').onclick = () => bulkPhotos(n); }
};
let SEG = null;
async function segmenter(){
  if (SEG) return SEG;
  const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const v = await import(V + '/vision_bundle.mjs'), fs = await v.FilesetResolver.forVisionTasks(V + '/wasm');
  const mk = (u) => v.ImageSegmenter.createFromOptions(fs, { baseOptions:{ modelAssetPath:u }, runningMode:'IMAGE', outputCategoryMask:false, outputConfidenceMasks:true });
  try{ SEG = await mk('https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite'); }
  catch(e){ SEG = await mk('https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite'); }
  return SEG;
}
async function cutout(c){
  const r = (await segmenter()).segment(c), ms = r.confidenceMasks, mk = ms[0], w = mk.width, h = mk.height, f = Float32Array.from(mk.getAsFloat32Array());
  ms.forEach(m => { try{ m.close(); }catch(e){} });
  const at = (x, y) => f[Math.min(h - 1, Math.round(y * (h - 1))) * w + Math.min(w - 1, Math.round(x * (w - 1)))];
  const inv = (at(.02, .02) + at(.98, .02)) / 2 > at(.5, .55);           // multiclass model: mask 0 is the background
  const p = new Float32Array(w * h); for (let i = 0; i < p.length; i++) p[i] = inv ? 1 - f[i] : f[i];
  // keep only the biggest connected blob (the player) — drops stray spots in the background
  const lab = new Int32Array(w * h), st = []; let best = 0, bestN = 0, id = 0;
  for (let i = 0; i < p.length; i++){ if (p[i] < .5 || lab[i]) continue; id++; let n = 0; st.push(i); lab[i] = id;
    while (st.length){ const k = st.pop(); n++; const x = k % w, y = (k / w) | 0;
      for (const q of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1]) if (q >= 0 && !lab[q] && p[q] >= .5){ lab[q] = id; st.push(q); } }
    if (n > bestN){ bestN = n; best = id; } }
  const out = new Uint8Array(w * h); for (let i = 0; i < p.length; i++) out[i] = lab[i] && lab[i] !== best ? 0 : Math.round(Math.max(0, Math.min(1, p[i])) * 255);
  const m = document.createElement('canvas'); m.width = w; m.height = h; const mx = m.getContext('2d'), md = mx.createImageData(w, h);
  for (let i = 0; i < out.length; i++){ md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255; md.data[i * 4 + 3] = out[i]; }
  mx.putImageData(md, 0, 0);
  // upscale the soft mask, then tighten the edge a little inwards so no background rim is left
  const W = c.width, H = c.height, big = document.createElement('canvas'); big.width = W; big.height = H; const bx = big.getContext('2d', { willReadFrequently:true });
  bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high'; bx.filter = 'blur(' + Math.max(1, W / w * .6).toFixed(1) + 'px)'; bx.drawImage(m, 0, 0, W, H); bx.filter = 'none';
  const ad = bx.getImageData(0, 0, W, H), a = ad.data; for (let i = 3; i < a.length; i += 4){ const v = (a[i] / 255 - .58) * 3.2 + .5; a[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * v * (3 - 2 * v) * 255); }
  bx.putImageData(ad, 0, 0);
  const o = document.createElement('canvas'); o.width = W; o.height = H; const ox = o.getContext('2d');
  ox.drawImage(c, 0, 0); ox.globalCompositeOperation = 'destination-in'; ox.drawImage(big, 0, 0); ox.globalCompositeOperation = 'source-over';
  return personNorm(o, 640);
}
/* crop a cut-out player to his own outline and place him the same way every time:
   centred, head near the top, body to the bottom edge — so every photo sits balanced in the designs */
function personNorm(img, S){
  S = S || 640;
  const w = img.width, h = img.height; if (!w || !h) return img;
  const k = Math.min(1, 220 / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
  const t = document.createElement('canvas'); t.width = cw; t.height = ch; const tx = t.getContext('2d', { willReadFrequently:true }); tx.drawImage(img, 0, 0, cw, ch);
  let d; try{ d = tx.getImageData(0, 0, cw, ch).data; }catch(e){ return img; }
  const col = new Uint16Array(cw), row = new Uint16Array(ch); let solid = 0;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++){ const al = d[(y * cw + x) * 4 + 3]; if (al > 250) solid++; if (al > 80){ col[x]++; row[y]++; } }
  if (solid > cw * ch * .96) return img;                              // a normal photo (no cut-out): leave it
  const cMin = Math.max(1, ch * .015), rMin = Math.max(1, cw * .015);
  let x0 = 0, x1 = cw - 1, y0 = 0, y1 = ch - 1;
  while (x0 < cw && col[x0] < cMin) x0++; while (x1 > x0 && col[x1] < cMin) x1--;
  while (y0 < ch && row[y0] < rMin) y0++; while (y1 > y0 && row[y1] < rMin) y1--;
  if (x1 - x0 < 4 || y1 - y0 < 4) return img;
  const bx = x0 / k, by = y0 / k, bw = (x1 - x0 + 1) / k, bh = (y1 - y0 + 1) / k, touch = y1 >= ch - 3;
  const sc = Math.min(S * .9 / bh, S * .94 / bw), dw = bw * sc, dh = bh * sc;
  // trim the outline ~2px inwards: removes the light rim of the old background around hair and shoulders
  const e = document.createElement('canvas'); e.width = w; e.height = h; const ex = e.getContext('2d'); ex.drawImage(img, 0, 0);
  const rr = Math.max(1.5, Math.min(w, h) / 320); ex.globalCompositeOperation = 'destination-in';
  for (let i = 0; i < 8; i++){ const an = i * Math.PI / 4; ex.drawImage(img, Math.cos(an) * rr, Math.sin(an) * rr); }
  const o = document.createElement('canvas'); o.width = o.height = S; const ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high';
  ox.drawImage(e, bx, by, bw, bh, (S - dw) / 2, touch ? S - dh : S * .06, dw, dh);
  return o;
}
const PNC = {};
function squareOf(img, size){ const s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2 * .4, s, s, 0, 0, size, size); return c; }
function packImg(c){ let d = c.toDataURL('image/webp', .86); if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/png');
  if (d.length > 390000){ const k = document.createElement('canvas'); k.width = k.height = 420; k.getContext('2d').drawImage(c, 0, 0, 420, 420); d = k.toDataURL('image/webp', .8); if (!d.startsWith('data:image/webp') || d.length > 390000) d = k.toDataURL('image/png'); } return d; }
function bulkPhotos(n){
  const pl = ((teamInfo(n) || {}).players || []).map(p => p.name), norm = (s) => String(s).replace(/[\s_\-.]+/g, '').replace(/^ال/, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').toLowerCase();
  const sh = sheet2(`<h2 style="margin:0 0 6px">📸 صور لاعبي ${esc(n)}</h2><p class="note" style="margin-top:0">اختر كل الصور مرة وحدة. إذا اسم الملف فيه اسم اللاعب يتعرف عليه لحاله، وإلا تختاره من القائمة.</p>
    <div class="row"><button class="btn gold" id="bp-pick">🖼️ اختيار الصور</button><label class="row"><input type="checkbox" id="bp-cut" checked> ✂️ إزالة الخلفية</label></div>
    <div id="bp-list" style="display:flex;flex-direction:column;gap:8px;margin-top:10px;max-height:50vh;overflow:auto"></div><div id="bp-st" class="note"></div>
    <div class="row" style="margin-top:12px"><button class="btn teal" id="bp-go" disabled>⬆ رفع وحفظ</button><button class="btn" data-close>إغلاق</button></div>`);
  let items = [];
  $('#bp-pick', sh).onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
    inp.onchange = async () => { const used = new Set(); items = [];
      for (const f of inp.files){ const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = URL.createObjectURL(f); }); if (!img) continue;
        const key = norm(f.name.replace(/\.\w+$/, '')); let who = pl.find(p => !used.has(p) && key && (norm(p).includes(key) || key.includes(norm(p)))) || pl.find(p => !used.has(p) && key.includes(norm(p.split(/\s+/)[0]))) || pl.find(p => !used.has(p)) || '';
        used.add(who); items.push({ img, who, sq:squareOf(img, 640) }); }
      $('#bp-list', sh).innerHTML = items.map((it, i) => `<div class="row"><img src="${it.sq.toDataURL('image/jpeg', .6)}" style="width:64px;height:64px;border-radius:14px;object-fit:cover"><select data-bi="${i}" style="flex:1"><option value="">— تجاهل —</option>${pl.map(p => `<option ${p === it.who ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div>`).join('');
      $$('[data-bi]', sh).forEach(s => s.onchange = () => { items[+s.dataset.bi].who = s.value; });
      $('#bp-go', sh).disabled = !items.length; };
    inp.click(); };
  $('#bp-go', sh).onclick = async () => {
    const go = $('#bp-go', sh), st = $('#bp-st', sh), cut = $('#bp-cut', sh).checked, ids = {}; go.disabled = true;
    for (let i = 0; i < items.length; i++){ const it = items[i]; if (!it.who) continue; st.textContent = `جاري ${i + 1} من ${items.length}...`;
      let c = it.sq; if (cut){ try{ c = await cutout(it.sq); }catch(e){ console.warn(e); st.textContent = 'تعذرت إزالة الخلفية — تُرفع الصورة كما هي'; } }
      try{ ids[it.who] = (await api('photo', { method:'POST', body:{ data:packImg(c) } })).id; }catch(e){ toast('تعذر رفع صورة ' + it.who + ': ' + e.message); } }
    const k = Object.keys(ids); if (!k.length){ go.disabled = false; return; }
    if (await trySave(c => { ((c.teams[n] || {}).players || []).forEach(p => { if (ids[p.name]) p.photo = ids[p.name]; }); }, `photos ${n}: ${k.length}`, `✓ تم حفظ ${k.length} صور`)){ closeSheet2(); closeSheet(); render(); openTeam(n); }
    else go.disabled = false;
  };
}

/* ---- designs ready to post + download all ---- */
function dzSuggest(){
  const out = [], today = dateOnly(new Date()), fd = fxDays().find(k => k >= today), rd = resDays()[0];
  if (fd) out.push(['📅 مباريات ' + dayLabel(fd), 'round', { day:fd }]);
  if (fd && siteFx().some(f => dateOnly(f.date) === fd && /المهام:/.test(f.note || ''))) out.push(['🧹 مهام ' + dayLabel(fd), 'duties', { day:fd, duties:null }]);
  if (rd){ out.push(['📋 نتائج ' + dayLabel(rd), 'results', { rday:rd }]); if (eco().on) out.push(['💰 رصيد الأندية', 'bank', {}]);
    finished().filter(m => dateOnly(m.date) === rd).forEach(m => (m.events || []).filter(e => ['yellow', 'red', 'blue'].includes(e.type) && e.player).forEach(e => out.push([`📣 ${{ yellow:'🟨', red:'🟥', blue:'🟦' }[e.type]} ${shortName(e.player)}`, 'notice', { np:homeTeam(e.player, e.teamName || (e.team === 2 ? m.t2 : m.t1), m) + '|' + e.player, card:e.type, ntext:null }]))); }
  const seen = new Set(); for (let i = out.length - 1; i >= 0; i--){ if (out[i][1] !== 'notice') continue; const k = out[i][2].np + out[i][2].card; if (seen.has(k)) out.splice(i, 1); else seen.add(k); }
  const b = S.cfg.best; if (b && b.name) out.push(['🌟 رجل المباريات: ' + shortName(b.name), 'motm', { mp:(b.team || '') + '|' + b.name }]);
  suspList().forEach(x => out.push(['⛔ إيقاف ' + shortName(x.name), 'notice', { np:x.team + '|' + x.name, card:'none', ntitle:'اللجنة الرياضية', ntext:`تعلن اللجنة الرياضية عن إيقاف اللاعب ${x.name} عن المباراة القادمة لفريقه، بسبب حصوله على ${x.why}.` }]));
  return out;
}
const _vDesigns = vDesigns;
vDesigns = function(){
  _vDesigns();
  const L = dzSuggest(), side = $('.dz-side');
  if (side && L.length) side.insertAdjacentHTML('afterbegin', `<div class="card-box ready"><h4>⚡ جاهز للنشر</h4><div class="row" style="gap:6px">${L.map((s, i) => `<button class="pill" data-rd="${i}">${esc(s[0])}</button>`).join('')}</div><button class="btn gold sm" id="rd-all" style="margin-top:8px">⬇ تنزيل الكل (${L.length})</button></div>`);
  $$('[data-rd]').forEach(b => b.onclick = () => { const s = L[+b.dataset.rd]; Object.assign(S.dz, s[2]); S.tpl = s[1]; vDesigns(); });
  const all = $('#rd-all'); if (all) all.onclick = async () => {
    all.disabled = true; const files = [], keep = { tpl:S.tpl, dz:JSON.parse(JSON.stringify(S.dz)) };
    for (const [label, t, p] of L){ Object.assign(S.dz, p); S.tpl = t; dzInit(); const c = document.createElement('canvas'); await drawBody(c);
      const blob = await new Promise(r => c.toBlob(r, 'image/png')); files.push(new File([blob], `murtqa-${t}-${files.length + 1}.png`, { type:'image/png' })); }
    S.tpl = keep.tpl; S.dz = keep.dz;
    try{ if (navigator.canShare && navigator.canShare({ files })){ await navigator.share({ files, title:'دوري مرتقى' }); vDesigns(); return; } }catch(e){}
    for (const f of files){ const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); await new Promise(r => setTimeout(r, 400)); }
    toast(`✓ تم تنزيل ${files.length} تصاميم`); vDesigns();
  };
  const sh = $('#d-sh'); if (sh && !$('#d-vid')){ sh.insertAdjacentHTML('afterend', '<button class="btn" id="d-vid">🎬 فيديو</button>'); $('#d-vid').onclick = makeVideo; }
};
async function makeVideo(){
  const src = $('#cv'); if (!src || !window.MediaRecorder || !src.captureStream){ toast('المتصفح لا يدعم تسجيل الفيديو — جرّب Chrome أو Safari الحديث'); return; }
  const btn = $('#d-vid'); if (btn) btn.disabled = true;
  const W = src.width, H = src.height, full = document.createElement('canvas'); full.width = W; full.height = H; full.getContext('2d').drawImage(src, 0, 0);
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H; PAL = palFor(); BG(bg.getContext('2d'), W, H);
  const rec = document.createElement('canvas'); rec.width = W; rec.height = H; const x = rec.getContext('2d');
  const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(rec.captureStream(30), type ? { mimeType:type, videoBitsPerSecond:8e6 } : {}), chunks = []; mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const D = 6500, ease = (t) => 1 - Math.pow(1 - t, 3);
  const frame = (ms) => { const t = ms / 1000; x.globalAlpha = 1; x.drawImage(bg, 0, 0);
    const e = ease(Math.min(1, Math.max(0, (t - .3) / 1))); x.save(); x.globalAlpha = Math.min(1, e * 1.4); const sc = 1.07 - .07 * e + Math.max(0, t - 1.3) * .005;
    x.translate(W / 2, H / 2); x.scale(sc, sc); x.translate(-W / 2, -H / 2); x.beginPath(); x.rect(0, 0, W, H * Math.min(1, e * 1.1)); x.clip(); x.drawImage(full, 0, 0); x.restore();
    const sp = (t - 1.6) / 1.3; if (sp > 0 && sp < 1){ x.save(); x.globalCompositeOperation = 'lighter'; const gx = -W * .4 + sp * W * 1.8, g = x.createLinearGradient(gx - 220, 0, gx + 220, H * .25); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore(); } };
  toast('🎬 جاري تجهيز الفيديو (7 ثوانٍ)...', 8000); frame(0); mr.start(250); const t0 = performance.now();
  await new Promise(res => { const step = () => { const ms = performance.now() - t0; frame(Math.min(ms, D)); if (ms < D) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  await new Promise(r => { mr.onstop = r; mr.stop(); });
  if (btn) btn.disabled = false;
  const blob = new Blob(chunks, { type:(type || 'video/webm').split(';')[0] }), f = new File([blob], `murtqa-${S.tpl}.${/mp4/.test(type) ? 'mp4' : 'webm'}`, { type:blob.type });
  try{ if (navigator.canShare && navigator.canShare({ files:[f] })){ await navigator.share({ files:[f] }); return; } }catch(e){}
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); toast('✓ تم تنزيل الفيديو');
}

/* ---------------- boot ---------------- */
// number boxes always show English digits
new MutationObserver(() => $$('input[type=number]').forEach(i => { const v = i.value; i.type = 'text'; i.inputMode = 'numeric'; i.dataset.digits = '1'; i.autocomplete = 'off'; i.dir = 'ltr'; i.style.textAlign = 'right'; i.value = v; })).observe(document.body, { childList:true, subtree:true });
document.addEventListener('input', (e) => { const i = e.target; if (!i.dataset || !i.dataset.digits) return; const v = i.value.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/\D/g, ''); if (v !== i.value) i.value = v; }, true);
/* ================= round 4: leader by balance, season awards, predictions, team/player pages, reminders, post text, push ================= */
const GW = (n) => n === 1 ? 'هدف واحد' : n === 2 ? 'هدفان' : n + (n <= 10 ? ' أهداف' : ' هدفًا');
const PRV = (r) => eco().on ? money(r.bal) : r.pts + ' نقطة';
function fairPlay(){
  const T = {}; standings().filter(r => r.p).forEach(r => { T[r.team] = { team:r.team, cards:0, w:0, p:r.p }; });
  finished().forEach(m => (m.events || []).forEach(e => { if (!['yellow', 'red', 'blue'].includes(e.type)) return; const t = e.team === 2 ? m.t2 : m.t1; if (T[t]){ T[t].cards++; T[t].w += e.type === 'red' ? 3 : e.type === 'blue' ? 2 : 1; } }));
  return Object.values(T).sort((a, b) => a.w / a.p - b.w / b.p || b.p - a.p);
}
async function drawLeader(x, W, H){
  const st = standings(), story = H / W > 1.5, sq = H === W, on = eco().on;
  BG(x, W, H); await header(x, W, 40, 'متصدر الدوري', on ? 'الأعلى رصيدًا' : 'الأكثر نقاطًا');
  if (!st.length || !st.some(r => r.p)){ txt(x, 'لا توجد نتائج بعد', W / 2, H / 2, '800 44px Tajawal', PAL.fg); return footer(x, W, H); }
  const L = st[0], rest = st.slice(1, sq ? 4 : 6), val = (r) => on ? r.bal : r.pts, logoS = sq ? 150 : story ? 380 : 260, top = 330, bot = H - footH() - 10, head = logoS + 60 + 96 + 52 + 30;
  const rowH = Math.min(sq ? 78 : story ? 120 : 96, (bot - top - head) / Math.max(1, rest.length)), need = head + rest.length * rowH;
  let y = top + Math.max(0, (bot - top - need) / 2);
  const cy = y + logoS / 2, hl = x.createRadialGradient(W / 2, cy, logoS * .2, W / 2, cy, logoS);
  hl.addColorStop(0, 'rgba(245,201,92,.38)'); hl.addColorStop(1, 'rgba(245,201,92,0)'); x.fillStyle = hl; x.beginPath(); x.arc(W / 2, cy, logoS, 0, 7); x.fill();
  const im = await teamImg(L.team); x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 40; x.shadowOffsetY = 16; if (im) fit(x, im, W / 2, cy, logoS); else circleImg(x, null, W / 2, cy, logoS * .45, true, initials(L.team.replace(/^ال/, ''))); x.restore();
  y += logoS + 60; fitTxt(x, L.team, W / 2, y, W - 200, story ? 84 : 70, 900, PAL.fg, { blur:20 });
  y += 96; txt(x, on ? money(L.bal) : String(L.pts), W / 2, y, `700 ${story ? 104 : 86}px "Chakra Petch"`, gold(x, y - 80, y), { blur:30, dir:'ltr' });
  if (!on) txt(x, 'نقطة', W / 2 + 160, y, '900 36px Tajawal', PAL.fg, { shadow:false });
  y += 52; const nx = rest[0], gap = nx ? val(L) - val(nx) : 0;
  if (nx) txt(x, gap > 0 ? `يتقدم بفارق ${on ? money(gap) : gap + ' نقطة'} عن ${nx.team}` : `متساوٍ مع ${nx.team}`, W / 2, y, `800 ${sq ? 28 : 32}px Tajawal`, PAL.accent, { shadow:false });
  y += 30;
  for (let i = 0; i < rest.length; i++){
    const r = rest[i], yy = y + i * rowH, h = rowH - 14, c = CARD(x, 120, yy, W - 240, h, 22, false), mid = yy + h / 2, z = Math.min(1, h / 90);
    txt(x, String(i + 2), W - 160, mid + 14 * z, `700 ${Math.round(40 * z)}px "Chakra Petch"`, c.acc, { shadow:false });
    const ti = await teamImg(r.team); if (ti) fit(x, ti, W - 235, mid, h * .72);
    fitTxt(x, r.team, W - 290, mid + 12 * z, 360, Math.round(34 * z), 900, c.ink, { align:'right', shadow:false });
    txt(x, on ? money(r.bal) : r.pts + ' ن', 230, mid + 13 * z, `700 ${Math.round(36 * z)}px "Chakra Petch"`, c.ink, { shadow:false, dir:'ltr' });
  }
  return footer(x, W, H);
}
async function drawAwards(x, W, H){
  const st = standings(), ps = playerStats(), on = eco().on, story = H / W > 1.5;
  BG(x, W, H); await header(x, W, 40, 'جوائز الموسم', 'حتى الآن');
  const champ = st[0] && st[0].p ? st[0] : null, scorer = ps.filter(p => p.g > 0).sort((a, b) => b.g - a.g)[0], best = bestPlayer(), fair = fairPlay()[0];
  const items = [
    ['🏆 البطل', champ && champ.team, champ && PRV(champ), champ && { team:champ.team }],
    ['⚽ الهداف', scorer && shortName(scorer.name), scorer && GW(scorer.g), scorer && { p:scorer }],
    ['👑 أفضل لاعب', best && shortName(best.name), best && (best.team || ''), best && { p:best }],
    ['🕊️ اللعب النظيف', fair && fair.team, fair && (fair.cards ? fair.cards + (fair.cards > 2 ? ' بطاقات' : ' بطاقة') : 'بدون بطاقات'), fair && { team:fair.team }]];
  const top = 340, bot = H - footH() - 25, gap = 30, cw = (W - 160 - gap) / 2, ch = Math.min(story ? 560 : 420, (bot - top - gap) / 2), y0 = top + Math.max(0, (bot - top - 2 * ch - gap) / 2);
  for (let i = 0; i < 4; i++){
    const [k, name, v, who] = items[i], col = i % 2, X = W - 80 - cw * (col + 1) - gap * col, Y = y0 + (i >> 1) * (ch + gap), c = CARD(x, X, Y, cw, ch, 30, i === 0), cx = X + cw / 2, r = ch * .19, iy = Y + ch * .41;
    txt(x, k, cx, Y + ch * .15, `900 ${Math.round(ch * .075)}px Tajawal`, c.acc, { shadow:false });
    if (who && who.team){ const im = await teamImg(who.team); if (im) fit(x, im, cx, iy, r * 2.2); else circleImg(x, null, cx, iy, r, true, initials(who.team.replace(/^ال/, ''))); }
    else if (who && who.p) circleImg(x, await playerImg(who.p.name, who.p.team), cx, iy, r, true, PERSON);
    fitTxt(x, name || '—', cx, Y + ch * .76, cw - 40, Math.round(ch * .1), 900, c.ink, { shadow:false });
    txt(x, v || 'لا توجد بيانات بعد', cx, Y + ch * .9, `800 ${Math.round(ch * .062)}px Tajawal`, c.sub, { shadow:false, dir: on && i === 0 ? 'ltr' : 'rtl' });
  }
  return footer(x, W, H);
}
TPL.splice(0, 0, ['leader', '🥇', 'متصدر الدوري', 'الأعلى رصيدًا والفارق عن الباقين'], ['awards', '🏅', 'جوائز الموسم', 'البطل والهداف وأفضل لاعب واللعب النظيف']);

/* stats tab: leader + fair play awards */
const _vStats4 = vStats;
vStats = function(){
  _vStats4();
  const aw = $('.awards'); if (!aw) return;
  const L = standings()[0], f = fairPlay()[0], card = (k, team, v) => `<div class="award">${team ? logo(team) : '<span class="av">—</span>'}<div class="tx"><div class="k">${k}</div><div class="v">${team ? esc(team) : '—'}</div><div class="s">${esc(v)}</div></div></div>`;
  aw.insertAdjacentHTML('afterbegin', card(eco().on ? '🥇 المتصدر (الأعلى رصيدًا)' : '🥇 المتصدر', L && L.p ? L.team : '', L && L.p ? PRV(L) : 'لا توجد نتائج بعد') + card('🕊️ اللعب النظيف', f ? f.team : '', f ? (f.cards ? f.cards + ' بطاقة في ' + f.p + ' مباريات' : 'بدون بطاقات') : 'لا توجد نتائج بعد'));
};

/* team page: balance, last money moves, share link */
const _openTeam4 = openTeam;
openTeam = function(n){
  _openTeam4(n);
  const sh = $('#sheet'), info = sh.querySelector('.info');
  if (eco().on && info){
    const L = ledger(n).slice(-6).reverse(), rk = standings().findIndex(x => x.team === n) + 1;
    info.insertAdjacentHTML('afterend', `<div class="card-box" style="margin:10px 0"><h4>💰 الرصيد ${money(balance(n))} — المركز ${rk}${rk === 1 ? ' 🥇' : ''}</h4><div class="raw">${L.map(q => `<div><span>${esc(q.txt)}</span><span dir="ltr" style="color:${q.a < 0 ? '#ef5350' : '#3ddc84'}">${q.a > 0 ? '+' : ''}${money(q.a)}</span></div>`).join('')}</div></div>`);
  }
  const acts = sh.querySelector('.acts'); if (acts && !$('#tm-share', sh)){ acts.insertAdjacentHTML('beforeend', '<button class="btn teal" id="tm-share">🔗 رابط الفريق</button>'); $('#tm-share', sh).onclick = () => shareLink((FIXED ? '#team/' : '#' + S.site + '/team/') + encodeURIComponent(n), n); }
};

/* player page: attendance + transfers */
function attendance(name, team){
  const ms = finished().filter(m => (m.t1 === team || m.t2 === team) && m.present); if (!ms.length) return null;
  return { of: ms.length, in: ms.filter(m => (m.present[m.t1 === team ? 't1' : 't2'] || []).includes(name)).length };
}
const _openPlayer4 = openPlayer;
openPlayer = function(name, team){
  _openPlayer4(name, team);
  const sh = $('#sheet2'), info = sh.querySelector('.info'); if (!info) return;
  const at = attendance(name, team), trs = transfers().filter(t => t.player === name);
  info.insertAdjacentHTML('afterend', `${at ? `<div class="note" style="text-align:center;margin:8px 0">✅ حضر ${at.in} من ${at.of} ${at.of > 2 ? 'مباريات' : 'مباراة'} لفريقه</div>` : ''}${trs.length ? `<div class="raw" style="text-align:right;margin-bottom:10px">${trs.map(t => `<div><span>🔁 ${esc(t.from || NOTEAM)} ← ${esc(t.to)} • ${t.price ? money(t.price) : 'مجانًا'}</span><span>${esc(trWhen(t))}</span></div>`).join('')}</div>` : ''}`);
};

/* ---- predictions ---- */
TABS.splice(TABS.findIndex(t => t[0] === 'fixtures') + 1, 0, ['predict', '🔮 التوقعات']);
const _render4 = render;
render = function(){ if (S.site && S.tab === 'predict') return vPredict(); return _render4(); };
async function vPredict(){
  const v = $('#view');
  if (!S.member){ v.innerHTML = `<div class="card-box" style="text-align:center;max-width:460px;margin:20px auto"><div style="font-size:2.4rem">🔮</div><h2 style="margin:6px 0">التوقعات للأعضاء</h2><p class="note">سجّل دخولك أو أنشئ حساب (للطلاب وأولياء الأمور) عشان تتوقع نتائج المباريات وتدخل ترتيب المتوقعين.</p><div class="row" style="justify-content:center"><button class="btn gold" id="pr-in">👤 دخول</button><button class="btn teal" id="pr-new">✨ حساب جديد</button></div></div>`; $('#pr-in').onclick = () => loginDialog(); $('#pr-new').onclick = () => signupDialog(); return; }
  if (!v.querySelector('.pred')) v.innerHTML = '<div class="empty">جاري التحميل...</div>';
  let j; try{ j = await api('predict?site=' + encodeURIComponent(S.site)); }catch(e){ v.innerHTML = '<div class="empty">تعذر تحميل التوقعات</div>'; return; }
  if (S.tab !== 'predict') return;
  const when = (d) => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString(DLOC, { weekday:'long', day:'numeric', month:'long' }) + ' • ' + timeOf(d); };
  let html = `<div class="pred"><div class="sec-title"><h2>🔮 توقعات الجمهور</h2><span class="note">النتيجة بالضبط = 3 نقاط • الفائز أو التعادل صح = نقطة • التوقع يقفل مع بداية المباراة</span></div>
    ${S.user ? `<p class="note" style="margin-top:0">تتوقع باسم: <b>${esc(S.user.name)}</b> — توقع واحد لكل مباراة، وتقدر تعدله قبل ما تبدأ.</p>` : '<p class="note" style="margin-top:0">التوقع لحسابات الطلاب وأولياء الأمور فقط — أنت تشوف النسب والترتيب.</p>'}`;
  html += j.upcoming.length ? j.upcoming.map(u => { const m = j.mine[u.id] || {}, pc = (k) => u.n ? Math.round(k / u.n * 100) : 0;
    return `<div class="card-box pr" data-fx="${esc(u.id)}"><div class="note" style="text-align:center;margin-bottom:8px">📅 ${esc(when(u.date))}</div>
      <div class="pr-row"><div class="pr-t">${logo(u.t1)}<b>${esc(u.t1)}</b></div><input data-s="1" inputmode="numeric" maxlength="2" value="${m.s1 != null ? m.s1 : ''}" data-digits="1"><span>-</span><input data-s="2" inputmode="numeric" maxlength="2" value="${m.s2 != null ? m.s2 : ''}" data-digits="1"><div class="pr-t">${logo(u.t2)}<b>${esc(u.t2)}</b></div></div>
      <div class="row" style="justify-content:center;margin-top:10px"><button class="btn gold sm" data-save>${j.mine[u.id] ? '✏️ تعديل توقعي' : '💾 حفظ توقعي'}</button></div>
      ${u.n ? `<div class="pr-bar"><i style="width:${pc(u.w1)}%"></i><i style="width:${pc(u.d)}%"></i><i style="width:${pc(u.w2)}%"></i></div><div class="note" style="text-align:center">فوز ${esc(u.t1)} ${pc(u.w1)}% • تعادل ${pc(u.d)}% • فوز ${esc(u.t2)} ${pc(u.w2)}% — ${u.n} توقع</div>` : '<div class="note" style="text-align:center;margin-top:6px">كن أول من يتوقع!</div>'}</div>`; }).join('') : '<div class="empty">لا توجد مباريات قادمة مفتوحة للتوقع الآن.</div>';
  html += (j.weeks || []).filter(w => w.top.length).map((w, i) => `<div class="card-box" style="margin-top:14px;${i ? '' : 'border-color:#e0b13a'}"><h4 style="margin:0 0 6px">${i ? '📅' : '🏅'} ${i ? 'أفضل المتوقعين' : 'بطل التوقعات'} — ${esc(new Date(w.day + 'T12:00:00Z').toLocaleDateString(DLOC, { weekday:'long', day:'numeric', month:'long' }))}</h4>${w.top.map((x, k) => `<div class="row" style="justify-content:space-between"><span>${['🥇', '🥈', '🥉'][k]} <b>${esc(x.name)}</b>${x.me ? ' (أنت)' : ''}</span><span>${x.pts} نقطة${x.exact ? ` • ${x.exact} بالضبط` : ''}</span></div>`).join('')}</div>`).slice(0, 2).join('') + `<div class="sec-title" style="margin-top:18px"><h2>🏆 ترتيب المتوقعين في الموسم</h2></div>` + (j.board.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>#</th><th style="text-align:right">الاسم</th><th>توقعات</th><th>بالضبط</th><th>النقاط</th></tr></thead><tbody>${j.board.map((b, i) => `<tr class="${b.me ? 'top' : ''}"><td>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td><td class="nm">${esc(b.name)}${b.me ? ' (أنت)' : ''}</td><td>${b.n}</td><td>${b.exact}</td><td class="pts">${b.pts}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">يظهر الترتيب بعد أول مباراة فيها توقعات.</div>');
  v.innerHTML = html + '</div>';
  if (!S.user) $$('.pr [data-save], .pr input').forEach(x => { x.disabled = true; if (x.matches('[data-save]')) x.closest('.row').remove(); });
  $$('.pr [data-save]').forEach(b => b.onclick = async () => {
    const box = b.closest('.pr'), s1 = box.querySelector('[data-s="1"]').value, s2 = box.querySelector('[data-s="2"]').value;
    if (s1 === '' || s2 === ''){ toast('اكتب النتيجة المتوقعة للفريقين'); return; }
    b.disabled = true;
    try{ await api('predict', { method:'POST', body:{ site:S.site, fixture:box.dataset.fx, s1:+s1, s2:+s2 } }); toast('✓ تم حفظ توقعك'); vPredict(); }
    catch(e){ b.disabled = false; toast(e.message === 'closed' ? 'انتهى وقت التوقع لهذه المباراة' : e.message === 'too-many' ? 'محاولات كثيرة — جرّب بعدين' : e.message === 'need-account' ? 'التوقع لحسابات الأعضاء فقط' : 'تعذر الحفظ: ' + e.message); }
  });
}

/* ---- ready texts: duty reminders + the post of the day ---- */
function textSheet(title, items){
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">${title}</h2><button class="x" data-close>✕</button></div>
    ${items.map((it, i) => `<div class="card-box"><h4>${esc(it[0])}</h4><textarea rows="${Math.min(14, it[1].split('\n').length + 1)}" style="width:100%" data-tx="${i}">${esc(it[1])}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn teal sm" data-cp="${i}">📋 نسخ</button><a class="btn sm" data-wa="${i}" target="_blank" rel="noopener">💬 واتساب</a></div></div>`).join('') || '<div class="empty">لا يوجد شيء الآن.</div>'}
    <div class="acts"><span></span><button class="btn" data-close>إغلاق</button></div>`);
  const val = (i) => $(`[data-tx="${i}"]`, sh).value;
  $$('[data-cp]', sh).forEach(b => b.onclick = async () => { try{ await navigator.clipboard.writeText(val(+b.dataset.cp)); toast('✓ تم النسخ'); }catch(e){ $(`[data-tx="${b.dataset.cp}"]`, sh).select(); document.execCommand('copy'); toast('✓ تم النسخ'); } });
  $$('[data-wa]', sh).forEach(a => a.onclick = () => { a.href = 'https://wa.me/?text=' + encodeURIComponent(val(+a.dataset.wa)); });
}
function dutyMessages(){
  const today = dateOnly(new Date()), fd = fxDays().find(k => k >= today); if (!fd) return [];
  const names = teamNames(), out = [], seen = new Set();
  siteFx().filter(f => dateOnly(f.date) === fd).forEach(f => {
    const mm = /المهام:\s*(.+)$/.exec(f.note || ''); if (!mm) return;
    mm[1].split(/[،,]/).map(s => s.trim()).filter(Boolean).forEach(part => {
      const team = names.find(n => part.includes(n)); if (!team || seen.has(team)) return; seen.add(team);
      const duty = part.replace(team, '').trim(), my = siteFx().find(g => dateOnly(g.date) === fd && (g.t1 === team || g.t2 === team));
      out.push([`🧹 مجموعة ${team} — ${duty}`, `السلام عليكم مجموعة ${team} 👋\nتذكير: مهمتكم يوم ${dayLabel(fd)} هي *${duty}* 🧹\n${my ? `ومباراتكم: ${my.t1} × ${my.t2}${my.noTime ? '' : ' الساعة ' + timeOf(my.date)}\n` : ''}بالتوفيق 🤝\n— دوري مرتقى الاحترافي`]);
    });
  });
  return out;
}
function postText(){
  const rd = resDays()[0], today = dateOnly(new Date()), fd = fxDays().find(k => k >= today), L = [];
  L.push('🏟️ *دوري مرتقى الاحترافي*');
  if (rd){
    L.push('', `📋 نتائج ${dayLabel(rd)}:`);
    finished().filter(m => dateOnly(m.date) === rd).sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(m => {
      L.push(`⚽ ${m.t1} ${m.s1} - ${m.s2} ${m.t2}`);
      const g = [...goalNames(m, 1), ...goalNames(m, 2)]; if (g.length) L.push('   الأهداف: ' + g.join('، '));
    });
  }
  const st = standings().filter(r => r.p);
  if (st.length){ L.push('', eco().on ? '💰 ترتيب الأرصدة:' : '🏆 الترتيب:'); st.forEach((r, i) => L.push(`${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'} ${r.team} — ${PRV(r)}`)); }
  const b = S.cfg.best; if (b && b.name) L.push('', `🌟 ${b.note || 'رجل المباريات'}: ${b.name}${b.team ? ' (' + b.team + ')' : ''}`);
  const sc = playerStats().filter(p => p.g > 0).sort((a, c) => c.g - a.g)[0]; if (sc) L.push(`⚽ الهداف: ${sc.name} — ${GW(sc.g)}`);
  if (suspList().length) L.push('', '⛔ موقوفون الجولة الجاية: ' + suspList().map(x => x.name).join('، '));
  if (fd){ L.push('', `📅 الجولة القادمة ${dayLabel(fd)}:`); siteFx().filter(f => dateOnly(f.date) === fd).forEach(f => L.push(`• ${f.t1} × ${f.t2}${f.noTime ? '' : ' — ' + timeOf(f.date)}`)); }
  return L.join('\n');
}
const _vFixtures4 = vFixtures;
vFixtures = function(){
  _vFixtures4();
  if (!can('manager')) return;
  const t = $('#view .sec-title') || $('#view'); t.insertAdjacentHTML('afterend', '<div class="row" style="margin:6px 0 12px"><button class="btn teal sm" id="duty-msg">📲 رسائل تذكير المهام</button></div>');
  $('#duty-msg').onclick = () => textSheet('📲 رسائل تذكير المهام', dutyMessages());
};
const _vDesigns4 = vDesigns;
vDesigns = function(){
  _vDesigns4();
  const box = $('.card-box.ready') || $('.dz-side'); if (!box || $('#post-tx')) return;
  box.insertAdjacentHTML(box.classList.contains('ready') ? 'beforeend' : 'afterbegin', '<div class="row" style="margin-top:8px;gap:6px"><button class="btn teal sm" id="post-tx">📝 نص المنشور</button><button class="btn sm" id="duty-tx">📲 رسائل المهام</button></div>');
  $('#post-tx').onclick = () => textSheet('📝 نص منشور الجولة', [['واتساب / انستقرام', postText()]]);
  $('#duty-tx').onclick = () => textSheet('📲 رسائل تذكير المهام', dutyMessages());
};

/* ---- phone notifications ---- */
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushKey = () => { try{ return localStorage.getItem('mlog-push') || ''; }catch(e){ return ''; } };
function renderPush(){
  let b = $('#push-btn'); if (!pushOK()){ if (b) b.remove(); return; }
  if (!b){ $('#auth-btn').insertAdjacentHTML('beforebegin', '<button class="auth" id="push-btn" type="button"></button>'); b = $('#push-btn'); b.onclick = togglePush; }
  const on = S.site && pushKey() === S.site; b.hidden = !S.site; b.textContent = on ? '🔔 التنبيهات مفعلة' : '🔕 فعّل التنبيهات'; b.classList.toggle('on', !!on);
}
const u8 = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function togglePush(){
  if (!S.site){ toast('افتح الدوري أولًا'); return; }
  const b = $('#push-btn'); b.disabled = true;
  try{
    const reg = await navigator.serviceWorker.register('/push-sw.js'); await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (pushKey() === S.site){
      if (sub){ await api('push?site=' + encodeURIComponent(S.site) + '&endpoint=' + encodeURIComponent(sub.endpoint), { method:'DELETE' }).catch(() => {}); await sub.unsubscribe(); }
      try{ localStorage.removeItem('mlog-push'); }catch(e){} toast('🔕 تم إيقاف التنبيهات');
    } else {
      if ((await Notification.requestPermission()) !== 'granted'){ toast('لازم تسمح بالإشعارات من إعدادات المتصفح'); return; }
      if (!sub){ const k = (await api('push')).key; sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:u8(k) }); }
      if (pushKey() && pushKey() !== S.site) await fetch('/api/push?site=' + encodeURIComponent(pushKey()) + '&endpoint=' + encodeURIComponent(sub.endpoint), { method:'DELETE' }).catch(() => {});
      await api('push', { method:'POST', body:{ site:S.site, sub:sub.toJSON() } });
      try{ localStorage.setItem('mlog-push', S.site); }catch(e){}
      toast('🔔 تمام! يجيك تنبيه مع بداية كل مباراة وكل هدف والنتيجة النهائية', 4500);
    }
  }catch(e){ toast(/iphone|ipad/i.test(navigator.userAgent) ? 'على الآيفون: أضف الموقع للشاشة الرئيسية أولًا (مشاركة ← إضافة إلى الشاشة الرئيسية) ثم فعّل التنبيهات منه' : 'تعذر تفعيل التنبيهات: ' + e.message, 6000); }
  finally{ b.disabled = false; renderPush(); }
}
const _renderTabs4 = renderTabs;
renderTabs = function(){ _renderTabs4(); renderPush(); };
const _vAdmin4 = vAdmin;
vAdmin = async function(){
  await _vAdmin4();
  const s = $('#tv-save'); if (!s || $('#push-test')) return;
  s.insertAdjacentHTML('afterend', '<button class="btn" id="push-test">🔔 إرسال تنبيه تجربة</button>');
  $('#push-test').onclick = async () => { try{ const r = await api('push', { method:'POST', body:{ site:S.site, test:true } }); toast(r.subs ? `✓ وصل لـ ${r.sent} من ${r.subs} جهاز` : 'ما فيه أحد مفعّل التنبيهات لهذا الرابط بعد'); }catch(e){ toast('تعذر الإرسال: ' + e.message); } };
};

/* ---- delete a player (staff) ---- */
const _openPlayer6 = openPlayer;
openPlayer = function(name, team){
  _openPlayer6(name, team);
  if (!can('manager')) return;
  const sh = $('#sheet2'), row = sh.querySelector('.row:last-child'); if (!row || $('#op-del', sh)) return;
  row.insertAdjacentHTML('beforeend', '<button class="btn red" id="op-del">🗑️ حذف اللاعب</button>');
  $('#op-del', sh).onclick = async () => {
    if (!(await confirmBox('حذف اللاعب', `حذف <b>${esc(name)}</b> من ${esc(team || NOTEAM)}؟ أهدافه وبطاقاته في المباريات السابقة تبقى في السجل.`, 'حذف'))) return;
    if (await trySave(c => { const l = team && c.teams[team] ? c.teams[team].players : (c.free = c.free || []), i = (l || []).findIndex(x => x.name === name); if (i < 0){ toast('اللاعب غير موجود'); return false; } l.splice(i, 1); }, `delete player ${name}`, '✓ تم حذف اللاعب')){ closeSheet2(); render(); }
  };
};

/* ---- team accounts: admin creates them, a team bids in auctions for itself ---- */
const _vAdmin6 = vAdmin;
vAdmin = async function(){
  await _vAdmin6();
  if (!can('manager') || $('#ta-box')) return;
  const anchor = $('#view .card-box'); if (!anchor) return;
  anchor.insertAdjacentHTML('beforebegin', `<div class="card-box" id="ta-box"><h4>🛡️ حسابات الفرق</h4>
    <p class="note" style="margin-top:0">كل فريق يدخل برمزه الخاص ويقدر يزاود على اللاعبين في المزادات باسم فريقه بس (ما يقدر يعدل أي شي ثاني). الرمز يظهر مرة وحدة وقت الإنشاء — أعطه لمسؤول الفريق.</p>
    <div id="ta-list" class="raw" style="margin-bottom:10px">جاري التحميل...</div>
    <div class="row"><select id="ta-t">${teamNames().filter(n => !(teamInfo(n) || {}).custom).map(n => `<option>${esc(n)}</option>`).join('')}</select><input id="ta-l" placeholder="اسم المسؤول (اختياري)" style="width:170px"><input id="ta-c" placeholder="الرمز (4 خانات أو أكثر)" autocomplete="off" style="width:170px"><button class="btn teal sm" id="ta-g" title="رمز عشوائي">🎲</button><button class="btn gold sm" id="ta-add">➕ إنشاء حساب</button></div></div>`);
  const load = async () => {
    try{ const j = await api('admin?what=taccs&site=' + encodeURIComponent(S.site)), L = j.accounts || [];
      $('#ta-list').innerHTML = L.length ? L.map(a => `<div><span>🛡️ <b>${esc(a.team)}</b>${a.label ? ' — ' + esc(a.label) : ''} <small class="note">${esc(new Date(a.t).toLocaleDateString(DLOC))}</small></span><button class="btn sm red" data-tad="${esc(a.id)}">حذف</button></div>`).join('') : '<div class="note">لا توجد حسابات فرق بعد.</div>';
      $$('[data-tad]').forEach(b => b.onclick = async () => { if (!(await confirmBox('حذف حساب الفريق', 'يوقف دخول هذا الفريق برمزه. متأكد؟', 'حذف'))) return; try{ await api('admin', { method:'POST', body:{ op:'tacc-del', id:b.dataset.tad } }); toast('✓ تم الحذف'); load(); }catch(e){ toast(e.message); } });
    }catch(e){ $('#ta-list').textContent = 'تعذر التحميل: ' + e.message; }
  };
  load();
  $('#ta-g').onclick = () => { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; $('#ta-c').value = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => a[b % a.length]).join(''); };
  $('#ta-add').onclick = async () => {
    const team = $('#ta-t').value, code = $('#ta-c').value.trim(), label = $('#ta-l').value.trim();
    if (code.length < 4){ toast('الرمز لازم 4 خانات أو أكثر'); return; }
    try{ await api('admin', { method:'POST', body:{ op:'tacc-add', site:S.site, team, code, label } });
      await textSheet('🛡️ حساب ' + team, [['أرسله لمسؤول الفريق', `حساب فريق ${team} في دوري مرتقى 🛡️\nالرابط: ${location.origin + location.pathname}\nاضغط «دخول المسؤولين» واكتب الرمز: ${code}\nبعدها من تبويب «الانتقالات» تقدر تزاود على اللاعبين في المزادات.`]]);
      $('#ta-c').value = ''; $('#ta-l').value = ''; load();
    }catch(e){ toast(e.message === 'code-in-use' ? 'هذا الرمز مستخدم — اختر رمز ثاني' : 'تعذر الإنشاء: ' + e.message); }
  };
};

/* ---- league management income from auctions (bank tab, staff) ---- */
const _vBank7 = vBank;
vBank = function(){
  _vBank7();
  if (!can('manager')) return;
  const tr = transfers().filter(t => t.price), kp = ((S.cfg && S.cfg.adj) || []).filter(a => a.keep || /^🔨/.test(a.note || '')), done = kp.filter(a => !a.keep || keepMatch(a)), held = kp.filter(a => a.keep && !keepMatch(a)), tot = (l) => l.reduce((x, a) => x - adjAmount(a), 0);
  const sum = tr.reduce((x, t) => x + t.price - (+t.back || 0), 0) + tot(done);
  const rows = [...tr.map(t => [`${esc(t.to)} ${t.league ? 'ربح مزاد' : 'استعار'} ${esc(t.player)} بـ ${money(t.price)}${t.back ? ` (منها ${money(t.back)} لفريق ${esc(t.from)})` : ''}`, t.price - (+t.back || 0)]),
    ...done.map(a => [`${esc(a.team)} احتفظ بـ ${esc(a.player || 'لاعبه')} بـ ${money(-a.amount)}${a.keep && keepLost(a) ? ' وخسر مباراته، فدفع 30٪' : ''}`, -adjAmount(a)])];
  $('#view .sec-title').insertAdjacentHTML('afterend', `<div class="card-box" style="margin-bottom:12px"><h4>📈 صندوق الاستثمارات: <span dir="ltr">${money(sum)}</span></h4><div class="note">${rows.length ? `<ul class="ai-ul">${rows.map(([t, v]) => `<li>${t}: <b dir="ltr">+${money(v)}</b></li>`).join('')}</ul>` : 'لا توجد مبالغ بعد.'}${held.length ? `⏳ محجوز حتى نتيجة المباراة: ${money(tot(held))}` : ''}</div></div>`);
};

/* ---- lineup board: the team captain places each player in his position (private to the team and management) ---- */
const okForm = (f) => { const r = String(f || '').split('-').map(Number); return r.length >= 3 && r.length <= 6 && r[0] === 1 && r.every(n => Number.isInteger(n) && n >= 1 && n <= 5) && r.reduce((a, b) => a + b, 0) === LU_N; };
const luLockAt = (f) => Date.parse(f.date) + (f.noTime ? 12 * 36e5 : -10 * 6e4);
const LU_N = 8, FORMS8 = ['1-3-3-1', '1-3-2-2', '1-2-3-2', '1-4-2-1', '1-2-4-1', '1-3-1-3'];
const rowName = (i, n) => i === 0 ? 'حارس' : i === n - 1 ? 'هجوم' : i === 1 ? 'دفاع' : 'وسط';
const defPos = (i, n, k, j) => { const edge = k >= 3 && (j === 0 || j === k - 1), side = j === 0 ? 'أيسر' : 'أيمن';
  if (i === 0) return 'حارس'; if (i === 1) return edge ? 'ظهير ' + side : 'قلب دفاع'; if (i === n - 1) return edge ? 'جناح ' + side : 'مهاجم';
  if (edge) return 'جناح ' + side; return n > 4 ? (i === 2 ? 'وسط دفاعي (محور)' : 'وسط هجومي (صانع ألعاب)') : 'وسط'; };
const luSlots = (form) => { const rows = String(form).split('-').map(Number), out = []; rows.forEach((k, i) => { for (let j = 0; j < k; j++) out.push({ row:i, rows:rows.length, k, j, pos:defPos(i, rows.length, k, j) }); }); return out; };
const slotXY = (half, SL, i) => { const d = half.xy && half.xy[i]; if (d) return d; const q = SL[i]; return [(q.k === 2 ? (q.j ? .72 : .28) : (q.j + .5) / q.k) * 100, (1 - (q.row + .5) / q.rows) * 100]; };
const slotPos = (half, SL, i) => (half.pos && half.pos[i]) || SL[i].pos;
const posShort = (p) => String(p || '').replace(/\s*\(.*\)/, '');
TABS.splice(TABS.findIndex(t => t[0] === 'predict') + 1, 0, ['lineup', '🧩 التشكيلة']);
const luAllowed = () => can('manager') || (S.role === 'team' && S.team && S.team.site === S.site);
const _renderTabs7 = renderTabs;
renderTabs = function(){ _renderTabs7(); if (!luAllowed()){ const b = $('#tab-row [data-t="lineup"]'); if (b) b.remove(); } };
const _render7 = render;
render = function(){ if (S.site && S.tab === 'lineup'){ if (luAllowed()) return vLineup(); S.tab = 'matches'; } return _render7(); };
function luPlayers(team){
  const own = ((teamInfo(team) || {}).players || []).map(p => p.name).filter(n => !trPending().some(t => t.player === n && t.from === team));
  return [...own, ...trPending().filter(t => t.to === team).map(t => t.player)];
}
async function vLineup(){
  const team = S.team && S.role === 'team' ? S.team.team : (S.luTeam && teamInfo(S.luTeam) ? S.luTeam : teamNames()[0]);
  const v = $('#view'); if (!(S.lu && S.lu.team === team)) v.innerHTML = '<div class="empty">جاري التحميل...</div>';
  let lu = null; if (!(S.lu && S.lu.team === team)){ let lk = false; try{ const j0 = await api('lineup?site=' + encodeURIComponent(S.site) + '&team=' + encodeURIComponent(team)); lu = j0.lineup; lk = !!j0.locked; }catch(e){} if (S.tab !== 'lineup') return; S.luLock = lk;
    const half = (h) => ({ form:okForm((h || {}).form) ? h.form : FORMS8[0], slots:((h || {}).slots || []).slice(0, LU_N), pos:((h || {}).pos || []).slice(0, LU_N), xy:((h || {}).xy || []).slice(0, LU_N) });
    S.lu = { team, h1:half(lu && lu.h1), h2:half(lu && lu.h2), cap:(lu && lu.cap) || '', note:(lu && lu.note) || '', fixture:(lu && lu.fixture) || '', t:lu && lu.t }; S.luH = 1; }
  const st = S.lu, H = S.luH === 2 ? 2 : 1, cur = st['h' + H], SL = luSlots(cur.form), ps = luPlayers(team), played = new Set(S.matches.map(m => m.fixture).filter(Boolean));
  const fx = S.fixtures.filter(f => (!f.site || f.site === S.site) && (f.t1 === team || f.t2 === team) && !played.has(f.id) && (can('manager') ? fxEnd(f) : luLockAt(f)) > Date.now()).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const RO = (S.luLock || luStaff()) && !can('manager'), lf = st.fixture && S.fixtures.find(f => f.id === st.fixture);
  const pp = (p) => (findPlayer(p, team) || findPlayer(p) || {}).pos || '';
  const opt = (sel) => '<option value="">—</option>' + ps.map(p => `<option value="${esc(p)}" ${p === sel ? 'selected' : ''}>${esc(p)}${pp(p) ? ' • ' + esc(posShort(pp(p))) : ''}</option>`).join('');
  v.innerHTML = `<div class="sec-title"><h2>🧩 تشكيلة ${esc(team)}</h2><span class="note">🔒 تشوفها ${S.role === 'team' ? 'أنتم والإدارة' : 'الإدارة والفريق'} فقط — وتنكشف للجمهور قبل المباراة بـ10 دقائق</span></div>
    ${can('manager') ? `<label class="card-box" style="display:flex;gap:8px;align-items:center;justify-content:center;margin-bottom:10px;cursor:pointer"><input type="checkbox" id="lu-staff" ${luStaff() ? 'checked' : ''}> 🔒 اقفل تصميم التشكيلة على الفرق — الإدارة تنزل تشكيلة كل فريق</label>` : luStaff() ? '<div class="card-box" style="text-align:center;margin-bottom:10px">🔒 الإدارة هي اللي تنزل تشكيلة الفرق — تقدرون تشوفونها هنا.</div>' : ''}
    ${S.luLock ? `<div class="card-box" style="text-align:center;margin-bottom:10px">🔒 التشكيلة مقفلة — ${lf ? `مباراة ${esc(lf.t1)} × ${esc(lf.t2)} بدأت` : 'المباراة بدأت'}${RO ? '<div class="row" style="justify-content:center;margin-top:8px"><button class="btn gold sm" id="lu-next">➡️ جهّز تشكيلة المباراة الجاية</button></div>' : '<div class="note">الإدارة تقدر تعدّل.</div>'}</div>` : ''}
    <div id="lu-wrap" class="${RO ? 'lu-ro' : ''}">
    <div class="bar">${can('manager') ? `<select id="lu-team">${teamNames().filter(n => !(teamInfo(n) || {}).custom).map(n => `<option ${n === team ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}
      <select id="lu-m"><option value="">المباراة القادمة</option>${fx.map(f => `<option value="${esc(f.id)}" ${st.fixture === f.id ? 'selected' : ''}>${esc(f.t1)} × ${esc(f.t2)} — ${esc(dateKey(f.date))}</option>`).join('')}</select></div>
    <div class="pills" style="display:flex;gap:8px;justify-content:center;margin:6px 0"><button class="pill ${H === 1 ? 'on' : ''}" data-lh="1">1️⃣ الشوط الأول</button><button class="pill ${H === 2 ? 'on' : ''}" data-lh="2">2️⃣ الشوط الثاني</button></div>
    <div class="row" style="justify-content:center"><label class="note">الخطة (${LU_N} لاعبين)</label><select id="lu-f">${(FORMS8.includes(cur.form) ? FORMS8 : [...FORMS8, cur.form]).map(f => `<option ${f === cur.form ? 'selected' : ''}>${f}</option>`).join('')}<option value="__c">✏️ خطة من عندك…</option></select>${H === 2 ? '<button class="btn sm" id="lu-cp">📋 نفس الشوط الأول</button>' : ''}</div>
    <div class="row" id="lu-cf" style="justify-content:center;margin-top:6px;display:none"><input id="lu-cfi" dir="ltr" placeholder="مثال: 1-2-4-1" style="width:150px;text-align:center"><button class="btn teal sm" id="lu-cfo">✓ اعتمد الخطة</button><span class="note">الحارس 1 ثم الصفوف من الدفاع للهجوم — المجموع ${LU_N}</span></div>
    <div class="note" style="text-align:center;margin-top:6px">✥ اسحب أي لاعب بيدك وحطه وين تبي في الملعب${(cur.xy || []).some(Boolean) ? ' • <button class="btn sm" id="lu-rs">↺ رجّع الترتيب حسب الخطة</button>' : ''}</div>
    <div class="lu-pitch">${SL.map((q, i) => `<div class="lu-slot" data-ls="${i}" style="left:${slotXY(cur, SL, i)[0]}%;top:${slotXY(cur, SL, i)[1]}%"><b class="lu-h" data-dh="${i}" title="اسحب">✥</b><select class="lu-pos" data-sp="${i}">${POSITIONS.map(p => `<option ${p === slotPos(cur, SL, i) ? 'selected' : ''}>${p}</option>`).join('')}</select><select data-sl="${i}">${opt(cur.slots[i])}</select></div>`).join('')}</div>
    <div class="grid2" style="margin-top:10px"><div class="fld"><label>©️ القائد</label><select id="lu-cap">${opt(st.cap)}</select></div><div class="fld"><label>🪑 الاحتياط في الشوط ${H === 1 ? 'الأول' : 'الثاني'}</label><div class="note" id="lu-bench"></div></div></div>
    <div class="fld"><label>📝 ملاحظات الخطة</label><textarea id="lu-note" rows="3" placeholder="مثال: الضغط العالي أول 5 دقائق...">${esc(st.note || '')}</textarea></div>
    <div class="row" style="margin-top:10px"><button class="btn gold" id="lu-save">💾 حفظ التشكيلتين</button><select id="lu-dh"><option value="0">تصميم الشوطين</option><option value="1">تصميم الشوط الأول</option><option value="2">تصميم الشوط الثاني</option></select><button class="btn teal" id="lu-dz">🎨 تصميم التشكيلة</button>${st.t ? `<span class="note">آخر حفظ: ${esc(new Date(st.t).toLocaleString('ar-SA'))}</span>` : ''}</div>
    </div><div id="lu-out" style="margin-top:12px"></div>`;
  const nx = $('#lu-next'); if (nx) nx.onclick = () => { S.luLock = false; st.fixture = ''; vLineup(); };
  const lk = $('#lu-staff'); if (lk) lk.onchange = async () => { const on = lk.checked; if (await trySave(c => { c.game = Object.assign({}, c.game, { luStaff:on }); }, 'lineup board ' + (on ? 'locked' : 'open'), on ? '✓ قفلت التشكيلة على الفرق' : '✓ الفرق تقدر تصمم تشكيلتها')) vLineup(); else lk.checked = !on; };
  const sync = () => { cur.slots = SL.map((_, i) => $(`[data-sl="${i}"]`).value); cur.pos = SL.map((_, i) => $(`[data-sp="${i}"]`).value); st.cap = $('#lu-cap').value; st.note = $('#lu-note').value; st.fixture = $('#lu-m').value;
    const used = new Set(cur.slots.filter(Boolean)); $('#lu-bench').textContent = ps.filter(p => !used.has(p)).join('، ') || '—';
    $$('.lu-slot select').forEach(s => [...s.options].forEach(o => { o.disabled = !!o.value && o.value !== s.value && used.has(o.value); })); };
  $$('.lu-slot select, #lu-cap, #lu-note, #lu-m').forEach(e => e.onchange = e.oninput = sync); sync();
  $$('[data-sl]').forEach(s => s.addEventListener('change', () => { const p = pp(s.value), i = +s.dataset.sl; if (p && POSITIONS.includes(p) && !(cur.pos && cur.pos[i] && cur.pos[i] !== SL[i].pos)){ $(`[data-sp="${i}"]`).value = p; sync(); } }));
  const lt = $('#lu-team'); if (lt) lt.onchange = () => { S.luTeam = lt.value; S.lu = null; vLineup(); };
  $$('[data-lh]').forEach(b => b.onclick = () => { sync(); S.luH = +b.dataset.lh; vLineup(); });
  $('#lu-f').onchange = () => { if ($('#lu-f').value !== '__c') cur.xy = []; if ($('#lu-f').value === '__c'){ $('#lu-cf').style.display = 'flex'; $('#lu-cfi').focus(); return; } sync(); cur.form = $('#lu-f').value; cur.pos = []; vLineup(); };
  $('#lu-cfo').onclick = () => { const f = $('#lu-cfi').value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d]+/g, '-').replace(/^-|-$/g, '');
    if (!okForm(f)){ toast(`الخطة لازم تبدأ بـ 1 (الحارس) ومجموعها ${LU_N} — مثل 1-2-4-1`); return; } sync(); cur.form = f; cur.pos = []; cur.xy = []; vLineup(); };
  const rs = $('#lu-rs'); if (rs) rs.onclick = () => { sync(); cur.xy = []; vLineup(); };
  const pitch = $('.lu-pitch');
  $$('[data-dh]').forEach(hd => hd.onpointerdown = (e) => {
    e.preventDefault(); const i = +hd.dataset.dh, el = hd.parentElement, R = pitch.getBoundingClientRect(); hd.setPointerCapture(e.pointerId); el.classList.add('drag');
    const mv = (ev) => { const px = Math.max(6, Math.min(94, (ev.clientX - R.left) / R.width * 100)), py = Math.max(5, Math.min(95, (ev.clientY - R.top) / R.height * 100)); el.style.left = px + '%'; el.style.top = py + '%'; (cur.xy = cur.xy || [])[i] = [Math.round(px * 10) / 10, Math.round(py * 10) / 10]; };
    hd.onpointermove = mv; hd.onpointerup = hd.onpointercancel = (ev) => { hd.onpointermove = hd.onpointerup = hd.onpointercancel = null; el.classList.remove('drag'); for (let k = 0; k < LU_N; k++) if (!cur.xy[k]) cur.xy[k] = slotXY({}, SL, k); if (!$('#lu-rs')) $('.lu-pitch').previousElementSibling.insertAdjacentHTML('beforeend', ' • <button class="btn sm" id="lu-rs">↺ رجّع الترتيب حسب الخطة</button>'), $('#lu-rs').onclick = () => { sync(); cur.xy = []; vLineup(); }; };
  });
  $('#lu-cfi').onkeydown = (e) => { if (e.key === 'Enter') $('#lu-cfo').click(); };
  const cp = $('#lu-cp'); if (cp) cp.onclick = () => { st.h2 = { form:st.h1.form, slots:st.h1.slots.slice(), pos:(st.h1.pos || []).slice(), xy:(st.h1.xy || []).map(p => p && p.slice()) }; vLineup(); };
  $('#lu-save').onclick = async () => { sync(); const miss = ['h1', 'h2'].filter(h => st[h].slots.filter(Boolean).length < LU_N).map(h => h === 'h1' ? 'الأول' : 'الثاني');
    try{ const j = await api('lineup', { method:'POST', body:{ site:S.site, team, lineup:{ h1:st.h1, h2:st.h2, cap:st.cap, note:st.note, fixture:st.fixture } } }); st.t = j.lineup && j.lineup.t; st.fixture = (j.lineup && j.lineup.fixture) || ''; const mm = $('#lu-m'); if (mm) mm.value = st.fixture; toast(miss.length ? `✓ حُفظت — باقي مراكز فاضية في الشوط ${miss.join(' و')}` : '✓ تم حفظ التشكيلتين'); }catch(e){ toast(e.message === 'locked' ? '🔒 التشكيلة مقفلة — المباراة بدأت' : 'تعذر الحفظ: ' + e.message); } };
  $('#lu-dz').onclick = async () => { sync(); const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; await drawLineup(c.getContext('2d'), 1080, 1350, team, st, +$('#lu-dh').value);
    const out = $('#lu-out'); out.innerHTML = ''; c.style.cssText = 'width:100%;max-width:420px;border-radius:18px;display:block;margin:0 auto'; out.appendChild(c);
    out.insertAdjacentHTML('beforeend', '<div class="row" style="justify-content:center;margin-top:8px"><button class="btn gold" id="lu-sh">📤 مشاركة / تنزيل</button></div>');
    $('#lu-sh').onclick = async () => { const blob = await new Promise(r => c.toBlob(r, 'image/png')), f = new File([blob], 'murtqa-lineup.png', { type:'image/png' });
      try{ if (navigator.canShare && navigator.canShare({ files:[f] })){ await navigator.share({ files:[f], title:'تشكيلة ' + team }); return; } }catch(e){ return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }; };
}
async function drawPitch(x, X, Y, w, h, team, half, cap, label){
  const SL = luSlots(half.form);
  if (label){ x.save(); rr(x, X + w / 2 - 130, Y - 62, 260, 50, 25); x.fillStyle = PAL.accent; x.fill(); x.restore(); txt(x, label, X + w / 2, Y - 27, '900 30px Tajawal', PAL.light ? '#ffffff' : '#062a2a', { shadow:false }); }
  x.save(); rr(x, X, Y, w, h, 30); x.clip();
  const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, '#1f8f5a'); g.addColorStop(1, '#156b43'); x.fillStyle = g; x.fillRect(X, Y, w, h);
  for (let i = 1; i < 8; i += 2){ x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(X, Y + i * h / 8, w, h / 8); }
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 4; x.strokeRect(X + 12, Y + 12, w - 24, h - 24);
  x.beginPath(); x.moveTo(X + 12, Y + h / 2); x.lineTo(X + w - 12, Y + h / 2); x.stroke(); x.beginPath(); x.arc(X + w / 2, Y + h / 2, w * .13, 0, 7); x.stroke();
  x.strokeRect(X + w * .28, Y + 12, w * .44, h * .1); x.strokeRect(X + w * .28, Y + h - 12 - h * .1, w * .44, h * .1);
  x.restore();
  const tl = await teamImg(team); if (tl){ x.globalAlpha = .12; fit(x, tl, X + w / 2, Y + h / 2, w * .45); x.globalAlpha = 1; }
  const rows = SL[0] ? SL[0].rows : 4, r = Math.min(62, h / rows * (rows >= 5 ? .18 : .24), w / 4 * .3), small = w < 600;
  for (let i = 0; i < SL.length; i++){
    const q = SL[i], name = half.slots[i], free = !!(half.xy && half.xy[i]), kk = free ? 3 : q.k, xy = slotXY(half, SL, i), hw = Math.min(210, (w - 32) / Math.max(kk, 2) - 8) / 2;
    const cx = free ? Math.max(X + 10 + hw, Math.min(X + w - 10 - hw, X + w * xy[0] / 100)) : X + 16 + (w - 32) * xy[0] / 100, cy = Math.max(Y + r + 44, Math.min(Y + h - r - 56, Y + h * xy[1] / 100 - r * .3));
    const ps2 = posShort(slotPos(half, SL, i)), pz = small ? 17 : 21; x.font = `800 ${pz}px Tajawal`; const pw = Math.min(x.measureText(ps2).width + 18, (w - 32) / Math.max(kk, 2) - 8);
    x.save(); rr(x, cx - pw / 2, cy - r - pz - 14, pw, pz + 10, (pz + 10) / 2); x.fillStyle = PAL.accent; x.fill(); x.restore();
    txt(x, ps2, cx, cy - r - 9 - pz * .2, `800 ${pz}px Tajawal`, PAL.light ? '#ffffff' : '#062a2a', { shadow:false });
    circleImg(x, name ? await playerImg(name, team) : null, cx, cy, r, true, PERSON);
    x.save(); x.lineWidth = small ? 4 : 5; x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); x.restore();
    if (name && name === cap){ const cr = small ? 15 : 20; x.fillStyle = '#f5c95c'; x.beginPath(); x.arc(cx + r * .75, cy - r * .75, cr, 0, 7); x.fill(); txt(x, 'C', cx + r * .75, cy - r * .75 + cr * .45, `900 ${cr * 1.2}px Tajawal`, '#2a1c00', { shadow:false }); }
    const label2 = name ? shortName(name) : '—', tw = hw * 2, th = small ? 36 : 46;
    let z = small ? 22 : 28; x.font = `900 ${z}px Tajawal`; while (x.measureText(label2).width > tw - 12 && z > 11){ z--; x.font = `900 ${z}px Tajawal`; }
    x.save(); rr(x, cx - tw / 2, cy + r + 6, tw, th, th / 2); x.fillStyle = 'rgba(6,20,32,.78)'; x.fill(); x.restore();
    txt(x, label2, cx, cy + r + 6 + th / 2 + z * .36, `900 ${z}px Tajawal`, name ? '#ffffff' : 'rgba(255,255,255,.6)', { shadow:false });
  }
}
async function drawLineup(x, W, H, team, st, which){
  PAL = palFor(); try{ await document.fonts.load('900 40px Tajawal'); }catch(e){}
  BG(x, W, H); const f = st.fixture && S.fixtures.find(q => q.id === st.fixture);
  await header(x, W, 40, 'تشكيلة ' + team, f ? `${f.t1} × ${f.t2} • ${dayLabel(dateOnly(f.date))}` : (S.tour || ''));
  const top = 400, bottom = H - footH() - 40;
  if (which) await drawPitch(x, 90, top, W - 180, bottom - top, team, st['h' + which], st.cap, which === 1 ? 'الشوط الأول' : 'الشوط الثاني');
  else { const w = (W - 150) / 2; await drawPitch(x, W - 50 - w, top, w, bottom - top, team, st.h1, st.cap, 'الشوط الأول'); await drawPitch(x, 50, top, w, bottom - top, team, st.h2, st.cap, 'الشوط الثاني'); }
  return footer(x, W, H);
}

/* ---- both teams' lineups of a match (public 10 min before kick-off) ---- */
async function showLineups(fid){
  let j; try{ j = await api('lineup?site=' + encodeURIComponent(S.site) + '&fixture=' + encodeURIComponent(fid)); }
  catch(e){ toast(e.message === 'not-yet' ? '🔒 التشكيلات تنكشف قبل المباراة بـ10 دقائق' : 'لا توجد تشكيلات لهذه المباراة'); return; }
  const f = j.fixture, L2 = j.lineups || {};
  if (!L2[f.t1] && !L2[f.t2]){ toast('الفريقين ما حطوا تشكيلة لهذه المباراة'); return; }
  const sh = sheet2(`<div class="sh-top"><h2 style="margin:0">🧩 ${esc(f.t1)} × ${esc(f.t2)}</h2><button class="x" data-close>✕</button></div>
    <div class="pills" style="display:flex;gap:8px;justify-content:center;margin:6px 0"><button class="pill on" data-slh="1">1️⃣ الشوط الأول</button><button class="pill" data-slh="2">2️⃣ الشوط الثاني</button></div>
    <div id="sl-out" style="text-align:center"></div><div class="row" style="justify-content:center;margin-top:8px"><button class="btn gold" id="sl-sh">📤 مشاركة / تنزيل</button></div>`);
  let c;
  const draw = async (H) => { c = document.createElement('canvas'); c.width = 1080; c.height = 1350; await drawLineup2(c.getContext('2d'), 1080, 1350, f, L2, H);
    c.style.cssText = 'width:100%;max-width:440px;border-radius:18px'; const o = $('#sl-out', sh); o.innerHTML = ''; o.appendChild(c); };
  $$('[data-slh]', sh).forEach(b => b.onclick = () => { $$('[data-slh]', sh).forEach(x => x.classList.toggle('on', x === b)); draw(+b.dataset.slh); });
  $('#sl-sh', sh).onclick = async () => { const blob = await new Promise(r => c.toBlob(r, 'image/png')), fl = new File([blob], 'murtqa-lineups.png', { type:'image/png' });
    try{ if (navigator.canShare && navigator.canShare({ files:[fl] })){ await navigator.share({ files:[fl] }); return; } }catch(e){ return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(fl); a.download = fl.name; a.click(); };
  draw(1);
}
async function drawLineup2(x, W, H, f, L2, half){
  PAL = palFor(); try{ await document.fonts.load('900 40px Tajawal'); }catch(e){}
  BG(x, W, H);
  await header(x, W, 40, 'التشكيلات', `${f.t1} × ${f.t2} • ${half === 2 ? 'الشوط الثاني' : 'الشوط الأول'}`);
  const top = 400, bottom = H - footH() - 40, w = (W - 150) / 2, empty = { form:'1-3-3-1', slots:[], pos:[], xy:[] };
  const side = async (team, X) => { const lu = L2[team], h = lu ? (lu['h' + half] || empty) : empty; await drawPitch(x, X, top, w, bottom - top, team, okForm(h.form) ? h : Object.assign({}, h, { form:'1-3-3-1' }), lu ? lu.cap : '', team); };
  await side(f.t1, W - 50 - w); await side(f.t2, 50);
  return footer(x, W, H);
}

/* ---- team account home: balance, next match, players, auctions ---- */
TABS.splice(0, 0, ['myteam', '🛡️ فريقي']);
const _renderTabs12 = renderTabs;
renderTabs = function(){ _renderTabs12(); if (!(S.role === 'team' && S.team && S.team.site === S.site)){ const b = $('#tab-row [data-t="myteam"]'); if (b) b.remove(); } };
const _render12 = render;
render = function(){
  const mine = S.role === 'team' && S.team && S.team.site === S.site;
  if (S.site && mine && !S.mtSeen){ S.mtSeen = 1; S.tab = 'myteam'; try{ renderTabs(); }catch(e){} }
  if (S.site && S.tab === 'myteam'){ if (mine) return vMyTeam(); S.tab = 'matches'; }
  return _render12();
};
function vMyTeam(){
  const n = S.team.team, t = teamInfo(n) || { players:[] }, now = Date.now(), played = new Set(S.matches.map(m => m.fixture).filter(Boolean));
  const nf = S.fixtures.filter(f => (!f.site || f.site === S.site) && (f.t1 === n || f.t2 === n) && !played.has(f.id) && fxEnd(f) > now).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
  const sus = ((S.cfg && S.cfg.suspended) || []).filter(x => x.team === n), warn = ((S.cfg && S.cfg.cardWarn) || []).filter(x => x.team === n);
  const inn = trPending().filter(x => x.to === n), out = trPending().filter(x => x.from === n);
  const au = auctions().filter(a => (a.open || a.req) && (a.by === n || a.from === n || (!a.by && a.from !== n)));
  const L = ledger(n).slice(1).slice(-8).reverse(), rk = standings().findIndex(x => x.team === n) + 1;
  const st = standings().find(x => x.team === n) || {};
  $('#view').innerHTML = `<div class="card-box" style="text-align:center;margin-bottom:12px;--tc:${esc(t.color || '#19c7b0')}">
      <div style="display:flex;justify-content:center">${logo(n)}</div><h2 style="margin:6px 0 2px">🛡️ ${esc(n)}</h2>
      <div class="info" style="justify-content:center"><span>💰 الرصيد <b dir="ltr">${money(balance(n))}</b></span><span>🏆 المركز <b>${rk || '-'}</b></span><span>النقاط <b>${st.pts || 0}</b></span><span>لعب <b>${st.p || 0}</b></span></div></div>
    <div class="grid2">
      <div class="card-box"><h4>📅 مباراتكم الجاية</h4>${nf ? `<div style="text-align:center"><b>${esc(nf.t1)} × ${esc(nf.t2)}</b><div class="note">${esc(dateKey(nf.date))}${nf.noTime ? '' : ' • ' + esc(timeOf(nf.date))}</div><div class="cd" data-cd="${esc(nf.date)}" data-nt="${nf.noTime ? 1 : ''}" style="font-size:1.3rem;font-weight:900;margin-top:6px"></div>
        <div class="row" style="justify-content:center;margin-top:8px"><button class="btn teal sm" id="mt-lu">🧩 جهّز التشكيلة</button></div></div>` : '<div class="note">ما انضافت مباراتكم الجاية بعد.</div>'}</div>
      <div class="card-box"><h4>🔨 المزادات</h4>${au.length ? au.map(a => `<div class="note">• ${esc(a.player)} — ${a.req ? '⏳ بانتظار الموافقة' : (aucTop(a) ? 'أعلى عرض ' + money(aucTop(a).amount) + ' (' + esc(aucTop(a).team) + ')' : 'بدون عروض')}${a.from === n ? ' <b>(لاعبكم)</b>' : ''}</div>`).join('') : '<div class="note">ما فيه مزادات تخصكم الحين.</div>'}
        <div class="row" style="margin-top:8px"><button class="btn gold sm" id="mt-au">🔁 الانتقالات والمزادات</button></div></div>
    </div>
    ${sus.length || warn.length ? `<div class="card-box" style="margin-top:12px"><h4>⚠️ الإيقافات والإنذارات</h4>${sus.map(x => `<div>⛔ <b>${esc(x.name)}</b> <span class="note">${esc(x.why || 'موقوف')}</span></div>`).join('')}${warn.map(x => `<div>🟨 <b>${esc(x.name)}</b> <span class="note">عليه ${x.warn} إنذار</span></div>`).join('')}</div>` : ''}
    ${inn.length || out.length ? `<div class="card-box" style="margin-top:12px"><h4>🔁 لاعبين منتقلين للمباراة الجاية</h4>${inn.map(x => `<div>⬅️ ${esc(x.player)} <span class="note">من ${esc(x.from || NOTEAM)}</span></div>`).join('')}${out.map(x => `<div>➡️ ${esc(x.player)} <span class="note">إلى ${esc(x.to)}</span></div>`).join('')}</div>` : ''}
    <div class="card-box" style="margin-top:12px"><h4>👥 لاعبينكم (${(t.players || []).length})</h4><div class="players">${(t.players || []).map(p => `<button class="pl" data-pl="${esc(p.name)}">${avatar(p.name, n)}<div class="nb">${p.num ? '#' + p.num : ''}</div><div class="nm">${esc(p.name)}</div><div class="gs">${esc(posShort(p.pos || ''))}${sus.some(x => x.name === p.name) ? ' ⛔' : ''}</div></button>`).join('')}</div></div>
    <div class="card-box" style="margin-top:12px"><h4>💰 آخر حركات الرصيد</h4>${L.length ? L.map(x => `<div class="row" style="justify-content:space-between;border-bottom:1px solid rgba(255,255,255,.06);padding:4px 0"><span>${esc(x.txt)}</span><b dir="ltr" style="color:${x.a < 0 ? '#ff7a7a' : '#5ff2de'}">${x.a > 0 ? '+' : ''}${money(x.a)}</b></div>`).join('') : '<div class="note">لا توجد حركات بعد.</div>'}</div>`;
  tickCountdowns();
  const l = $('#mt-lu'); if (l) l.onclick = () => { S.tab = 'lineup'; renderTabs(); render(); };
  $('#mt-au').onclick = () => { S.tab = 'transfers'; renderTabs(); render(); };
  $$('#view [data-pl]').forEach(b => b.onclick = () => openPlayer(b.dataset.pl, n));
}

/* ---- next Thursday's two matches in one step + reminder for management ---- */
function nextThursday(){ const d = new Date(); d.setHours(12, 0, 0, 0); let k = (4 - d.getDay() + 7) % 7; if (k === 0 && new Date().getHours() >= 15) k = 7; d.setDate(d.getDate() + k); return d; }
function prepThursday(){
  const names = teamNames().filter(n => !(teamInfo(n) || {}).custom), mine = S.fixtures.filter(f => !f.site || f.site === S.site);
  const met = (a, b) => S.matches.concat(mine).filter(m => (m.t1 === a && m.t2 === b) || (m.t1 === b && m.t2 === a)).length;
  let pair = [[names[0], names[1]], [names[2], names[3]]];
  if (names.length === 4){ const opts = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]].map(o => o.map(p => [names[p[0]], names[p[1]]])); pair = opts.sort((a, b) => (met(...a[0]) + met(...a[1])) - (met(...b[0]) + met(...b[1])))[0]; }
  const last = mine.filter(f => !f.noTime).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 2).map(f => hhmm(f.date)).sort();
  const tm = [last[0] || '16:00', last[1] || last[0] || '16:30'], day = nextThursday(), dk = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  const sel = (v, id) => `<select id="${id}">${names.map(n => `<option ${n === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const sh = sheet2(`<h2 style="margin:0 0 6px">⚡ مباريات الخميس الجاي</h2><p class="note" style="margin-top:0">اخترت لك الفريقين اللي تقابلوا أقل شي — غيّر اللي تبيه.</p>
    <div class="fld"><label>التاريخ</label><input type="date" id="pt-d" value="${dk}"></div>
    ${[0, 1].map(i => `<div class="card-box" style="margin-top:8px"><b>المباراة ${i + 1}</b><div class="grid2" style="margin-top:6px">${sel(pair[i] && pair[i][0], 'pt-a' + i)}${sel(pair[i] && pair[i][1], 'pt-b' + i)}</div><div class="fld" style="margin-top:6px"><label>الوقت</label><input type="time" id="pt-t${i}" value="${tm[i]}"></div></div>`).join('')}
    <div class="row" style="margin-top:12px"><button class="btn gold" id="pt-ok">💾 أضف المباراتين</button><button class="btn" data-close>إلغاء</button></div>`);
  $('#pt-ok', sh).onclick = async () => {
    const d = $('#pt-d', sh).value, add = [];
    for (const i of [0, 1]){ const a = $('#pt-a' + i, sh).value, b = $('#pt-b' + i, sh).value, t = $('#pt-t' + i, sh).value; if (a === b){ toast('المباراة ' + (i + 1) + ': اختر فريقين مختلفين'); return; }
      const dt = new Date(d + 'T' + (t || '00:00')); if (!d || isNaN(dt)){ toast('حدد التاريخ'); return; }
      add.push({ id:'f' + Date.now() + i, site:S.site, date:dt.toISOString(), noTime:!t, t1:a, t2:b, tournament:(S.matches[0] || {}).tournament || '', venue:'', note:'' }); }
    closeSheet2(); await saveFixtures(S.fixtures.concat(add));
  };
}
const _vMatches12 = vMatches;
vMatches = function(){
  _vMatches12();
  if (!can('manager') || S.filt || S.q) return;
  const has = S.fixtures.some(f => (!f.site || f.site === S.site) && fxEnd(f) > Date.now() && !S.matches.some(m => m.fixture === f.id));
  const html = `<div class="card-box" style="margin-bottom:12px;text-align:center;${has ? '' : 'border:1px solid rgba(245,201,92,.6)'}">${has ? '' : '⚠️ ما فيه مباريات قادمة مضافة — الجمهور ما يشوف شي.<br>'}<button class="btn gold sm" id="prep-th" style="margin-top:6px">⚡ جهّز مباريات الخميس الجاي</button></div>`;
  $('#view').insertAdjacentHTML('afterbegin', html); $('#prep-th').onclick = prepThursday;
};

/* ---- whole season as an Excel file ---- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = t[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }; })();
function zipStore(files){
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const u16 = (v) => [v & 255, v >> 8 & 255], u32 = (v) => [v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24 & 255];
  for (const [name, text] of files){ const nb = enc.encode(name), d = enc.encode(text), c = CRC(d);
    const hd = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(nb.length), ...u16(0)];
    parts.push(new Uint8Array(hd), nb, d);
    cen.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
    off += hd.length + nb.length + d.length; }
  const csz = cen.reduce((a, b) => a + b.length, 0);
  return new Blob([...parts, ...cen, new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csz), ...u32(off), ...u16(0)])], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function xlsx(sheets){
  const X = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const col = (i) => { let s = ''; i++; while (i){ const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const sheetXml = (rows) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => typeof v === 'number' && isFinite(v) ? `<c r="${col(ci)}${ri + 1}"${ri === 0 ? ' s="1"' : ''}><v>${v}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="inlineStr"${ri === 0 ? ' s="1"' : ''}><is><t>${X(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${X(s[0]).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s[1])])];
  return zipStore(files);
}
function exportSeason(){
  const fin = finished(), dt = (d) => d ? dateKey(d) : '';
  const st = standings(), ps = Object.values(playerStats()).map(p => Object.assign({}, p, { mp: p.mp && p.mp.size != null ? p.mp.size : p.mp }));
  const sheets = [
    ['الترتيب', [['المركز', 'الفريق', 'لعب', 'فوز', 'تعادل', 'خسارة', 'له', 'عليه', 'النقاط', 'الرصيد'], ...st.map((r, i) => [i + 1, r.team, r.p, r.w, r.d, r.l, r.gf, r.ga, r.pts, Math.round(balance(r.team))])]],
    ['النتائج', [['التاريخ', 'الفريق الأول', 'أهداف', 'أهداف', 'الفريق الثاني', 'البطولة', 'الحالة'], ...S.matches.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map(m => [dt(m.date), m.t1, m.s1, m.s2, m.t2, m.tournament || '', m.status === 'finished' ? 'انتهت' : m.status === 'live' ? 'مباشرة' : (m.status || '')])]],
    ['اللاعبين', [['اللاعب', 'الفريق', 'مباريات', 'أهداف', 'إنذار', 'طرد', 'بطاقة زرقاء', 'نجم المباراة'], ...ps.sort((a, b) => b.g - a.g).map(p => [p.name, p.team, p.mp || 0, p.g || 0, p.y || 0, p.r || 0, p.b || 0, p.star || 0])]],
    ['القوائم', [['الفريق', 'اللاعب', 'الرقم', 'المركز', 'السعر'], ...teamNames().flatMap(n => ((teamInfo(n) || {}).players || []).map(p => [n, p.name, p.num || '', p.pos || '', p.price || 0]))]],
    ['حركات الأرصدة', [['الفريق', 'التاريخ', 'الحركة', 'المبلغ'], ...teamNames().flatMap(n => ledger(n).map(x => [n, dt(x.t), x.txt, Math.round(+x.a || 0)]))]],
    ['الانتقالات', [['التاريخ', 'اللاعب', 'من', 'إلى', 'المبلغ', 'نسبة فريقه', 'صندوق الاستثمارات', 'النوع'], ...transfers().map(t => [dt(t.t), t.player, t.from || NOTEAM, t.to, t.price || 0, t.back || 0, (t.price || 0) - (t.back || 0), t.league ? 'مزاد' : 'انتقال'])]],
    ['المزادات', [['التاريخ', 'اللاعب', 'فريقه', 'طلب', 'الفائز', 'السعر', 'بقي مع فريقه'], ...auctions().filter(a => !a.open && !a.req).map(a => [dt(a.t), a.player, a.from, a.by || '', a.winner || 'بدون عروض', a.price || 0, a.kept ? 'نعم' : ''])]],
  ];
  const b = xlsx(sheets), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `دوري-مرتقى-${siteLabel(S.site)}-${dateOnly(new Date().toISOString())}.xlsx`; a.click(); toast('✓ تم تنزيل ملف الموسم');
};
const _vAdmin12 = vAdmin;
vAdmin = async function(){
  await _vAdmin12();
  if (!can('manager') || $('#xl-box')) return;
  $('#view').insertAdjacentHTML('afterbegin', '<div class="card-box" id="xl-box" style="margin-bottom:12px"><h4>📥 نسخة احتياطية</h4><p class="note" style="margin-top:0">ملف Excel فيه كل بيانات الموسم: الترتيب، النتائج، اللاعبين، القوائم، حركات الأرصدة، الانتقالات والمزادات.</p><button class="btn gold sm" id="xl-dl">📥 تنزيل الموسم Excel</button></div>');
  $('#xl-dl').onclick = exportSeason;
};

/* ---- upcoming matches live inside the matches tab (no separate tab); card warnings only for the staff ---- */
TABS.splice(TABS.findIndex(t => t[0] === 'fixtures'), 1);
const _vMatches5 = vMatches;
vMatches = function(){
  const v = $('#view'), box = document.createElement('div');
  if (!S.filt && !S.q){
    vFixtures();
    if (!can('manager')) $$('.sus-box', v).forEach(e => e.remove());
    const hasUp = v.querySelector('.fx');
    if (hasUp || can('manager')){ box.className = 'fx-in-m'; while (v.firstChild) box.appendChild(v.firstChild); }
    else { box.className = 'fx-in-m'; box.innerHTML = '<div class="sec-title"><h2>📅 المباريات القادمة</h2></div><div class="card-box" style="text-align:center;margin-bottom:6px">⏳ لم تُعلن مباريات الجولة القادمة بعد — تابعونا</div>'; }
  }
  _vMatches5();
  if (box.firstChild){ v.prepend(box); if (S.matches.length) box.insertAdjacentHTML('beforeend', '<div class="sec-title" style="margin-top:18px"><h2>⚽ النتائج</h2></div>'); }
};

if (A.league) $('#lg').src = A.league; else $('#lg').remove();
renderSites(); renderAuth();

/* ================= 🤖 المساعد: يقرأ رسائل الواتساب، يختصر، يذكّر، ويعلّم (بدون اتصال خارجي) ================= */
const AI = { log: [], drafts: [] };
const nz = (s) => String(s || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[^\u0600-\u06FF0-9a-zA-Z\s-]/g, ' ').replace(/(^|\s)عبد\s+/g, '$1عبد').replace(/(^|\s)(ال|اَل)\s+/g, '$1ال').replace(/\s+/g, ' ').trim();
const AI_STOP = new Set('هدف اهداف عكسي عكسيه الاول الاولي الثاني الثانيه الثالث الثالثه الرابع الخامس السادس السابع كرت كروت بطاقه اصفر صفراء صفرا احمر حمراء ازرق زرقاء على علي ل نادي فريق لفريق للفريق مباراه مباراة من في و لاعب'.split(' ').map(nz));
function aiTeamsIn(line){ const L = ' ' + nz(line) + ' '; return teamNames().filter(t => { const k = nz(t); return L.includes(' ' + k + ' ') || L.includes(' ' + k.replace(/^ال/, '') + ' ') || L.includes(' ل' + k + ' ') || L.includes(' و' + k + ' '); }); }
function aiPlayerText(line){ let L = ' ' + nz(line) + ' '; teamNames().forEach(t => { const k = nz(t); [k, 'ل' + k, 'و' + k].forEach(x => { L = L.split(' ' + x + ' ').join(' '); }); }); return L.split(' ').filter(w => w && !AI_STOP.has(w) && !/^\d+$/.test(w)); }
function aiFind(words, prefer){
  if (!words.length) return { name:'', ok:false };
  const C = [];
  teamNames().forEach(t => ((teamInfo(t) || {}).players || []).forEach(p => {
    const pt = nz(p.name).split(' '); let sc = 0;
    words.forEach((w, i) => { const j = pt.indexOf(w); if (j >= 0) sc += 1 + (i === 0 && j === 0 ? 1 : 0); else if (w.length > 2 && pt.some(x => x.startsWith(w) || w.startsWith(x) && x.length > 2)) sc += .5; });
    if (prefer && prefer.includes(t)) sc += .4;
    if (sc >= 1.5) C.push({ name:p.name, team:t, sc });
  }));
  C.sort((a, b) => b.sc - a.sc);
  if (!C.length) return { name:'', ok:false, guess:words.join(' ') };
  return { name:C[0].name, team:C[0].team, ok:!(C[1] && C[1].sc === C[0].sc), alt:C.slice(1, 4).map(c => c.name) };
}
function aiType(L){ const n = nz(L);
  if (/(^|\s)(هدف|اهداف|قول)(\s|$)/.test(n)) return 'goal';
  if (/(اصفر|صفراء|صفرا)/.test(n)) return 'yellow';
  if (/(احمر|حمراء)/.test(n)) return 'red';
  if (/(ازرق|زرقاء)/.test(n)) return 'blue';
  return ''; }
function aiParse(text){
  const lines = String(text).split(/\r?\n/).map(x => x.replace(/^\s*\[[^\]]*\]\s*[^:]{0,40}:\s*/, '').trim()).filter(Boolean);
  const pairs = [], evs = [], claims = [];
  const addPair = (a, b) => { if (a && b && a !== b && !pairs.some(p => p.includes(a) && p.includes(b))) pairs.push([a, b]); };
  lines.forEach(L => {
    const n = nz(L), tms = aiTeamsIn(L);
    if (/(^|\s)(ضد|vs|مع)(\s|$)/i.test(n) && tms.length === 2 && !aiType(L)) { addPair(tms[0], tms[1]); return; }
    const r = n.match(/(فاز|فوز)\s+(\S+)\s+(\d+)\s*-\s*(\d+)/) || n.match(/(تعادل)\D*(\d+)\s*-\s*(\d+)/);
    if (r){ claims.push({ win: r[1] === 'تعادل' ? '' : (aiTeamsIn(L)[0] || ''), a:+(r[1] === 'تعادل' ? r[2] : r[3]), b:+(r[1] === 'تعادل' ? r[3] : r[4]) }); return; }
    const type = aiType(L); if (!type) return;
    const og = type === 'goal' && /عكسي/.test(n);
    const p = aiFind(aiPlayerText(L), og ? null : tms);
    let team = '';
    if (og) team = tms[0] || '';
    else team = (p.ok || p.name) ? (p.team && (!tms.length || tms.includes(p.team)) ? p.team : (tms[0] || p.team)) : (tms[0] || '');
    evs.push({ type, og, player:p.name, pteam:p.team || '', team, ok:!!p.name && p.ok && !!team, raw:L, alt:p.alt || [], guess:p.guess || '' });
  });
  const played = new Set(S.matches.map(m => m.fixture).filter(Boolean)), now = Date.now();
  const fx = S.fixtures.filter(f => (!f.site || f.site === S.site) && !played.has(f.id));
  const fxOf = (a, b) => fx.filter(f => [f.t1, f.t2].sort().join('|') === [a, b].sort().join('|')).sort((x, y) => Math.abs(new Date(x.date) - now) - Math.abs(new Date(y.date) - now))[0];
  evs.forEach(e => { const t = e.team || e.pteam; if (t && !pairs.some(p => p.includes(t))){ const f = fx.filter(f => new Date(f.date) <= now + 864e5 && (f.t1 === t || f.t2 === t)).sort((x, y) => new Date(y.date) - new Date(x.date))[0]; if (f) addPair(f.t1, f.t2); } });
  evs.forEach((e, i) => { if (!e.team && !e.pteam){ const nb = evs.slice(0, i).reverse().find(x => x.team || x.pteam) || evs.slice(i + 1).find(x => x.team || x.pteam); if (nb){ e.team = nb.team || nb.pteam; e.ok = false; } } });
  evs.forEach(e => { if (e.og && !e.team && e.pteam){ const p = pairs.find(p => p.includes(e.pteam)); if (p) e.team = p[0] === e.pteam ? p[1] : p[0]; } });
  const tour = (S.matches.find(m => m.tournament) || {}).tournament || '';
  return pairs.map((pr, i) => {
    const f = fxOf(pr[0], pr[1]); const t1 = f ? f.t1 : pr[0], t2 = f ? f.t2 : pr[1];
    const E = evs.filter(e => [t1, t2].includes(e.team) || (!e.team && [t1, t2].includes(e.pteam))).map(e => ({ type:e.type, team:(e.team || e.pteam) === t2 ? 2 : 1, player:e.og ? '' : e.player, og:e.og ? e.player || e.guess : '', ok:e.ok, raw:e.raw, min:0, half:1, pts:1 }));
    const m = { id:'a' + Date.now() + i, t1, t2, s1:0, s2:0, status:'finished', date:f ? f.date : new Date().toISOString(), fixture:f ? f.id : '', tournament:tour, events:E };
    const c = claims.find(c => !c.win || [t1, t2].includes(c.win));
    if (c){ claims.splice(claims.indexOf(c), 1); m.claim = c; }
    return m;
  });
}
function aiScore(m){ const g = (t) => m.events.filter(e => e.type === 'goal' && e.team === t).length; m.s1 = g(1); m.s2 = g(2); }
function aiClaimNote(m){ const c = m.claim; if (!c) return ''; const hi = Math.max(c.a, c.b), lo = Math.min(c.a, c.b);
  const ok = c.win ? ((c.win === m.t1 ? m.s1 : m.s2) === hi && (c.win === m.t1 ? m.s2 : m.s1) === lo) : (m.s1 === m.s2 && m.s1 === c.a);
  return ok ? '<div class="ai-ok">✓ النتيجة تطابق الرسالة</div>' : `<div class="ai-warn">⚠️ الرسالة تقول ${c.win ? 'فاز ' + esc(c.win) + ' ' + hi + '-' + lo : 'تعادل ' + c.a + '-' + c.b}، والأهداف المقروءة تعطي ${m.s1}-${m.s2}. راجع الأهداف.</div>`; }
function aiDraftHTML(m, k){
  aiScore(m);
  const f = m.fixture ? S.fixtures.find(x => x.id === m.fixture) : null;
  const rows = m.events.map((e, i) => `<div class="ai-ev ${e.ok ? '' : 'bad'}">
    <select data-ak="type" data-ai="${k}" data-i="${i}">${Object.entries({ goal:'⚽ هدف', yellow:'🟨 صفراء', red:'🟥 حمراء', blue:'🟦 أزرق' }).map(([v, l]) => `<option value="${v}" ${e.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select data-ak="team" data-ai="${k}" data-i="${i}"><option value="1" ${e.team === 1 ? 'selected' : ''}>${esc(m.t1)}</option><option value="2" ${e.team === 2 ? 'selected' : ''}>${esc(m.t2)}</option></select>
    ${e.og ? `<input data-ak="og" data-ai="${k}" data-i="${i}" value="${esc(e.og)}" title="صاحب الهدف العكسي">` : `<select data-ak="player" data-ai="${k}" data-i="${i}">${playerOptions(e.team === 2 ? m.t2 : m.t1, e.player || '')}</select>`}
    <button class="x" data-adel="${k}" data-i="${i}" title="حذف">🗑</button>
    <small>${esc(e.raw || '')}${e.og ? ' — هدف عكسي لصالح ' + esc(e.team === 2 ? m.t2 : m.t1) : ''}${e.ok ? '' : ' — ⚠️ تحقق من الاسم'}</small></div>`).join('');
  return `<div class="card-box ai-draft"><h4>${esc(m.t1)} <b class="ai-sc">${m.s1} - ${m.s2}</b> ${esc(m.t2)}</h4>
    <div class="note">${f ? '📅 ' + esc(dateKey(f.date)) + ' ' + esc(timeOf(f.date, f.noTime)) + ' — مرتبطة بالموعد المجدول' : '📅 اليوم — لا يوجد موعد مجدول لهذين الفريقين'}</div>
    ${aiClaimNote(m)}${rows || '<div class="note">لم أجد أحداثًا لهذه المباراة.</div>'}
    <div class="row" style="gap:6px;margin-top:8px"><button class="btn sm" data-aadd="${k}">➕ حدث</button><button class="btn gold" data-asave="${k}">💾 اعتماد وحفظ النتيجة</button><button class="btn sm" data-adrop="${k}">إلغاء</button></div></div>`;
}
const AI_HELP = [
  [['خميس', 'جدول', 'موعد', 'مواعيد'], 'إضافة مباريات الخميس', ['افتح تبويب «المباريات».', 'اضغط «جهّز مباريات الخميس الجاي».', 'راجع الفرق والأوقات ثم «أضف المباراتين».']],
  [['تشغيل', 'شغل', 'ابدا', 'المشغل', 'تحكم'], 'تشغيل مباراة', ['افتح الرابط المتحكم في الدوري على جهاز التحكم وادخل برمز المشغّل.', 'اختر المباراة واضغط «بدء المباراة».', 'احفظ الحضور، ثم «تشغيل الوقت»، وسجّل الأهداف والبطاقات أولًا بأول.', 'في النهاية «إنهاء المباراة».']],
  [['شاشه', 'تلفزيون', 'عرض', 'tv'], 'شاشة العرض', ['افتح murtqa-juniors-joker.vercel.app/tv على التلفزيون.', 'تتحدث تلقائيًا مع كل حدث.']],
  [['تعديل', 'نتيجه', 'غلط', 'خطا', 'حذف مباراه', 'استرجاع'], 'تعديل نتيجة', ['افتح المباراة من تبويب «المباريات».', 'اضغط «تعديل المباراة» وعدّل ثم احفظ.', 'المحذوفة بالخطأ تُسترجع من سلة المحذوفات في «الإدارة».']],
  [['لاعب', 'لاعبين', 'صور', 'صوره'], 'إضافة لاعب أو حذفه', ['تبويب «اللاعبين» ثم «لاعب جديد».', 'للحذف افتح بطاقة اللاعب ثم «حذف اللاعب».', 'لصور الفريق كاملة: نافذة الفريق ثم «صور اللاعبين دفعة وحدة».']],
  [['انتقال', 'نقل', 'اعاره'], 'نقل لاعب لمباراة', ['تبويب «الانتقالات» ثم «انتقال جديد».', 'اختر اللاعب والفريق الجديد والمباراة والمبلغ.', '«إتمام الانتقال»: 25٪ من المبلغ لفريق اللاعب والباقي لصندوق الاستثمارات، ويعود اللاعب بعد المباراة.']],
  [['مزاد', 'مزايده', 'طلب'], 'المزادات', ['الطلبات تظهر في تبويب «الانتقالات».', 'حدد المباراة وأقل سعر والمدة، ثم «موافقة وفتح» أو «رفض».', 'المزايدة بين الفريقين فقط. إذا انتقل اللاعب فلفريقه 25٪ والباقي لصندوق الاستثمارات، وإذا احتفظ به فريقه يدفع المبلغ كاملًا للصندوق، ولو خسر مباراته يدفع 30٪ فقط.', 'إذا كانت المفاوضة وجهًا لوجه: زر «لاعب بقي مع فريقه» في نفس التبويب.']],
  [['حساب', 'حسابات', 'قائد', 'رمز'], 'حساب فريق', ['تبويب «الإدارة» ثم «حسابات الفرق».', 'اختر الفريق وأنشئ رمزًا ثم «إنشاء حساب».', 'أرسل الرسالة الجاهزة لمسؤول الفريق.']],
  [['رصيد', 'خصم', 'مبلغ', 'فلوس', 'مهمه'], 'إضافة مبلغ أو خصمه', ['تبويب «الأرصدة» ثم اضغط على الفريق.', 'اكتب المبلغ والسبب، ثم «إضافة» أو «خصم».']],
  [['تصميم', 'تصاميم', 'صوره للنشر', 'بوستر'], 'التصاميم', ['تبويب «التصاميم» واختر النوع.', 'اختر المقاس والنمط، ثم «تنزيل PNG» أو «مشاركة».']],
  [['تصويت', 'رجل المباراه', 'افضل لاعب'], 'تصويت رجل المباراة', ['افتح المباراة بعد نهايتها.', 'اختر المدة ثم «فتح التصويت».']],
  [['تنبيه', 'تنبيهات', 'اشعار'], 'التنبيهات', ['اضغط «فعّل التنبيهات» أعلى الصفحة واسمح بالإشعارات.', 'في الآيفون أضف الموقع للشاشة الرئيسية أولًا.']],
  [['نسخه', 'اكسل', 'excel', 'احتياط'], 'النسخة الاحتياطية', ['تبويب «الإدارة».', '«تنزيل الموسم Excel».']],
  [['تشكيله', 'خطه', 'مراكز'], 'التشكيلة', ['يعدّها قائد الفريق من حسابه في تبويب «التشكيلة».', 'ثمانية لاعبين لكل شوط، وتُقفل قبل المباراة بعشر دقائق.']],
  [['ايقاف', 'موقوف', 'انذار'], 'الإيقافات', ['يُوقف اللاعب مباراة عند إنذارين أو بطاقة حمراء.', 'تظهر القائمة للإدارة في تبويب «المباريات» ويُستبعد الموقوف تلقائيًا.']]
];
function aiHelp(q){ const n = nz(q); const hit = AI_HELP.filter(h => h[0].some(k => n.includes(nz(k))));
  if (!hit.length) return `<p>أقدر أساعدك في:</p><ul class="ai-ul"><li>لصق رسائل الواتساب (أهداف وبطاقات) وتحويلها لنتيجة محفوظة.</li><li>«اختصر لي الأسبوع» — ملخص النتائج والترتيب والهدافين.</li><li>«وش عليّ؟» — المهام الناقصة الآن.</li><li>«اكتب منشور» — نص جاهز للمجموعات.</li><li>«كيف …؟» — مثل: كيف أسوي مزاد، كيف أضيف لاعب، كيف أخصم رصيد.</li></ul>`;
  return hit.slice(0, 2).map(h => `<p><b>${esc(h[1])}</b></p><ol class="ai-ul">${h[2].map(s => `<li>${esc(s)}</li>`).join('')}</ol>`).join(''); }
function aiSummary(){
  const days = resDays(), rd = days[0], L = [];
  if (rd){ L.push(`<p><b>نتائج ${esc(dayLabel(rd))}</b></p><ul class="ai-ul">`);
    finished().filter(m => dateOnly(m.date) === rd).forEach(m => { const g = (t) => (m.events || []).filter(e => e.type === 'goal' && (e.team === 2 ? 2 : 1) === t).map(e => e.og ? 'عكسي' : shortName(e.player)).filter(Boolean);
      L.push(`<li>${esc(m.t1)} ${m.s1}-${m.s2} ${esc(m.t2)}${g(1).length || g(2).length ? ' — ' + esc(g(1).concat(g(2)).join('، ')) : ''}</li>`); });
    L.push('</ul>'); } else L.push('<p>لا توجد نتائج مسجّلة بعد.</p>');
  const st = standings(), on = eco().on;
  L.push(`<p><b>الترتيب ${on ? 'بالرصيد' : 'بالنقاط'}</b></p><ol class="ai-ul">${st.slice(0, 4).map(r => `<li>${esc(r.team)} — ${on ? money(r.bal) : r.pts + ' نقطة'}</li>`).join('')}</ol>`);
  if (on && st[1]) L.push(`<p>الفارق بين الأول والثاني: <b>${money(st[0].bal - st[1].bal)}</b>.</p>`);
  const ps = playerStats(), top = ps.filter(p => p.g).sort((a, b) => b.g - a.g)[0], cards = ps.reduce((s, p) => s + p.y + p.r + p.b, 0);
  if (top) L.push(`<p>الهدّاف: <b>${esc(top.name)}</b> (${esc(top.team)}) — ${top.g} ${top.g > 2 ? 'أهداف' : 'هدف'}. مجموع البطاقات في الموسم: ${cards}.</p>`);
  const up = nextFixtures().up.slice(0, 2); L.push(up.length ? `<p><b>القادم:</b> ${up.map(f => esc(f.t1 + ' × ' + f.t2 + ' — ' + dateKey(f.date))).join('، ')}</p>` : '<p><b>القادم:</b> لا توجد مباريات مجدولة.</p>');
  return L.join('');
}
function aiTodo(){
  const T = [], played = new Set(S.matches.map(m => m.fixture).filter(Boolean)), now = Date.now();
  S.fixtures.filter(f => (!f.site || f.site === S.site) && !played.has(f.id) && fxEnd(f) < now).forEach(f => T.push(`⚽ مباراة <b>${esc(f.t1)} × ${esc(f.t2)}</b> (${esc(dateKey(f.date))}) لم تُسجَّل نتيجتها — الصق رسائلها هنا وأنا أسجلها.`));
  if (!nextFixtures().up.length) T.push('📅 لا توجد مباريات قادمة — <button class="btn sm" data-aprep>⚡ جهّز مباريات الخميس الجاي</button>');
  const A = auctions(), rq = A.filter(a => a.req).length, op = A.filter(a => a.open).length;
  if (rq) T.push(`🔨 ${rq} ${rq > 2 ? 'طلبات مزاد' : 'طلب مزاد'} بانتظار موافقتك في تبويب «الانتقالات».`);
  if (op) T.push(`⏳ ${op} ${op > 2 ? 'مزادات مفتوحة' : 'مزاد مفتوح'} — تابع الترسية.`);
  const tp = trPending().length; if (tp) T.push(`🔁 ${tp} ${tp > 2 ? 'انتقالات' : 'انتقال'} بانتظار مباراتها.`);
  return T.length ? `<ul class="ai-ul">${T.map(t => `<li>${t}</li>`).join('')}</ul>` : '<p>✅ ما عليك شيء الآن، كل شيء مرتب.</p>';
}
function aiTeamInfo(t){
  const st = standings(), r = st.find(x => x.team === t), i = st.indexOf(r) + 1, on = eco().on, nx = nextFixtures().up.find(f => f.t1 === t || f.t2 === t);
  const top = playerStats().filter(p => p.team === t && p.g).sort((a, b) => b.g - a.g)[0];
  return `<p><b>${esc(t)}</b>: المركز ${i} من ${st.length}${on ? ' — الرصيد ' + money(r.bal) : ''}.</p><p>لعب ${r.p}: فاز ${r.w}، وتعادل ${r.d}، وخسر ${r.l}. سجّل ${r.gf} واستقبل ${r.ga}.</p>`
    + (top ? `<p>هدّافه: ${esc(top.name)} (${top.g}).</p>` : '') + (nx ? `<p>مباراته القادمة: ${esc(nx.t1 + ' × ' + nx.t2)} — ${esc(dateKey(nx.date))} ${esc(timeOf(nx.date, nx.noTime))}</p>` : '<p>لا توجد له مباراة مجدولة الآن.</p>');
}
function aiPlayerInfo(name){
  const p = playerStats().find(x => x.name === name), t = (allPlayers().find(x => x.name === name) || {}).team || (p || {}).team || '';
  if (!p) return `<p><b>${esc(name)}</b>${t ? ' — ' + esc(t) : ''}: لم يسجّل أهدافًا أو بطاقات بعد.</p>`;
  return `<p><b>${esc(p.name)}</b> — ${esc(p.team)}</p><p>المباريات ${p.mp}، الأهداف ${p.g}، الصفراء ${p.y}، الحمراء ${p.r}${p.b ? '، الزرقاء ' + p.b : ''}.</p>`;
}
const AI_PUB = [
  [['بطل', 'الفائز', 'يفوز بالدوري', 'كيف يحسب', 'نظام', 'قوانين', 'قانون'], () => { const e = eco(); return `<p>البطل هو صاحب <b>أعلى رصيد</b> في نهاية الموسم، ولا توجد مباراة نهائية. تُلعب مباراتان كل خميس.</p>` + (e.on ? `<p>يبدأ كل فريق بـ ${money(e.start)}. الفوز +${money(e.win)}، والتعادل +${money(e.draw)}، والخسارة −${money(e.loss)}. الصفراء −${money(e.yellow)}، والحمراء −${money(e.red)}، والزرقاء −${money(e.blue)}، وعدم أداء مهمة المجموعة −${money(e.duty)}.</p>` : ''); }],
  [['ترتيب', 'متصدر', 'الاول', 'المركز'], () => { const st = standings(), on = eco().on; return `<p><b>الترتيب ${on ? 'بالرصيد' : 'بالنقاط'}</b></p><ol class="ai-ul">${st.map(r => `<li>${esc(r.team)} — ${on ? money(r.bal) : r.pts + ' نقطة'}</li>`).join('')}</ol>`; }],
  [['هداف', 'هدافين', 'اكثر اهداف', 'سجل'], () => { const t = playerStats().filter(p => p.g).sort((a, b) => b.g - a.g).slice(0, 5); return t.length ? `<p><b>الهدافون</b></p><ol class="ai-ul">${t.map(p => `<li>${esc(p.name)} (${esc(p.team)}) — ${p.g}</li>`).join('')}</ol>` : '<p>لا توجد أهداف مسجّلة بعد.</p>'; }],
  [['متى', 'القادمه', 'الجايه', 'الجاي', 'موعد', 'مواعيد', 'جدول'], () => { const up = nextFixtures().up.slice(0, 4); return up.length ? `<p><b>المباريات القادمة</b></p><ul class="ai-ul">${up.map(f => `<li>${esc(f.t1 + ' × ' + f.t2)} — ${esc(dateKey(f.date))} ${esc(timeOf(f.date, f.noTime))}</li>`).join('')}</ul>` : '<p>لا توجد مباريات مجدولة الآن. تُضاف عادة قبل يوم الخميس.</p>'; }],
  [['نتيجه', 'نتائج', 'اخر مباراه', 'امس'], () => aiSummary()],
  [['توقع', 'توقعات'], () => '<p>من تبويب «التوقعات» اختر نتيجة كل مباراة قادمة واكتب اسمك. التوقع الصحيح للنتيجة بالضبط 3 نقاط، والفائز الصحيح نقطة، وترتيب المتوقعين يظهر في التبويب نفسه.</p>'],
  [['تصويت', 'رجل المباراه', 'افضل لاعب'], () => '<p>بعد نهاية المباراة تفتح الإدارة التصويت لرجل المباراة، فيظهر شريط التصويت أعلى الموقع ورمز على شاشة العرض. اختر اللاعب واضغط تصويت، وصوت واحد لكل جهاز.</p>'],
  [['تنبيه', 'تنبيهات', 'اشعار'], () => '<p>اضغط «فعّل التنبيهات» أعلى الصفحة واسمح بالإشعارات، فيصلك تنبيه ببداية المباراة والأهداف والنهاية. في الآيفون أضف الموقع للشاشة الرئيسية أولًا ثم فعّلها منه.</p>'],
  [['ايقاف', 'موقوف', 'انذار', 'بطاقات'], () => `<p>يُوقف اللاعب مباراة واحدة عند ${game().suspY || 2} بطاقات صفراء أو بطاقة حمراء واحدة.</p>`],
  [['انتقال', 'مزاد', 'انتقالات'], () => '<p>الإدارة تنقل لاعبًا لفريق آخر لمباراة واحدة ثم يعود. والمزاد يطلبه قائد الفريق على لاعب من فريق آخر، وتكون المزايدة بين الفريقين فقط، وإذا انتقل اللاعب يأخذ فريقه 25٪ من المبلغ والباقي لصندوق الاستثمارات، وإذا احتفظ به فريقه يدفع المبلغ كاملًا للصندوق، ولو خسر مباراته يدفع 30٪ فقط. الانتقالات تظهر في تبويب «الانتقالات».</p>'],
  [['تشكيله', 'خطه'], () => '<p>قائد كل فريق يعدّ تشكيلة من ثمانية لاعبين لكل شوط، وتُقفل قبل المباراة بعشر دقائق، ثم تظهر للجميع في نافذة المباراة وعلى شاشة العرض.</p>'],
  [['رابط', 'روابط', 'شاشه', 'تلفزيون'], () => '<p>رابط الدوري: murtqa-juniors-joker.vercel.app<br>رابط شاشة العرض: murtqa-juniors-joker.vercel.app/tv</p>']
];
const AI_MENU = `<p>اسألني عن أي شيء في الدوري، مثل:</p><ul class="ai-ul"><li>مين المتصدر؟ / الترتيب</li><li>مين الهداف؟</li><li>متى المباراة الجاية؟</li><li>اسم فريق أو لاعب لمعرفة أرقامه</li><li>كيف يُحسب البطل؟ / وش نظام الأرصدة؟</li><li>كيف أتوقع؟ / كيف أصوّت؟ / كيف أفعّل التنبيهات؟</li></ul>`;
function aiReply(q){
  const n = nz(q), multi = String(q).split(/\n/).filter(x => x.trim()).length, mgr = can('manager');
  if (!S.cfg) return { html:'<p>اختر الدوري من أعلى الصفحة أولًا، ثم اسألني.</p>' };
  if (aiType(q) && (multi > 1 || /ضد/.test(n))){
    if (!mgr) return { html:'<p>إضافة النتائج للإدارة فقط. ادخل من «دخول المسؤولين» أولًا، ثم الصق الرسائل هنا.</p>' };
    const D = aiParse(q); if (!D.length) return { html:'<p>قرأت الرسائل لكن ما عرفت الفريقين. اكتب سطرًا مثل «الوطن ضد الأجيال» ثم الأحداث.</p>' };
    D.forEach(m => AI.drafts.push(m));
    return { html:`<p>قرأت ${D.length === 1 ? 'مباراة واحدة' : D.length === 2 ? 'مباراتين' : D.length + ' مباريات'}. راجع الأحداث فوق وعدّل أي اسم مظلل، ثم اضغط «اعتماد وحفظ النتيجة».</p>` };
  }
  if (/(اختصر|ملخص|لخص|الوضع|كيف الدوري)/.test(n)) return { html:aiSummary() };
  if (mgr && /(وش علي|ايش علي|مهام|ناقص|باقي|وش اسوي|المطلوب)/.test(n)) return { html:aiTodo() };
  if (mgr && /(منشور|انشر|رساله للمجموعه|بوست)/.test(n)) { const t = postText(); return { html:`<pre class="ai-pre">${esc(t)}</pre><button class="btn sm" data-acopy>📋 نسخ</button>`, copy:t }; }
  if (mgr && /(كيف|طريقه|وين|اضيف|اسوي|احذف|اعدل)/.test(n)){ const h = AI_HELP.filter(h => h[0].some(k => n.includes(nz(k)))); if (h.length) return { html:aiHelp(q) }; }
  const tm = teamNames().find(t => (' ' + n + ' ').includes(' ' + nz(t) + ' ') || (' ' + n + ' ').includes(' ' + nz(t).replace(/^ال/, '') + ' '));
  const pub = AI_PUB.find(h => h[0].some(k => n.includes(nz(k))));
  if (tm && !/(ترتيب|متي|موعد)/.test(n)) return { html:aiTeamInfo(tm) };
  if (pub) return { html:pub[1]() };
  const w = n.split(' ').filter(x => x.length > 1 && !AI_STOP.has(x));
  if (w.length >= 1 && w.length <= 4){ const p = aiFind(w); if (p.name && (w.length > 1 || nz(p.name).split(' ')[0] === w[0])) return { html:aiPlayerInfo(p.name) }; }
  if (mgr) return { html:aiHelp(q) };
  return { html:AI_MENU };
}
function aiChips(){ return (can('manager') ? [['📋 وش عليّ؟', 'وش علي'], ['📝 اختصر الأسبوع', 'اختصر لي الأسبوع'], ['📣 اكتب منشور', 'اكتب منشور'], ['❓ كيف أسوي…', 'مساعدة']] : [['🏆 الترتيب', 'الترتيب'], ['⚽ الهداف', 'مين الهداف'], ['📅 المباراة الجاية', 'متى المباراة الجاية'], ['📝 آخر النتائج', 'اختصر لي الأسبوع'], ['❓ كيف يُحسب البطل', 'كيف يحسب البطل']]); }
function vAI(){
  const b = $('#ai-body'); if (!b) return;
  b.innerHTML = `<div id="ai-log">${AI.log.length ? '' : `<div class="ai-msg"><div class="ai-a"><p>أهلًا! أنا مساعد دوري مرتقى 👋</p>${can('manager') ? '<p>اسألني أو الصق رسائل الواتساب (أهداف وبطاقات) وأنا أسجلها.</p>' : AI_MENU}</div></div>`}${AI.log.map(x => `<div class="ai-msg"><div class="ai-u">${esc(x.q).replace(/\n/g, '<br>')}</div><div class="ai-a">${x.html}${x.brain ? '<div class="ai-by">🧠 إجابة بالذكاء الاصطناعي، وقد تخطئ</div>' : ''}</div></div>`).join('')}${CX.busy ? `<div class="ai-msg"><div class="ai-u">${esc(CX.busy).replace(/\n/g, '<br>')}</div><div class="ai-a ai-wait"><i></i><i></i><i></i></div></div>` : ''}</div>
    <div id="ai-drafts">${can('manager') ? AI.drafts.map((m, k) => aiDraftHTML(m, k)).join('') : ''}</div>`;
  $('#ai-chips').innerHTML = aiChips().map(([l, q]) => `<button class="btn sm" data-aq="${esc(q)}">${l}</button>`).join('');
  $$('[data-aq]').forEach(x => x.onclick = () => aiAsk(x.dataset.aq));
  $$('[data-acopy]', b).forEach(x => x.onclick = async () => { const t = (AI.log.slice().reverse().find(y => y.copy) || {}).copy || ''; try{ await navigator.clipboard.writeText(t); toast('✓ تم النسخ'); }catch(e){ toast('انسخ النص يدويًا'); } });
  $$('[data-aprep]', b).forEach(x => x.onclick = () => { aiOpen(false); S.tab = 'matches'; renderTabs(); render(); try{ prepThursday(); }catch(e){} });
  const D = (k) => AI.drafts[+k];
  $$('[data-ak]', b).forEach(x => x.onchange = () => { const m = D(x.dataset.ai), e = m.events[+x.dataset.i], k = x.dataset.ak;
    if (k === 'team'){ e.team = +x.value; e.player = ''; } else if (k === 'type'){ e.type = x.value; if (x.value !== 'goal') e.og = ''; } else e[k] = x.value;
    e.ok = !!(e.player || e.og); vAI(); });
  $$('[data-adel]', b).forEach(x => x.onclick = () => { D(x.dataset.adel).events.splice(+x.dataset.i, 1); vAI(); });
  $$('[data-aadd]', b).forEach(x => x.onclick = () => { D(x.dataset.aadd).events.push({ type:'goal', team:1, player:'', og:'', ok:false, raw:'حدث مضاف', min:0, half:1, pts:1 }); vAI(); });
  $$('[data-adrop]', b).forEach(x => x.onclick = () => { AI.drafts.splice(+x.dataset.adrop, 1); vAI(); });
  $$('[data-asave]', b).forEach(x => x.onclick = async () => {
    const m = D(x.dataset.asave); aiScore(m);
    if (m.events.some(e => !e.player && !e.og)){ toast('فيه حدث بدون لاعب — اختر الاسم أو احذف الحدث'); return; }
    if (m.fixture && S.matches.some(y => y.fixture === m.fixture)){ toast('هذه المباراة مسجّلة من قبل'); return; }
    const out = { id:m.id, t1:m.t1, t2:m.t2, s1:m.s1, s2:m.s2, status:'finished', date:m.date, fixture:m.fixture, tournament:m.tournament, program:'', half:2, pens:null,
      events:m.events.map(e => Object.assign({ type:e.type, team:e.team, teamName:e.team === 2 ? m.t2 : m.t1, player:e.player || '', min:0, half:1 }, e.type === 'goal' ? { pts:1 } : {}, e.og ? { og:e.og } : {})) };
    x.disabled = true;
    try{ await api('matches', { method:'PUT', body:{ site:S.site, match:out } }); AI.drafts.splice(+x.dataset.asave, 1); AI.log.push({ q:'اعتماد ' + m.t1 + ' × ' + m.t2, html:`<p>✓ حفظت النتيجة: ${esc(m.t1)} ${m.s1}-${m.s2} ${esc(m.t2)}، وتحدثت الأرصدة والترتيب والإحصائيات.</p>` }); toast('✓ تم الحفظ'); await load(); vAI(); }
    catch(e){ x.disabled = false; toast('تعذر الحفظ: ' + e.message); }
  });
  const lg = $('#ai-body'); lg.scrollTop = lg.scrollHeight;
}
function aiAsk(q){ q = String(q || '').trim(); if (!q) return; const r = aiReply(q); AI.log.push({ q:q.length > 300 ? q.slice(0, 300) + '…' : q, html:r.html, copy:r.copy }); if (AI.log.length > 30) AI.log.shift(); const t = $('#ai-q'); if (t) t.value = ''; vAI(); }
function aiOpen(on){ const p = $('#ai-panel'); p.classList.toggle('open', on); $('#ai-fab').classList.toggle('on', on); $('#ai-fab').setAttribute('aria-expanded', on); if (on){ vAI(); setTimeout(() => $('#ai-q').focus(), 50); } }
document.body.insertAdjacentHTML('beforeend', `<button id="ai-fab" aria-label="المساعد" aria-expanded="false" title="اسأل مساعد الدوري"><span class="ai-ring"></span><span class="ai-ico">🤖</span></button>
  <div id="ai-panel" role="dialog" aria-label="مساعد الدوري"><div class="ai-head"><b>🤖 مساعد الدوري</b><button class="x" id="ai-x" aria-label="إغلاق">✕</button></div>
  <div id="ai-body"></div><div id="ai-chips"></div>
  <div class="ai-foot"><textarea id="ai-q" rows="1" placeholder="اكتب سؤالك…"></textarea><button class="btn gold" id="ai-go" aria-label="إرسال">➤</button></div></div>`);
$('#ai-fab').onclick = () => aiOpen(!$('#ai-panel').classList.contains('open'));
$('#ai-x').onclick = () => aiOpen(false);
$('#ai-go').onclick = () => aiAsk($('#ai-q').value);
$('#ai-q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !String(e.target.value).includes('\n')){ e.preventDefault(); aiAsk(e.target.value); } });
$('#ai-q').addEventListener('input', e => { e.target.style.height = 'auto'; e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px'; });

/* ================= 🧹 توزيع المهام بالعدل: كل فريق يمر على المهام الأربع قبل أن تتكرر عليه مهمة ================= */
const dutyTeams = () => teamNames().filter(t => !(teamInfo(t) || {}).custom);
const onSite = (f) => !f.site || f.site === S.site;
function dutyParse(note){ const m = /المهام:\s*(.+)$/.exec(note || ''), out = {}; if (m) m[1].split(/[،,]/).forEach(p => { p = p.trim(); const t = teamNames().slice().sort((a, b) => b.length - a.length).find(n => p.startsWith(n + ' ')); if (t) out[t] = p.slice(t.length).trim(); }); return out; }
// who had what, day by day: the saved record first, then the fixtures themselves
function dutyLog(list){
  const out = {}; Object.entries((S.cfg && S.cfg.duties) || {}).forEach(([d, m]) => { out[d] = Object.assign({}, m); });
  (list || S.fixtures).filter(onSite).forEach(f => { const p = dutyParse(f.note), d = dateOnly(f.date); if (Object.keys(p).length) out[d] = Object.assign(out[d] || {}, p); });
  return out;
}
function dutyWrite(list, day, map){
  return list.map(f => {
    if (!onSite(f) || dateOnly(f.date) !== day) return f;
    const own = [f.t1, f.t2].filter(t => map[t]).map(t => `${t} ${map[t]}`), du = own.length ? 'المهام: ' + own.join('، ') : '';
    const base = String(f.note || '').replace(/\s*(?:•\s*)?المهام:.*$/, '').trim().slice(0, du ? 116 - du.length : 120);
    return Object.assign({}, f, { note:[base, du].filter(Boolean).join(' • ') });
  });
}
// the fairest choice for one day: a team takes what it did least, and not what it did last time
function dutyPick(teams, duties, fixed, log, day){
  const days = Object.keys(log).filter(d => d !== day).sort(), prev = days.filter(d => d < day).pop(), cnt = (t, d) => days.filter(k => log[k][t] === d).length;
  const free = duties.filter(d => !Object.values(fixed).includes(d)), T = teams.filter(t => !fixed[t]); while (free.length < T.length) free.push('');
  const cost = (t, d) => d ? cnt(t, d) ** 2 * 10 + (prev && log[prev][t] === d ? 1 : 0) : -5 * days.filter(k => log[k][t]).length;
  let best = null, bc = Infinity;
  const go = (i, used, acc, c) => {
    if (i === T.length){ if (c < bc){ bc = c; best = acc; } return; }
    free.forEach((d, j) => { if (!(used & (1 << j))) go(i + 1, used | (1 << j), Object.assign({}, acc, { [T[i]]:d }), c + cost(T[i], d)); });
  };
  go(0, 0, {}, 0);
  const out = Object.assign({}, fixed); Object.entries(best || {}).forEach(([t, d]) => { if (d) out[t] = d; }); return out;
}
const dutyPlayed = (d) => d < dateOnly(new Date()) || finished().some(m => dateOnly(m.date) === d);
const isThu = (d) => new Date(d + 'T12:00').getDay() === 4;
// o.days: these days only; otherwise the Thursdays whose matches are new or changed in this save
function autoDuties(list, o){
  o = o || {}; if (!S.cfg || (!o.days && !eco().on)) return list;
  const duties = o.duties || DUTIES, all = dutyTeams(); let days = o.days;
  if (!days){
    const old = new Map(S.fixtures.map(f => [f.id, f]));
    days = list.filter(onSite).filter(f => { const g = old.get(f.id); return isThu(dateOnly(f.date)) && (!g || dateOnly(g.date) !== dateOnly(f.date) || g.t1 !== f.t1 || g.t2 !== f.t2); }).map(f => dateOnly(f.date));
  }
  days = [...new Set(days)].filter(d => !dutyPlayed(d)).sort();
  if (o.reset) days.forEach(d => { list = dutyWrite(list, d, {}); });
  days.forEach(day => {
    const fx = list.filter(f => onSite(f) && dateOnly(f.date) === day), play = all.filter(t => fx.some(f => f.t1 === t || f.t2 === t)), log = dutyLog(list), cur = o.reset ? {} : Object.assign({}, log[day]);
    if (play.some(t => !cur[t])) list = dutyWrite(list, day, dutyPick(all.length <= duties.length ? all : play, duties, cur, log, day));
  });
  return list;
}
const dutyLine = (m) => Object.entries(m || {}).map(([t, d]) => `${t}: ${d}`).join('، ');
const dutyDays = () => [...new Set([...Object.keys(dutyLog()), ...finished().map(m => dateOnly(m.date)), ...siteFx().map(f => dateOnly(f.date)).filter(isThu)])].sort();
const dutyNext = () => dutyDays().find(d => !dutyPlayed(d)) || '';
const dutyLeft = (t) => { const log = dutyLog(), c = DUTIES.map(d => Object.keys(log).filter(k => log[k][t] === d).length), min = Math.min(...c); return DUTIES.filter((d, i) => c[i] === min); };
// give a team a duty; whoever had it that day takes the old one
function dutySwap(day, team, duty){
  const m = Object.assign({}, dutyLog()[day]), o = Object.keys(m).find(t => t !== team && m[t] === duty), was = m[team];
  if (duty) m[team] = duty; else delete m[team];
  if (o && duty){ if (was) m[o] = was; else delete m[o]; }
  return m;
}
// save one day: teams with a match that day live in the match note, the rest in the permanent record
async function dutySave(day, map){
  const has = new Set(S.fixtures.filter(f => onSite(f) && dateOnly(f.date) === day).flatMap(f => [f.t1, f.t2])), undo = [], list = dutyWrite(S.fixtures, day, map);
  const rest = Object.fromEntries(Object.entries(map).filter(([t]) => !has.has(t))), cur = ((S.cfg.duties || {})[day]) || {};
  if (canon(list) !== canon(S.fixtures)) undo.push(await cFx(list));
  if (canon(rest) !== canon(cur)) undo.push(await cCfg(['duties'], c => { c.duties = Object.assign({}, c.duties); if (Object.keys(rest).length) c.duties[day] = rest; else delete c.duties[day]; }, 'group duties'));
  return async () => { for (const u of undo.reverse()) await u(); };
}
function dutyRedo(){
  const log = dutyLog(), days = [...new Set(siteFx().map(f => dateOnly(f.date)).filter(d => !dutyPlayed(d) && (log[d] || isThu(d))))].sort();
  return { days, list:days.length ? autoDuties(S.fixtures, { days, reset:true }) : S.fixtures };
}
function dutySheet(){
  const T = dutyTeams(), log = dutyLog(), days = dutyDays(), mgr = can('manager'), cell = (t, d) => Object.keys(log).filter(k => log[k][t] === d).sort();
  const short = (d) => new Date(d + 'T12:00').toLocaleDateString(DLOC, { day:'numeric', month:'short' }), gaps = days.filter(d => dutyPlayed(d) && T.some(t => !(log[d] || {})[t]));
  const field = (d, t, v) => mgr ? `<select data-dd="${d}" data-dt="${esc(t)}"><option value="">— غير مسجلة</option>${[...new Set([...DUTIES, v].filter(Boolean))].map(x => `<option ${v === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<b>${esc(v || '—')}</b>`;
  const sh = sheet(`<div class="sh-top"><h2 style="margin:0">🧹 جدول المهام</h2><button class="x" data-close>✕</button></div>
    <p class="note" style="margin-top:0">كل فريق يمر على المهام الأربع قبل أن تتكرر عليه مهمة.</p>
    <div class="du-wrap"><table class="du-t"><thead><tr><th>الفريق</th>${DUTIES.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${T.map(t => `<tr><th>${esc(t)}</th>${DUTIES.map(d => { const L = cell(t, d); return `<td class="${L.length ? 'on' : ''}">${L.length ? L.map(k => `<span>${dutyPlayed(k) ? '✅' : '🕓'} ${short(k)}</span>`).join('') : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="note">✅ أخذها • 🕓 مجدولة له • — باقية عليه</p>
    ${mgr && gaps.length ? `<div class="loan">⚠️ مهام ${gaps.map(short).join(' و')} غير مسجلة. سجّلها تحت، ثم اضغط «أعد توزيع القادم» ليكون التوزيع صحيحًا.</div>` : ''}
    ${days.slice().reverse().filter(d => mgr || log[d]).map(d => `<div class="card-box"><h4>${dutyPlayed(d) ? '' : '🕓 '}${esc(dayLabel(d))}</h4><div class="grid2">${T.map(t => `<div class="fld"><label>${esc(t)}</label>${field(d, t, (log[d] || {})[t])}</div>`).join('')}</div></div>`).join('') || '<div class="empty">لا توجد جولات بعد.</div>'}
    <div class="acts">${mgr ? '<button class="btn gold" id="du-re">🔄 أعد توزيع القادم</button>' : '<span></span>'}<button class="btn" data-close>إغلاق</button></div>`);
  $$('[data-dd]', sh).forEach(s => s.onchange = async () => {
    $$('select', sh).forEach(x => { x.disabled = true; });
    try{ await dutySave(s.dataset.dd, dutySwap(s.dataset.dd, s.dataset.dt, s.value)); toast('✓ تم الحفظ'); render(); }catch(e){ toast('تعذر الحفظ: ' + e.message); }
    dutySheet();
  });
  const re = $('#du-re', sh);
  if (re) re.onclick = async () => {
    const r = dutyRedo(); if (!r.days.length){ toast('لا توجد مباريات خميس قادمة'); return; }
    if (canon(r.list) === canon(S.fixtures)){ toast('✓ التوزيع الحالي عادل ولا يحتاج تغيير'); return; }
    const n = dutyLog(r.list);
    if (!(await confirmBox('إعادة توزيع المهام', r.days.map(d => `<b>${esc(dayLabel(d))}</b><br>${esc(dutyLine(n[d]))}`).join('<br><br>'), 'احفظ التوزيع'))) return;
    await saveFixtures(r.list, true); dutySheet();
  };
}
saveFixtures = async function(list, asIs){
  const less = list.length < S.fixtures.length, out = asIs ? list : autoDuties(list), a = dutyLog(list), b = dutyLog(out), d = Object.keys(b).sort().find(k => canon(a[k]) !== canon(b[k]));
  try{ const j = await api('fixtures', { method:'PUT', body:{ fixtures:out } }); S.fixtures = j.fixtures; if (less) await loadCfg(); toast(d ? '✓ تم الحفظ وتوزيع المهام — ' + dutyLine(dutyLog()[d]) : '✓ تم الحفظ'); render(); }
  catch(e){ toast('تعذر الحفظ: ' + e.message); }
};
const _vFixturesDu = vFixtures;
vFixtures = function(){
  _vFixturesDu(); if (!eco().on || !can('manager')) return;
  const m = $('#duty-msg'), b = '<button class="btn gold sm" id="duty-tb">🧹 جدول المهام</button>', h = $('#view .sec-title');
  if (m) m.insertAdjacentHTML('beforebegin', b); else if (h && $('#view .fx') && Object.keys(dutyLog()).length) h.insertAdjacentHTML('beforeend', b);
  if ($('#duty-tb')) $('#duty-tb').onclick = dutySheet;
};
/* ================= /توزيع المهام ================= */
/* ================= 🧠 محرك الأوامر: يفهم الأمر، يسأل عن الناقص، يعرض التغيير، وينفذ بعد التأكيد ================= */
const CX = { pend:null, undo:[], n:0, at:0 };
const cid = (p) => p + Date.now() + (CX.n = (CX.n + 1) % 1000);
const cDig = (s) => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬،](?=\d{3}(\D|$))/g, '').replace(/(\d),(?=\d{3}(\D|$))/g, '$1');
const cN = (s) => nz(cDig(s).replace(/[،؛؟](?!\d)/g, ' ').replace(/(\d)\s*[:.]\s*(\d\d)(?!\d)/g, '$1h$2'));
const cLev = (a, b) => { if (Math.abs(a.length - b.length) > 1) return 2; let i = 0; while (i < a.length && a[i] === b[i]) i++; let x = a.length - 1, y = b.length - 1; while (x >= i && y >= i && a[x] === b[y]){ x--; y--; }
  const da = x - i + 1, db = y - i + 1; if (da <= 1 && db <= 1) return da || db ? 1 : 0; return da === 2 && db === 2 && a[i] === b[i + 1] && a[i + 1] === b[i] ? 1 : 2; };
const bare = (w) => w.replace(/^ال(?=..)/, '');
const realTeams = () => teamNames().filter(t => !(teamInfo(t) || {}).custom);
const cW = (n, words) => new RegExp('(^|\\s)(?:و|ف)?(?:' + words + ')(?=\\s|$)').test(n);
const cVocab = 'اضف ضيف اضافه اخصم خصم رصيد الرصيد ارصده الارصده مباراه المباراه مباريات المباريات موعد نتيجه النتيجه نتائج النتائج احذف امسح الغاء تراجع اجل تاجيل لاعب اللاعب لاعبين اللاعبين فريق الفريق انقل انتقال انتقالات الانتقالات مزاد المزاد مزادات المزادات افتح اقفل سكر التصويت تصويت الترتيب ترتيب الهداف هداف الهدافين هدافين الخميس الجمعه السبت الاحد الاثنين الثلاثاء الاربعاء بكره اليوم الساعه العصر المغرب العشاء البطاقه بطاقه كرت اصفر احمر ازرق الصفراء الحمراء هدف اهداف عكسي تشكيله التشكيله توقعات التوقعات تصميم تصاميم اكسل الشاشه اعلان سعر مركز حارس مهاجم مدافع وسط جناح الموقوفين موقوف الايقافات القادمه الجايه المتصدر متصدر مساعده ارفض وافق زاود رسي المهمه مهمه مهام مهامه مهمات المصلي الضيافه الجلسه الجوله وزع توزيع توزع اللاعيبه'.split(' ');
function cFix(n){
  const names = new Set(); allPlayers().forEach(p => nz(p.name).split(' ').forEach(w => { names.add(w); names.add(bare(w)); }));
  const T = realTeams().map(nz), voc = cVocab.concat(T, T.map(bare)), set = new Set(voc);
  return n.split(' ').map(w => { if (w.length < 4 || /\d/.test(w) || set.has(w) || set.has(bare(w)) || set.has('ال' + w) || names.has(w) || names.has(bare(w))) return w;
    const c = w.replace(/^(و|ف|ب|ل|لل)(?=....)/, ''); if (set.has(c) || names.has(c)) return w;
    const hit = voc.filter(v => v.length >= 4 && v[0] === w[0] && cLev(v, w) === 1); return hit.length ? hit[0] : w; }).join(' ');
}
/* ---------- values ---------- */
function cTeams(n){ // in the order they were written
  const out = []; realTeams().forEach(t => { const b = bare(nz(t)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), m = new RegExp('(^|\\s)(?:و|ف|ب|ك)?(?:ال|لل|لال|ل)?' + b + '(?=\\s|$)').exec(n); if (m) out.push([m.index, t]); });
  return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const cNoTeams = (n) => { realTeams().forEach(t => { const b = bare(nz(t)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); n = n.replace(new RegExp('(^|\\s)(?:و|ف|ب|ك)?(?:ال|لل|لال|ل)?' + b + '(?=\\s|$)', 'g'), ' '); }); return n.replace(/\s+/g, ' ').trim(); };
const NUMW = { 'الف':1000, 'الفين':2000, 'ميه':100, 'مئه':100, 'ميتين':200, 'مئتين':200, 'خمسميه':500, 'واحد':1, 'اثنين':2, 'ثلاثه':3, 'ثلاث':3, 'اربعه':4, 'اربع':4, 'خمسه':5, 'خمس':5, 'سته':6, 'ست':6, 'سبعه':7, 'سبع':7, 'ثمانيه':8, 'ثمان':8, 'تسعه':9, 'تسع':9, 'عشره':10, 'عشر':10, 'عشرين':20, 'ثلاثين':30, 'اربعين':40, 'خمسين':50, 'ستين':60, 'سبعين':70, 'ثمانين':80, 'تسعين':90 };
function cAmounts(n){
  const w = n.replace(/(^|\s)الاف(?=\s|$)/g, '$1x1000').replace(/(\d)\s*(?:الف|ك|k)(?=\s|$)/g, '$1 x1000').split(' '), out = [];
  for (let i = 0; i < w.length; i++){
    let v = /^[+-]?\d+$/.test(w[i]) ? Math.abs(+w[i]) : NUMW[w[i].replace(/^ب(?=...)/, '')]; const pb = w[i].match(/^ب(\d+)$/); if (pb) v = +pb[1];
    if (v == null) continue;
    if (w[i + 1] === 'x1000' || (w[i + 1] === 'الف' && v < 1000)){ v *= 1000; i++; if (w[i + 1] && /^و/.test(w[i + 1]) && NUMW[w[i + 1].slice(1)]){ v += NUMW[w[i + 1].slice(1)]; i++; } }
    out.push(v);
  }
  return out;
}
const DAYN = { 'الاحد':0, 'الاثنين':1, 'الثلاثاء':2, 'الثلوث':2, 'الاربعاء':3, 'الربوع':3, 'الخميس':4, 'الجمعه':5, 'السبت':6 };
const MONN = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'];
function cDate(q){
  const r = cDig(q), n = cN(q), d = new Date(); d.setHours(0, 0, 0, 0); let m;
  if ((m = r.match(/(20\d\d)[-\/](\d{1,2})[-\/](\d{1,2})/))) return new Date(+m[1], m[2] - 1, +m[3]);
  if ((m = r.match(/(^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/))){ const x = new Date(d.getFullYear(), m[3] - 1, +m[2]); if (x < d) x.setFullYear(x.getFullYear() + 1); return +m[3] >= 1 && +m[3] <= 12 && +m[2] <= 31 ? x : null; }
  const mi = MONN.findIndex(x => n.includes(x)); if (mi >= 0 && (m = n.match(new RegExp('(\\d{1,2})\\s+' + MONN[mi])))){ const x = new Date(d.getFullYear(), mi, +m[1]); if (x < d) x.setFullYear(x.getFullYear() + 1); return x; }
  if (/بعد (بكره|بكرا|غد)/.test(n)){ d.setDate(d.getDate() + 2); return d; }
  if (cW(n, 'بكره|بكرا|غدا|باكر')){ d.setDate(d.getDate() + 1); return d; }
  if (cW(n, 'اليوم|الليله')) return d;
  for (const k in DAYN) if (cW(n, '(?:ل|ب)?' + k + '|لل' + k.slice(2))){ let a = (DAYN[k] - d.getDay() + 7) % 7; if (a === 0 && (new Date().getHours() >= 15 || /القادم|الجاي/.test(n))) a = 7; if (/(بعد القادم|بعد الجاي|اللي بعده)/.test(n)) a += 7; d.setDate(d.getDate() + a); return d; }
  return null;
}
function cTime(q){
  const n = cN(q); let m = n.match(/(^|\s)ال?ساعه\s+(\d{1,2})(?:h(\d\d))?/), h, mi = 0;
  if (m){ h = +m[2]; mi = +m[3] || 0; }
  else if ((m = n.match(/(^|\s)ب?(\d{1,2})h(\d\d)(?=\s|م|ص|$)/))){ h = +m[2]; mi = +m[3]; }
  else if ((m = n.match(/(^|\s)(\d{1,2})\s*(?:و\s*(?:نص|نصف|ربع|ثلث)\s*)?(?:ال)?(?:عصر|عصرا|مساء|العصر|المغرب|العشاء|الليل|ليلا|الظهر|ظهرا|الصباح|صباحا|م|ص)(?=\s|$)/))) h = +m[2];
  else { const k = n.match(/ساعه\s+(\S+)/); const v = k && (NUMW[k[1]] || { 'الرابعه':4, 'الخامسه':5, 'السادسه':6, 'السابعه':7, 'الثامنه':8, 'التاسعه':9, 'العاشره':10, 'الثالثه':3 }[k[1]]); if (!v) return null; h = v; }
  if (h > 23 || mi > 59) return null;
  if (/و\s?(نص|نصف)(\s|$)/.test(n)) mi = 30; else if (/و\s?ربع(\s|$)/.test(n)) mi = 15; else if (/و\s?ثلث(\s|$)/.test(n)) mi = 20; else if (/الا ربع/.test(n)){ mi = 45; h--; }
  if (h < 12 && !/(^|\s|\d)(ص|صباحا|الصباح)(\s|$)/.test(n)) h += 12; return { h, mi };
}
/* a player in the message: exact words first, close spelling only for words that match nobody */
function cPlayer(n, inTeams){
  const W = cNoTeams(n).split(' ').filter(w => w.length > 1 && !/^\d/.test(w) && !AI_STOP.has(w)), all = allPlayers().filter(p => !(teamInfo(p.team) || {}).custom && (!inTeams || inTeams.includes(p.team)));
  const vars = (w) => [w, bare(w), w.replace(/^(و|ف|ب|ل|لل)(?=...)/, ''), bare(w.replace(/^(و|ف|ب|ل)(?=...)/, ''))];
  const toks = all.map(p => nz(p.name).split(' ').map(bare)), known = new Set(toks.flat()); let C = [];
  const M = W.map(w => { const v = vars(w).find(x => known.has(bare(x))); if (v) return { w:bare(v), s:1 }; if (w.length < 5 || cVocab.includes(w)) return null; const c = [...known].find(k => k.length >= 4 && vars(w).some(x => cLev(k, x) === 1)); return c ? { w:c, s:.7 } : null; }).filter(Boolean);
  all.forEach((p, i) => { const t = toks[i]; let s = 0, f = 0, used = new Set(); M.forEach(x => { if (used.has(x.w)) return; const j = t.indexOf(x.w); if (j < 0) return; used.add(x.w); if (j === 0){ s += 2 * x.s; f = 1; } else s += x.s; }); if (s > 0) C.push({ name:p.name, team:p.team, p:p.p, s, f }); });
  C.sort((a, b) => b.s - a.s); if (!C.length) return null;
  const top = C.filter(c => Math.abs(c.s - C[0].s) < .01); return top.length === 1 ? top[0] : { amb:top.slice(0, 6) };
}
const upFx = () => nextFixtures().up;
// matches of the last 60 days whose date passed but that were never played (postponed on the day)
const missedFx = () => nextFixtures().old.filter(f => Date.parse(f.date) > Date.now() - 60 * 864e5 && !S.matches.some(m => m.fixture === f.id || (dateOnly(m.date) === dateOnly(f.date) && [m.t1, m.t2].includes(f.t1) && [m.t1, m.t2].includes(f.t2))));
const fxName = (f) => `${f.t1} × ${f.t2}`;
const fxWhen = (f) => dateKey(f.date) + (f.noTime ? '' : ' ' + timeOf(f.date));
/* ---------- plans ---------- */
const P_ = (title, lines, exec, o) => ({ plan:Object.assign({ title, lines, exec, st:'wait' }, o || {}) });
const ASK = (slot, text, opts) => ({ ask:{ slot, text, opts:opts || [] } });
const SAY = (html) => ({ html:`<p>${html}</p>` });
const canon = (x) => JSON.stringify(x === undefined ? null : x);
// change the saved settings and remember exactly what changed, so it can be undone safely
async function cCfg(keys, mut, note){
  let before = {}; const ok = await saveCfg(c => { before = JSON.parse(JSON.stringify(Object.fromEntries(keys.map(k => [k, c[k] === undefined ? null : c[k]])))); const r = mut(c); if (typeof r === 'string') throw new Error(r); return r; }, note);
  if (!ok) throw new Error('لم يتغير شيء');
  const after = Object.fromEntries(keys.map(k => [k, canon(S.cfg[k])]));
  return async () => { await saveCfg(c => { if (keys.some(k => canon(c[k]) !== after[k])) throw new Error('تغيّرت نفس البيانات بعد هذا الأمر، فعدّلها يدويًا'); Object.assign(c, before); }, 'undo ' + note); };
}
async function cFx(list, note){ list = autoDuties(list); const before = S.fixtures.slice(), j = await api('fixtures', { method:'PUT', body:{ fixtures:list } }); S.fixtures = j.fixtures; const aft = canon(S.fixtures);
  return async () => { await loadCfg(); if (canon(S.fixtures) !== aft) throw new Error('تغيّرت المواعيد بعد هذا الأمر'); S.fixtures = (await api('fixtures', { method:'PUT', body:{ fixtures:before } })).fixtures; }; }
async function cPut(m){ await api('matches', { method:'PUT', body:{ site:S.site, match:m } }); }
async function cDelM(id){ await api(`matches?site=${encodeURIComponent(S.site)}&id=${encodeURIComponent(id)}`, { method:'DELETE' }); }
const mName = (m) => `${m.t1} ${m.s1}-${m.s2} ${m.t2}`;
const cClone = (x) => JSON.parse(JSON.stringify(x));
function cMatch(n, tms, pl){ // the finished match meant by the message
  let L = finished().slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (tms.length > 1) L = L.filter(m => tms.includes(m.t1) && tms.includes(m.t2)); else if (tms.length) L = L.filter(m => tms.includes(m.t1) || tms.includes(m.t2));
  if (pl && pl.team && !tms.length) L = L.filter(m => m.t1 === pl.team || m.t2 === pl.team); return L; }
const balLine = (t, d) => `${esc(t)}: ${money(balance(t))} ← <b>${money(balance(t) + d)}</b>`;
const pickP = (a) => ASK('player', 'أي لاعب تقصد؟', a.amb.map(c => [`${shortName(c.name)} (${c.team || NOTEAM})`, c.name]));
const askTeam = (txt, ex) => ASK('team', txt, realTeams().filter(t => !(ex || []).includes(t)).map(t => [t, t]));
const V = { add:'اضف|ضيف|ضف|اضيف|سجل|زد|زيد|زود|حط|حطوا|سو|سوي|سوو|اعمل|انشئ|انشي|جدول|احسب|اكتب|عط|اعط|اعطي|كافئ|كافي|ابغا اضيف|اضافه|ادخل',
  less:'اخصم|خصم|انقص|نقص|شيل|اسحب|غرم|غرامه|اطرح', del:'احذف|حذف|امسح|شيل|الغ|الغي|الغاء|كنسل|ازل|ازاله|طير|احذفي', set:'خل|خلي|خله|عدل|عدلي|غير|غيري|بدل|اجعل|حدد|صحح|حط|سو|سوي|زبط|ضبط', open:'افتح|افتحي|روح|ودني|وديني|اعرض|ورني|وريني|خذني|ابغا اشوف|اذهب|ابغا افتح' };
for (const k in V) V[k] = '(?:' + V[k] + ')(?:ها|هم|ه|وا|لي|لنا)?';
const TABW = [['matches', 'مباريات|المباريات|النتائج|الرئيسيه'], ['table', 'الترتيب|ترتيب|جدول الترتيب'], ['stats', 'الاحصائيات|احصائيات|الهدافين'], ['teams', 'الفرق|فرق'], ['players', 'اللاعبين|لاعبين'], ['bank', 'الارصده|ارصده|الرصيد|البنك'], ['transfers', 'الانتقالات|انتقالات|المزادات|مزادات'], ['predict', 'التوقعات|توقعات'], ['lineup', 'التشكيله|تشكيله|الخطه'], ['designs', 'التصاميم|تصاميم'], ['admin', 'الاداره|لوحه الاداره|الاعدادات|اعدادات'], ['myteam', 'فريقي']];
const goTab = (t) => { S.tab = t; history.replaceState(null, '', FIXED ? '#' + t : '#' + S.site + '/' + t); renderTabs(); render(); };
const SETT = [ // league settings: words, group, key, label
  ['فوز|الفوز', 'eco', 'win', 'مبلغ الفوز'], ['تعادل|التعادل', 'eco', 'draw', 'مبلغ التعادل'], ['خساره|الخساره', 'eco', 'loss', 'خصم الخسارة'], ['اصفر|الاصفر|صفراء|الصفراء', 'eco', 'yellow', 'خصم البطاقة الصفراء'], ['احمر|الاحمر|حمراء|الحمراء', 'eco', 'red', 'خصم البطاقة الحمراء'], ['ازرق|الازرق|زرقاء|الزرقاء', 'eco', 'blue', 'خصم البطاقة الزرقاء'], ['مكافاه الهدف|مكافاه الاهداف|مكافاه كل هدف', 'eco', 'goal', 'مكافأة الهدف'], ['رصيد البدايه|الرصيد الابتدائي|بدايه الرصيد', 'eco', 'start', 'رصيد البداية'], ['اللعب النظيف|بدون كروت', 'eco', 'clean', 'مكافأة اللعب النظيف'], ['المهمه|مهمه|المهام', 'eco', 'duty', 'خصم عدم أداء المهمة']];
const TOGG = [['var|الفار|فار', 'var', 'تقنية VAR'], ['الكرت الازرق|البطاقه الزرقاء|ازرق|الازرق', 'blue', 'الكرت الأزرق'], ['ركلات الترجيح|الترجيح|البلنتيات', 'pens', 'ركلات الترجيح'], ['الكروت المساعده|الجوكر|كروت المساعده|الكروت الخاصه', 'cards', 'الكروت المساعدة']];
const DZ = [['نتائج|النتائج', 'results'], ['ترتيب الهدافين|افضل هدافين|الهدافين', 'top5'], ['هداف|الهداف', 'scorer'], ['رصيد|الرصيد|ارصده|الارصده', 'bank'], ['رجل المباريات|رجل المباراه', 'motm'], ['افضل لاعب', 'best'], ['مهام|المهام', 'duties'], ['قرار|اعلان', 'notice'], ['ترتيب|الترتيب', 'table'], ['انتقال', 'transfer'], ['القادمه|المباريات القادمه|مباريات', 'round'], ['مباراه', 'vs'], ['نتيجه', 'result'], ['فريق', 'team'], ['لاعب', 'player']];

/* every command: test(n, c) says if the message is this command; run(c) returns a plan, a question, or an answer */
const CMD = [
{ id:'duty-auto', need:'manager', ex:'وزع المهام', test:n => /(وزع|توزيع|قسم)/.test(n) && /(مهام|مهمه|مهمات)/.test(n) && !isAsk(n), run:() => {
  const r = dutyRedo(); if (!r.days.length) return SAY('لا توجد مباريات خميس قادمة. أضف المباريات، وأوزع المهام معها تلقائيًا.');
  const n = dutyLog(r.list), L = r.days.map(d => `<b>${esc(dayLabel(d))}</b>: ${esc(dutyLine(n[d]))}`);
  return canon(r.list) === canon(S.fixtures) ? SAY('المهام موزعة بالعدل ولا تحتاج تغيير:<br>' + L.join('<br>')) : P_('توزيع المهام', L, () => cFx(r.list)); } },
{ id:'duty-set', need:'manager', ex:'خل مهمة الوطن العشاء', test:(n, c) => c.tms.length > 0 && duWords(n).length > 0 && !isAsk(n) && !/(ما |لم |عدم|اخصم|خصم|غرم|قصر)/.test(n) && (/(مهمه|مهام)/.test(n) || !/(مباراه|موعد|الساعه|بعد|رصيد|ضد)/.test(n)), run:c => {
  const D = duWords(c.n), day = duDay(c); if (!day) return SAY('ما لقيت هذه الجولة. افتح «🧹 جدول المهام» لترى الجولات.');
  if (D.length !== c.tms.length) return SAY('اكتب مهمة واحدة لكل فريق، مثل: «مهام الجولة الأولى: الوطن العشاء، الأجيال المصلى».');
  const was = dutyLog()[day] || {}; let m;
  if (c.tms.length === 1) m = dutySwap(day, c.tms[0], D[0]); else { m = Object.assign({}, was); Object.keys(m).forEach(t => { if (D.includes(m[t])) delete m[t]; }); c.tms.forEach((t, i) => { m[t] = D[i]; }); }
  if (canon(m) === canon(was)) return SAY(`هذا هو المسجل الآن: ${esc(dutyLine(m))}.`);
  return P_('مهام ' + dayLabel(day), Object.keys(Object.assign({}, was, m)).map(t => was[t] === m[t] ? `${esc(t)}: ${esc(m[t])}` : `<b>${esc(t)}</b>: ${esc(was[t] || 'غير مسجلة')} ← <b>${esc(m[t] || 'غير مسجلة')}</b>`), () => dutySave(day, m)); } },
{ id:'undo', need:'manager', ex:'تراجع عن آخر أمر', test:n => /^(تراجع|تراجعي|رجع اخر|الغ اخر|الغي اخر|رجعها|رجع اللي|ارجع زي)/.test(n),
  run:() => { const u = CX.undo[CX.undo.length - 1]; if (!u) return SAY('لا يوجد أمر نفذته أنا في هذه الجلسة حتى أتراجع عنه.');
    return P_('التراجع عن: ' + u.title, ['يرجع كل شيء كما كان قبل هذا الأمر.'], async () => { await u.fn(); CX.undo.pop(); return 'تم التراجع عن: ' + u.title; }, { noUndo:true }); } },
{ id:'theme', ex:'خل الموقع نهاري', test:n => /(نهاري|ليلي|الوضع الفاتح|الوضع الغامق|فاتح$|داكن|غامق)/.test(n), run:c => { const l = /(نهاري|فاتح)/.test(c.n); applyTheme(l ? 'light' : 'dark', true); return SAY('✓ غيّرت الموقع إلى الوضع ' + (l ? 'النهاري' : 'الليلي') + '.'); } },
{ id:'login', ex:'سجل دخول', test:n => /^(سجل دخول|دخول|ابغا ادخل|سجلني|تسجيل دخول|دخلني)/.test(n), run:() => { if (S.role) return SAY('أنت داخل الآن بصلاحية: ' + esc(S.team ? 'فريق ' + S.team.team : ROLE_NAME[S.role]) + '.'); loginDialog(); return SAY('فتحت لك نافذة الدخول. اكتب رمزك فيها، ولا تكتبه هنا.'); } },
{ id:'logout', ex:'تسجيل خروج', test:n => /^(سجل خروج|تسجيل خروج|اخرج|طلعني|خروج)/.test(n), run:() => { if (!S.role) return SAY('أنت لست داخلًا بحساب.'); logout(); return SAY('✓ سجلت خروجك.'); } },
{ id:'push', ex:'فعل التنبيهات', test:n => /^(فعل|شغل|وقف|اوقف|طف|سكر)\S* (ال)?(تنبيهات|اشعارات|تنبيه)/.test(n), run:() => { const b = $('#push-btn'); if (!b) return SAY('التنبيهات غير مدعومة في هذا المتصفح. في الآيفون أضف الموقع للشاشة الرئيسية ثم افتحه منها.'); b.click(); return SAY('تابع رسالة المتصفح واسمح بالإشعارات.'); } },
{ id:'excel', need:'manager', ex:'نزل ملف Excel', test:n => /(اكسل|excel)/i.test(n) || (cW(n, 'نزل|حمل|تنزيل') && /(الموسم|الجداول)/.test(n)), run:() => { exportSeason(); return SAY('✓ نزّلت ملف الموسم Excel.'); } },
{ id:'backup', need:'admin', ex:'نزل نسخة احتياطية', test:n => /(نسخه احتياطيه|نسخ احتياطي|باك ?اب)/.test(n), run:() => { goTab('admin'); setTimeout(() => { const b = $('#bk'); if (b) b.click(); }, 300); return SAY('✓ بدأت تنزيل النسخة الاحتياطية.'); } },
{ id:'untrash', need:'admin', ex:'استرجع المباراة المحذوفة', test:n => cW(n, 'استرجع|رجع|استرجاع') && /(محذوف|المحذوفه|المحذوفات|السله)/.test(n), run:async () => { const t = (await api('admin?what=trash')).trash, i = t.findIndex(x => x.site === S.site); if (i < 0) return SAY('سلة المحذوفات فارغة لهذا الرابط.'); const x = t[i];
    return P_('استرجاع مباراة محذوفة', [esc(mName(x.m)), esc(dateKey(x.m.date))], async () => { await api('admin', { method:'POST', body:{ op:'untrash', index:i } }); return 'رجعت المباراة ' + mName(x.m); }, { noUndo:true }); } },
{ id:'account', need:'manager', ex:'سو حساب لفريق الوطن', test:n => /(حساب|رمز|كود|باسورد)/.test(n) && (cW(n, V.add) || cW(n, V.set)) && !/(الرصيد|رصيد)/.test(n), run:c => { goTab('admin'); const t = c.tms[0]; setTimeout(() => { const b = $('#ta-box'); if (!b) return; aiOpen(false); b.scrollIntoView({ behavior:'smooth', block:'center' }); if (t && $('#ta-t')) $('#ta-t').value = t; }, 400); return SAY('فتحت لك «حسابات الفرق»' + (t ? ' واخترت ' + esc(t) : '') + '. اكتب الرمز هناك أو ولّده، ثم «إنشاء حساب». الرموز لا تُكتب في المحادثة حفاظًا على سريتها.'); } },
{ id:'prep', need:'manager', ex:'جهز مباريات الخميس', test:n => /(جهز|رتب|سو|حضر|ضيف|اضف)\S* (لي )?(مباريات|جدول|جوله) ?(الخميس|الجوله|الجاي|القادم|الاسبوع)?/.test(n) && !/(تصميم|بوستر)/.test(n), run:c => { if (c.tms.length > 1) return null; aiOpen(false); goTab('matches'); prepThursday(); return SAY('فتحت لك نافذة مباريات الخميس، واخترت الفرق التي تقابلت أقل. راجعها ثم «أضف المباراتين».'); } },
{ id:'design', need:'manager', ex:'سو تصميم للنتائج', test:n => /(تصميم|بوستر|ملصق|صوره للنشر)/.test(n) && !/^(افتح|روح)\S* (ال)?تصاميم$/.test(n), run:c => { const n = c.n.replace(/(تصميم|بوستر|ملصق)/g, ' '), d = DZ.find(d => new RegExp('(^|\\s)(?:ل|لل|ال)?(?:' + d[0] + ')(?=\\s|$)').test(n)); let t = d && d[1];
    const p = cPlayer(n); if (p && !p.amb && (!t || t === 'player')){ S.dzPlayer = { name:p.name, team:p.team }; t = 'player'; } else if (!t && c.tms.length === 1){ t = 'team'; }
    if (t === 'team' && c.tms[0]) S.dzTeam = c.tms[0]; if (t === 'result'){ const m = cMatch(n, c.tms)[0]; if (m) S.dzMatch = m.id; } if (t === 'vs'){ const f = upFx().find(f => !c.tms.length || c.tms.includes(f.t1) || c.tms.includes(f.t2)); if (f){ S.vs = null; S.dzFixture = f.id; } }
    if (!t) return ASK('what', 'أي تصميم تبغى؟', [['النتائج', 'تصميم النتائج'], ['المباريات القادمة', 'تصميم المباريات القادمة'], ['الأرصدة', 'تصميم الأرصدة'], ['رجل المباريات', 'تصميم رجل المباريات'], ['ترتيب الهدافين', 'تصميم ترتيب الهدافين'], ['المهام', 'تصميم المهام']]);
    S.tpl = t; goTab('designs'); return SAY('✓ جهزت تصميم «' + esc((TPL.find(x => x[0] === t) || [])[2] || '') + '». اضغط «تنزيل PNG» أو «مشاركة».'); } },
{ id:'ticker', need:'manager', ex:'اكتب في الشاشة: الخميس الحضور 3:30', test:n => (/(الشاشه|شريط|التلفزيون|اعلان)/.test(n) && (cW(n, V.add) || cW(n, V.del) || cW(n, V.set) || cW(n, 'شغل|طف|وقف|اوقف|اخف|اظهر|اعلن'))), run:c => { const n = c.n;
    if (/(شريط)/.test(n) && cW(n, 'شغل|طف|وقف|اوقف|اخف|اظهر')){ const off = !cW(n, 'شغل|اظهر'); return P_((off ? 'إيقاف' : 'تشغيل') + ' شريط شاشة الجمهور', [], () => cCfg(['tv'], x => { x.tv = Object.assign({ sponsors:[], ticker:'' }, x.tv || {}, { off }); }, 'tv strip')); }
    if (cW(n, V.del)) return P_('مسح إعلان الشاشة', [(S.cfg.tv || {}).ticker ? 'النص الحالي: ' + esc(S.cfg.tv.ticker) : 'لا يوجد إعلان حاليًا'], () => cCfg(['tv'], x => { x.tv = Object.assign({ sponsors:[] }, x.tv || {}, { ticker:'' }); }, 'tv ticker'));
    const t = c.s.text || (c.q.match(/(?:الشاشة|الشاشه|الشريط|التلفزيون|إعلان|اعلان)\s*[:：]?\s*(?:على الشاشة|في الشاشة)?\s*[:：]?\s*([\s\S]{3,})$/) || [])[1]; if (!t) return ASK('text', 'وش نص الإعلان الذي يظهر في شريط الشاشة؟');
    return P_('إعلان على شاشة الجمهور', ['النص: <b>' + esc(t.trim().slice(0, 160)) + '</b>'], () => cCfg(['tv'], x => { x.tv = Object.assign({ sponsors:[], off:false }, x.tv || {}, { ticker:t.trim().slice(0, 160) }); }, 'tv ticker')); } },
{ id:'vote', need:'manager', ex:'افتح التصويت ساعتين', test:n => /(تصويت)/.test(n) && cW(n, 'افتح|ابدا|شغل|سو|اقفل|سكر|اغلق|وقف|اوقف|انه|الغ'), run:c => { if (cW(c.n, 'اقفل|سكر|اغلق|وقف|اوقف|انه|الغ')){ if (!S.cfg.vote) return SAY('لا يوجد تصويت مفتوح الآن.'); return P_('إغلاق تصويت رجل المباراة', [esc(S.cfg.vote.t1 + ' × ' + S.cfg.vote.t2)], async () => { const u = await cCfg(['vote'], x => { x.vote = null; }, 'close vote'); await loadVote(); return u; }); }
    const m = cMatch(c.n, c.tms)[0]; if (!m) return SAY('ما لقيت مباراة منتهية لهذا التصويت.'); const h = /ساعتين/.test(c.n) ? 2 : /يومين/.test(c.n) ? 48 : /يوم/.test(c.n) ? 24 : cAmounts(c.n)[0] || 24, hh = Math.min(72, Math.max(1, h));
    return P_('فتح تصويت رجل المباراة', [esc(mName(m)), `المدة: ${hh} ساعة`], async () => { const u = await cCfg(['vote'], x => { x.vote = { match:m.id, t1:m.t1, t2:m.t2, until:new Date(Date.now() + hh * 36e5).toISOString() }; }, 'open vote'); await loadVote(); return u; }); } },
{ id:'best', need:'manager', ex:'خل أفضل لاعب يزيد حضرم', test:n => /(افضل لاعب|رجل المباريات|رجل المباراه|نجم)/.test(n) && (cW(n, V.set) || cW(n, V.add) || cW(n, 'اختر|حط|رجع')), run:c => { if (/تلقائي/.test(c.n)) return P_('أفضل لاعب: تلقائي', ['يُحسب من الأهداف والبطاقات.'], () => cCfg(['best'], x => { x.best = null; }, 'best player'));
    const p = c.player(); if (!p) return ASK('player', 'من اللاعب؟ اكتب اسمه.'); if (p.amb) return pickP(p); const note = /رجل/.test(c.n) ? 'رجل المباريات' : '';
    return P_('اختيار أفضل لاعب', [`<b>${esc(p.name)}</b> — ${esc(p.team)}`], () => cCfg(['best'], x => { x.best = { name:p.name, team:p.team, note }; }, 'best player')); } },
/* auctions */
{ id:'keep', need:'manager', ex:'الوطن احتفظ بسعد ماجد بـ 12000', test:n => cW(n, 'احتفظ|احتفظت|يحتفظ|احتفاظ|تمسك|يبقي|بقي') && cAmounts(n).length > 0, run:c => { const p = c.player(c.tms.length === 1 ? c.tms : undefined); if (!p) return ASK('player', 'أي لاعب بقي مع فريقه؟ اكتب اسمه.'); if (p.amb) return pickP(p); if (!p.team) return SAY('هذا اللاعب بدون فريق.');
    const v = c.money(); if (!v) return ASK('amount', 'كم آخر مبلغ وصل له فريقه؟'); if (v > balance(p.team)) return SAY(`رصيد ${esc(p.team)} لا يكفي (${money(balance(p.team))}).`);
    const G = keepGames(p.team), g = (/(اليوم|انتهت|لعبوا|خسر|فاز)/.test(c.n) && !upFx().some(f => f.t1 === p.team || f.t2 === p.team) && G.find(x => /^انتهت/.test(x[1]))) || G[0];
    return P_('لاعب بقي مع فريقه', [`<b>${esc(p.name)}</b> يبقى مع ${esc(p.team)}`, 'المباراة: ' + esc(g[1]), keepRule(v), balLine(p.team, -v)], () => cCfg(['adj'], x => { (x.adj = x.adj || []).push(keepRow(p.team, p.name, v, g[0])); }, 'keep ' + p.name)); } },
{ id:'auc-bid', need:'team', ex:'زاود بـ 5000 على يزيد', test:n => cW(n, 'زاود|ازاود|زايد|مزايده|عرض|ارفع') && !cW(n, V.open) && cAmounts(n).length > 0, run:c => { const p = c.player(), A = auctions().filter(a => a.open); let L = p && !p.amb ? A.filter(a => a.player === p.name) : A; if (!L.length) return SAY('لا يوجد مزاد مفتوح' + (p && !p.amb ? ' على ' + esc(p.name) : '') + '.'); if (L.length > 1) return ASK('player', 'على أي لاعب؟', L.map(a => [a.player, a.player]));
    const a = L[0], t = aucTop(a), me = S.team ? S.team.team : c.tms[0], amt = c.s.amount || cAmounts(c.n)[0]; if (!me) return askTeam('باسم أي فريق أسجل العرض؟'); if (a.by && ![a.by, a.from].includes(me)) return SAY(`المزاد بين ${esc(a.by)} و${esc(a.from)} فقط.`);
    if (amt < (t ? t.amount + 1 : +a.min || 0)) return SAY(`العرض لازم يكون ${t ? 'أعلى من ' + money(t.amount) : money(a.min) + ' أو أكثر'}.`); if (amt > balance(me)) return SAY(`رصيد ${esc(me)} لا يكفي (${money(balance(me))}).`);
    return P_('عرض في المزاد', [`${esc(me)} يزاود بـ <b>${money(amt)}</b> على ${esc(a.player)}`], async () => { if (S.team){ let j; try{ j = await api('bid', { method:'POST', body:{ site:S.site, auction:a.id, amount:amt } }); }catch(e){ throw new Error(e.message === 'week-player' ? AUC_WEEK : e.message); } S.cfg.auctions = j.auctions; return 'تم تسجيل العرض'; } return cCfg(['auctions'], x => { const q = (x.auctions || []).find(y => y.id === a.id); if (!q || !q.open) return 'المزاد أُقفل'; (q.bids = q.bids || []).push({ team:me, amount:amt, t:new Date().toISOString() }); }, 'bid ' + a.player); }, S.team ? { noUndo:true } : {}); } },
{ id:'auc-req', need:'team', ex:'اطلب مزاد على سعد ماجد', test:n => !!S.team && /(مزاد)/.test(n) && cW(n, 'اطلب|ابغا|طلب|ابي|افتح|سو'), run:c => { const p = c.player(realTeams().filter(t => t !== S.team.team)); if (!p) return ASK('player', 'على أي لاعب من الفرق الأخرى؟'); if (p.amb) return pickP(p); return P_('طلب مزاد', [`اللاعب: <b>${esc(p.name)}</b> (${esc(p.team)})`, 'يصل الطلب للإدارة لتوافق عليه.'], async () => { try{ const j = await api('bid', { method:'POST', body:{ site:S.site, op:'request', player:p.name, from:p.team } }); S.cfg.auctions = j.auctions; }catch(e){ throw new Error({ cooldown:'أخذتم هذا اللاعب من قبل، ويمكن طلبه بعد أن تلعبوا مباراة بدونه', busy:'هذا اللاعب عليه مزاد أو طلب', 'too-many-requests':'عندكم 3 طلبات بانتظار الموافقة', 'req-time':AUC_TIME, 'week-player':AUC_WEEK }[e.message] || e.message); } return 'وصل الطلب للإدارة'; }, { noUndo:true }); } },
{ id:'auc-ok', need:'manager', ex:'وافق على مزاد سعد لمدة يوم', test:n => cW(n, 'وافق|موافق|اقبل|اعتمد') && /(مزاد|طلب)/.test(n), run:c => { const R = auctions().filter(a => a.req), p = c.player(); const L = p && !p.amb ? R.filter(a => a.player === p.name) : R; if (!L.length) return SAY('لا توجد طلبات مزاد بانتظار الموافقة.'); if (L.length > 1) return ASK('player', 'أي طلب؟', L.map(a => [`${a.player} ← ${a.by}`, a.player]));
    const a = L[0], h = c.hours(), min = /(اقل|حد ادني|يبدا|ادني)/.test(c.n) ? c.money() || 0 : priceOf(a.player, a.from) || 0, f = upFx().find(f => f.t1 === a.by || f.t2 === a.by); return P_('الموافقة على المزاد وفتحه', [`<b>${esc(a.player)}</b> (${esc(a.from)}) بطلب من ${esc(a.by)}`, `أقل سعر: ${money(min)}، والمدة: ${h} ساعة`, f ? 'لمباراة ' + esc(fxName(f)) : 'للمباراة القادمة', 'الترسية تلقائية على أعلى عرض.'], () => cCfg(['auctions'], x => { const q = (x.auctions || []).find(y => y.id === a.id); if (!q || !q.req) return 'الطلب لم يعد موجودًا'; Object.assign(q, { req:false, open:true, min, fixture:f ? f.id : '', until:new Date(Date.now() + h * 36e5).toISOString(), t:new Date().toISOString(), auto:true, warned:false }); }, 'approve auction ' + a.player)); } },
{ id:'auc-no', need:'manager', ex:'ارفض طلب المزاد', test:n => (cW(n, 'ارفض|رفض') && /(مزاد|طلب)/.test(n)) || (cW(n, V.del) && /(مزاد|المزاد)/.test(n)), run:c => { const rej = cW(c.n, 'ارفض|رفض'), p = c.player(), R = auctions().filter(a => rej ? a.req : a.open || a.req), L = p && !p.amb ? R.filter(a => a.player === p.name) : R; if (!L.length) return SAY(rej ? 'لا توجد طلبات مزاد.' : 'لا يوجد مزاد مفتوح.'); if (L.length > 1) return ASK('player', 'أي لاعب؟', L.map(a => [a.player, a.player])); const a = L[0];
    return P_((a.req ? 'رفض طلب المزاد على ' : 'إلغاء المزاد على ') + a.player, [`${esc(a.from)}${a.by ? ' — الطلب من ' + esc(a.by) : ''}`], () => cCfg(['auctions'], x => { x.auctions = (x.auctions || []).filter(q => q.id !== a.id); }, 'cancel auction'), { danger:true }); } },
{ id:'auc-win', need:'manager', ex:'رسي المزاد', test:n => cW(n, 'رس|رسي|ارس|ارسي|ترسيه|انه|انهي|اقفل|سكر') && (/(مزاد)/.test(n) || cW(n, 'رس|رسي|ارسي|ترسيه')), run:c => { const p = c.player(), O = auctions().filter(a => a.open), L = p && !p.amb ? O.filter(a => a.player === p.name) : O; if (!L.length) return SAY('لا يوجد مزاد مفتوح.'); if (L.length > 1) return ASK('player', 'أي مزاد أرسيه؟', L.map(a => [a.player, a.player]));
    const a = L[0], t = aucTop(a); if (!t) return SAY('لا توجد عروض على ' + esc(a.player) + ' حتى الآن. تقدر تلغي المزاد بدل ترسيته.'); const keep = t.team === a.from, f = S.fixtures.find(q => q.id === a.fixture);
    return P_('ترسية مزاد ' + a.player, [keep ? `يبقى مع ${esc(a.from)} ويُخصم <b>${money(t.amount)}</b>. ${keepRule(t.amount)}` : `ينتقل إلى <b>${esc(t.team)}</b> لمباراة واحدة مقابل <b>${money(t.amount)}</b>: ${splitTxt(t.amount, a.from)}`, balLine(t.team, -t.amount), ...(!keep && sellCut(t.amount, a.from) ? [balLine(a.from, sellCut(t.amount, a.from))] : [])], () => cCfg(['auctions', 'transfers', 'adj'], x => { const q = (x.auctions || []).find(y => y.id === a.id); if (!q || !q.open) return 'المزاد لم يعد مفتوحًا'; const top = aucTop(q); if (!top || top.team !== t.team || top.amount !== t.amount) return 'وصل عرض جديد، أعد الأمر لتراه'; Object.assign(q, { open:false, winner:t.team, price:t.amount, kept:keep });
      if (keep) (x.adj = x.adj || []).push(keepRow(a.from, a.player, t.amount, keepFx(a.from, a.fixture), `🔨 احتفاظ بـ ${a.player} في المزاد`)); else (x.transfers = x.transfers || []).push({ id:cid('t'), t:new Date().toISOString(), player:a.player, from:a.from, to:t.team, price:t.amount, back:sellCut(t.amount, a.from), fixture:f && (f.t1 === t.team || f.t2 === t.team) ? a.fixture : '', league:true }); }, `auction ${a.player} > ${t.team}`)); } },
{ id:'auc-new', need:'manager', ex:'افتح مزاد على يزيد للوطن بـ 5000 لمدة يوم', test:n => /(مزاد)/.test(n) && cW(n, 'افتح|سو|سوي|ابدا|اضف|انشئ|حط|اعمل|شغل') && !/(المزادات|مزادات)/.test(n), run:c => { const p = c.player(); if (!p) return ASK('player', 'على أي لاعب؟ اكتب اسمه.'); if (p.amb) return pickP(p); if (auctions().some(a => a.player === p.name && (a.open || a.req))) return SAY('على هذا اللاعب مزاد أو طلب قائم.');
    const by = c.tms.find(t => t !== p.team); if (!by) return askTeam(`أي فريق ينافس ${p.team} على ${shortName(p.name)}؟`, [p.team]); const min = c.money() || priceOf(p.name, p.team) || 0, h = c.hours(), f = upFx().find(f => f.t1 === by || f.t2 === by);
    return P_('فتح مزاد', [`<b>${esc(p.name)}</b> (${esc(p.team)})`, `بين ${esc(p.team)} و${esc(by)}`, `أقل سعر: ${money(min)}، والمدة: ${h} ساعة`, f ? 'لمباراة ' + esc(fxName(f)) : 'للمباراة القادمة', 'الترسية تلقائية على أعلى عرض.'], () => cCfg(['auctions'], x => { (x.auctions = x.auctions || []).push({ id:cid('u'), t:new Date().toISOString(), player:p.name, from:p.team, by, fixture:f ? f.id : '', min, open:true, until:new Date(Date.now() + h * 36e5).toISOString(), auto:true, bids:[] }); }, 'auction ' + p.name)); } },
/* transfers */
{ id:'tr-del', need:'manager', ex:'الغ انتقال يزيد', test:n => cW(n, V.del) && /(انتقال|اعاره|نقل)/.test(n), run:c => { const p = c.player(), T = trPending(), L = p && !p.amb ? T.filter(t => t.player === p.name) : T; if (!L.length) return SAY('لا يوجد انتقال حالي بهذا الوصف.'); if (L.length > 1) return ASK('player', 'أي انتقال؟', L.map(t => [`${t.player} ← ${t.to}`, t.player])); const t = L[0]; return P_('إلغاء انتقال ' + t.player, [`من ${esc(t.from || NOTEAM)} إلى ${esc(t.to)}`, t.price ? `يرجع ${money(t.price)} إلى رصيد ${esc(t.to)}${t.back ? `، وتُسحب نسبة ${esc(t.from)} (${money(t.back)})` : ''}` : 'بدون مبلغ'], () => cCfg(['transfers'], x => { x.transfers = (x.transfers || []).filter(q => q.id !== t.id); }, 'cancel transfer ' + t.player), { danger:true }); } },
{ id:'transfer', need:'manager', ex:'انقل سعد ماجد للأجيال بـ 5000', test:n => cW(n, 'انقل|حول|اعر|اعير|عير|نقل|انتقال|ودي|استعار|اخذ') && !/(مباراه|موعد|المباراه)/.test(n) && !cW(n, V.open), run:c => { const perm = /(نهائي|نهائيا|دائم|للابد|غير فريق)/.test(c.n), p = c.player(); if (!p) return ASK('player', 'أي لاعب تنقله؟ اكتب اسمه.'); if (p.amb) return pickP(p); const to = c.tms.filter(t => t !== p.team).pop(); if (!to) return askTeam(`إلى أي فريق ينتقل ${shortName(p.name)}؟`, [p.team]);
    if (perm) return P_('نقل نهائي للاعب', [`<b>${esc(p.name)}</b>: من ${esc(p.team || NOTEAM)} إلى <b>${esc(to)}</b>`, 'يصبح في قائمة الفريق الجديد بشكل دائم، بدون مبلغ.'], () => cCfg(['teams', 'free'], x => { const src = p.team ? x.teams[p.team].players : x.free, i = src.findIndex(q => q.name === p.name); if (i < 0) return 'اللاعب لم يعد في فريقه'; x.teams[to].players.push(src.splice(i, 1)[0]); }, `move ${p.name} > ${to}`));
    if (trPending().some(t => t.player === p.name)) return SAY('هذا اللاعب عنده انتقال لم ينتهِ بعد.'); const pr = c.money(), price = /(مجان|بلاش|بدون مبلغ)/.test(c.n) ? 0 : pr != null ? pr : priceOf(p.name, p.team) || 0; if (price > balance(to)) return SAY(`رصيد ${esc(to)} لا يكفي: ${money(balance(to))}.`); const f = upFx().find(f => f.t1 === to || f.t2 === to);
    return P_('انتقال لمباراة واحدة', [`<b>${esc(p.name)}</b>: من ${esc(p.team || NOTEAM)} إلى <b>${esc(to)}</b>`, 'المباراة: ' + (f ? esc(fxName(f) + ' — ' + dateKey(f.date)) : 'القادمة للفريق'), price ? `المبلغ: <b>${money(price)}</b>: ${splitTxt(price, p.team)}` : 'بدون مبلغ', ...(price ? [balLine(to, -price)] : []), ...(sellCut(price, p.team) ? [balLine(p.team, sellCut(price, p.team))] : [])], () => cCfg(['transfers'], x => { (x.transfers = x.transfers || []).push({ id:cid('t'), t:new Date().toISOString(), player:p.name, from:p.team, to, price, back:sellCut(price, p.team), fixture:f ? f.id : '' }); }, `transfer ${p.name} > ${to}`)); } },
/* fixtures */
{ id:'fx-del', need:'manager', ex:'الغ مباراة الوطن والأجيال القادمة', test:(n, c) => cW(n, V.del) && /(مباراه|موعد|المباراه|مواعيد)/.test(n) && !/(نتيجه|هدف|كرت|بطاقه|المسجله|المنتهيه)/.test(n) && (/(موعد|القادم|الجاي|مواعيد)/.test(n) || !!c.upFor()), run:c => { const L = c.upList(); if (!L.length) return SAY('لا توجد مباراة قادمة بهذا الوصف.'); if (L.length > 1) return ASK('fx', 'أي مباراة تلغي؟', L.map(f => [`${fxName(f)} — ${fxWhen(f)}`, f.id])); const f = L[0]; return P_('إلغاء مباراة قادمة', [`<b>${esc(fxName(f))}</b>`, esc(fxWhen(f))], () => cFx(S.fixtures.filter(x => x.id !== f.id)), { danger:true }); } },
{ id:'fx-move', need:'manager', ex:'أجل مباراة الوطن إلى الأحد الساعة 5', test:(n, c) => (cW(n, 'اجل|اجلي|تاجيل|قدم|اخر') && /(مباراه|المباراه|موعد)/.test(n)) || (cW(n, V.set + '|انقل') && /(مباراه|المباراه|موعد|وقت)/.test(n) && !/(نتيجه|مده)/.test(n) && !!(c.date() || c.time() || /(موعد|وقت|ملعب|مكان)/.test(n)) && upFx().length > 0 && !(c.tms.length > 1 && !c.upFor())), run:c => { const L0 = c.upList(), L = L0.length ? L0 : c.missList(); if (!L.length) return SAY('لا توجد مباراة قادمة أو فائتة بهذا الوصف.'); if (L.length > 1) return ASK('fx', 'أي مباراة تقصد؟', L.map(f => [`${fxName(f)} — ${fxWhen(f)}${L0.length ? '' : ' (فات موعدها ولم تُلعب)'}`, f.id])); const f = L[0], d = c.date(), t = c.time(); if (!d && !t) return ASK('when', `متى الموعد الجديد لمباراة ${fxName(f)}؟ مثال: الأحد الساعة 5`);
    const x = new Date(d || f.date), o = new Date(f.date); if (t) x.setHours(t.h, t.mi, 0, 0); else x.setHours(o.getHours(), o.getMinutes(), 0, 0); const g = Object.assign({}, f, { date:x.toISOString(), noTime:t ? false : f.noTime }); return P_('تغيير موعد مباراة', [`<b>${esc(fxName(f))}</b>`, 'من: ' + esc(fxWhen(f)), 'إلى: <b>' + esc(fxWhen(g)) + '</b>'], () => cFx(S.fixtures.map(q => q.id === f.id ? g : q))); } },
/* results and events */
{ id:'ev-del', need:'manager', ex:'احذف هدف يزيد', test:n => cW(n, V.del + '|اسقط') && !!cEv(n), run:c => { const ty = cEv(c.n); let p = c.player(); if (!p) return ASK('player', 'حدث أي لاعب أحذف؟'); if (p.amb){ const h = p.amb.filter(a => cMatch(c.n, c.tms, a).some(m => (m.events || []).some(e => e.type === ty && (e.player === a.name || e.og === a.name)))); if (h.length === 1) p = h[0]; else return h.length ? pickP({ amb:h }) : SAY(`لا يوجد ${EVN[ty]} مسجلة بهذا الاسم.`); } const m = cMatch(c.n, c.tms, p).find(m => (m.events || []).some(e => e.type === ty && (e.player === p.name || e.og === p.name))); if (!m) return SAY(`ما لقيت ${EVN[ty]} باسم ${esc(p.name)}.`);
    const g = cClone(m), i = g.events.map(e => e.type === ty && (e.player === p.name || e.og === p.name)).lastIndexOf(true), e = g.events.splice(i, 1)[0]; if (ty === 'goal') g[e.team === 2 ? 's2' : 's1'] = Math.max(0, g[e.team === 2 ? 's2' : 's1'] - (e.pts > 1 ? e.pts : 1)); return cEdit(m, g, `حذف ${EVN[ty]}: ${p.name}`, true); } },
{ id:'ev-add', need:'manager', ex:'أضف هدف ليزيد في مباراة الوطن والأجيال', test:n => (cW(n, V.add + '|' + V.set) || /^(هدف|كرت|بطاقه|اصفر|احمر)/.test(n)) && !!cEv(n) && !/(خصم|مبلغ|مكافاه|ايقاف|يوقف|الفوز|الكرت الازرق$)/.test(n) && !cAmounts(n).some(x => x > 90), run:c => { const ty = cEv(c.n), og = ty === 'goal' && /عكسي/.test(c.n), p = (c.tms.length && c.player(c.tms)) || c.player(); if (!p) return ASK('player', `${EVN[ty]} لأي لاعب؟`); if (p.amb) return pickP(p); const L = cMatch(c.n, c.tms, p).filter(m => m.t1 === p.team || m.t2 === p.team || transfers().some(t => t.player === p.name && (t.to === m.t1 || t.to === m.t2))); if (!L.length) return SAY('ما لقيت مباراة منتهية لفريق هذا اللاعب. إذا كانت المباراة شغالة الآن، سجّل الحدث من شاشة التحكم.');
    const m = L[0], g = cClone(m); let side = m.t1 === p.team ? 1 : m.t2 === p.team ? 2 : transfers().some(t => t.player === p.name && t.to === m.t1) ? 1 : 2; if (og) side = side === 1 ? 2 : 1; g.events = g.events || []; const blank = og && g.events.find(e => e.type === 'goal' && e.team === side && !e.player && !e.og);
    if (blank){ blank.og = p.name; return cEdit(m, g, `تسمية الهدف العكسي: ${p.name}`); } g.events.push(Object.assign({ type:ty, team:side, teamName:side === 2 ? m.t2 : m.t1, player:og ? '' : p.name, min:0, half:1 }, ty === 'goal' ? { pts:1 } : {}, og ? { og:p.name } : {})); if (ty === 'goal') g[side === 2 ? 's2' : 's1']++; return cEdit(m, g, `إضافة ${og ? 'هدف عكسي' : EVN[ty]}: ${p.name}`); } },
{ id:'res-del', need:'manager', ex:'احذف نتيجة الوطن والأجيال', test:n => cW(n, V.del) && /(نتيجه|مباراه|المباراه)/.test(n), run:c => { const L = cMatch(c.n, c.tms); if (!c.tms.length && !/(اخر)/.test(c.n)) return ASK('teams', 'نتيجة أي مباراة أحذف؟', L.slice(0, 5).map(m => [mName(m) + ' — ' + dateKey(m.date), m.t1 + ' ' + m.t2])); if (!L.length) return SAY('ما لقيت هذه المباراة في النتائج.'); const m = L[0]; return P_('حذف مباراة مسجلة', [`<b>${esc(mName(m))}</b>`, esc(dateKey(m.date)), 'تتغير الأرصدة والترتيب تلقائيًا.'], async () => { await cDelM(m.id); return async () => cPut(m); }, { danger:true, reload:true }); } },
{ id:'res-set', need:'manager', ex:'عدل نتيجة الوطن والأجيال إلى 3-2', test:(n, c) => c.score() && c.tms.length === 2 && cW(n, V.set) && !!cMatch(n, c.tms).length, run:c => { const m = cMatch(c.n, c.tms)[0], g = cClone(m), s = c.scoreFor(m.t1, m.t2); g.s1 = s[0]; g.s2 = s[1]; const ge = (k) => (g.events || []).filter(e => e.type === 'goal' && (e.team === 2 ? 2 : 1) === k).length; return cEdit(m, g, 'تعديل النتيجة', false, ge(1) !== g.s1 || ge(2) !== g.s2 ? 'عدد الأهداف المسجلة بأسماء اللاعبين لا يساوي النتيجة الجديدة. عدّل أصحاب الأهداف بعدها.' : ''); } },
{ id:'res-add', need:'manager', ex:'الوطن فاز على الأجيال 3-1', test:(n, c) => c.score() && c.tms.length === 2 && !/(متوقع|توقع|لو )/.test(n), run:c => { const f = S.fixtures.filter(f => (!f.site || f.site === S.site) && !S.matches.some(m => m.fixture === f.id) && c.tms.includes(f.t1) && c.tms.includes(f.t2)).sort((a, b) => Math.abs(new Date(a.date) - Date.now()) - Math.abs(new Date(b.date) - Date.now()))[0]; const t1 = f ? f.t1 : c.tms[0], t2 = f ? f.t2 : c.tms[1], s = c.scoreFor(t1, t2), d = c.date(), id = cid('a');
    const old = !f && S.matches.find(m => c.tms.includes(m.t1) && c.tms.includes(m.t2) && Date.now() - new Date(m.date) < 4 * 864e5); const m = { id, t1, t2, s1:s[0], s2:s[1], status:'finished', date:f ? f.date : (d || new Date()).toISOString(), fixture:f ? f.id : '', tournament:(S.matches.find(x => x.tournament) || {}).tournament || '', program:'', half:2, pens:null, events:[] };
    return P_('تسجيل نتيجة', [`<b>${esc(mName(m))}</b>`, esc(dateKey(m.date)) + (f ? ' — مرتبطة بالموعد المجدول' : ''), 'بدون أسماء الهدافين. تقدر تضيفهم بعدها: «أضف هدف لـ …».'], async () => { await cPut(m); return async () => cDelM(id); }, { reload:true, warn:old ? `مسجل من قبل ${mName(old)} قبل أيام قليلة. تأكد أنها ليست نفس المباراة.` : '' }); } },
{ id:'fx-add', need:'manager', ex:'أضف مباراة الوطن والأجيال الخميس الساعة 4', test:(n, c) => (cW(n, V.add) && /(مباراه|موعد|لقاء)/.test(n)) || (c.tms.length === 2 && !!c.date() && !!/(ضد|مع|×|يلعب|مباراه)/.test(n) && !/(متي|كم|وش|مين)/.test(n)), run:c => { if (c.tms.length < 2) return c.tms.length ? ASK('team', `${c.tms[0]} ضد من؟`, realTeams().filter(t => t !== c.tms[0]).map(t => [t, t])) : ASK('teams', 'مباراة بين أي فريقين؟ مثال: الوطن والأجيال'); const d = c.date(); if (!d) return ASK('when', 'أي يوم؟ وأي ساعة؟', [['الخميس 4:00', 'الخميس الساعة 4'], ['الخميس 4:30', 'الخميس الساعة 4:30'], ['بكرة', 'بكرة']]); const t = c.time(), x = new Date(d); if (t) x.setHours(t.h, t.mi, 0, 0); const v = (c.q.match(/(?:في|ب)\s*(ملعب\s+[^\d]{2,40}?)(?=\s+(?:الساعة|يوم|الخميس)|$)/) || [])[1] || '';
    const f = { id:cid('f'), site:S.site, date:x.toISOString(), noTime:!t, t1:c.tms[0], t2:c.tms[1], tournament:(S.matches[0] || {}).tournament || '', venue:v.trim(), note:'' }, du = dutyParse((autoDuties(S.fixtures.concat(f)).find(x => x.id === f.id) || {}).note); return P_('إضافة مباراة', [`<b>${esc(fxName(f))}</b>`, esc(fxWhen(f)) + (t ? '' : ' — بدون وقت محدد'), ...(f.venue ? ['📍 ' + esc(f.venue)] : []), ...(Object.keys(du).length ? ['🧹 المهام: ' + esc(dutyLine(du))] : [])], () => cFx(S.fixtures.concat(f)), { warn:x < Date.now() && t ? 'هذا الموعد مضى.' : '' }); } },
/* league settings (system admin) */
{ id:'set-half', need:'admin', ex:'خل مدة الشوط 15 دقيقة', test:n => /(شوط)/.test(n) && cAmounts(n).length > 0 && cW(n, V.set), run:c => { const h = cAmounts(c.n)[0]; if (h < 1 || h > 90) return SAY('مدة الشوط من 1 إلى 90 دقيقة.'); return P_('مدة الشوط', [`من ${game().half} إلى <b>${h}</b> دقيقة`], () => cCfg(['game'], x => { x.game.half = h; }, 'half time')); } },
{ id:'set-tog', need:'admin', ex:'شغل VAR', test:n => cW(n, 'شغل|فعل|طف|اطف|وقف|اوقف|عطل|الغ') && TOGG.some(t => new RegExp(t[0], 'i').test(n)), run:c => { const t = TOGG.find(t => new RegExp(t[0], 'i').test(c.n)), on = cW(c.n, 'شغل|فعل'); return P_((on ? 'تشغيل ' : 'إيقاف ') + t[2], ['يطبق على المباريات التي تبدأ بعد الحفظ.'], () => cCfg(['game'], x => { x.game[t[1]] = on; }, 'game setting')); } },
{ id:'set-susp', need:'admin', ex:'خل الإيقاف بعد 3 بطاقات صفراء', test:n => /(ايقاف|يوقف)/.test(n) && cAmounts(n).length > 0 && cW(n, V.set + '|يوقف|ايقاف'), run:c => { const r = /(احمر|حمراء)/.test(c.n), v = Math.min(9, cAmounts(c.n)[0]); return P_('نظام الإيقاف', [r ? `البطاقة الحمراء توقف <b>${v}</b> مباراة` : `الإيقاف بعد <b>${v}</b> بطاقات صفراء`], () => cCfg(['game'], x => { x.game[r ? 'suspR' : 'suspY'] = v; }, 'suspension')); } },
{ id:'set-photo', need:'admin', ex:'أخف صور اللاعبين عن الزوار', test:n => /(صور)/.test(n) && cW(n, 'اخف|اخفي|اظهر|اظهري|خبي'), run:c => { const on = cW(c.n, 'اظهر|اظهري'); return P_((on ? 'إظهار' : 'إخفاء') + ' صور اللاعبين للزوار', [], () => cCfg(['showPhotos'], x => { x.showPhotos = on; }, 'photos')); } },
{ id:'set-eco', need:'admin', ex:'خل مبلغ الفوز 25000', test:(n, c) => !c.tms.length && cW(n, V.set) && cAmounts(n).length > 0 && SETT.some(s => cW(n, '(?:ل|لل|ب)?(?:' + s[0] + ')')) && !/(لاعب|سعر)/.test(n) && !cPlayer(n), run:c => { const s = SETT.find(s => cW(c.n, '(?:ل|لل|ب)?(?:' + s[0] + ')')), A = cAmounts(c.n), v = A[A.length - 1]; return P_('تغيير ' + s[3], [`من ${money(eco()[s[2]])} إلى <b>${money(v)}</b>`], () => cCfg(['eco'], x => { x.eco[s[2]] = v; }, 'balance settings'), { warn:'يعيد حساب كل المباريات السابقة أيضًا.' }); } },
/* players and teams */
{ id:'price', need:'manager', ex:'خل سعر يزيد 8000', test:n => /(سعر|اسعار)/.test(n) && cAmounts(n).length > 0, run:c => { const v = c.money(); if (/(كل|جميع|اللاعبين)/.test(c.n)){ const L = allPlayers().filter(x => !(teamInfo(x.team) || {}).custom && (!c.tms.length || c.tms.includes(x.team))); return P_('سعر موحد', [`${L.length} لاعبًا${c.tms.length ? ' في ' + esc(c.tms.join(' و')) : ''}: <b>${money(v)}</b>`], () => cCfg(['teams', 'free'], x => { L.forEach(p => setPrice(x, p.name, p.team, v)); }, 'player prices')); } const p = c.player(); if (!p) return ASK('player', 'سعر أي لاعب؟'); if (p.amb) return pickP(p); return P_('سعر اللاعب', [`<b>${esc(p.name)}</b>: من ${money(priceOf(p.name, p.team))} إلى <b>${money(v)}</b>`], () => cCfg(['teams', 'free'], x => { setPrice(x, p.name, p.team, v); }, 'price ' + p.name)); } },
{ id:'pl-ren', need:'manager', ex:'غير اسم اللاعب خالد إلى خالد محمد', test:n => /(^|\s)اسم/.test(n) && cW(n, V.set) && /\sالي\s/.test(n + ' '), run:c => { const k = c.q.split(/\s(?:إلى|الى|إلي|الي)\s/), old = cN(k[0]), nw = (k.slice(1).join(' ') || '').trim().replace(/[.،]$/, '').slice(0, 60); if (nw.length < 2) return SAY('اكتب الاسم الجديد بعد كلمة «إلى».'); const ot = cTeams(old), p = cPlayer(c.s.player ? nz(c.s.player) : old);
    if (ot.length && (/فريق/.test(old) || !p)) { const t = ot[0]; if (teamInfo(nw)) return SAY('يوجد فريق بهذا الاسم.'); return P_('تغيير اسم فريق', [`من ${esc(t)} إلى <b>${esc(nw)}</b>`], () => cCfg(['teams', 'order', 'transfers', 'adj', 'auctions'], x => { x.teams = Object.fromEntries(Object.entries(x.teams).map(([a, b]) => [a === t ? nw : a, b])); x.order = (x.order || []).map(a => a === t ? nw : a); (x.transfers || []).forEach(q => { if (q.from === t) q.from = nw; if (q.to === t) q.to = nw; }); (x.adj || []).forEach(q => { if (q.team === t) q.team = nw; }); (x.auctions || []).forEach(q => { ['from', 'by', 'winner'].forEach(f => { if (q[f] === t) q[f] = nw; }); }); }, 'rename team'), { warn:'المباريات والمواعيد السابقة تبقى بالاسم القديم، فلا تُحسب للفريق بالاسم الجديد.' }); }
    if (!p) return ASK('player', 'اسم أي لاعب تغيّر؟'); if (p.amb) return pickP(p); return P_('تغيير اسم لاعب', [`من ${esc(p.name)} إلى <b>${esc(nw)}</b>`, esc(p.team || NOTEAM)], () => cCfg(['teams', 'free'], x => { (p.team ? x.teams[p.team].players : x.free).filter(q => q.name === p.name).forEach(q => { q.name = nw; }); }, 'rename ' + p.name), { warn:playerStats().some(s => s.name === p.name) ? 'أهدافه وبطاقاته السابقة تبقى مسجلة بالاسم القديم.' : '' }); } },
{ id:'pl-num', need:'manager', ex:'خل رقم يزيد 10', test:n => /(^|\s)رقم/.test(n) && cAmounts(n).length > 0 && !/(اضف|ضيف)/.test(n), run:c => { const p = c.player(); if (!p) return ASK('player', 'رقم أي لاعب؟'); if (p.amb) return pickP(p); const v = Math.min(99, cAmounts(c.n)[0]); return P_('رقم اللاعب', [`<b>${esc(p.name)}</b>: ${p.p.num || '—'} ← <b>${v}</b>`], () => cCfg(['teams', 'free'], x => { (p.team ? x.teams[p.team].players : x.free).filter(q => q.name === p.name).forEach(q => { q.num = v; }); }, 'number ' + p.name)); } },
{ id:'pl-pos', need:'manager', ex:'خل مركز يزيد مهاجم', test:n => /(مركز|يلعب)/.test(n) && cPos(n) && cW(n, V.set + '|مركز'), run:c => { const p = c.player(); if (!p) return ASK('player', 'مركز أي لاعب؟'); if (p.amb) return pickP(p); const v = cPos(c.n); return P_('مركز اللاعب', [`<b>${esc(p.name)}</b>: ${esc(p.p.pos || '—')} ← <b>${esc(v)}</b>`], () => cCfg(['teams', 'free'], x => { (p.team ? x.teams[p.team].players : x.free).filter(q => q.name === p.name).forEach(q => { q.pos = v; }); }, 'position ' + p.name)); } },
{ id:'pl-add', need:'manager', ex:'أضف لاعب محمد العمري للوطن رقم 9 مهاجم', test:n => cW(n, V.add) && /(لاعب)/.test(n) && !/(مزاد|هدف|كرت|بطاقه)/.test(n), run:c => { if (!c.tms.length && !/(بدون فريق|حر)/.test(c.n)) return askTeam('في أي فريق أضيفه؟'); const t = c.tms[0] || '', src = c.s.newname || c.q0.replace(/^[\s\S]*?(?:لاعبين|لاعب)\s*(?:جديد|جدد|اسمه|اسمهم)?\s*[:：]?/, ''), num = +((cDig(src).match(/رقم[ه]?\s*(\d{1,2})/) || [])[1] || 0), pos = cPos(cN(src));
    const names = src.split(/[،,]|\s(?:ثم)\s/).map(x => cleanNew(x, t)).filter(x => x.length > 1); if (!names.length) return ASK('newname', 'وش اسم اللاعب؟'); const dup = names.filter(x => allPlayers().some(p => nz(p.name) === nz(x))); if (dup.length) return SAY(`${esc(dup.join('، '))} موجود من قبل في اللاعبين.`);
    return P_(names.length > 1 ? `إضافة ${names.length} لاعبين` : 'إضافة لاعب', [...names.map(x => `<b>${esc(x)}</b>`), `الفريق: ${esc(t || NOTEAM)}` + (num && names.length === 1 ? ` — رقم ${num}` : '') + (pos && names.length === 1 ? ` — ${esc(pos)}` : '')], () => cCfg(['teams', 'free'], x => { const l = t ? x.teams[t].players : (x.free = x.free || []); names.forEach(nm => l.push({ id:cid('p').slice(-18), name:nm, num:names.length === 1 ? num : 0, pos:names.length === 1 ? pos : '', photo:'' })); }, 'add player ' + names[0])); } },
{ id:'team-add', need:'manager', ex:'أضف فريق الصقور', test:n => cW(n, V.add) && /(^|\s)فريق(\s|$)/.test(n) && !cAmounts(n).length, run:c => { const nm = (c.s.newname || (c.q.match(/فريق\s*(?:جديد)?\s*(?:اسمه)?\s*[:：]?\s*(.{2,40})$/) || [])[1] || '').replace(/^(جديد|اسمه)\s*/, '').trim(); if (!nm) return ASK('newname', 'وش اسم الفريق الجديد؟'); if (teamInfo(nm)) return SAY('يوجد فريق بهذا الاسم.'); return P_('إضافة فريق', [`<b>${esc(nm)}</b>`, 'تقدر تضيف لاعبيه وشعاره بعدها.'], () => cCfg(['teams', 'order'], x => { x.teams[nm] = { logo:'', color:'#24e7cf', players:[] }; x.order = (x.order || []).concat(nm); }, 'team ' + nm)); } },
{ id:'team-del', need:'manager', ex:'احذف فريق الصقور', test:(n, c) => cW(n, V.del) && /(^|\s)فريق/.test(n) && !/(لاعب|رصيد)/.test(n), run:c => { const t = c.tms[0]; if (!t) return askTeam('أي فريق تحذف؟'); const k = (teamInfo(t).players || []).length; return P_('حذف فريق', [`<b>${esc(t)}</b> مع ${k} لاعبًا من القائمة`, 'النتائج المسجلة لا تُحذف.'], () => cCfg(['teams', 'order'], x => { delete x.teams[t]; x.order = (x.order || []).filter(a => a !== t); }, 'delete team ' + t), { danger:true }); } },
{ id:'pl-del', need:'manager', ex:'احذف اللاعب خالد إبراهيم', test:(n, c) => cW(n, V.del) && (/(لاعب)/.test(n) || !!cPlayer(n)) && !cAmounts(n).length, run:c => { const p = c.player(); if (!p) return ASK('player', 'أي لاعب تحذف؟ اكتب اسمه.'); if (p.amb) return pickP(p); return P_('حذف لاعب', [`<b>${esc(p.name)}</b> من ${esc(p.team || NOTEAM)}`, 'أهدافه وبطاقاته في المباريات السابقة تبقى.'], () => cCfg(['teams', 'free'], x => { const l = p.team ? x.teams[p.team].players : x.free, i = l.findIndex(q => q.name === p.name); if (i < 0) return 'اللاعب غير موجود'; l.splice(i, 1); }, 'delete player ' + p.name), { danger:true }); } },
/* balances */
{ id:'duty', need:'manager', ex:'الوطن ما سوى المهمة', test:(n, c) => /(المهمه|مهمه|المهام|مهمته|مهمتهم)/.test(n) && (c.tms.length > 0 || cW(n, V.less)) && /(ما |لم |عدم|اخصم|خصم|ماسو|قصر|غرم)/.test(n), run:c => { if (!c.tms.length) return askTeam('أي فريق لم يؤدِّ المهمة؟'); const v = c.money() || +eco().duty || 0; return cBal(c.tms.map(t => [t, -v]), 'عدم أداء مهمة المجموعة'); } },
{ id:'bal-set', need:'manager', ex:'خل رصيد الوطن 100000', test:(n, c) => cW(n, 'خل|خلي|اجعل|عدل|غير|صحح|حدد') && /(رصيد)/.test(n) && cAmounts(n).length > 0, run:c => { const t = c.tms[0]; if (!t) return askTeam('رصيد أي فريق؟'); const v = c.money(), d = v - balance(t); return d ? cBal([[t, d]], c.reason() || 'ضبط الرصيد من الإدارة') : SAY('رصيد ' + esc(t) + ' أصلًا ' + money(v) + '.'); } },
{ id:'bal', need:'manager', ex:'اخصم 2000 من الوطن بسبب التأخير', test:(n, c) => (cW(n, V.less) || cW(n, V.add)) && (cAmounts(n).some(x => x >= 50) || /(رصيد|مبلغ|فلوس|ريال)/.test(n) || (cW(n, V.less) && (n.split(' ').length === 1 || (c.tms.length > 0 && !cPlayer(n))))), run:c => { const neg = cW(c.n, V.less), A = cAmounts(cN(c.q0.split(RSN)[0])), T = /(كل الفرق|جميع الفرق|الفرق كلها|للكل|الجميع)/.test(c.n) ? realTeams() : cTeams(cN(c.q0.split(RSN)[0])).concat(c.s.team ? [c.s.team] : []); if (!T.length) return askTeam(neg ? 'من أي فريق أخصم؟' : 'لأي فريق أضيف؟'); const v = c.s.amount ? [c.s.amount] : A; if (!v.length) return ASK('amount', 'كم المبلغ؟'); return cBal(T.map((t, i) => [t, (neg ? -1 : 1) * (v.length === T.length ? v[i] : v[0])]), c.reason() || (neg ? 'خصم من الإدارة' : 'إضافة من الإدارة')); } },
/* opening pages */
{ id:'open', ex:'افتح الأرصدة', test:(n, c) => cW(n, V.open) || (n.split(' ').length === 1 && /^(التوقعات|التشكيله|التصاميم|الاداره|الاعدادات)$/.test(n)), run:c => { const n = c.n; if (/(شاشه|التلفزيون|tv)/i.test(n)){ const u = MERGED[S.site] + '/tv'; return SAY(`شاشة العرض: <a href="${esc(u)}" target="_blank" rel="noopener">افتحها من هنا</a>`); }
    if (/(شاشه التحكم|التحكم|المشغل)/.test(n)) return SAY(`شاشة التحكم: <a href="${esc(MERGED[S.site])}" target="_top">افتحها من هنا</a>`);
    if (/(مباراه|نتيجه)/.test(n) && c.tms.length){ const m = cMatch(n, c.tms)[0]; if (m){ openMatch(m.id); return SAY('فتحت مباراة ' + esc(mName(m)) + '.'); } }
    const t = TABW.find(t => cW(n, '(?:ل|لل|ب)?(?:' + t[1] + ')')); if (t && !c.tms.length && TABS.some(x => x[0] === t[0] && (!x[2] || can(x[2])))){ goTab(t[0]); return SAY('✓ فتحت «' + esc(TABS.find(x => x[0] === t[0])[1].replace(/^\S+\s/, '')) + '».'); }
    if (c.tms.length === 1){ if (/(رصيد|حساب|كشف)/.test(n)) openBank(c.tms[0]); else openTeam(c.tms[0]); return SAY('✓ فتحت ' + esc(c.tms[0]) + '.'); }
    const p = cPlayer(n); if (p && p.amb) return pickP(p); if (p){ openPlayer(p.name, p.team); return SAY('✓ فتحت بطاقة ' + esc(p.name) + '.'); } return t ? SAY('هذه الصفحة تحتاج دخول الإدارة.') : null; } }
];
const RSN = /\s(?:بسبب|عشان|علشان|لأنه|لأن|لانه|لان|مقابل|السبب)\s*[:：]?\s*/;
const EVN = { goal:'هدف', yellow:'بطاقة صفراء', red:'بطاقة حمراء', blue:'بطاقة زرقاء' };
function cEv(n){ if (/(^|\s)(و|ال|ب|ل)?(هدف|هدفين|قول)(\s|$)/.test(n)) return 'goal'; if (!/(كرت|بطاقه|انذار|طرد|اصفر|احمر|ازرق|صفراء|حمراء|زرقاء)/.test(n)) return ''; return /(احمر|حمراء|طرد)/.test(n) ? 'red' : /(ازرق|زرقاء)/.test(n) ? 'blue' : /(اصفر|صفراء|انذار)/.test(n) ? 'yellow' : ''; }
function cPos(n){ const M = [['حارس', 'حارس'], ['ظهير ايمن', 'ظهير أيمن'], ['ظهير ايسر', 'ظهير أيسر'], ['مدافع|دفاع', 'قلب دفاع'], ['محور', 'وسط دفاعي (محور)'], ['صانع', 'وسط هجومي (صانع ألعاب)'], ['جناح ايمن', 'جناح أيمن'], ['جناح ايسر|جناح', 'جناح أيسر'], ['وسط', 'وسط'], ['مهاجم|هجوم', 'مهاجم']]; const h = M.find(x => new RegExp('(^|\\s)(ال)?(' + x[0] + ')').test(n)); return h ? h[1] : ''; }
function cleanNew(x, team){ // the new player's name exactly as typed, without the command words around it
  const tb = team ? bare(nz(team)) : '\u0001'; return cDig(x).replace(/رقم[ه]?\s*\d+/g, ' ').replace(/\d+/g, ' ').split(/\s+/).filter(w => { const k = nz(w); return k && bare(k.replace(/^(لل|ل|ب|ف)(?=...)/, '')) !== tb && bare(k) !== tb && !/^(الي|في|من|فريق|لفريق|نادي|لنادي|مركز|مركزه|حارس|مهاجم|مدافع|وسط|محور|جناح|ظهير|ايمن|ايسر|صانع|العاب|لاعب|اسمه|جديد|و)$/.test(k); }).join(' ').trim().slice(0, 60); }
function cBal(list, note){ list = list.filter(x => x[1]); if (!list.length) return SAY('المبلغ صفر، فلا يوجد شيء أغيره.'); return P_(list.every(x => x[1] < 0) ? 'خصم من الرصيد' : 'إضافة للرصيد', [...list.map(([t, d]) => `${signed(d)} — ${balLine(t, d)}`), 'السبب: ' + esc(note)], () => cCfg(['adj'], x => { list.forEach(([t, d]) => (x.adj = x.adj || []).push({ id:cid('j'), t:new Date().toISOString(), team:t, amount:d, note:String(note).slice(0, 80) })); }, 'balance ' + list.map(x => x.join(' ')).join(', ')), { warn:list.some(([t, d]) => balance(t) + d < 0) ? 'الرصيد سيصبح بالسالب.' : '' }); }
function cEdit(m, g, title, danger, warn){ g.log = g.log || []; return P_(title, [`المباراة: ${esc(m.t1 + ' × ' + m.t2)} — ${esc(dateKey(m.date))}`, mName(m) === mName(g) ? 'النتيجة كما هي: ' + esc(mName(m)) : `النتيجة: ${esc(mName(m))} ← <b>${esc(mName(g))}</b>`], async () => { await cPut(g); return async () => cPut(m); }, { danger, warn, reload:true }); }
/* ---------- understanding one message ---------- */
function cCtx(q, s){
  s = s || {}; const q0 = q, n0 = cFix(cN(q)), c = { q, q0, s, n:n0 };
  c.tms = cTeams(cN(q.split(RSN)[0])).length ? cTeams(cN(q.split(RSN)[0])) : cTeams(n0); if (s.team && !c.tms.includes(s.team)) c.tms = c.tms.concat(s.team); if (s.teams) c.tms = cTeams(cN(s.teams));
  c.player = (inT) => { if (s.player){ const p = allPlayers().find(x => x.name === s.player); if (p) return { name:p.name, team:p.team, p:p.p }; return cPlayer(cFix(cN(s.player)), inT); } return cPlayer(c.n.replace(/(^|\s)(اضف|ضيف|احذف|سعر|رقم|مركز|لاعب|اللاعب)(?=\s|$)/g, ' '), inT); };
  c.date = () => cDate(s.when || q); c.time = () => cTime(s.when || q);
  c.money = () => { if (s.amount) return s.amount; const A = cAmounts(cN(q.split(RSN)[0]).replace(/(لمده|مده|خلال)\s.*$/, '')); return A.length ? A[A.length - 1] : null; };
  c.hours = () => { const m = c.n.match(/(?:لمده|مده|خلال)\s+(.*)$/), t = m ? m[1] : /(يومين|ساعتين|ساعات|ايام)/.test(c.n) ? c.n : ''; if (/يومين/.test(t)) return 48; if (/ساعتين/.test(t)) return 2; const a = cAmounts(t), v = a[a.length - 1]; if (/ايام/.test(t)) return Math.min(72, (v || 3) * 24); if (/(ساعات|ساعه)/.test(t)) return Math.min(72, v || 1); return 24; };
  c.reason = () => { const r = q.split(RSN)[1]; return r ? r.trim().slice(0, 80) : ''; };
  c.score = () => { const m = cDig(q).match(/(?:^|\s)(\d{1,2})\s*[-–:]\s*(\d{1,2})(?=\s|$|[.،])/); if (m && !/ساع/.test(c.n) && !(/:/.test(m[0]) && (m[2].length === 2 || /(عصر|مساء|المغرب|العشاء|الظهر|بكره|اليوم)/.test(c.n)))) return [+m[1], +m[2]]; if (c.tms.length === 2 && !/(ساع|عصر|مساء|المغرب|العشاء|بكره|خصم|اخصم|مزاد|رقم|سعر)/.test(c.n)){ const a = c.n.match(/(?:^|\s)(\d{1,2})(?=\s|$)/g); if (a && a.length === 2) return a.map(Number); } return null; };
  c.scoreFor = (t1, t2) => { const s = c.score(), hi = Math.max(...s), lo = Math.min(...s); let a = c.tms[0], x = s[0], y = s[1]; if (/(فاز|فوز|غلب|هزم|كسب)/.test(c.n)){ x = hi; y = lo; } else if (/(خسر|خساره|انهزم)/.test(c.n)){ x = lo; y = hi; } return a === t1 ? [x, y] : [y, x]; };
  const byTeams = (U) => c.tms.length > 1 ? U.filter(f => c.tms.includes(f.t1) && c.tms.includes(f.t2)) : c.tms.length ? U.filter(f => c.tms.includes(f.t1) || c.tms.includes(f.t2)) : U;
  c.upList = () => { if (s.fx) return upFx().concat(missedFx()).filter(f => f.id === s.fx); return byTeams(upFx()); };
  c.missList = () => byTeams(missedFx());
  c.upFor = () => c.tms.length ? c.upList()[0] : null;
  return c;
}
const ROUNDN = ['الاول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const duWords = (n) => DUTIES.map(d => [d, (' ' + n + ' ').search(new RegExp(' (?:و|ف)?(?:ال|لل|بال|ل)?' + bare(nz(d)) + ' '))]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]).map(x => x[0]);
function duDay(c){
  const D = dutyDays(), m = /(?:الجوله|جوله)\s+(\S+)/.exec(c.n);
  if (m){ const i = /^\d+$/.test(m[1]) ? +m[1] - 1 : ROUNDN.findIndex(r => m[1].startsWith(r)); if (i >= 0) return D[i] || ''; }
  if (/(الماضي|الماضيه|اللي فات|السابق|اخر جوله)/.test(c.n)) return D.filter(dutyPlayed).pop() || '';
  const d = c.date(); return d ? dateOnly(d) : dutyNext();
}
const isAsk = (n) => /^(و?كيف|وش|ايش|شنو|كم|مين|من هو|من اللي|متي|ليش|ليه|هل|وين|اين|ما هو|ماهو|ما هي|قد ايش|طريقه|علمني|اشرح)(\s|$)/.test(n) || /^(من)\s+(ال)?(متصدر|هداف|فاز|الاول|بطل)/.test(n);
async function cUnderstand(q, s, only){
  const c = cCtx(q, s);
  for (const k of CMD){
    if (only ? k.id !== only : !k.test(c.n, c)) continue;
    if (k.need === 'team' ? !(S.team || can('manager')) : k.need && !can(k.need)){ return SAY(k.need === 'admin' && can('manager') ? 'هذا الإعداد يحتاج رمز مسؤول النظام، وأنت داخل برمز إدارة الدوري.' : 'هذا الأمر للإدارة فقط. اكتب «سجل دخول» وأفتح لك نافذة الدخول.'); }
    const r = await k.run(c); if (!r) continue; r.cmd = k.id; r.slots = c.s; return r;
  }
  return null;
}
/* ---------- questions ---------- */
function cAnswer(q){
  const c = cCtx(q), n = c.n, T = c.tms, st = standings(), on = eco().on;
  const li = (a, o) => a.length ? `<${o || 'ul'} class="ai-ul">${a.map(x => `<li>${x}</li>`).join('')}</${o || 'ul'}>` : '';
  if (eco().on && can('manager') && /(كيف|طريقه)/.test(n) && /(مهمه|مهام|مهمات)/.test(n)) return '<p>المهام تتوزع تلقائيًا عند إضافة مباريات الخميس: كل فريق يأخذ مهمة لم يأخذها من قبل، حتى يمر على الأربع (المصلى، الضيافة، الجلسة، العشاء)، ثم تبدأ دورة جديدة.</p>' + (can('manager') ? '<p>للتعديل افتح «🧹 جدول المهام» في تبويب المباريات، أو قل لي: «خل مهمة الوطن العشاء».</p>' : '');
  if (eco().on && can('manager') && !/(مهامي|وش علي|ايش علي|كيف|خصم)/.test(n) && (/(مهمه|مهام|مهمته|مهمتهم|مهمات)/.test(n) || (isAsk(n) && duWords(n).length && /(عليه|مسؤول|ياخذ|دور)/.test(n)))){
    const L = dutyLog();
    if (T.length) return T.map(t => { const on = Object.keys(L).filter(d => L[d][t]).sort(); return `<p><b>مهام ${esc(t)}</b></p>` + li(on.map(d => `${dutyPlayed(d) ? '✅' : '🕓'} ${esc(L[d][t])} — ${esc(dayLabel(d))}`)) + `<p>الباقي عليه في هذه الدورة: ${esc(dutyLeft(t).join('، '))}.</p>`; }).join('');
    const d = /(الجوله|جوله|الماضي|فات)/.test(n) ? duDay(c) : dutyNext(), m = L[d];
    return m ? `<p><b>مهام ${esc(dayLabel(d))}</b></p>${li(Object.entries(m).map(([t, x]) => `${esc(t)}: ${esc(x)}`))}` : '<p>مهام هذه الجولة غير مسجلة. تتوزع تلقائيًا عند إضافة مباريات الخميس.</p>';
  }
  if (/(وش|ايش|شنو) (تقدر|تعرف|اقدر)|قدراتك|^(مساعده|ساعدني|الاوامر|اوامر)$|وش تسوي/.test(n)) return cCan();
  if (T.length === 2 && /(ضد|بين|مواجه|تاريخ|من يفوز|مين يفوز|مين بيفوز|من اقوي|مين اقوي|قارن|مقارنه|الفرق)/.test(n)){ const M = finished().filter(m => T.includes(m.t1) && T.includes(m.t2)), R = T.map(t => st.find(x => x.team === t)), wins = (t) => M.filter(m => (m.t1 === t ? m.s1 - m.s2 : m.s2 - m.s1) > 0).length;
    return `<p><b>${esc(T[0])} و${esc(T[1])}</b></p>` + li([on ? `الرصيد: ${money(R[0].bal)} مقابل ${money(R[1].bal)} (الفرق ${money(Math.abs(R[0].bal - R[1].bal))})` : `النقاط: ${R[0].pts} مقابل ${R[1].pts}`, `الفوز في الموسم: ${R[0].w} مقابل ${R[1].w}`, `الأهداف: ${R[0].gf} مقابل ${R[1].gf}`, M.length ? `مواجهاتهما: ${M.map(m => esc(mName(m))).join('، ')} — فاز ${esc(T[0])} ${wins(T[0])} و${esc(T[1])} ${wins(T[1])}` : 'لم يتقابلا بعد هذا الموسم']) + (/(يفوز|بيفوز|اقوي)/.test(n) ? `<p>الأرقام تميل إلى <b>${esc((R[0].w - R[0].l) * 10 + R[0].gf - R[0].ga >= (R[1].w - R[1].l) * 10 + R[1].gf - R[1].ga ? T[0] : T[1])}</b>، لكن الموسم قصير والأرقام قليلة.</p>` : ''); }
  if (/(موقوف|الموقوفين|الايقافات|موقوفين|عليه انذار|مهددين)/.test(n)){ const s = S.cfg.suspended || [], w = S.cfg.cardWarn || []; return (s.length ? `<p><b>الموقوفون للمباراة القادمة</b></p>${li(s.map(x => `${esc(x.name)} (${esc(x.team)}) — ${esc(x.why)}`))}` : '<p>لا يوجد لاعب موقوف الآن.</p>') + (w.length ? `<p><b>عليهم إنذار</b></p>${li(w.map(x => `${esc(x.name)} (${esc(x.team)})`))}` : ''); }
  if (T.length && /(ليش|ليه|كشف|تفاصيل|حركات|من وين|كيف وصل)/.test(n) && /(رصيد|فلوس|كذا|حركات|كشف)/.test(n)) return T.slice(0, 1).map(t => `<p><b>كشف رصيد ${esc(t)}</b></p>${li(ledger(t).map(x => `${esc(x.txt)}: ${signed(x.a)}`))}<p>المجموع: <b>${money(balance(t))}</b></p>`).join('');
  if (/(لو|اذا) /.test(n) && /(فاز|خسر|تعادل)/.test(n) && T.length && on){ const t = T[0], k = /خسر/.test(n) ? -eco().loss : /تعادل/.test(n) ? +eco().draw : +eco().win, b = balance(t) + k, pos = st.filter(r => r.team !== t && r.bal > b).length + 1; return `<p>لو ${/خسر/.test(n) ? 'خسر' : /تعادل/.test(n) ? 'تعادل' : 'فاز'} ${esc(t)} يصير رصيده <b>${money(b)}</b>، وترتيبه ${pos} إذا لم تتغير أرصدة الباقين.</p>`; }
  if (T.length && /(رصيد|فلوس|كم معه|كم عند)/.test(n)) return T.map(t => `<p>رصيد <b>${esc(t)}</b>: <b>${money(balance(t))}</b>، والمركز ${st.findIndex(x => x.team === t) + 1}.</p>`).join('');
  if (T.length === 1 && /(لاعبين|اللاعبين|لاعبي|قائمه|مين يلعب|اسماء)/.test(n)) return `<p><b>لاعبو ${esc(T[0])}</b></p>${li((teamInfo(T[0]).players || []).map(p => esc(p.name) + (p.num ? ` — ${p.num}` : '') + (p.pos ? ` — ${esc(p.pos)}` : '')), 'ol')}`;
  if (T.length === 1 && /(مباريات|نتائج|لعب مع)/.test(n)){ const M = finished().filter(m => m.t1 === T[0] || m.t2 === T[0]); return `<p><b>مباريات ${esc(T[0])}</b></p>${li(M.map(m => `${esc(mName(m))} — ${esc(dateKey(m.date))}`)) || '<p>لا توجد نتائج.</p>'}`; }
  if (/(كم باقي|متبقي|العد التنازلي)/.test(n)){ const f = (T.length ? c.upList() : upFx())[0]; if (!f) return '<p>لا توجد مباراة مجدولة الآن.</p>'; const h = Math.max(0, Math.round((new Date(f.date) - Date.now()) / 36e5)); return `<p>باقي على ${esc(fxName(f))} ${h >= 24 ? Math.floor(h / 24) + ' يوم و' + h % 24 + ' ساعة' : h + ' ساعة'} (${esc(fxWhen(f))}).</p>`; }
  if (/(متي|موعد|الجايه|القادمه|الجاي)/.test(n) && T.length){ const L = c.upList(); return L.length ? li(L.map(f => `${esc(fxName(f))} — ${esc(fxWhen(f))}`)) : '<p>لا توجد مباراة مجدولة لهذا الفريق الآن.</p>'; }
  if (/(اكثر).*(كروت|بطاقات|انذارات)|(خشن|عنيف)/.test(n)){ const L = playerStats().map(p => [p, p.y + p.r * 3 + p.b * 2]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 5); return `<p><b>الأكثر بطاقات</b></p>${li(L.map(([p]) => `${esc(p.name)} (${esc(p.team)}) — صفراء ${p.y}، حمراء ${p.r}`), 'ol')}`; }
  if (/(اقوي|افضل|اضعف) (دفاع|هجوم)/.test(n)){ const d = /دفاع/.test(n), w = /اضعف/.test(n), L = st.filter(r => r.p).sort((a, b) => (d ? a.ga - b.ga : b.gf - a.gf) * (w ? -1 : 1)); return L.length ? `<p>${w ? 'أضعف' : 'أقوى'} ${d ? 'دفاع' : 'هجوم'}: <b>${esc(L[0].team)}</b> — ${d ? 'استقبل ' + L[0].ga : 'سجل ' + L[0].gf}.</p>` : '<p>لم تُلعب مباريات بعد.</p>'; }
  if (/(مزاد|مزادات)/.test(n) && can('manager') && !/كيف|وش المزاد/.test(n)){ const A = auctions().filter(a => a.open || a.req); return A.length ? li(A.map(a => { const t = aucTop(a); return `${esc(a.player)} (${esc(a.from)}) — ${a.req ? 'طلب من ' + esc(a.by) + ' بانتظار موافقتك' : 'مفتوح، ' + (t ? 'أعلى عرض ' + money(t.amount) + ' من ' + esc(t.team) : 'بدون عروض')}`; })) : '<p>لا توجد مزادات أو طلبات الآن.</p>'; }
  if (isAsk(n) && !T.length){ const p = cPlayer(n); if (p && !p.amb && (/^(مين|من هو)/.test(n) || /(هدف|اهداف|سجل|كرت|كروت|بطاق|رقم|مركز|فريق|يلعب|سعر)/.test(n))) return aiPlayerInfo(p.name) + (p.p.num || p.p.pos ? `<p>${p.p.num ? 'رقمه ' + p.p.num : ''}${p.p.num && p.p.pos ? '، و' : ''}${p.p.pos ? 'مركزه ' + esc(p.p.pos) : ''}.</p>` : ''); }
  if (/^(السلام|سلام|هلا|مرحبا|اهلا|صباح|مساء|هاي)/.test(n)) return `<p>أهلًا وسهلًا! ${can('manager') ? 'قل لي وش تبغى أسوي، مثل: «اخصم 2000 من الوطن».' : 'اسألني عن أي شيء في الدوري.'}</p>`;
  if (/(شكرا|مشكور|يعطيك|تسلم|ممتاز|كفو)/.test(n)) return '<p>العفو، في الخدمة.</p>';
  return '';
}
function cCan(){ const ok = (k) => k.need === 'team' ? (!!S.team || can('manager')) : !k.need || can(k.need); const G = [['المباريات والنتائج', ['res-add', 'ev-add', 'ev-del', 'res-set', 'res-del', 'fx-add', 'fx-move', 'fx-del', 'prep', 'duty-auto', 'duty-set']], ['الأرصدة', ['bal', 'bal-set', 'duty']], ['اللاعبون والفرق', ['pl-add', 'pl-del', 'pl-ren', 'pl-num', 'pl-pos', 'price', 'team-add', 'team-del', 'best']], ['الانتقالات والمزادات', ['transfer', 'tr-del', 'auc-new', 'auc-ok', 'auc-no', 'auc-win', 'auc-bid', 'auc-req']], ['الشاشة والنشر', ['ticker', 'vote', 'design', 'excel']], ['إعدادات الدوري', ['set-eco', 'set-half', 'set-tog', 'set-susp', 'set-photo', 'untrash', 'backup']], ['عام', ['open', 'theme', 'push', 'account', 'undo']]];
  return (can('manager') || S.team ? '' : AI_MENU) + `<p><b>قل لي الأمر بكلامك وأنا أنفذه بعد تأكيدك.</b> اضغط أي مثال ليُكتب لك وعدّله:</p>` + G.map(([t, ids]) => { const L = ids.map(i => CMD.find(k => k.id === i)).filter(k => k && ok(k) && (k.id !== 'auc-req' || S.team)); return L.length ? `<p><b>${t}</b></p><div class="ai-opts">${L.map(k => `<button class="btn sm" data-afill="${esc(k.ex)}">${esc(k.ex)}</button>`).join('')}</div>` : ''; }).join('') + (can('manager') ? '<p>والصق رسائل الواتساب (أهداف وبطاقات) وأحولها لنتيجة كاملة.</p>' : ''); }
function cGuess(q){ const W = cFix(cN(q)).split(' ').map(bare).filter(w => w.length > 2), L = CMD.filter(k => !k.need || (k.need === 'team' ? S.team || can('manager') : can(k.need))).map(k => [k, nz(k.ex).split(' ').map(bare).filter(w => W.includes(w)).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return `<p>ما فهمت قصدك تمامًا.${L.length ? ' هل تقصد شيئًا مثل هذا؟ اضغط المثال وعدّله:' : ''}</p>` + (L.length ? `<div class="ai-opts">${L.map(([k]) => `<button class="btn sm" data-afill="${esc(k.ex)}">${esc(k.ex)}</button>`).join('')}</div>` : '') + '<div class="ai-opts"><button class="btn sm gold" data-aq="وش تقدر تسوي">📖 كل ما أقدر أسويه</button></div>'; }
/* ---------- the language model (api/_ai.js): answers freely, and turns a request into the commands above, which still need confirmation ---------- */
const aiMd = (s) => { let h = '', ul = false; esc(s).split(/\n/).forEach(l => { l = l.trim().replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); const li = /^[-•]\s+/.test(l); if (li !== ul){ h += li ? '<ul class="ai-ul">' : '</ul>'; ul = li; } if (l) h += li ? `<li>${l.replace(/^[-•]\s+/, '')}</li>` : `<p>${l}</p>`; }); return h + (ul ? '</ul>' : ''); };
const aiPlain = (x) => { const d = new DOMParser().parseFromString(String(x.html || '').replace(/<\/(p|li)>/g, '\n'), 'text/html').body.textContent.trim(), p = x.plan; return (d + (p ? ` [عُرض أمر: ${p.multi ? p.multi.map(k => k.title).join('، ') : p.title} — ${{ done:'نُفذ', cancel:'أُلغي', fail:'فشل' }[p.st] || 'لم يؤكد'}]` : '') + (x.ask ? ' ' + x.ask.text : '')).slice(0, 900); };
const AI_THINK = /(حلل|تحليل|اقترح|رايك|تتوقع|اكتب|قارن|اشرح|فكره|افكار)/;
const AI_DONE = /(^|[\s،.!:])(تم|تمت|تمّ|تمّت)(\s|$)|(^|\s)(قمت|نفذت|نفّذت|أجلت|اجلت|سجلت|سجّلت|حذفت|أضفت|اضفت|عدلت|عدّلت|نقلت|خصمت|غيرت|غيّرت|ألغيت|الغيت|أضفنا|سجلنا)(\s|$)/;   // "done" words
async function cBrain(q){
  if (CX.noAI) return null; let j;
  try{ j = await api('auth', { method:'POST', noLogout:true, body:{ op:'ai', site:S.site, q, history:AI.log.slice(-6).map(x => ({ q:x.q, a:aiPlain(x) })) } }); }
  catch(e){ if (/^ai-(off|key)$/.test(e.message)) CX.noAI = true; return null; }     // the built-in assistant answers instead
  const R = []; for (const l of j.commands || []) R.push([l, await cUnderstand(l)]);
  // the model refused or gave nothing usable for a clear order from the staff: the site's own engine prepares it
  const nq = cN(q); if (can('manager') && !isAsk(nq) && !/^(لو|اذا)\s/.test(nq) && !AI_THINK.test(nq) && !R.some(x => x[1]) && (R.length || /صلاحي|تسجيل الدخول|تسجيل دخول|سجل دخول/.test(j.reply) || !/[؟?]/.test(j.reply))){ const own = await cUnderstand(q); if (own && (own.plan || own.ask)) return own; }
  if ((R.length || (can('manager') && !isAsk(nq))) && AI_DONE.test(j.reply)) j.reply = R.some(x => x[1] && x[1].plan) ? 'جهزت لك التغيير — ما يتغير شيء إلا بعد ما تضغط ✅ تأكيد.' : 'ما غيّرت شيء.' + (R.length ? '' : ' اكتب الأمر كامل (مثل: أجل مباراة الوطن والأجيال إلى الخميس الساعة 4) وأنا أجهزه لك.');
  const html = aiMd(j.reply), PL = R.filter(x => x[1] && x[1].plan).map(x => x[1].plan), said = R.filter(x => x[1] && x[1].html).map(x => x[1].html).join(''), asks = R.filter(x => x[1] && x[1].ask), bad = R.filter(x => !x[1]);
  if (R.length === 1 && asks.length) return Object.assign({}, asks[0][1], { html, brain:1, base:asks[0][0] });
  const left = bad.concat(asks).map(x => x[0]);
  const out = { brain:1, copy:j.reply, html:html + said + (left.length ? `<p>⚠️ هذا الجزء ما قدرت أجهزه، فاكتبه وحده:</p><ul class="ai-ul">${left.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '') + (!R.length && j.reply.length > 160 ? '<button class="btn sm" data-acopy2>📋 نسخ</button>' : '') };
  if (PL.length === 1) out.plan = PL[0];
  else if (PL.length) Object.assign(out, P_(`${PL.length} أوامر`, PL.map(p => `<b>${esc(p.title)}</b><br>${p.lines.join('<br>')}${p.warn ? '<br>⚠️ ' + esc(p.warn) : ''}`), null, { multi:PL, danger:PL.some(p => p.danger) }));
  return out;
}
const CANNED = /^(وش علي|وش تقدر تسوي|تراجع|سجل دخول|تسجيل خروج|فعل التنبيهات)$/;   // instant, no need to think
/* ---------- conversation ---------- */
async function cFresh(){ if (Date.now() - CX.at < 15000) return; CX.at = Date.now(); try{ const [j] = await Promise.all([api('matches?site=' + encodeURIComponent(S.site)), loadCfg()]); S.matches = j.matches || S.matches; }catch(e){} }
const cEntry = (q, r) => { const x = { q, html:r.html || '', copy:r.copy, plan:r.plan || null, ask:r.ask || null, brain:r.brain }; CX.pend = r.ask ? { cmd:r.cmd, slots:r.slots || {}, slot:r.ask.slot, q:r.base || q } : null; return x; };
async function cReply(q){
  const n = cN(q), last = AI.log[AI.log.length - 1], lines = String(q).split(/\n|\sثم\s|\sوبعدين\s|\sوبعدها\s/).map(x => x.trim()).filter(Boolean);
  for (let i = 0; S.site && !S.cfg && i < 40; i++) await new Promise(r => setTimeout(r, 150));
  if (!S.cfg) return { html:'<p>اختر الدوري من أعلى الصفحة أولًا، ثم اسألني.</p>' };
  if (last && last.plan && last.plan.st === 'wait'){ if (/^(نعم|ايه|اي|ايوه|ايوا|اكد|اكيد|تمام|تم|موافق|اوكي|اوك|ok|yes|نفذ|صح|يلا)$/i.test(n)){ await cRun(last); return null; } last.plan.st = 'cancel'; if (/^(لا|الغ|الغاء|الغي|كنسل|خلاص|no)$/i.test(n)) return SAY('تمام، ألغيته ولم يتغير شيء.'); }
  await cFresh();
  const pend = CX.pend; CX.pend = null;
  const picked = pend && allPlayers().some(x => x.name === q), fresh = pend && !picked && pend.slot !== 'what' && pend.slot !== 'text' && pend.slot !== 'newname' && pend.slot !== 'fx' && n.split(' ').length > 2 && !isAsk(n) ? await cUnderstand(q) : null; if (fresh) return fresh;
  if (pend){ if (/^(لا|الغ|الغاء|الغي|كنسل|خلاص)$/.test(n)) return SAY('تمام، تركته.');
    const s = Object.assign({}, pend.slots), p = pend.slot; let v = q; if (p === 'team'){ v = cTeams(cFix(n))[0]; } else if (p === 'amount'){ v = cAmounts(n)[0]; } else if (p === 'player'){ const f = allPlayers().find(x => x.name === q); const r = f ? null : cPlayer(cFix(n)); v = f ? q : r ? (r.amb ? q : r.name) : null; } else if (p === 'teams'){ v = cTeams(cFix(n)).length ? cFix(n) : null; } else if (p === 'when'){ v = cDate(q) || cTime(q) ? q : null; }
    else if (p === 'what'){ const r = await cUnderstand(q); return r || { html:cGuess(q) }; }
    if (v){ s[p] = v; const r = await cUnderstand(pend.q, s, pend.cmd); if (r){ r.base = pend.q; return r; } }
    const other = isAsk(n) ? null : await cUnderstand(q); if (other) return other; if (!isAsk(n)) return { html:`<p>ما عرفت «${esc(q.slice(0, 60))}». اكتب الأمر كاملًا من جديد.</p>` }; }
  const evLines = lines.filter(x => aiType(x)).length, paste = (evLines > 1 || (evLines && /ضد/.test(n))) && lines.length > 1 && !lines.every(x => cW(cN(x), V.del + '|' + V.less)) && /(ضد|هدف)/.test(n) && !lines.every(x => cW(cN(x), 'اضف|ضيف|احذف|امسح'));
  if (paste) return aiReply(q);
  // a clear order from the staff that the site's own engine knows is prepared here (exact, with confirm), whatever its length; the model only answers in words
  if (!CANNED.test(n) && lines.length < 2 && can('manager') && !isAsk(n) && !/^(لو|اذا)\s/.test(n) && !AI_THINK.test(n) && CMD.some(k => (!k.need || can(k.need)) && k.test(cCtx(q).n, cCtx(q)))){ const own = await cUnderstand(q); if (own && (own.plan || own.ask || own.html)) return own; }
  // short and clear messages are answered here at once; the rest goes to the model, whose free allowance is limited
  if (!CANNED.test(n) && lines.length < 2 && !CX.noAI){
    const w = n.split(' ').length, chip = aiChips().some(x => cN(x[1]) === n), free = !isAsk(n) && !/^(لو|اذا)\s/.test(n), hard = AI_THINK.test(n) || /(وكل |وكذلك|وبعد)/.test(n);
    if (!chip && (hard || w > 8 || !(free ? CMD.some(k => k.test(cCtx(q).n, cCtx(q))) : cAnswer(q) || (w < 5 && AI_PUB.some(h => h[0].some(k => n.includes(nz(k)))))))){ const r = await cBrain(q); if (r) return r; }
  } else if (lines.length > 1 && !CX.noAI){ const r = await cBrain(q); if (r) return r; }
  if (/(وش علي|ايش علي|مهامي|وش ناقص|وش باقي علي|وش المطلوب)/.test(n) && can('manager')) return { html:aiTodo() };
  if (/(اختصر|ملخص|لخص|كيف الدوري|وش صار)/.test(n)) return { html:aiSummary() };
  if (/(منشور|رساله للمجموعه|بوست)/.test(n)) return aiReply(q);
  if (/^(كيف|طريقه|علمني|اشرح|وين)/.test(n)){ const how = can('manager') || S.team ? AI_HELP.filter(h => h[0].some(k => cFix(n).includes(nz(k)))) : []; if (how.length){ const k = CMD.find(k => (!k.need || can(k.need) || (k.need === 'team' && S.team)) && k.test(cFix(n).replace(/^(كيف|طريقه|علمني|اشرح|وين)\s+(ا|ن)?/, 'اضف '), cCtx(q))); return { html:aiHelp(cFix(n)) + (k ? `<p>أو خلني أسويها لك، مثل:</p><div class="ai-opts"><button class="btn sm" data-afill="${esc(k.ex)}">${esc(k.ex)}</button></div>` : '') }; } }
  if (isAsk(n) || /^(لو|اذا)\s/.test(n)){ const a = cAnswer(q); return a ? { html:a } : cOld(q); }
  if (lines.length > 1){ const R = []; for (const l of lines){ const r = await cUnderstand(l); R.push([l, r]); } const good = R.filter(x => x[1] && x[1].plan), bad = R.filter(x => !x[1] || (!x[1].plan && x[1].ask)), said = R.filter(x => x[1] && x[1].html);
    if (good.length){ const PL = good.map(x => x[1].plan); return Object.assign({ html:said.map(x => x[1].html).join('') + (bad.length ? `<p>⚠️ هذه الأسطر ناقصة أو غير واضحة ولن تُنفذ، فأرسلها وحدها:</p><ul class="ai-ul">${bad.map(x => `<li>${esc(x[0])}</li>`).join('')}</ul>` : '') }, P_(`${PL.length} أوامر`, PL.map(p => `<b>${esc(p.title)}</b><br>${p.lines.join('<br>')}${p.warn ? '<br>⚠️ ' + esc(p.warn) : ''}`), null, { multi:PL, danger:PL.some(p => p.danger) })); } }
  const r = await cUnderstand(q); if (r) return r;
  const a = cAnswer(q); if (a) return { html:a };
  return cOld(q);
}
function cOld(q){ const n = cFix(cN(q)), p = cPlayer(n); if (p && !AI_PUB.some(h => h[0].some(k => n.includes(nz(k))))){ if (p.amb) return { html:`<p>أي لاعب تقصد؟</p><div class="ai-opts">${p.amb.map(x => `<button class="btn sm" data-aq="${esc(x.name)}">${esc(shortName(x.name))} (${esc(x.team)})</button>`).join('')}</div>` }; return { html:aiPlayerInfo(p.name) }; }
  const r = aiReply(n); return r.html === AI_MENU || r.html === aiHelp('') ? { html:cGuess(q) } : r; }
async function cRun(x){
  const p = x.plan; if (!p || p.st !== 'wait') return; p.st = 'run'; vAI(); const done = [];
  try{ for (const k of (p.multi || [p])){ const r = await k.exec(); done.push(k.title); if (typeof r === 'function' && !k.noUndo) CX.undo.push({ title:k.title, fn:r }); if (k.noUndo && typeof r === 'string') p.msg = r; } p.st = 'done'; }
  catch(e){ p.st = 'fail'; p.msg = (done.length ? 'نُفذ: ' + done.join('، ') + '. ثم توقفت: ' : '') + (e.message === 'need-code' || e.message === 'need-admin' ? 'انتهت جلسة الدخول أو الصلاحية لا تكفي' : e.message); }
  if (CX.undo.length > 20) CX.undo.shift(); CX.at = 0; await load(); vAI();
}
function planHTML(x, i){ const p = x.plan; if (!p) return ''; const live = p.st === 'wait';
  return `<div class="ai-plan ${p.danger ? 'danger' : ''} ${p.st}"><b class="ai-pt">${esc(p.title)}</b><ul class="ai-ul">${p.lines.map(l => `<li>${l}</li>`).join('')}</ul>${p.warn ? `<div class="ai-warn">⚠️ ${esc(p.warn)}</div>` : ''}
    ${live ? `<div class="ai-opts"><button class="btn ${p.danger ? 'red' : 'gold'}" data-cok="${i}">${p.multi ? '✅ تأكيد الكل' : '✅ تأكيد'}</button><button class="btn" data-cno="${i}">إلغاء</button></div>` : p.st === 'run' ? '<p>جارٍ التنفيذ…</p>' : p.st === 'done' ? `<div class="ai-ok">✓ تم${p.msg ? ': ' + esc(p.msg) : ' التنفيذ'}</div>${!p.noUndo && CX.undo.length && i === AI.log.length - 1 ? '<div class="ai-opts"><button class="btn sm" data-aq="تراجع">↩ تراجع</button></div>' : ''}` : p.st === 'fail' ? `<div class="ai-warn">لم يكتمل: ${esc(p.msg)}</div>` : '<div class="note">أُلغي ولم يتغير شيء.</div>'}</div>`; }
const askHTML = (x, i) => x.ask ? `<p>${esc(x.ask.text)}</p>${i === AI.log.length - 1 && x.ask.opts.length ? `<div class="ai-opts">${x.ask.opts.map(o => `<button class="btn sm" data-apick="${esc(o[1])}" data-al="${esc(o[0])}">${esc(o[0])}</button>`).join('')}</div>` : ''}` : '';
const _vAI1 = vAI;
vAI = function(){
  const keep = AI.log.map(x => x.html); AI.log.forEach((x, i) => { x.html = keep[i] + askHTML(x, i) + planHTML(x, i); }); try{ _vAI1(); }finally{ AI.log.forEach((x, i) => { x.html = keep[i]; }); }
  const b = $('#ai-body'); if (!b) return;
  if (!AI.log.length && can('manager')){ const a = $('#ai-log .ai-a', b); if (a) a.innerHTML = '<p>أهلًا! أنا مساعد دوري مرتقى 👋</p><p>قل لي الأمر بكلامك، وأنا أعرض لك التغيير وأنفذه بعد تأكيدك. مثل:</p><div class="ai-opts">' + ['bal', 'fx-add', 'transfer', 'ev-add', 'pl-add'].map(k => CMD.find(x => x.id === k).ex).map(e => `<button class="btn sm" data-afill="${esc(e)}">${esc(e)}</button>`).join('') + '</div>'; }
  $$('[data-acopy2]', b).forEach(x => x.onclick = async () => { const i = [...b.querySelectorAll('.ai-msg')].indexOf(x.closest('.ai-msg')); try{ await navigator.clipboard.writeText(AI.log[i].copy.replace(/\*\*/g, '')); toast('✓ تم النسخ'); }catch(e){ toast('انسخ النص يدويًا'); } });
  $$('[data-cok]', b).forEach(x => x.onclick = () => cRun(AI.log[+x.dataset.cok]));
  $$('[data-cno]', b).forEach(x => x.onclick = () => { AI.log[+x.dataset.cno].plan.st = 'cancel'; vAI(); });
  $$('[data-apick]', b).forEach(x => x.onclick = () => aiAsk(x.dataset.apick, x.dataset.al));
  $$('[data-afill]', b).forEach(x => x.onclick = () => { const t = $('#ai-q'); t.value = x.dataset.afill; t.focus(); t.dispatchEvent(new Event('input')); });
  b.scrollTop = b.scrollHeight;
};
aiChips = function(){ return can('manager') ? [['📖 وش تقدر تسوي؟', 'وش تقدر تسوي'], ['📋 وش عليّ؟', 'وش علي'], ['📝 اختصر الأسبوع', 'اختصر لي الأسبوع'], ['📣 اكتب منشور', 'اكتب منشور'], ['↩ تراجع', 'تراجع']] : [['🏆 الترتيب', 'الترتيب'], ['⚽ الهداف', 'مين الهداف'], ['📅 المباراة الجاية', 'متى المباراة الجاية'], ['📝 آخر النتائج', 'اختصر لي الأسبوع'], ['❓ كيف يُحسب البطل', 'كيف يحسب البطل']]; };
aiAsk = async function(q, label){
  q = String(q || '').trim(); if (!q || CX.busy) return; CX.busy = String(label || q).slice(0, 300); const t = $('#ai-q'); if (t){ t.value = ''; t.style.height = 'auto'; } vAI();
  try{ const r = await cReply(q); if (r){ const sh = label || q; AI.log.push(Object.assign(cEntry(q, r), { q:sh.length > 300 ? sh.slice(0, 300) + '…' : sh })); if (AI.log.length > 40) AI.log.shift(); } }
  catch(e){ CX.pend = null; AI.log.push({ q:label || q, html:`<p>تعذر تنفيذ الطلب: ${esc(e.message)}</p>` }); }
  finally{ CX.busy = false; vAI(); }
};
/* ================= /محرك الأوامر ================= */
/* ================= 🏟️ واجهة ثلاثية الأبعاد تتحرك مع التمرير ================= */
const IMM = { a:0, raf:0, last:0 };
const _vMimm = vMatches;
vMatches = function(){
  _vMimm();
  const v = $('#view'), T = teamNames().filter(t => !(teamInfo(t) || {}).custom); if (!v || T.length < 2) return;
  const st = standings(), on = eco().on, lead = st[0], up = nextFixtures().up[0], n = T.length;
  const w = n > 6 ? 118 : 140, R = Math.round((w / 2) / Math.tan(Math.PI / n) + (n > 6 ? 50 : 120));
  v.insertAdjacentHTML('afterbegin', `<section class="imm" id="imm" aria-label="واجهة الدوري"><div class="imm-st">
    <div class="imm-txt"><small>دوري مرتقى الاحترافي · الموسم ${esc((S.cfg && S.cfg.seasonName) || '2026')}</small><h2>${lead ? 'المتصدر: ' + esc(lead.team) : 'الدوري'}</h2>
      <p>${lead ? (on ? 'برصيد <b>' + money(lead.bal) + '</b>' : '<b>' + lead.pts + '</b> نقطة') + (st[1] && on ? ' · يتقدم بفارق ' + money(lead.bal - st[1].bal) : '') : ''}</p>
      ${up ? `<p class="imm-nx">⏱️ القادمة: ${esc(up.t1)} × ${esc(up.t2)} — ${esc(dateKey(up.date))}</p>` : ''}</div>
    <div class="imm-sc"><div class="imm-floor"></div><div class="imm-ring" style="--w:${w}px">${st.filter(r => T.includes(r.team)).map((r, i, arr) => `<div class="imm-m ${i === 0 ? 'lead' : ''}" style="transform:rotateY(${(360 / arr.length) * i}deg) translateZ(${R}px)">
      ${i === 0 ? '<span class="imm-cr">👑</span>' : ''}${logo(r.team, 'imm-lg')}<b>${esc(r.team)}</b><span>${on ? money(r.bal) : r.pts + ' نقطة'}</span><i>#${i + 1}</i></div>`).join('')}</div></div>
  </div></section>`);
  immDraw();
  if (!IMM.raf && !matchMedia('(prefers-reduced-motion: reduce)').matches){ const loop = (t) => { const el = $('#imm'); if (!el){ IMM.raf = 0; return; } const rc = el.getBoundingClientRect(); if (!document.hidden && rc.bottom > 0 && rc.top < innerHeight){ IMM.a += Math.min(50, t - (IMM.last || t)) * .006; immDraw(); } IMM.last = t; IMM.raf = requestAnimationFrame(loop); }; IMM.raf = requestAnimationFrame(loop); }
};
function immDraw(){
  const el = $('#imm'); if (!el) return; const ring = el.querySelector('.imm-ring'), stg = el.querySelector('.imm-st');
  const rc = el.getBoundingClientRect(), k = Math.min(1, Math.max(0, (90 - rc.top) / Math.max(260, el.offsetHeight))), rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  ring.style.transform = `rotateX(${-14 + k * 22}deg) rotateY(${rm ? 0 : -(IMM.a + scrollY * .35)}deg)`;
  stg.style.transform = rm ? '' : `perspective(1200px) rotateX(${k * 28}deg) scale(${1 - k * .12}) translateY(${k * 30}px)`;
  stg.style.opacity = (1 - k * .75).toFixed(3); el.style.setProperty('--k', k.toFixed(3));
}
addEventListener('scroll', () => { if ($('#imm')) requestAnimationFrame(immDraw); }, { passive:true });

(async () => {
  if (!$('#sites')) {} else try{ const j = await api('matches'); S.counts = j.counts || {}; renderSites(); }catch(e){}   // one league now: no cards, no counts request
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
    if (h[0] === 'player' && h[2]) openPlayer(h[2], h[1]);
    if (h[0] === 'vote') openVote();
    if (h[0] === 'team' && h[1]) openTeam(h[1]);
    return;
  }
  // only one league is played (juniors with the special cards): no league cards, it opens directly; old links to other leagues land here too
  if ($('#sites')) $('#sites').remove();
  if (h[0] !== ONLY){ if (SITES.some(s => s.id === h[0])) h[0] = ONLY; else h.unshift(ONLY); }
  if (SITES.some(s => s.id === h[0])){
    if (h[1] && TABS.some(t => t[0] === h[1])) S.tab = h[1];
    await choose(h[0]);
    if (h[1] === 'matches' && h[2]) openMatch(h[2]);
    if (h[1] === 'player' && h[3]) openPlayer(h[3], h[2]);
    if (h[1] === 'vote') openVote();
    if (h[1] === 'team' && h[2]) openTeam(h[2]);
    if (h[1] === 'designs' && h[2] && can('manager') && TPL.some(t => t[0] === h[2])){ S.tpl = h[2]; render(); }   // link from the "results design ready" notification
  }
})();
setInterval(() => { if (document.hidden || $('#ov').classList.contains('show') || $('#ov2').classList.contains('show') || ['designs','admin'].includes(S.tab) || ($('#ai-panel') && $('#ai-panel').classList.contains('open')) || ($('#ov3') && $('#ov3').classList.contains('show')) || (document.activeElement && document.activeElement.matches('#view input'))) return; if (S.site) load(); }, 20000);
/* ================= 👥 حسابات الأعضاء + وقت طلبات المزاد + قفل التشكيلة ================= */
const leagueLabel = (id) => { const x = SITES.find(s => s.id === id); return x ? `${x.name} — ${x.joker ? 'مع الكروت الخاصة' : 'بدون كروت خاصة'}` : id; };
async function signupDialog(){
  let kind = 'player';
  const sh = sheet2(`<h2 style="margin:0 0 4px;text-align:center">✨ حساب جديد</h2>
    <p class="note" style="text-align:center;margin-top:0">ترسل الطلب، والإدارة تراجعه وتقبله، وبعدها تدخل باسم المستخدم وكلمة المرور.</p>
    <div style="display:flex;gap:8px;justify-content:center;margin-bottom:10px;flex-wrap:wrap"><button class="pill on" data-sk="player">⚽ طالب في الدوري</button><button class="pill" data-sk="other">👨‍👦 ولي أمر / مشرف / غيره</button></div>
    <div class="fld" style="display:none"><label>الدوري</label><select id="sg-s">${SITES.filter(x => x.id === (FIXED || ONLY)).map(x => `<option value="${x.id}" ${x.id === (FIXED || ONLY) ? 'selected' : ''}>${esc(leagueLabel(x.id))}</option>`).join('')}</select></div>
    <div id="sg-pl" class="grid2" style="margin-top:8px"><div class="fld"><label>فريقك</label><select id="sg-t"></select></div><div class="fld"><label>اسمك</label><select id="sg-p"></select></div></div>
    <div id="sg-ot" class="grid2" style="margin-top:8px;display:none"><div class="fld"><label>الاسم الكامل</label><input id="sg-n" maxlength="40" placeholder="الاسم الأول واسم العائلة"></div><div class="fld"><label>الصفة</label><input id="sg-r" maxlength="30" placeholder="مثال: ولي أمر الطالب فلان"></div></div>
    <div class="grid2" style="margin-top:8px"><div class="fld"><label>اسم المستخدم</label><input id="sg-u" maxlength="20" dir="ltr" autocomplete="username" placeholder="مثل: ziyad10"></div><div class="fld"><label>كلمة المرور (6 أحرف أو أكثر)</label><input id="sg-w" type="password" autocomplete="new-password"></div></div>
    <p class="note" id="sg-msg" style="text-align:center"></p>
    <div class="acts"><button class="btn gold" id="sg-ok">📨 إرسال الطلب</button><button class="btn" data-close>إلغاء</button></div>`);
  const T = $('#sg-t', sh), P = $('#sg-p', sh), SS = $('#sg-s', sh), msg = (t) => { $('#sg-msg', sh).textContent = t; };
  let teams = {};
  const fillP = () => { P.innerHTML = ((teams[T.value] || {}).players || []).map(p => `<option>${esc(p.name)}</option>`).join(''); };
  const loadT = async () => { T.innerHTML = '<option>جاري التحميل...</option>'; P.innerHTML = '';
    try{ const j = await api('config?site=' + encodeURIComponent(SS.value)); teams = {}; Object.entries(j.cfg.teams || {}).filter(([, t]) => !t.custom).forEach(([n, t]) => { teams[n] = t; }); }catch(e){ teams = {}; }
    T.innerHTML = Object.keys(teams).map(n => `<option>${esc(n)}</option>`).join(''); fillP(); };
  T.onchange = fillP; SS.onchange = loadT; loadT();
  $$('[data-sk]', sh).forEach(b => b.onclick = () => { kind = b.dataset.sk; $$('[data-sk]', sh).forEach(x => x.classList.toggle('on', x === b)); $('#sg-pl', sh).style.display = kind === 'player' ? '' : 'none'; $('#sg-ot', sh).style.display = kind === 'player' ? 'none' : ''; });
  $('#sg-ok', sh).onclick = async () => {
    const user = $('#sg-u', sh).value.trim(), pass = $('#sg-w', sh).value, body = { op:'signup', site:SS.value, kind, user, pass };
    if (kind === 'player'){ if (!P.value) return msg('اختر اسمك من القائمة'); body.player = P.value; }
    else { body.name = $('#sg-n', sh).value.trim(); body.rel = $('#sg-r', sh).value.trim(); if (body.name.split(/\s+/).length < 2) return msg('اكتب اسمك الأول واسم العائلة'); if (body.rel.length < 2) return msg('اكتب صفتك (مثل: ولي أمر)'); }
    if (!/^[a-z0-9_\u0621-\u064a]{3,20}$/i.test(user)) return msg('اسم المستخدم من 3 إلى 20 حرف أو رقم، بدون مسافات');
    if (pass.length < 6) return msg('كلمة المرور 6 أحرف أو أكثر');
    $('#sg-ok', sh).disabled = true;
    try{ await api('auth', { method:'POST', body, noLogout:true });
      sh.innerHTML = `<div style="text-align:center"><div style="font-size:2.6rem">⏳</div><h2 style="margin:6px 0">وصل طلبك</h2><p class="note">الإدارة بتراجع حسابك. بعد الموافقة ادخل من «👤 دخول» باسم المستخدم <b dir="ltr">${esc(user.toLowerCase())}</b> وكلمة المرور اللي اخترتها.</p><div class="row" style="justify-content:center"><button class="btn gold" id="sg-done">تمام</button></div></div>`; $('#sg-done', sh).onclick = closeSheet2; }
    catch(e){ $('#sg-ok', sh).disabled = false; msg({ 'user-taken':'اسم المستخدم مأخوذ — اختر اسم ثاني', 'player-taken':'فيه حساب لهذا الطالب من قبل — كلّم الإدارة', user:'اسم المستخدم غير صالح', pass:'كلمة المرور قصيرة', name:'اكتب الاسم كامل', rel:'اكتب صفتك', player:'اختر اسمك من القائمة', 'too-many':'طلبات كثيرة — جرّب بعد ساعة' }[e.message] || 'تعذر الإرسال: ' + e.message); }
  };
}
// the admin accepts or rejects new accounts
const _vAdminU = vAdmin;
vAdmin = async function(){
  await _vAdminU();
  if (!can('admin') || $('#ua-box')) return;
  const view = $('#view'); if (!view || S.tab !== 'admin') return;
  view.insertAdjacentHTML('afterbegin', `<div class="card-box" id="ua-box"><h4>👥 حسابات الأعضاء <span id="ua-n" class="note"></span></h4>
    <p class="note" style="margin-top:0">الطلاب وأولياء الأمور ينشئون حساباتهم من زر «👤 دخول / حساب جديد»، وما يدخل أحد إلا بعد ما تقبله هنا. الأعضاء يشوفون الأسماء الكاملة والأرصدة والانتقالات، ويتوقعون النتائج. الزوار يشوفون الاسم الأول فقط.</p>
    <div id="ua-list" class="raw">جاري التحميل...</div></div>`);
  const ST = { wait:'⏳ ينتظر', ok:'✅ مقبول', no:'❌ مرفوض' };
  const load = async () => { let L = [];
    try{ L = (await api('admin?what=uaccs')).accounts || []; }catch(e){ $('#ua-list').textContent = 'تعذر التحميل: ' + e.message; return; }
    L.sort((a, b) => (a.st === 'wait' ? 0 : 1) - (b.st === 'wait' ? 0 : 1) || String(b.t).localeCompare(String(a.t)));
    const w = L.filter(a => a.st === 'wait').length; $('#ua-n').textContent = w ? `— ${w} ينتظر موافقتك` : ''; S.uWait = w; S.uWaitAt = Date.now(); adminBadge();
    $('#ua-list').innerHTML = L.length ? L.map(a => `<div><span>${a.kind === 'player' ? '⚽' : '👨‍👦'} <b>${esc(a.kind === 'player' ? a.player : a.name)}</b> — ${esc(a.kind === 'player' ? a.team : a.rel)} <small class="note">${esc(leagueLabel(a.site))} • <span dir="ltr">@${esc(a.user)}</span> • ${esc(new Date(a.t).toLocaleDateString(DLOC))} • ${ST[a.st] || a.st}</small></span>
      <span class="row">${a.st === 'ok' ? `<button class="btn sm" data-pw="${esc(a.id)}">🔑 كلمة مؤقتة</button>` : ''}${a.st !== 'ok' ? `<button class="btn sm gold" data-ua="${esc(a.id)}" data-st="ok">✅ قبول</button>` : ''}${a.st === 'wait' ? `<button class="btn sm" data-ua="${esc(a.id)}" data-st="no">❌ رفض</button>` : ''}<button class="btn sm red" data-ua="${esc(a.id)}" data-st="del">🗑</button></span></div>`).join('') : 'لا توجد حسابات بعد.';
    $$('[data-ua]').forEach(b => b.onclick = async () => { const st = b.dataset.st; if (st === 'del' && !confirm('حذف هذا الحساب نهائيًا؟ صاحبه يقدر ينشئ حساب جديد بعدين.')) return;
      b.disabled = true; try{ await api('admin', { method:'POST', body:{ op:'uacc', id:b.dataset.ua, st } }); toast(st === 'ok' ? '✓ تم قبول الحساب' : st === 'no' ? 'تم الرفض' : 'تم الحذف'); load(); }catch(e){ b.disabled = false; toast('تعذر: ' + e.message); } }); };
  load();
};
// team requests for an auction: Tuesday 9 pm to midnight (Riyadh) only
const AUC_TIME = 'طلبات المزاد يوم الثلاثاء فقط من الساعة 9 إلى 12 الليل، ولاعب واحد لكل فريق في الأسبوع', AUC_WEEK = 'كل فريق له لاعب واحد في الأسبوع (طلب أو مزايدة)، نجح أو خسر — وأنتم أخذتوا فرصتكم هذا الأسبوع';
const aucReqOpen = () => { const r = new Date(Date.now() + 3 * 3600e3); return r.getUTCDay() === 2 && r.getUTCHours() >= 21; };
const _reqAuc = requestAuction;
requestAuction = function(){ if (!aucReqOpen()){ toast('⏰ ' + AUC_TIME, 5000); return; } return _reqAuc(); };
{ const k = CMD.find(x => x.id === 'auc-req'); if (k){ const r0 = k.run; k.run = (c) => aucReqOpen() ? r0(c) : SAY('⏰ ' + AUC_TIME + '.'); } }
// the staff can lock the lineup board and set the teams' lineups themselves
const luStaff = () => !!game().luStaff;
/* ================= 🛠️ تنبيه المباريات الفائتة + التحديث التلقائي + النسخ على السيرفر + شارة الحسابات ================= */
// new accounts waiting for the admin: a number on the admin tab
function adminBadge(){
  const b = $('#tab-row [data-t="admin"]'); if (!b) return;
  let n = b.querySelector('.ua-badge'); const w = can('admin') ? (S.uWait || 0) : 0;
  if (!w){ if (n) n.remove(); return; }
  if (!n){ n = document.createElement('span'); n.className = 'ua-badge'; n.style.cssText = 'display:inline-block;min-width:18px;padding:0 5px;margin-inline-start:6px;border-radius:9px;background:#e53935;color:#fff;font-size:.75em;line-height:18px;text-align:center'; b.appendChild(n); }
  n.textContent = w; b.title = w + ' حساب ينتظر موافقتك';
}
async function loadWait(force){
  if (!can('admin') || (!force && S.uWaitAt && Date.now() - S.uWaitAt < 60e3)) return adminBadge();
  S.uWaitAt = Date.now();
  try{ S.uWait = ((await api('admin?what=uaccs')).accounts || []).filter(a => a.st === 'wait').length; }catch(e){}
  adminBadge();
}
const _renderTabsD = renderTabs;
renderTabs = function(){ _renderTabsD(); loadWait(); };

// matches whose time passed without a result: the staff see them with a quick postpone
function missedBox(){
  if (!can('manager') || !S.site || !['matches', 'admin'].includes(S.tab) || $('#miss-box')) return;
  const L = missedFx(); if (!L.length) return;
  const v = $('#view'); if (!v) return;
  v.insertAdjacentHTML('afterbegin', `<div class="card-box" id="miss-box" style="border-color:#e0b13a;margin-bottom:12px"><h4>⚠️ مباريات فات موعدها بدون نتيجة (${L.length})</h4>
    <p class="note" style="margin-top:0">إذا انلعبت سجّل نتيجتها من «➕ إضافة مباراة»، وإذا ما انلعبت أجّلها لموعد جديد.</p>
    ${L.map(f => `<div class="row" style="justify-content:space-between;align-items:center;margin:6px 0"><span><b>${esc(fxName(f))}</b> <small class="note">— كانت ${esc(fxWhen(f))}</small></span><button class="btn sm gold" data-mv="${esc(f.id)}">📅 تأجيل</button></div>`).join('')}</div>`);
  $$('[data-mv]').forEach(b => b.onclick = () => postponeFx(b.dataset.mv));
}
function postponeFx(id){
  const f = S.fixtures.find(x => x.id === id); if (!f) return;
  const old = new Date(f.date), nd = new Date(); nd.setDate(nd.getDate() + ((4 - nd.getDay() + 7) % 7 || 7));   // next Thursday
  const p2 = (n) => String(n).padStart(2, '0'), hh = f.noTime ? '16:00' : `${p2(old.getHours())}:${p2(old.getMinutes())}`;
  const sh = sheet2(`<h2 style="margin:0 0 6px">📅 تأجيل مباراة</h2><p class="note" style="margin-top:0">${esc(fxName(f))} — كانت ${esc(fxWhen(f))}</p>
    <div class="grid2"><div class="fld"><label>اليوم الجديد</label><input type="date" id="pp-d" value="${nd.getFullYear()}-${p2(nd.getMonth() + 1)}-${p2(nd.getDate())}"></div><div class="fld"><label>الساعة</label><input type="time" id="pp-t" value="${hh}"></div></div>
    <p class="note">مهام المجموعات تبقى مع المباراة.</p><div class="acts"><button class="btn gold" id="pp-ok">✅ تأجيل</button><button class="btn" data-close>إلغاء</button></div>`);
  $('#pp-ok', sh).onclick = async () => {
    const d = $('#pp-d', sh).value, t = $('#pp-t', sh).value || '16:00'; if (!d){ toast('اختر اليوم'); return; }
    const when = new Date(`${d}T${t}:00+03:00`); if (!(when > new Date())){ toast('اختر موعد جاي مو فات'); return; }
    const list = S.fixtures.map(x => x.id === id ? Object.assign({}, x, { date:when.toISOString(), noTime:false }) : x);
    $('#pp-ok', sh).disabled = true;
    try{ const j = await api('fixtures', { method:'PUT', body:{ fixtures:list } }); S.fixtures = j.fixtures; closeSheet2(); toast('✓ تم التأجيل إلى ' + fxWhen(S.fixtures.find(x => x.id === id) || { date:when.toISOString() })); render(); }
    catch(e){ $('#pp-ok', sh).disabled = false; toast('تعذر الحفظ: ' + e.message); }
  };
}
const _vMatchesD = vMatches;
vMatches = function(){ const r = _vMatchesD.apply(this, arguments); missedBox(); return r; };

// server copies (every week automatically) in the admin backup box
const _vAdminD = vAdmin;
vAdmin = async function(){
  await _vAdminD(); missedBox();
  if (!can('admin') || $('#snap-box') || !$('#bk')) return;
  $('#bk').closest('.card-box').insertAdjacentHTML('beforeend', `<div id="snap-box" style="margin-top:12px"><h4 style="margin:0 0 4px">🗄️ نسخ محفوظة على السيرفر</h4>
    <p class="note" style="margin-top:0">تنحفظ نسخة تلقائيًا كل أسبوع (آخر 8 نسخ): الفرق والأرصدة والمواعيد والمباريات وحسابات الأعضاء والفرق. قبل أي رجوع تنحفظ نسخة من الوضع الحالي، فتقدر تتراجع.</p>
    <div class="row" style="margin-bottom:8px"><button class="btn sm teal" id="snap-now">➕ احفظ نسخة الحين</button></div><div id="snap-list" class="audit note">جاري التحميل...</div></div>`);
  const load = async () => { let L = [];
    try{ L = (await api('admin?what=snaps')).snaps || []; }catch(e){ $('#snap-list').textContent = 'تعذر التحميل: ' + e.message; return; }
    $('#snap-list').innerHTML = L.length ? L.map(x => `<div><span>${new Date(x.at).toLocaleString(DLOC)} <small>(${esc(x.why)})</small> — ${x.matches} مباراة • ${x.fixtures} موعد • ${x.accounts} حساب</span><span><button class="btn sm" data-snap="${x.i}">↩ رجوع لها</button></span></div>`).join('') : 'لا توجد نسخ بعد — أول نسخة تنحفظ تلقائيًا خلال دقائق.';
    $$('[data-snap]').forEach(b => b.onclick = async () => {
      const x = L[+b.dataset.snap];
      if (!(await confirmBox('رجوع لنسخة', `يرجع كل شيء مثل ما كان ${new Date(x.at).toLocaleString(DLOC)}: الفرق والأرصدة والمواعيد والمباريات والحسابات. الوضع الحالي ينحفظ قبلها كنسخة، فتقدر تتراجع. متابعة؟`, 'رجوع'))) return;
      b.disabled = true;
      try{ const j = await api('admin', { method:'POST', body:{ op:'snap-restore', index:x.i } }); toast(`✓ رجع الموقع لنسخة ${new Date(j.at).toLocaleString(DLOC)}`); setTimeout(() => location.reload(), 900); }
      catch(e){ b.disabled = false; toast('تعذر: ' + e.message); }
    });
  };
  $('#snap-now').onclick = async () => { try{ await api('admin', { method:'POST', body:{ op:'snap-now' } }); toast('✓ انحفظت نسخة'); load(); }catch(e){ toast(e.message); } };
  load();
};

// a new version of the site was published: reload on return to the tab, or offer it
const APP_V = 'f8fa3ca269';
let verSeen = false;
async function checkVer(){
  if (APP_V.startsWith('__')) return;   // not a built copy
  let v = ''; try{ v = (await (await fetch('/version.txt?t=' + Date.now(), { cache:'no-store' })).text()).trim(); }catch(e){ return; }
  if (!/^[0-9a-f]{6,16}$/.test(v) || v === APP_V) return;
  const busy = $('.show') || ['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement || {}).tagName) || ($('#ai-panel') && $('#ai-panel').classList.contains('open'));
  if (!busy && document.visibilityState === 'visible' && verSeen) { location.reload(); return; }
  verSeen = true;
  if ($('#ver-bar')) return;
  document.body.insertAdjacentHTML('beforeend', '<button id="ver-bar" style="position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:9999;padding:10px 18px;border-radius:22px;border:0;background:#e0b13a;color:#1a1400;font:700 15px Tajawal,sans-serif;box-shadow:0 6px 20px #0006;cursor:pointer">🔄 فيه تحديث جديد للموقع — اضغط للتحديث</button>');
  $('#ver-bar').onclick = () => location.reload();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVer(); });
setInterval(checkVer, 3 * 60e3); setTimeout(checkVer, 15e3);

/* ================= 🆕 كلمة مرور مؤقتة + من فعّل التنبيهات + إنهاء الموسم + متابعة لاعب + بطل التوقعات + بطاقة اللاعب ================= */
// members: change the password (required after a temporary one from the admin)
function passDialog(forced){
  const sh = sheet2(`<h2 style="margin:0 0 4px;text-align:center">🔑 ${forced ? 'اختر كلمة مرور جديدة' : 'تغيير كلمة المرور'}</h2>
    ${forced ? '<p class="note" style="text-align:center;margin-top:0">دخلت بكلمة مؤقتة من الإدارة — اختر كلمة خاصة فيك.</p>' : ''}
    <div class="fld"><label>${forced ? 'الكلمة المؤقتة' : 'كلمة المرور الحالية'}</label><input type="password" id="pw-o" autocomplete="current-password"></div>
    <div class="fld" style="margin-top:8px"><label>الكلمة الجديدة (6 أحرف أو أكثر)</label><input type="password" id="pw-n" autocomplete="new-password"></div>
    <p class="note" id="pw-msg" style="text-align:center"></p><div class="acts"><button class="btn gold" id="pw-ok">💾 حفظ</button><button class="btn" data-close>${forced ? 'بعدين' : 'إلغاء'}</button></div>`);
  $('#pw-ok', sh).onclick = async () => { const o = $('#pw-o', sh).value, n = $('#pw-n', sh).value, msg = (t) => { $('#pw-msg', sh).textContent = t; };
    if (n.length < 6) return msg('الكلمة الجديدة 6 أحرف أو أكثر'); if (n === o) return msg('اختر كلمة غير المؤقتة');
    try{ await api('auth', { method:'POST', body:{ op:'upass', old:o, pass:n }, noLogout:true }); closeSheet2(); toast('✓ تم تغيير كلمة المرور'); }
    catch(e){ msg(e.status === 401 ? 'الكلمة الحالية غير صحيحة' : e.status === 429 ? 'محاولات كثيرة — انتظر 10 دقائق' : 'تعذر الحفظ: ' + e.message); } };
}
function userMenu(){
  const sh = sheet2(`<h2 style="margin:0 0 10px;text-align:center">👤 ${esc(S.user.name)}</h2><div class="acts" style="flex-direction:column;gap:8px"><button class="btn" id="um-pw">🔑 تغيير كلمة المرور</button><button class="btn" id="um-out">🚪 خروج</button><button class="btn" data-close>إغلاق</button></div>`);
  $('#um-pw', sh).onclick = () => passDialog(false); $('#um-out', sh).onclick = () => { closeSheet2(); logout(); };
}
$('#auth-btn').onclick = () => S.user ? userMenu() : S.role ? logout() : loginDialog();
// the admin gives a member a temporary password
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-pw]'); if (!b) return;
  if (!(await confirmBox('كلمة مرور مؤقتة', 'تطلع كلمة مؤقتة تعطيها للعضو، وكلمته القديمة ما تعود تشتغل. بعد ما يدخل يختار كلمة جديدة.', 'إنشاء'))) return;
  try{ const j = await api('admin', { method:'POST', body:{ op:'uacc', id:b.dataset.pw, st:'reset' } });
    sheet2(`<div style="text-align:center"><h2 style="margin:0 0 6px">🔑 الكلمة المؤقتة</h2><p class="note">أعطها للعضو (تظهر مرة وحدة):</p>
      <div style="font:700 1.3rem 'Chakra Petch',monospace;direction:ltr;margin:8px 0">اسم المستخدم: ${esc(j.user)}<br>الكلمة: <span style="color:#e0b13a">${esc(j.temp)}</span></div>
      <p class="note">أول ما يدخل بيطلب منه يختار كلمة جديدة.</p><div class="acts"><button class="btn" data-close>تم</button></div></div>`); }
  catch(err){ toast('تعذر: ' + err.message); }
});

// admin extras: who has notifications, closing the season
const _vAdminE = vAdmin;
vAdmin = async function(){
  await _vAdminE();
  const view = $('#view'); if (!view || S.tab !== 'admin' || !can('manager')) return;
  if (!$('#pst-box')){
    view.insertAdjacentHTML('beforeend', `<div class="card-box" id="pst-box"><h4>📱 مين مفعّل التنبيهات</h4><p class="note" style="margin-top:0">التذكيرات (المزاد، التشكيلة، الأهداف) توصل بس للأجهزة اللي ضغطت «🔔 فعّل التنبيهات». الفريق لازم يفعّلها وهو داخل بحساب الفريق.</p><div id="pst" class="raw">جاري التحميل...</div></div>`);
    try{ const j = await api('push?stats=1&site=' + encodeURIComponent(S.site));
      $('#pst').innerHTML = `<div><span>كل الأجهزة</span><b>${j.all}</b></div><div><span>الإدارة</span><b>${j.staff}</b></div>` + Object.entries(j.teams).map(([t, n]) => `<div><span>${logo(t)} ${esc(t)}</span><b>${n ? n + ' جهاز' : '⚠️ ولا جهاز'}</b></div>`).join(''); }
    catch(e){ $('#pst').textContent = 'تعذر التحميل: ' + e.message; }
  }
  if (can('admin') && !$('#se-box')){
    const st = standings(), ch = st[0] && st[0].p ? st[0] : null, cur = (S.cfg && S.cfg.seasonName) || '2026', nx = /^\d+$/.test(cur) ? String(+cur + 1) : '';
    view.insertAdjacentHTML('beforeend', `<div class="card-box" id="se-box" style="border-color:#e0b13a"><h4>🏁 إنهاء الموسم ${esc(cur)}</h4>
      <p class="note" style="margin-top:0">يتسجل البطل (${ch ? `<b>${esc(ch.team)}</b>${eco().on ? ' — ' + money(ch.bal) : ''}` : 'ما فيه مباريات بعد'}) والترتيب النهائي في «الترتيب ← أبطال المواسم»، ويتحفظ الموسم كامل. بعدها تبدأ الأرصدة من جديد، وتنمسح المباريات والانتقالات والمزادات والمهام والمواعيد اللي فاتت. الفرق واللاعبين والحسابات تبقى. تنحفظ نسخة قبلها فتقدر تتراجع من «النسخ المحفوظة على السيرفر».</p>
      <div class="row"><input id="se-n" value="${esc(nx)}" placeholder="اسم الموسم الجديد (مثل 2027)" maxlength="30" style="flex:1;min-width:160px"><button class="btn gold" id="se-ok">🏁 إنهاء الموسم</button></div></div>`);
    $('#se-ok').onclick = async () => {
      const n = $('#se-n').value.trim(); if (!n){ toast('اكتب اسم الموسم الجديد'); return; }
      const sh = sheet2(`<h2 style="margin:0 0 6px">🏁 إنهاء الموسم ${esc(cur)}</h2><p class="note">البطل: <b>${esc(ch ? ch.team : '—')}</b>. يبدأ موسم ${esc(n)} من الصفر. للتأكيد اكتب <b>إنهاء</b>:</p><input id="se-c" style="width:100%"><div class="acts"><button class="btn gold" id="se-go">تأكيد</button><button class="btn" data-close>إلغاء</button></div>`);
      $('#se-go', sh).onclick = async () => { if ($('#se-c', sh).value.trim() !== 'إنهاء'){ toast('اكتب كلمة «إنهاء» للتأكيد'); return; }
        $('#se-go', sh).disabled = true;
        try{ const j = await api('admin', { method:'POST', body:{ op:'season-end', site:S.site, name:n } }); closeSheet2(); toast(`🏆 انتهى موسم ${j.name}${j.champion ? ' — البطل ' + j.champion : ''}. بدأ موسم ${j.next}`, 6000); setTimeout(() => location.reload(), 1500); }
        catch(e){ $('#se-go', sh).disabled = false; toast('تعذر: ' + e.message); } };
    };
  }
};
// past champions under the standings
const _vTableE = vTable;
vTable = function(){
  _vTableE.apply(this, arguments);
  const L = ((S.cfg && S.cfg.seasons) || []).slice().reverse(); if (!L.length) return;
  $('#view').insertAdjacentHTML('beforeend', `<div class="sec-title" style="margin-top:20px"><h2>🏆 أبطال المواسم السابقة</h2></div>` + L.map(s => `<details class="card-box" style="margin-bottom:8px"><summary style="cursor:pointer"><b>موسم ${esc(s.name)}</b> — 🏆 ${esc(s.champion || '—')}</summary>
    <div class="tblwrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>#</th><th style="text-align:right">الفريق</th><th>لعب</th><th>فوز</th><th>تعادل</th><th>خسارة</th><th>النقاط</th>${s.table.some(r => r.bal != null) ? '<th>💰 الرصيد</th>' : ''}</tr></thead><tbody>
    ${s.table.map((r, i) => `<tr><td>${i ? i + 1 : '🏆'}</td><td class="nm"><div>${logo(r.team)}${esc(r.team)}</div></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.pts}</td>${r.bal != null ? `<td dir="ltr">${money(r.bal)}</td>` : ''}</tr>`).join('')}</tbody></table></div></details>`).join(''));
};

// follow a player and download his card, from the player page
const FKEY = 'mlog-follow', follows = () => { try{ return JSON.parse(localStorage.getItem(FKEY) || '[]'); }catch(e){ return []; } };
async function pushSub(){
  const reg = await navigator.serviceWorker.register('/push-sw.js'); await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription(); if (sub) return sub;
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('perm');
  return reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:u8((await api('push')).key) });
}
async function toggleFollow(name, b){
  const k = S.site + '|' + name, on = follows().includes(k);
  b.disabled = true;
  try{ const sub = await pushSub();
    await api('push', { method:'POST', body:{ site:S.site, sub:sub.toJSON(), [on ? 'unfollow' : 'follow']:name } });
    const L = follows().filter(x => x !== k); if (!on) L.push(k); localStorage.setItem(FKEY, JSON.stringify(L));
    toast(on ? '🔕 وقفت متابعة ' + name : `🔔 تمام! يجيك تنبيه إذا ${name} سجّل هدف أو أخذ كرت`, 4500); }
  catch(e){ toast(e.message === 'perm' ? 'لازم تسمح بالإشعارات من إعدادات المتصفح' : /iphone|ipad/i.test(navigator.userAgent) ? 'على الآيفون: أضف الموقع للشاشة الرئيسية أولًا ثم تابع اللاعب منه' : 'تعذر: ' + e.message, 5000); }
  finally{ b.disabled = false; b.textContent = follows().includes(k) ? '🔔 متابَع — إيقاف' : '🔔 تابع اللاعب'; }
}
async function playerCard(name, team, b){
  const keep = { tpl:S.tpl, fmt:S.fmt }, sel = document.createElement('select');
  sel.id = 'd-pl'; sel.hidden = true; sel.innerHTML = `<option value="${esc(team + '|' + name)}" selected></option>`; document.body.prepend(sel);
  b.disabled = true;
  try{ try{ dzInit(); }catch(e){}
    S.tpl = 'player'; S.fmt = 'story'; const c = document.createElement('canvas'); await drawBody(c);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')), f = new File([blob], 'murtqa-player.png', { type:'image/png' });
    if (navigator.canShare && navigator.canShare({ files:[f] })) { try{ await navigator.share({ files:[f], title:'دوري مرتقى' }); return; }catch(e){ if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'murtqa-player.png'; a.click(); }
  catch(e){ toast('تعذر تجهيز البطاقة: ' + e.message); }
  finally{ sel.remove(); S.tpl = keep.tpl; S.fmt = keep.fmt; b.disabled = false; }
}
const _openPlayerE = openPlayer;
openPlayer = function(name, team){
  _openPlayerE.apply(this, arguments);
  const row = $('#sheet2 [data-close]') && $('#sheet2 [data-close]').parentElement; if (!row || !name) return;
  row.insertAdjacentHTML('afterbegin', `<button class="btn teal" id="pl-card">🖼️ بطاقة اللاعب</button>${pushOK() && S.site ? `<button class="btn" id="pl-fol">${follows().includes(S.site + '|' + name) ? '🔔 متابَع — إيقاف' : '🔔 تابع اللاعب'}</button>` : ''}`);
  $('#pl-card').onclick = (e) => playerCard(name, team, e.currentTarget);
  const f = $('#pl-fol'); if (f) f.onclick = () => toggleFollow(name, f);
};

/* ================= 🩺 فحص النظام + سجل النشاط بلغة مفهومة ================= */
function agoTxt(t){
  const s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
  const ar = (n, one, two, few) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + one;
  if (s < 60) return 'الحين'; if (s < 3600) return 'قبل ' + ar(Math.round(s / 60), 'دقيقة', 'دقيقتين', 'دقائق'); if (s < 86400) return 'قبل ' + ar(Math.round(s / 3600), 'ساعة', 'ساعتين', 'ساعات');
  if (s < 7 * 86400) return 'قبل ' + ar(Math.round(s / 86400), 'يوم', 'يومين', 'أيام'); return new Date(t).toLocaleDateString(DLOC, { day:'numeric', month:'long' });
}
const AUD_ACT = { login:'دخل', 'edit-match':'عدّل مباراة', 'add-match':'أضاف مباراة', 'delete-match':'حذف مباراة', 'edit-config':'عدّل', 'edit-fixtures':'عدّل المواعيد', 'set-code':'غيّر رمز دخول', backup:'نسخة احتياطية', restore:'رجّع نسخة', 'restore-match':'استرجع مباراة محذوفة', signup:'طلب حساب جديد', 'member-account':'حسابات الأعضاء', 'team-account':'حسابات الفرق', 'season-end':'أنهى الموسم' };
const AUD_TX = [
  [/^teams\/players$/, 'الفرق واللاعبين'], [/^balance settings$/, 'نظام الأرصدة'], [/^tv screen settings$/, 'إعدادات الشاشة'], [/^close vote$/, 'أغلق التصويت'], [/^best player$/, 'أفضل لاعب'],
  [/^points$/, 'نظام النقاط'], [/^photos visibility$/, 'إظهار الصور'], [/^players without team$/, 'اللاعبين بدون فريق'], [/^player prices$/, 'أسعار اللاعبين'],
  [/^match settings: (\d+) min$/, 'إعدادات المباراة (الشوط $1 دقيقة)'], [/^add player (.+)$/, 'أضاف اللاعب $1'], [/^cancel transfer (.+)$/, 'ألغى انتقال $1'], [/^transfer (.+): (.+) > (.+)$/, 'انتقال $1 من $2 إلى $3'],
  [/^approve auction (.+)$/, 'اعتمد مزاد $1'], [/^reject auction request$/, 'رفض طلب مزاد'], [/^cancel auction$/, 'ألغى مزاد'], [/^delete balance edit (.+)$/, 'حذف تعديل رصيد $1'], [/^delete keep (.+)$/, 'حذف احتفاظ $1'],
  [/^photos (.+): (\d+)$/, 'صور $1 ($2)'], [/^best from vote(.*)$/, 'رجل المباراة من تصويت الجمهور$1'], [/^copy teams from .*$/, 'نسخ الفرق'], [/^custom lineup (.*)$/, 'تشكيلة مخصصة $1'],
  [/^(\d+) fixtures$/, '$1 موعد'], [/^team account$/, 'بحساب الفريق'], [/^from match-scoreboard\d+$|^log site$/, ''], [/^accept (.+)$/, 'وافق على $1'], [/^reject (.+)$/, 'رفض $1'], [/^delete (.+)$/, 'حذف $1'],
  [/^temporary password (.+)$/, 'كلمة مؤقتة لـ $1'], [/^add (.+)$/, 'أضاف حساب لفريق $1'], [/^server copy of (\S+) \((\d+) matches\)$/, 'نسخة على السيرفر ($2 مباراة)'], [/^server copy$/, 'نسخة على السيرفر'], [/^(\d+) matches$/, '$1 مباراة'],
  [/^manager( \(cleared\))?$/, 'إدارة الدوري'], [/^operator( \(cleared\))?$/, 'مشغّل المباريات'], [/^admin( \(cleared\))?$/, 'مسؤول النظام الإضافي'], [/^(.+) → (.+) \(champion (.+)\)$/, 'موسم $1 ← $2 (البطل $3)'],
];
function auditLine(x){
  const role = String(x.role || ''), parts = role.split('|');
  const who = role.startsWith('team|') ? '🛡️ فريق ' + esc(parts[2] || '') : role.startsWith('user|') ? '👤 عضو' : role === 'auto' ? '⚙️ النظام' : role === 'visitor' ? '👥 زائر' : '👤 ' + esc(ROLE_NAME[role] || role);
  let act = String(x.action || ''), detail = String(x.detail || '').replace(/^match-scoreboard\d+:\s*/, '').replace(/^match-scoreboard\d+$/, '');
  let m;
  if ((m = /^bid (.+) (\d+)$/.exec(act))) return { who, what:'زاود على ' + m[1], detail: Number(m[2]).toLocaleString('en-US') };
  if ((m = /^auction-auto (.+)$/.exec(act))) return { who, what:'انتهى مزاد ' + m[1] + ' تلقائيًا', detail:'' };
  for (const [re, to] of AUD_TX) if (re.test(detail)) { detail = detail.replace(re, to); break; }
  if (/(cleared)/.test(String(x.detail)) && act === 'set-code') act = 'ألغى رمز دخول';
  return { who, what: AUD_ACT[act] || act, detail };
}
// system check
const _vAdminH = vAdmin;
vAdmin = async function(){
  await _vAdminH();
  const view = $('#view'); if (!view || S.tab !== 'admin' || !can('admin') || $('#hc-box')) return;
  view.insertAdjacentHTML('afterbegin', `<div class="card-box" id="hc-box"><h4>🩺 فحص النظام</h4><p class="note" style="margin-top:0">يفحص التنبيهات والنسخ والمساعد والرموز والحسابات والبيانات، ويقولك وش يحتاج انتباه.</p><div class="row"><button class="btn teal" id="hc-go">🩺 افحص الحين</button></div><div id="hc-out" style="margin-top:8px"></div></div>`);
  $('#hc-go').onclick = async () => {
    const b = $('#hc-go'); b.disabled = true; $('#hc-out').innerHTML = '<p class="note">جاري الفحص...</p>';
    try{ const L = (await api('admin?what=health&site=' + encodeURIComponent(S.site))).checks || [], bad = L.filter(c => !c.ok).length;
      $('#hc-out').innerHTML = `<p style="margin:4px 0 8px;font-weight:800">${bad ? `⚠️ ${bad} ${bad > 2 ? 'أشياء تحتاج' : 'شيء يحتاج'} انتباه` : '✅ كل شيء سليم'}</p><div class="raw">` + L.sort((a, c) => (a.ok ? 1 : 0) - (c.ok ? 1 : 0)).map(c => `<div><span>${c.ok ? '✅' : '⚠️'} <b>${esc(c.t)}</b></span><span style="text-align:left;max-width:65%">${esc(c.d)}</span></div>`).join('') + '</div>'; }
    catch(e){ $('#hc-out').innerHTML = '<p class="note">تعذر الفحص: ' + esc(e.message) + '</p>'; }
    finally{ b.disabled = false; }
  };
};

/* ================= /حسابات الأعضاء ================= */
})();

