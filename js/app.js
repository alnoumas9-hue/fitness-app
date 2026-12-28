/* App shell, exercise pages, guided workout, tracking. */
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], main = $('#main');
const ORDER = DAYS.flatMap(d => d.ex), num = x => Number.isFinite(+x) ? +x : 0;

/* ---------- state ---------- */
const KEY = 'fiveday.v1';
let S = { lang: 'ar', sessions: [], active: null, gone: {}, goal: 5 };
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.sessions) S = { ...S, ...o }; } catch {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
/* cloud copy: one private document per finished workout, merged by id */
let col = null, sync = 'local';
const push = async s => { if (!col) return; try { await col.doc(s.id).set(JSON.parse(JSON.stringify(s))); } catch { sync = 'error'; } };
const cloud = async () => {
  if (!window.claude?.use) return;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
    const c = db.collection('data/users/' + id), snap = await c.get(); const have = {}; col = c;
    snap.docs.forEach(d => { const x = d.data(); have[d.id] = 1; if (x.deleted) { S.gone[d.id] = 1; S.sessions = S.sessions.filter(s => s.id !== d.id); } else if (S.gone[d.id]) push({ id: d.id, deleted: true }); else if (!S.sessions.some(s => s.id === d.id)) S.sessions.push(JSON.parse(JSON.stringify(x))); });
    S.sessions.sort((a, b) => a.start - b.start); if (!snap.metadata?.fromCache) S.sessions.forEach(s => have[s.id] || push(s)); sync = 'cloud'; persist();
    if (['home', 'today', 'progress'].includes(route())) draw(true);
  } catch { sync = 'error'; }
};

/* ---------- text ---------- */
const L = () => S.lang === 'ar' ? 1 : 0, t = a => a[L()], W = {
  brand: ['Five-day strength', 'برنامج الخمسة أيام'], home: ['Home', 'الرئيسية'], today: ['Workout', 'التمرين'], library: ['Library', 'المكتبة'], progress: ['Progress', 'التقدّم'],
  start: ['Start workout', 'ابدأ التمرين'], resume: ['Resume workout', 'أكمل التمرين'], day: ['Day', 'اليوم'], next: ['Next up', 'التالي في برنامجك'], exs: ['exercises', 'تمارين'], about: ['about', 'نحو'], min: ['min', 'دقيقة'],
  search: ['Search exercises or muscles', 'ابحث عن تمرين أو عضلة'], all: ['All', 'الكل'], none: ['No exercise matches. Try another word or category.', 'لا يوجد تمرين مطابق. جرّب كلمة أو فئة أخرى.'],
  lvl: ['Difficulty', 'المستوى'], l1: ['Beginner', 'مبتدئ'], l2: ['Intermediate', 'متوسط'], l3: ['Advanced', 'متقدم'], sets: ['Sets × reps', 'المجموعات × التكرارات'], rest: ['Rest', 'الراحة'], sec: ['sec', 'ث'], equip: ['Equipment', 'المعدات'],
  prim: ['Primary muscles', 'العضلات الأساسية'], secd: ['Secondary muscles', 'العضلات المساعدة'], idle: ['Not targeted', 'غير مستهدفة'],
  anat: ['Muscles at work', 'العضلات العاملة'], tapm: ['Tap any muscle on the body to see its name and what it does.', 'اضغط على أي عضلة في الجسم لمعرفة اسمها ووظيفتها.'], front: ['Front', 'أمام'], rear: ['Rear', 'خلف'], side: ['Side', 'جانب'], best: ['3D', '3D'],
  pos: ['Starting position', 'وضعية البداية'], how: ['Step by step', 'خطوات الأداء'], breath: ['Breathing', 'التنفس'], rom: ['Range of motion', 'مدى الحركة'], tempo: ['Tempo', 'إيقاع الحركة'],
  lower: ['Lower', 'إنزال'], pause: ['Pause', 'توقف'], lift: ['Lift', 'رفع'], squeeze: ['Squeeze', 'عصر'], bad: ['Common mistakes and fixes', 'أخطاء شائعة وتصحيحها'], safe: ['Safety', 'السلامة'], alt: ['Alternatives', 'تمارين بديلة'], prog: ['How to progress', 'التدرّج في الحمل'],
  play: ['Play', 'تشغيل'], stop: ['Pause', 'إيقاف مؤقت'], replay: ['Replay', 'إعادة'], full: ['Full screen', 'ملء الشاشة'], exit: ['Exit full screen', 'إنهاء ملء الشاشة'], speed: ['Speed', 'السرعة'], scrub: ['Position in the repetition', 'الموضع في التكرار'],
  load: ['Loading the 3D anatomy model', 'جارٍ تحميل المجسم التشريحي'], fail: ['The 3D demonstration could not start on this device. The instructions below still work.', 'تعذّر تشغيل العرض ثلاثي الأبعاد على هذا الجهاز. الشرح أدناه متاح.'], retry: ['Try again', 'أعد المحاولة'],
  rw: ['Recommended today', 'المقترح لك اليوم'], prev: ['Last time', 'المرة السابقة'], first: ['First time logging this. Start light and finish each set with 2 to 3 reps left.', 'أول مرة تسجل هذا التمرين. ابدأ بوزن خفيف وأنهِ كل مجموعة وفي طاقتك 2–3 تكرارات.'],
  up: ['You hit the top of the rep range last time, so the weight goes up.', 'أكملت أعلى التكرارات في المرة السابقة، لذا زاد الوزن.'], same: ['Keep this weight and add reps.', 'حافظ على هذا الوزن وزد التكرارات.'], down: ['Last time fell short of the rep range, so the weight comes down a step.', 'لم تصل إلى الحد الأدنى من التكرارات في المرة السابقة، لذا خُفّف الوزن درجة.'],
  kg: ['kg', 'كغ'], reps: ['reps', 'تكرار'], set: ['Set', 'مجموعة'], done: ['Complete set', 'إكمال المجموعة'], undo: ['Undo set', 'إلغاء المجموعة'], addset: ['Add a set', 'أضف مجموعة'], delset: ['Remove last set', 'احذف آخر مجموعة'],
  nextex: ['Next exercise', 'التمرين التالي'], prevex: ['Previous', 'السابق'], fin: ['Finish workout', 'إنهاء التمرين'], leave: ['Discard workout', 'تجاهل التمرين'], sure: ['Tap again to discard', 'اضغط مرة أخرى للتجاهل'], details: ['Full exercise page', 'صفحة التمرين الكاملة'],
  resting: ['Rest', 'راحة'], go: ['Go: next set', 'ابدأ المجموعة التالية'], goex: ['Go: next exercise', 'انتقل إلى التمرين التالي'], skip: ['Skip', 'تخطَّ'], close: ['Close', 'إغلاق'],
  ld_bar: ['Total weight, including a 20 kg bar', 'الوزن الكلي مع بار 20 كغ'], ld_db: ['Weight of each dumbbell', 'وزن كل دمبل'], ld_side: ['Weight on each side', 'الوزن في كل جهة'], ld_stack: ['Weight on the machine', 'وزن الجهاز'], ld_plates: ['Weight of the plates added', 'وزن الأقراص المضافة'], ld_body: ['Added weight; 0 is body weight only', 'الوزن المضاف، و0 يعني وزن الجسم فقط'],
  body: ['Body weight', 'وزن الجسم'], sum: ['Workout saved', 'حُفظ التمرين'], sessions: ['workouts', 'تمارين مسجلة'], week: ['in the last 7 days', 'في آخر 7 أيام'], tset: ['sets completed', 'مجموعات مكتملة'], hist: ['Workout history', 'سجل التمارين'], del: ['Delete this workout', 'احذف هذا التمرين'], delsure: ['Tap again to delete', 'اضغط مرة أخرى للحذف'],
  empty: ['Your finished workouts will appear here with every set you logged.', 'ستظهر هنا تمارينك المكتملة مع كل مجموعة سجّلتها.'], trend: ['Heaviest set by workout', 'أثقل مجموعة في كل تمرين'], trend1: ['Log this exercise twice to see a trend.', 'سجّل هذا التمرين مرتين لعرض المنحنى.'], nosets: ['Complete at least one set before finishing.', 'أكمل مجموعة واحدة على الأقل قبل الإنهاء.'],
  prov: ['Demonstration: purpose-built 3D animation for this exercise. Joint angles, hand and foot contact and equipment position are checked by automated tests. It has not been reviewed by a certified coach. Body model derived from BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International.', 'العرض: رسم ثلاثي الأبعاد مصمم خصيصًا لهذا التمرين. فُحصت زوايا المفاصل وتلامس اليدين والقدمين وموضع الأجهزة باختبارات آلية، ولم يراجعه مدرب معتمد. مجسم الجسم مشتق من BodyParts3D، © The Database Center for Life Science، برخصة CC Attribution 4.0 International.'],
  med: ['General training guidance, not medical advice. Stop if you feel sharp pain, dizziness or chest pain.', 'إرشادات تدريبية عامة وليست نصيحة طبية. توقف عند الشعور بألم حاد أو دوخة أو ألم في الصدر.'], deep: ['Deep muscle: hidden under others on the model.', 'عضلة عميقة: تخفيها عضلات أخرى في المجسم.'], notused: ['Not a main target in this exercise.', 'ليست هدفًا رئيسيًا في هذا التمرين.'], other: ['Bone, tendon or skin', 'عظم أو وتر أو جلد']
};
const w = k => t(W[k]), nm = e => t(e.n), bdi = s => `<bdi>${s}</bdi>`, range = r => `<bdi dir="ltr">${r[0]}–${r[1]}</bdi>`;
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const img = id => `<img src="assets/thumbs/${id}.jpg" alt="" loading="lazy" width="320" height="320">`;
const say = s => { $('#live').textContent = s; };
const kg = (x, e) => e.ld === 'body' && !x ? w('body') : `${bdi(+num(x).toFixed(2))} ${w('kg')}`;
const date = ms => new Date(ms).toLocaleDateString(S.lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/* ---------- history and recommendation ---------- */
const lastOf = id => { for (let i = S.sessions.length - 1; i >= 0; i--) { const s = S.sessions[i].sets?.[id]; if (s && s.length) return { at: S.sessions[i].start, sets: s }; } return null; };
const advise = id => {
  const e = EX[id], l = lastOf(id); if (!l) return { w: e.w0, why: 'first' };
  const top = Math.max(...l.sets.map(s => num(s.w))), work = l.sets.filter(s => num(s.w) >= top);
  if (work.length >= e.sets && work.every(s => num(s.r) >= e.reps[1])) return { w: top + e.inc, why: 'up' };
  if (top > 0 && work.every(s => num(s.r) < e.reps[0] - 1)) return { w: Math.max(0, top - e.inc), why: 'down' };
  return { w: top, why: 'same' };
};
const nextDay = () => S.sessions.length ? (num(S.sessions[S.sessions.length - 1].day) + 1) % 5 : 0;

/* ---------- weekly tracker and milestones: always worked out from the saved workouts ---------- */
Object.assign(W, {
  hi0: ['Good morning', 'صباح الخير'], hi1: ['Good evening', 'مساء الخير'], wel: ['Your first workout is ready.', 'أول تمرين لك جاهز.'], upnext: ['Up next', 'تمرينك القادم'], wip: ['Workout in progress', 'لديك تمرين لم يكتمل'],
  thisweek: ['This week', 'هذا الأسبوع'], goal: ['Weekly goal', 'هدفك الأسبوعي'], days: ['days', 'أيام'], less: ['Lower the goal', 'قلّل الهدف'], more: ['Raise the goal', 'زد الهدف'], hit: ['Goal reached. Well done.', 'حققت هدف الأسبوع، أحسنت.'], left: ['Days left to reach your goal', 'الأيام المتبقية لتحقيق هدفك'], streak: ['Weeks in a row on goal', 'أسابيع متتالية حققت فيها الهدف'],
  miles: ['Milestones', 'الإنجازات'], nextm: ['Next milestone', 'الإنجاز القادم'], allm: ['You have reached every milestone.', 'حققت كل الإنجازات.'], got: ['Reached', 'تحقق'], newm: ['New milestone', 'إنجاز جديد'], bravo: ['Well done, you finished', 'أحسنت، أنهيت'], total: ['Workouts completed', 'التمارين المكتملة'], trained: ['Trained', 'تمرّنت'], nott: ['No workout', 'بلا تمرين']
});
const midnight = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const weekOf = (ms, off = 0) => { const d = midnight(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay() + off * 7).getTime(); };
const goalOf = () => Math.min(7, Math.max(1, Math.round(num(S.goal)) || 5));
const weekDays = (list, wk) => new Set(list.filter(s => weekOf(num(s.start)) === wk).map(s => new Date(num(s.start)).getDay()));
const streak = list => { let n = 0, i = weekDays(list, weekOf(Date.now())).size >= goalOf() ? 0 : -1; while (weekDays(list, weekOf(Date.now(), i)).size >= goalOf()) { n++; i--; } return n; };
const OWNER = 'Waleed Alnoumas'; /* name shown in the greeting */
const MILES = [[1, 'First workout', 'أول تمرين'], [5, '5 workouts', '5 تمارين'], [10, '10 workouts', '10 تمارين'], [25, '25 workouts', '25 تمرينًا'], [50, '50 workouts', '50 تمرينًا'], [100, '100 workouts', '100 تمرين'], [200, '200 workouts', '200 تمرين']];
const miles = list => {
  const out = MILES.map(m => ({ n: [m[1], m[2]], have: Math.min(list.length, m[0]), need: m[0], at: list[m[0] - 1]?.start }));
  const seenD = new Set(); let full = 0, sets = 0; const setAt = {}; for (const s of list) { seenD.add(num(s.day)); if (seenD.size === 5 && !full) full = s.start; sets += Object.values(s.sets).reduce((a, x) => a + x.length, 0); for (const k of [100, 500, 1000]) if (sets >= k && !setAt[k]) setAt[k] = s.start; }
  out.splice(2, 0, { n: ['All 5 programme days', 'أيام البرنامج الخمسة كلها'], have: seenD.size, need: 5, at: full });
  [[100, '100 sets', '100 مجموعة'], [500, '500 sets', '500 مجموعة'], [1000, '1000 sets', '1000 مجموعة']].forEach(([k, en, ar]) => out.push({ n: [en, ar], have: Math.min(sets, k), need: k, at: setAt[k] }));
  return out.map(m => ({ ...m, ok: m.have >= m.need }));
};

/* ---------- 3D stage ---------- */
const stage = document.createElement('div'); stage.className = 'stage'; stage.dir = 'ltr';
const ico = { play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>', replay: '<svg viewBox="0 0 24 24"><path d="M12 5V1L6 6l6 5V7a5.5 5.5 0 1 1-5.5 5.5h-2A7.5 7.5 0 1 0 12 5z"/></svg>', full: '<svg viewBox="0 0 24 24"><path d="M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z"/></svg>', check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l5 5L19 7.5"/></svg>' };
const anim = { id: null, playing: true, tm: 0, speed: 1, view: 'best', ready: false, failed: false };
window.Anim = anim;
stage.innerHTML = `<canvas id="gl"></canvas><div class="views"><div id="vw"></div><div><button id="fs" type="button">${ico.full}</button></div></div><div class="hud"><span id="hud" hidden></span></div>
<div class="ctl"><div class="r"><button id="pp" type="button"></button><button id="rp" type="button">${ico.replay}</button><span class="ph" id="ph"></span><button id="sl" type="button"></button></div><input id="sc" type="range" min="0" max="1000" value="0"></div><div class="msg" id="msg"></div>`;
$('#fs', stage).firstChild.setAttribute('style', 'width:22px;height:22px;fill:currentColor;display:block;margin:auto');
const q = s => $(s, stage);
const labelStage = () => {
  q('#vw').innerHTML = ['best', 'front', 'side', 'rear'].map(v => `<button type="button" data-v="${v}" aria-pressed="${anim.view === v}">${w(v)}</button>`).join('');
  q('#pp').innerHTML = anim.playing ? ico.pause : ico.play; q('#pp').setAttribute('aria-label', w(anim.playing ? 'stop' : 'play')); q('#rp').setAttribute('aria-label', w('replay')); q('#sc').setAttribute('aria-label', w('scrub'));
  q('#sl').textContent = anim.speed + '×'; q('#sl').setAttribute('aria-label', w('speed') + ' ' + anim.speed); q('#sl').setAttribute('aria-pressed', anim.speed !== 1); q('#fs').setAttribute('aria-label', w(stage.classList.contains('full') ? 'exit' : 'full'));
  if (!anim.ready) q('#msg').innerHTML = anim.failed ? `<p>${w('fail')}</p><button class="btn alt" id="again" type="button">${w('retry')}</button>` : `<p>${w('load')}</p><i></i>`;
};
/* one repetition as timed segments [label, seconds, from, to] */
const segs = id => { const e = EX[id], [lo, pa, li, sq] = e.tempo, first = Motions[id].first; const down = ['lower', Math.max(1, lo), 1, 0], up = ['lift', Math.max(1.2, li), 0, 1], a = [down, ['pause', Math.max(.35, pa), 0, 0], up, ['squeeze', Math.max(.35, sq), 1, 1]]; return first === 'ecc' ? a : [up, a[3], down, a[1]]; };
const at = (id, tm) => { const g = segs(id), tot = g.reduce((s, x) => s + x[1], 0); let u = ((tm % tot) + tot) % tot; for (const [k, d, a, b] of g) { if (u < d) { const f = u / d, s = f * f * f * (f * (f * 6 - 15) + 10); return { k, p: a + (b - a) * s, tot, vel: Math.abs(b - a) }; } u -= d; } return { k: g[0][0], p: g[0][2], tot, vel: 0 }; };
const mk = (id, k) => Object.fromEntries(EX[id][k].map(m => [m[0], 1]));
const setPrimary = (id, k) => { const o = mk(id, k); if (o.trap_mid && k === 's') o.rhomboid = o.rhomboid || 0; return o; };
const showEx = id => { if (anim.id !== id) { anim.id = id; anim.tm = 0; anim.playing = true; anim.view = 'best'; } if (anim.ready) { Engine.load(Motions[id], setPrimary(id, 'p'), setPrimary(id, 's')); size(); Engine.setView(anim.view, true); } labelStage(); };
const size = () => { const r = stage.getBoundingClientRect(); if (!r.width || !anim.ready) return; Engine.resize(Math.round(r.width), Math.round(r.height), Math.min(2, devicePixelRatio || 1)); };
let seen = true, last = 0, lastK = '';
const stageRO = new ResizeObserver(() => { if (!anim.ready || !stage.isConnected) return; size(); Engine.setView(anim.view, true); }); stageRO.observe(stage);
const stageIO = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }); stageIO.observe(stage);
const frame = now => {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (!anim.ready || !anim.id || !stage.isConnected || !seen || document.hidden) return;
  if (anim.playing) anim.tm += dt * anim.speed;
  const a = at(anim.id, anim.tm); anim.p = a.p; anim.k = a.k; Engine.pose(a.p); Engine.pulse(a.k === 'lift' ? 1 : a.k === 'squeeze' ? .8 : a.k === 'lower' ? .45 : .3); Engine.render();
  if (a.k + S.lang !== lastK) { lastK = a.k + S.lang; q('#ph').textContent = w(a.k); } if (document.activeElement !== q('#sc') || anim.playing) q('#sc').value = Math.round(((anim.tm % a.tot + a.tot) % a.tot) / a.tot * 1000);
};
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
let booting = null; const loaded = {};
const boot = () => booting ||= (async () => {
  anim.failed = false; labelStage(); const files = [['assets/three.min.js', 22], ['assets/body.js', 90], ['js/engine.js', 94], ['js/motions.js', 97]];
  try { for (const [f, pc] of files) { if (!loaded[f]) { await script(f); loaded[f] = 1; } q('#msg i')?.style.setProperty('--p', pc + '%'); }
    await new Promise(r => setTimeout(r, 30)); if (!window.BODY && !Engine.canvas) throw new Error('model'); if (!Engine.canvas) Engine.init(q('#gl')); anim.ready = true; q('#msg').hidden = true; q('#msg').style.display = 'none'; if (anim.id) showEx(anim.id); drawMap(); last = performance.now(); requestAnimationFrame(frame);
  } catch (e) { console.error(e); anim.failed = true; booting = null; labelStage(); drawMap(); }
})();
const setFull = on => { stage.classList.toggle('full', on); document.body.style.overflow = on ? 'hidden' : ''; if (on) stage.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); labelStage(); };
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && stage.classList.contains('full')) setFull(false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && stage.classList.contains('full')) setFull(false); });
stage.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.v) { anim.view = b.dataset.v; if (anim.ready) Engine.setView(anim.view); }
  if (b.id === 'pp') anim.playing = !anim.playing; if (b.id === 'rp') { anim.tm = 0; anim.playing = true; } if (b.id === 'sl') anim.speed = { 1: .5, .5: .25, .25: 1 }[anim.speed];
  if (b.id === 'fs') return setFull(!stage.classList.contains('full')); if (b.id === 'again') return boot(); labelStage();
});
q('#sc').addEventListener('input', e => { if (!anim.id || !anim.ready) return; anim.playing = false; anim.tm = e.target.value / 1000 * at(anim.id, 0).tot * .9999; labelStage(); });
/* orbit, pinch and tap on the model */
{ const c = q('#gl'), P = new Map(); let moved = 0, gap = 0;
  c.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; try { c.setPointerCapture(e.pointerId); } catch {} });
  c.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o || !anim.ready) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); const g = Engine.goal;
    if (P.size === 1) { g.th -= dx * .009; if (e.pointerType === 'mouse' || stage.classList.contains('full')) g.ph = Engine.clamp(g.ph - dy * .006, .35, 1.6); } else { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) g.d = Engine.clamp(g.d * gap / d, 1.2, 9); gap = d; }
    if (moved > 12 && anim.view) { anim.view = ''; labelStage(); } });
  const up = e => { const o = P.get(e.pointerId); P.delete(e.pointerId); gap = 0; if (e.type === 'pointerup' && o && moved < 8 && anim.ready) { const r = c.getBoundingClientRect(), g = Engine.pick((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); const h = q('#hud'); clearTimeout(h.tm); h.hidden = !g; if (g) { h.textContent = MUSCLES[g] ? t(MUSCLES[g]) : w('other'); h.dir = S.lang === 'ar' ? 'rtl' : 'ltr'; h.tm = setTimeout(() => h.hidden = true, 2600); if (route().startsWith('ex-') && MUSCLES[g]) pickMuscle(g); } } };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { if (!stage.classList.contains('full') || !anim.ready) return; e.preventDefault(); Engine.goal.d = Engine.clamp(Engine.goal.d * (1 + e.deltaY * .001), 1.2, 9); }, { passive: false });
}

/* ---------- anatomy map ---------- */
let sel = null;
const drawMap = () => { const c = $('#amap'); if (!c) return; const x = c.getContext('2d'); if (!anim.ready) return; const cssW = c.clientWidth || 340, k = Math.min(2, devicePixelRatio || 1); c.width = Math.round(cssW * k / 2) * 2; c.height = Math.round(c.width * .92); Engine.map(x, c.width, c.height, mk(anim.id, 'p'), mk(anim.id, 's'), sel); if (anim.id) { Engine.pose(at(anim.id, anim.tm).p); } };
const pickMuscle = g => {
  sel = g; const e = EX[anim.id], m = MUSCLES[g], r = e.p.find(x => x[0] === g) || e.s.find(x => x[0] === g), i = $('#mi'); if (!i) return;
  i.innerHTML = m ? `<b>${t(m)}</b><span class="mute">${S.lang === 'ar' ? m[0] : m[1]}</span><p>${S.lang === 'ar' ? m[3] : m[2]}</p><p>${r ? r[1 + L()] : `<span class="mute">${w('notused')}</span>`}</p>${m[4] ? `<p class="mute">${w('deep')}</p>` : ''}` : `<p>${w('other')}</p>`;
  $$('.mus button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === g)); drawMap();
};

/* ---------- views ---------- */
const exRow = (id, extra = '') => { const e = EX[id]; return `<a class="row" href="#ex-${id}">${img(id)}<span><b>${nm(e)}</b><small>${bdi(e.n[1 - L()])}</small></span><small>${bdi(e.sets)} × ${range(e.reps)}${extra}</small></a>`; };
const mins = d => Math.round(DAYS[d].ex.reduce((s, id) => s + EX[id].sets * (EX[id].rest + 45), 0) / 60 / 5) * 5;
let pickDay = null;
const V = {
  home() {
    const L0 = S.sessions, d = S.active ? S.active.day : nextDay(), D = DAYS[d], now = Date.now(), wk = weekOf(now), on = weekDays(L0, wk), g = goalOf(), M = miles(L0), nx = M.filter(m => !m.ok).sort((a, b) => b.have / b.need - a.have / a.need)[0], today = new Date(now).getDay(), dn = lib.done; lib.done = null;
    const dname = (i, f) => new Date(2023, 0, 1 + i).toLocaleDateString(S.lang === 'ar' ? 'ar' : 'en-GB', { weekday: f });
    main.innerHTML = `<section class="hero"><img src="assets/thumbs/${D.ex[0]}-hero.jpg" alt=""><div class="wrap"><div class="tx"><h1>${w(new Date(now).getHours() < 12 ? 'hi0' : 'hi1')}<span class="who"><bdi>${OWNER}</bdi></span></h1><p>${S.active ? w('wip') : L0.length ? w('upnext') : w('wel')}</p><p class="nxd">${w('day')} ${bdi(d + 1)}: ${t(D.t)}</p><button class="btn" id="go" type="button">${w(S.active ? 'resume' : 'start')}</button></div></div></section>
    <div class="wrap home">${dn ? `<section class="won" role="status"><h2>${w('bravo')} ${t(DAYS[dn.day].t)}</h2><p>${bdi(dn.sets)} ${w('tset')}${S.lang === 'ar' ? '، ' : ', '}${bdi(dn.min)} ${w('min')}</p>${dn.fresh.map(i => `<p class="fresh">${ico.check}<span>${w('newm')}: <b>${t(M[i].n)}</b></span></p>`).join('')}</section>` : ''}
    <section><h2>${w('thisweek')}</h2><ol class="wk">${[0, 1, 2, 3, 4, 5, 6].map(i => `<li class="${on.has(i) ? 'y' : ''} ${i === today ? 't' : ''}" aria-label="${dname(i, 'long')}: ${w(on.has(i) ? 'trained' : 'nott')}"><i>${on.has(i) ? ico.check : ''}</i><small>${dname(i, 'short')}</small></li>`).join('')}</ol>
    <div class="goal"><span>${w('goal')}</span><div class="step"><button type="button" data-g="-1" aria-label="${w('less')}">−</button><b id="gv">${g} ${S.lang === 'ar' && (g < 3) ? ['', 'يوم', 'يومان'][g].trim() : S.lang === 'en' && g === 1 ? 'day' : w('days')}</b><button type="button" data-g="1" aria-label="${w('more')}">+</button></div></div>
    <p class="mute">${on.size >= g ? w('hit') : `${w('left')}: ${bdi(g - on.size)}`}</p></section>
    <div class="nums two2"><div><b id="tot">${L0.length}</b><small>${w('total')}</small></div><div><b id="stk">${streak(L0)}</b><small>${w('streak')}</small></div></div>
    <section><h2>${w('miles')}</h2>${nx ? `<div class="nextm"><small class="mute">${w('nextm')}</small><b>${t(nx.n)}</b><div class="meter" role="progressbar" aria-label="${t(nx.n)}" aria-valuemin="0" aria-valuemax="${nx.need}" aria-valuenow="${nx.have}"><i style="width:${nx.have / nx.need * 100}%"></i></div><small class="mute"><bdi dir="ltr">${nx.have} / ${nx.need}</bdi></small></div>` : `<p>${w('allm')}</p>`}
    <ol class="miles">${M.map(m => `<li class="${m.ok ? 'y' : ''}"><i>${m.ok ? ico.check : ''}</i><span>${t(m.n)}</span><small>${m.ok ? `${w('got')} ${date(num(m.at))}` : `<bdi dir="ltr">${m.have} / ${m.need}</bdi>`}</small></li>`).join('')}</ol></section></div>`;
    $('#go').onclick = () => { if (!S.active) begin(d); location.hash = 'workout'; };
    $('.goal').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.g; S.goal = Math.min(7, Math.max(1, g + +k)); persist(); const y = scrollY; V.home(); scrollTo(0, y); $(`[data-g="${k}"]`).focus({ preventScroll: true }); };
  },
  today() {
    const d = S.active ? S.active.day : pickDay ?? nextDay(), D = DAYS[d];
    main.innerHTML = `<section class="hero">${`<img src="assets/thumbs/${D.ex[0]}-hero.jpg" alt="">`}<div class="wrap"><div class="tx"><p>${w('day')} ${bdi(d + 1)}</p><h1>${t(D.t)}</h1><p>${bdi(5)} ${w('exs')}، ${w('about')} ${bdi(mins(d))} ${w('min')}</p><button class="btn" id="go" type="button">${w(S.active ? 'resume' : 'start')}</button></div></div></section>
    <div class="wrap"><div class="days">${DAYS.map((x, i) => `<button class="day" type="button" data-d="${i}" aria-pressed="${i === d}" ${S.active && i !== d ? 'disabled' : ''}><b>${i + 1}</b><span><span>${t(x.t)}</span><small>${x.ex.length} ${w('exs')}</small></span></button>`).join('')}</div><h2>${t(D.t)}</h2><div class="rows">${D.ex.map(id => exRow(id)).join('')}</div><p class="note">${w('med')}</p></div>`.replace('،', S.lang === 'ar' ? '،' : ',');
    $('#go').onclick = () => { if (!S.active) begin(d); location.hash = 'workout'; }; $$('.day').forEach(b => b.onclick = () => { pickDay = +b.dataset.d; const y = scrollY; V.today(); scrollTo(0, y); });
  },
  library() {
    main.innerHTML = `<div class="wrap"><h1 style="padding-block:14px 16px">${w('library')}</h1><input class="search" id="find" type="search" placeholder="${w('search')}" aria-label="${w('search')}"><div class="chips" id="cats"></div><div class="grid" id="grid"></div></div>`;
    const f = $('#find'); f.value = lib.q; const norm = s => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064b-\u0652]/g, '');
    const paint = () => { $('#cats').innerHTML = [['', W.all], ...Object.entries(CATS)].map(([k, n]) => `<button type="button" class="chip" data-c="${k}" aria-pressed="${lib.c === k}">${t(n)}</button>`).join(''); const words = norm(lib.q).split(/\s+/).filter(Boolean);
      const hit = ORDER.filter(id => { const e = EX[id]; if (lib.c && !e.cat.includes(lib.c)) return false; const h = norm([...e.n, ...e.eq, ...e.cat.flatMap(c => CATS[c]), ...[...e.p, ...e.s].flatMap(m => MUSCLES[m[0]].slice(0, 2))].join(' ')); return words.every(x => h.includes(x)); }); if (lib.c) hit.sort((a, b) => EX[a].cat.indexOf(lib.c) - EX[b].cat.indexOf(lib.c));
      $('#grid').innerHTML = hit.map(id => { const e = EX[id]; return `<a class="card" href="#ex-${id}">${img(id)}<div><b>${nm(e)}</b><small>${bdi(e.n[1 - L()])}</small><small>${w('l' + e.lvl)}</small></div></a>`; }).join('') || `<p class="mute">${w('none')}</p>`; };
    f.oninput = () => { lib.q = f.value; paint(); }; $('#cats').onclick = e => { const b = e.target.closest('button'); if (b) { const x = $('#cats').scrollLeft; lib.c = b.dataset.c; paint(); $('#cats').scrollLeft = x; } }; paint();
  },
  ex(id) {
    const e = EX[id], sec = (k, h, c = '') => `<section class="${c}"><h2>${w(k)}</h2>${h}</section>`, mus = (l, c) => l.map(m => `<button type="button" data-m="${m[0]}" aria-pressed="false" style="--c:${c}"><i></i><span>${t(MUSCLES[m[0]])}<small>${m[1 + L()]}</small></span></button>`).join(''), l = lastOf(id);
    sel = null; main.innerHTML = `<div id="slot"></div><div class="wrap"><div class="key"><span style="--c:var(--red)">${w('prim')}</span><span style="--c:var(--org)">${w('secd')}</span><span style="--c:#8d9095">${w('idle')}</span></div>
    <div class="head"><h1>${nm(e)}</h1><p>${bdi(e.n[1 - L()])}</p></div>
    <div class="facts"><div><small>${w('lvl')}</small><b>${w('l' + e.lvl)}</b></div><div><small>${w('sets')}</small><b>${bdi(e.sets)} × ${range(e.reps)}</b></div><div><small>${w('rest')}</small><b>${bdi(e.rest)} ${w('sec')}</b></div>${l ? `<div><small>${w('prev')}</small><b>${kg(Math.max(...l.sets.map(s => num(s.w))), e)}</b></div>` : ''}</div>
    <div class="cols"><div style="display:grid;gap:30px;align-content:start">${sec('equip', `<p>${t(e.eq)}</p>`)}${sec('pos', `<p>${t(e.start)}</p>`)}${sec('how', `<ol class="steps">${e.steps.map(s => `<li><span>${t(s)}</span></li>`).join('')}</ol>`)}${sec('tempo', tempo(e))}${sec('breath', `<p>${t(e.breath)}</p>`)}${sec('rom', `<p>${t(e.rom)}</p>`)}</div>
    ${sec('anat', `<p class="mute" style="margin-bottom:10px">${w('tapm')}</p><div class="map"><canvas id="amap" height="320" role="img" aria-label="${w('anat')}"></canvas><span class="f">${w('front')}</span><span class="b">${w('rear')}</span></div><div class="mi" id="mi" aria-live="polite"></div><div class="mus"><h3>${w('prim')}</h3>${mus(e.p, 'var(--red)')}<h3 style="margin-top:8px">${w('secd')}</h3>${mus(e.s, 'var(--org)')}</div>`)}
    ${sec('bad', `<div class="bad">${e.bad.map(b => `<div><b>${b[L() * 2]}</b>${b[L() * 2 + 1]}</div>`).join('')}</div>`)}${sec('safe', `<ul class="dot">${e.safe.map(s => `<li>${t(s)}</li>`).join('')}</ul>`)}
    ${sec('alt', `<div class="alts">${e.alt.map(a => a[0] ? `<a href="#ex-${a[0]}"><span>${nm(EX[a[0]])}</span><span aria-hidden="true">${S.lang === 'ar' ? '←' : '→'}</span></a>` : `<div>${a[1 + L()]}</div>`).join('')}</div>`)}${sec('prog', `<p>${t(e.prog)}</p>`)}</div>
    <p class="note">${w('prov')}<br>${w('med')}</p></div>`;
    $('#slot').append(stage); showEx(id); boot(); pickMuscle(e.p[0][0]);
    $('.mus').onclick = ev => { const b = ev.target.closest('button'); if (b) { pickMuscle(b.dataset.m); $('#mi').scrollIntoView({ block: 'nearest' }); } };
    $('#amap').onclick = ev => { if (!anim.ready) return; const c = ev.currentTarget, r = c.getBoundingClientRect(), g = Engine.mapPick((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height, r.width / r.height); Engine.pose(at(anim.id, anim.tm).p); if (g) pickMuscle(g); };
  },
  workout() {
    const A = S.active; if (!A) { location.hash = 'today'; return; } const D = DAYS[A.day], id = D.ex[A.i], e = EX[id], adv = advise(id), l = lastOf(id), nx = D.ex[A.i + 1];
    const okEx = x => (A.sets[x] || []).length && A.sets[x].every(s => s.done);
    main.innerHTML = `<div class="work"><div id="slot"></div><div class="wrap"><div class="pgs">${D.ex.map((x, i) => `<button type="button" data-i="${i}" class="${okEx(x) ? 'd' : ''}" ${i === A.i ? 'aria-current="step"' : ''} aria-label="${nm(EX[x])}">${i + 1}</button>`).join('')}</div>
    <h1 style="font-size:26px">${nm(e)}</h1><p class="mute">${bdi(e.n[1 - L()])}</p>
    <section style="margin-top:14px"><h3>${w('rw')}</h3><div class="target"><b>${kg(adv.w, e)}</b><b>${bdi(e.sets)} × ${range(e.reps)}</b><span class="mute">${w('rest')} ${bdi(e.rest)} ${w('sec')}</span></div><p class="mute">${w(adv.why)}</p>
    <p style="margin-top:8px">${l ? `<b style="font-weight:600">${w('prev')}</b> <span class="mute">(${date(l.at)})</span>: ${l.sets.map(s => `<bdi dir="ltr">${e.ld === 'body' && !num(s.w) ? '' : num(s.w) + ' × '}${num(s.r)}</bdi>`).join(S.lang === 'ar' ? '، ' : ', ')}` : ''}</p></section>
    <div id="sets"></div><h2 style="margin-top:22px">${w('how')}</h2><p class="mute" style="margin-bottom:12px">${t(e.start)}</p><ol class="steps">${e.steps.map(s => `<li><span>${t(s)}</span></li>`).join('')}</ol><p style="margin-top:14px"><b style="font-weight:600">${w('breath')}:</b> ${t(e.breath)}</p><div style="margin-top:14px">${tempo(e)}</div><a href="#ex-${id}">${w('details')}</a>
    ${nx ? `<h2 style="margin-top:28px">${w('nextex')}</h2><button type="button" class="row" id="nxc" style="width:100%;text-align:start">${img(nx)}<span><b>${nm(EX[nx])}</b><small>${t(EX[nx].eq)}</small></span><small>${bdi(EX[nx].sets)} × ${range(EX[nx].reps)}</small></button>` : ''}
    <div class="two">${A.i ? `<button type="button" class="btn alt" id="pv">${w('prevex')}</button>` : '<span></span>'}<button type="button" class="btn ${nx ? '' : 'alt'}" id="nx" ${nx ? '' : 'hidden'}>${w('nextex')}</button></div><button type="button" class="btn wide ${nx ? 'alt' : ''}" id="fin">${w('fin')}</button><p id="warn" role="alert" class="del" style="min-height:26px"></p><button type="button" class="del" id="drop">${w('leave')}</button></div></div>`;
    $('#slot').append(stage); showEx(id); boot(); drawSets(id);
    const go = i => { A.i = i; persist(); draw(); }; $$('.pgs button').forEach(b => b.onclick = () => go(+b.dataset.i)); if (nx) { $('#nx').onclick = $('#nxc').onclick = () => go(A.i + 1); } if (A.i) $('#pv').onclick = () => go(A.i - 1);
    $('#fin').onclick = finish; let arm = 0; $('#drop').onclick = ev => { if (arm++) { S.active = null; stopRest(); persist(); location.hash = 'today'; } else ev.target.textContent = w('sure'); };
  },
  progress() {
    const n = S.sessions.length, wk = S.sessions.filter(s => Date.now() - s.start < 6048e5).length, ts = S.sessions.reduce((a, s) => a + Object.values(s.sets).reduce((x, y) => x + y.length, 0), 0);
    if (!n) { main.innerHTML = `<div class="wrap"><h1 style="padding-block:14px 16px">${w('progress')}</h1><div class="empty"><p>${w('empty')}</p><a class="btn" href="#today">${w('start')}</a></div></div>`; return; }
    const used = ORDER.filter(id => S.sessions.some(s => s.sets[id]?.length)); if (!used.includes(lib.t)) lib.t = used[0];
    main.innerHTML = `<div class="wrap"><h1 style="padding-block:14px 0">${w('progress')}</h1><div class="nums"><div><b>${n}</b><small>${w('sessions')}</small></div><div><b>${wk}</b><small>${w('week')}</small></div><div><b>${ts}</b><small>${w('tset')}</small></div></div>
    <h2>${w('trend')}</h2><select id="tsel" aria-label="${w('trend')}">${used.map(id => `<option value="${id}" ${id === lib.t ? 'selected' : ''}>${nm(EX[id])}</option>`).join('')}</select><div id="chart" style="margin-block:12px 28px"></div><h2>${w('hist')}</h2>
    ${[...S.sessions].reverse().map(s => `<details class="ses"><summary><span>${t(DAYS[num(s.day)].t)}</span><small class="mute">${date(num(s.start))}</small></summary>${DAYS[num(s.day)].ex.filter(id => s.sets[id]?.length).map(id => `<p><b style="font-weight:600">${nm(EX[id])}</b><br><span class="mute">${s.sets[id].map(x => `<bdi dir="ltr">${num(x.w)} × ${num(x.r)}</bdi>`).join(S.lang === 'ar' ? '، ' : ', ')}</span></p>`).join('')}<button type="button" class="del" data-s="${num(s.start)}">${w('del')}</button></details>`).join('')}</div>`;
    chart(); $('#tsel').onchange = e => { lib.t = e.target.value; chart(); };
    $$('.ses .del').forEach(b => b.onclick = () => { if (!b.arm) { b.arm = 1; b.textContent = w('delsure'); return; } const s = S.sessions.find(x => x.start === +b.dataset.s); S.sessions = S.sessions.filter(x => x !== s); S.gone[s.id] = 1; persist(); push({ id: s.id, deleted: true }); draw(true); });
  }
};
const lib = { q: '', c: '', t: null, done: null };
const tempo = e => { const first = window.Motions?.[ORDER.find(i => EX[i] === e)]?.first, k = ['lower', 'pause', 'lift', 'squeeze'], ord = (first || (/bench|press$|incline|squat|rdl/.test(ORDER.find(i => EX[i] === e)) ? 'ecc' : 'con')) === 'ecc' ? [0, 1, 2, 3] : [2, 3, 0, 1]; return `<div class="tempo">${ord.filter(i => e.tempo[i]).map(i => `<div style="${i % 2 ? '' : 'min-width:' + (18 + e.tempo[i] * 4) + '%'}"><b>${e.tempo[i]}</b>${w('sec')} · ${w(k[i])}</div>`).join('')}</div>`; };
const chart = () => {
  const id = lib.t, e = EX[id], pts = S.sessions.filter(s => s.sets[id]?.length).map(s => ({ t: s.start, w: Math.max(...s.sets[id].map(x => num(x.w))), r: Math.max(...s.sets[id].map(x => num(x.r))) })).slice(-12), box = $('#chart'); if (pts.length < 2) { box.innerHTML = `<p class="mute">${w('trend1')}</p>`; return; }
  const key = pts.every(p => !p.w) ? 'r' : 'w', Wd = box.clientWidth, H = 190, v = pts.map(p => p[key]), lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * .15 || 2, X = i => 44 + i * (Wd - 74) / (pts.length - 1), Y = x => 24 + (H - 58) * (1 - (x - lo + pad) / (hi - lo + 2 * pad)), unit = key === 'w' ? w('kg') : w('reps');
  box.innerHTML = `<svg class="chart" viewBox="0 0 ${Wd} ${H}" direction="ltr" role="img" aria-label="${w('trend')}"><path d="M${pts.map((p, i) => X(i) + ' ' + Y(p[key])).join('L')}" fill="none" stroke="#e8232d" stroke-width="3" stroke-linejoin="round"/>${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p[key])}" r="5" fill="#e8232d" stroke="#17181b" stroke-width="2"/>${i === 0 || i === pts.length - 1 ? `<text x="${X(i)}" y="${Y(p[key]) - 12}" text-anchor="middle" style="fill:#f3f2ef">${p[key]} ${unit}</text><text x="${X(i)}" y="${H - 8}" text-anchor="${i ? 'end' : 'start'}" dx="${i ? 24 : -30}">${new Date(p.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' })}</text>` : ''}`).join('')}</svg>`;
};

/* ---------- guided workout ---------- */
const begin = d => { const sets = {}; for (const id of DAYS[d].ex) { const a = advise(id), l = lastOf(id); sets[id] = Array.from({ length: EX[id].sets }, (_, i) => ({ w: a.w, r: a.why === 'same' && l.sets[i] ? Math.min(EX[id].reps[1], num(l.sets[i].r) + 1) : EX[id].reps[a.why === 'first' ? 1 : 0], done: 0 })); } S.active = { day: d, i: 0, start: Date.now(), sets }; persist(); };
const drawSets = id => {
  const list = S.active.sets[id], e = EX[id], box = $('#sets'), cur = list.findIndex(s => !s.done), stp = (i, f, x, lab) => `<div><span class="lab">${lab}</span><div class="step"><button type="button" data-a="${f}-" data-i="${i}" aria-label="${lab} −">−</button><input id="s${i}${f}" data-f="${f}" data-i="${i}" inputmode="decimal" autocomplete="off" value="${num(x)}" aria-label="${w('set')} ${i + 1} ${lab}"><button type="button" data-a="${f}+" data-i="${i}" aria-label="${lab} +">+</button></div></div>`;
  box.innerHTML = `<div class="sets">${list.map((s, i) => `<div class="set ${s.done ? 'done' : ''} ${i === cur ? 'now' : ''}"><b>${i + 1}</b>${stp(i, 'w', s.w, w('kg'))}${stp(i, 'r', s.r, w('reps'))}<button type="button" class="ok" data-a="ok" data-i="${i}" aria-pressed="${!!s.done}" aria-label="${w(s.done ? 'undo' : 'done')} ${i + 1}">${ico.check}</button></div>`).join('')}</div><p class="mute" style="font-size:14px">${w('ld_' + e.ld)}</p><button type="button" data-a="add" style="padding:0;margin-inline-end:24px;text-decoration:underline">${w('addset')}</button>${list.length > 1 && !list[list.length - 1].done ? `<button type="button" data-a="rem" class="mute" style="padding:0">${w('delset')}</button>` : ''}`;
  const parse = x => num(String(x).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[٫,]/g, '.'));
  box.oninput = ev => { const f = ev.target.dataset.f; if (!f) return; const i = +ev.target.dataset.i; list[i][f] = Math.max(0, Math.min(999, f === 'r' ? Math.round(parse(ev.target.value)) : parse(ev.target.value))); persist(); };
  box.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const a = b.dataset.a, i = +b.dataset.i, s = list[i];
    if (a === 'add') { list.push({ ...list[list.length - 1], done: 0 }); } else if (a === 'rem') list.pop();
    else if (a === 'ok') { s.done = s.done ? 0 : Date.now(); if (s.done) { for (let k = i + 1; k < list.length; k++) if (!list[k].done && list[k].w !== s.w) list[k].w = s.w; startRest(e.rest, list.every(x => x.done)); } else stopRest(); }
    else { const f = a[0], up = a[1] === '+' ? 1 : -1; s[f] = Math.max(0, +(num(s[f]) + up * (f === 'w' ? e.inc : 1)).toFixed(2)); $(`#s${i}${f}`).value = s[f]; persist(); return; }
    persist(); drawSets(id); const o = $(`[data-a="ok"][data-i="${i}"]`); if (a === 'ok') { o?.focus({ preventScroll: true }); const pg = $$('.pgs button')[S.active.i]; pg.classList.toggle('d', list.every(x => x.done)); } };
};
const finish = () => {
  const A = S.active, sets = {}; for (const id in A.sets) { const d = A.sets[id].filter(s => s.done).map(s => ({ w: num(s.w), r: num(s.r) })); if (d.length) sets[id] = d; }
  if (!Object.keys(sets).length) { $('#warn').textContent = w('nosets'); return; }
  const s = { id: 's' + A.start, day: A.day, start: A.start, end: Date.now(), sets }, was = miles(S.sessions).map(m => m.ok); S.sessions.push(s); S.active = null; pickDay = null; stopRest(); persist(); push(s); lib.t = Object.keys(sets)[0];
  lib.done = { day: s.day, min: Math.max(1, Math.round((s.end - s.start) / 60000)), sets: Object.values(sets).reduce((a, x) => a + x.length, 0), fresh: miles(S.sessions).flatMap((m, i) => m.ok && !was[i] ? [i] : []) }; location.hash = 'home';
};
/* rest timer: based on the clock, so it stays right when the phone sleeps */
let ac = null; const beep = () => { try { [0, .22, .44].forEach((d, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = i === 2 ? 1175 : 880; g.gain.setValueAtTime(.25, ac.currentTime + d); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d + .18); o.connect(g).connect(ac.destination); o.start(ac.currentTime + d); o.stop(ac.currentTime + d + .2); }); } catch {} navigator.vibrate?.([200, 100, 200]); };
let tick = null;
const startRest = (sec, exDone) => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} S.active.rest = { end: Date.now() + sec * 1000, exDone, rung: 0 }; showRest(); };
const stopRest = () => { clearInterval(tick); tick = null; if (S.active) delete S.active.rest; $('#rest').hidden = true; $('#rest').className = ''; };
const showRest = () => {
  const R = S.active?.rest, el = $('#rest'); clearInterval(tick); if (!R) { el.hidden = true; return; } const A = S.active, last = A.i >= DAYS[A.day].ex.length - 1;
  el.className = ''; el.hidden = false; el.innerHTML = `<div class="r"><div class="g"><small id="rl">${w('resting')}</small><b id="rt"></b></div><button type="button" data-r="-15">−15</button><button type="button" data-r="15">+15</button><button type="button" data-r="x" id="rx">${w('skip')}</button></div>`;
  const upd = () => { const left = (R.end - Date.now()) / 1000; $('#rt').textContent = mmss(left); if (left <= 0) { el.classList.add('over'); $('#rl').textContent = w(R.exDone && !last ? 'goex' : R.exDone ? 'fin' : 'go'); $('#rx').textContent = w('close'); if (!R.rung) { R.rung = 1; if (left > -5) beep(); say($('#rl').textContent); persist(); } if (left < -90) stopRest(); } else if (el.classList.contains('over')) { el.classList.remove('over'); $('#rl').textContent = w('resting'); } };
  el.onclick = ev => { const r = ev.target.dataset.r; if (!r) return; if (r === 'x') { const go = R.exDone && !last && R.rung && route() === 'workout'; stopRest(); persist(); if (go) { A.i++; persist(); draw(); } } else { R.end = Math.max(Date.now(), Math.max(R.end, Date.now()) + 1000 * r); if (R.end > Date.now()) R.rung = 0; persist(); upd(); } };
  upd(); tick = setInterval(upd, 250);
};

/* ---------- router ---------- */
const route = () => { const h = location.hash.slice(1); if (h.startsWith('ex-') && EX[h.slice(3)]) return h; return ['home', 'today', 'library', 'progress', 'workout'].includes(h) ? h : 'home'; };
const draw = keep => {
  const r = route(), y = scrollY; document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr'; if (stage.classList.contains('full')) setFull(false);
  $('#brand').textContent = w('brand'); $('#lang').textContent = S.lang === 'ar' ? 'English' : 'العربية'; $('#lang').lang = S.lang === 'ar' ? 'en' : 'ar';
  const tab = r === 'workout' ? 'today' : r.startsWith('ex-') ? 'library' : r; $('#tabs').innerHTML = ['home', 'today', 'library', 'progress'].map(k => `<a href="#${k === 'today' && S.active ? 'workout' : k}" ${k === tab ? 'aria-current="page"' : ''}>${w(k)}</a>`).join('');
  if (r.startsWith('ex-')) V.ex(r.slice(3)); else V[r](); labelStage(); lastK = ''; showRest(); if (keep !== true) scrollTo(0, 0); else scrollTo(0, y);
};
$('#lang').onclick = () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; persist(); draw(true); };
addEventListener('hashchange', draw); addEventListener('pagehide', persist);
draw(); cloud();
if ('serviceWorker' in navigator && top === self && location.protocol.startsWith('http')) {
  /* a new release takes over at once, but never in the middle of a workout */
  const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !S.active && route() === 'home') location.reload(); }); navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
