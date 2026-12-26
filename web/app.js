'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const ICON = {
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/></svg>',
  mark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 4h11v16L12 15.800 6.500 20z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.500l6 6 6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 5.500v13M15.500 5.500v13"/></svg>',
  mix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.500c4.500 0 6 10 10.500 10h4M3 17h3.500c1.700 0 3-1.400 4-3.200M13 10.200C14 8.400 15.300 7 17 7h4M18.500 4.500 21 7l-2.500 2.500M18.500 14.500 21 17l-2.500 2.500"/></svg>'
};
const POS = { n: '명사', v: '동사', adj: '형용사', adv: '부사', phrasal_verb: '구동사', idiom: '관용구', phr: '구문' };

/* ── 자료 — 최근에 넣은 것이 앞에 온다 ── */
const LEVEL = { word: '단어', phrase: '숙어' };
const LEVELS = Object.keys(LEVEL);
const WORDS = { word: [], phrase: [] }, BY = {};
/* 뜻을 하나씩 쪼갠다. 괄호 설명과 ~ 표시는 떼고 비교한다 */
const senses = s => s.replace(/\([^)]*\)/g, '').split(/[,;·/]/).map(x => x.replace(/[~\s]/g, '')).filter(Boolean);
for (const w of ENG) {
  w.lv = ['n', 'v', 'adj', 'adv'].includes(w.pos) ? 'word' : 'phrase';
  w.sense = new Set(senses(w.ko));
  w.low = w.w.toLowerCase();
  w.rel = [...(w.syn || []), ...(w.cf || []).map(c => c.split(/\s[—–-]\s/)[0])].join('\n').toLowerCase();
  w.quiz = w.s.filter(s => s.b);
  w.hay = [w.w, w.ko, w.def, ...w.s.flatMap(s => [s.a + (s.b || '') + (s.c || ''), s.ko]), ...(w.tags || [])].join('\n').toLowerCase();
  BY[w.id] = w; WORDS[w.lv].push(w);
}
/* 서로 답이 될 수 있는 짝 — 뜻이 겹치거나, 유의어 · 구분에 서로 적혀 있는 단어 */
const word = t => new RegExp('(^|[^a-z])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])');
const kin = (a, b) => a.low === b.low || [...a.sense].some(s => b.sense.has(s)) || word(b.low).test(a.rel) || word(a.low).test(b.rel)
  || (a.syn || []).some(s => (b.syn || []).includes(s));

/* ── 저장 (이 기기의 브라우저) ── */
const read = (k, d) => { try { return JSON.parse(localStorage.getItem('eng.' + k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem('eng.' + k, JSON.stringify(v)); } catch { toast('이 브라우저에는 기록을 저장할 수 없습니다'); } };
const raw = k => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
/* 하루 기록 — 진도 화면(stat.js)이 읽는다 */
function track(key) { const l = read('log', {}), d = l[today()] ??= {}; d[key] = (d[key] || 0) + 1; write('log', l); }
/* 외움 기록은 퀴즈 종류마다 따로 둔다. rev = 복습 차례 { id: { s: 통과한 횟수, d: 다시 물을 날 } }, d 가 없으면 복습 끝 */
const STEPS = [3, 7, 30];
const today = () => { const n = new Date(); return Math.floor((n - n.getTimezoneOffset() * 6e4) / 864e5); };
/* 옛 단어장에서 「완료」로 표시한 단어(eng-done)는 외운 단어로 옮긴다 */
const oldDone = () => { try { return JSON.parse(raw('eng-done')) || []; } catch { return []; } };
const book = (suffix, from = oldDone) => {
  const old = read('known' + suffix, null);
  const b = { suffix, known: new Set(old ?? from()), rev: read('rev' + suffix, {}) };
  // 복습 날짜가 없는 단어 — 3일 뒤부터 하루 20개씩 나눠 묻는다
  let n = 0;
  for (const id of b.known) if (!b.rev[id]) b.rev[id] = { s: 0, d: today() + STEPS[0] + Math.floor(n++ / 20) };
  if (n || !old) { write('known' + suffix, [...b.known]); write('rev' + suffix, b.rev); }
  return b;
};
const BOOKS = { blank: book(''), mean: book('M'), hear: book('H', () => []) };
const MODE = { blank: '빈칸', mean: '뜻', hear: '듣기' };
const known = BOOKS.blank.known;
let mode = MODE[read('mode', 'blank')] ? read('mode', 'blank') : 'blank';
const cur = () => BOOKS[mode];
const save = b => { write('known' + b.suffix, [...b.known]); write('rev' + b.suffix, b.rev); };
function learn(b, id, s = 0) {
  b.known.add(id); b.rev[id] = s < STEPS.length ? { s, d: today() + STEPS[s] } : { s };
  save(b);
}
function forget(b, id) { b.known.delete(id); delete b.rev[id]; save(b); }
const due = id => cur().known.has(id) && cur().rev[id]?.d <= today();
const marks = new Set(read('marks', [])), miss = new Set(read('miss', []));   // miss = 틀린 단어. 다음에 한 번에 맞히면 빠진다
const bad = new Set();                                 // 이번에 섞은 묶음에서 틀린 단어
const flip = (set, key, id) => { set.has(id) ? set.delete(id) : set.add(id); write(key, [...set]); };

let level = read('level', LEVELS[0]); if (!LEVEL[level]) level = LEVELS[0];
let view = read('view', 'card') === 'list' ? 'list' : 'card';
let sort = read('sort', raw('eng-sort') === 'abc' ? 'abc' : 'new') === 'abc' ? 'abc' : 'new';
let only = '', filter = 'all', query = '';
let deck = [], opts = [], sent = null, picked = null, note = '', dealt = 0;
const opened = new Set();

/* 품사 고르기 — 단계마다 따로 기억한다 */
const kinds = lv => Object.keys(POS).filter(p => WORDS[lv].some(w => w.pos === p));
const pos = () => { const p = read('pos.' + level, ''); return kinds(level).includes(p) ? p : ''; };
const words = () => { const p = pos(); return p ? WORDS[level].filter(w => w.pos === p) : WORDS[level]; };
/* 범위 — 카드에서는 틀린 단어 · 책갈피 · 품사, 리스트에서는 품사 */
const ONLY = { miss: ['틀린 단어', miss], marks: ['책갈피한 단어', marks] };
const rangePick = () => { const n = view === 'card' && only ? ONLY[only][0] : POS[pos()] || (view === 'card' ? '전체' : '전체 품사'); return `<button class="pill" data-act="range" aria-haspopup="dialog" aria-pressed="${!n.startsWith('전체')}" aria-label="범위 고르기, 지금 ${n}">${n}${ICON.down}</button>`; };

const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/* ── 소리 — 목소리 · 속도는 옛 단어장에서 고른 것을 이어 쓴다 ── */
const RATES = [1, 0.85, 0.7];
let ri = RATES[raw('eng-rate-i')] ? +raw('eng-rate-i') : 0, voice = null, voices = [];
const PREF = ['Ava', 'Samantha', 'Allison', 'Serena', 'Alex', 'Daniel', 'Google US English'];
function pickVoice() {
  const all = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const score = v => {
    const i = PREF.findIndex(n => v.name.includes(n));
    return (/premium|프리미엄/i.test(v.name) ? 40 : /enhanced|향상/i.test(v.name) ? 30 : 0) + (i < 0 ? 0 : 20 - i)
      + (/^en[-_]US/i.test(v.lang) ? 5 : 0) + (v.localService ? 3 : 0);
  };
  voices = all.filter(v => /^en/i.test(v.lang)).sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  voice = voices.find(v => v.voiceURI === raw('eng-voice')) || voices[0] || null;
  return all.length;
}
if (window.speechSynthesis) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', () => { pickVoice(); if (view === 'list' && $('#chips')) fillChips(); });
}
function say(...parts) {
  stopPlay();
  if (!window.speechSynthesis) return toast('이 브라우저는 소리를 지원하지 않습니다');
  if (pickVoice() && !voice) return toast('기기에 영어 음성이 없습니다. 설정에서 내려받아 주세요');
  speechSynthesis.cancel();
  for (const p of parts.filter(p => /[a-z0-9]/i.test(p))) {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = voice?.lang || 'en-US'; u.rate = RATES[ri]; if (voice) u.voice = voice;
    speechSynthesis.speak(u);
  }
}
const hush = () => window.speechSynthesis && speechSynthesis.cancel();
const full = s => s.a + (s.b || '') + (s.c || '');
/* 「the + 형용사」 같은 문형 표시는 영어만 남겨 읽는다 */
const spoken = w => w.w.replace(/\([^)]*\)|[~+]|[가-힣]+/g, ' ').replace(/\s+/g, ' ').trim();
const sayWord = w => say(spoken(w));

/* ── 카드 ── */
/* 하루 분량 — 오늘 새로 맞힌 단어 + 최근에 넣은 순서대로 아직 못 외운 단어를 채워 goal 개. 0 은 제한 없음 */
const GOALS = [10, 20, 30, 50, 0];
let goal = GOALS.includes(read('goal', 20)) ? read('goal', 20) : 20;
const dayKey = () => `day.${level}.${mode}`;
function dayLog() {
  const r = read(dayKey(), null);
  return r && r.d === today() ? { ...r, ids: r.ids.filter(id => cur().known.has(id)) } : { d: today(), ids: [], extra: 0 };
}
const target = log => goal + log.extra;
function pool() {
  if (only === 'miss') return WORDS[level].filter(w => miss.has(w.id));
  const all = (only ? WORDS[level] : words()).filter(w => !only || marks.has(w.id));
  let fresh = all.filter(w => !cur().known.has(w.id));
  if (goal && !only) { const log = dayLog(); fresh = fresh.slice(0, Math.max(0, target(log) - log.ids.length)); }
  return [...fresh, ...all.filter(w => due(w.id))];
}
function deal() {
  const last = deck[0];
  dealt = today();
  bad.clear(); deck = shuffle(pool());
  if (deck.length > 1 && deck[0] === last) deck.push(deck.shift());
  ask();
}
const lastSent = {};
function ask() {
  picked = null; opts = []; note = ''; sent = null;
  const w = deck[0]; if (!w) return;
  // 예문이 여러 개면 지난번과 다른 문장을 낸다. 빈칸을 뚫을 문장이 없으면 뜻만 보고 고른다
  if (w.quiz.length) {
    const i = lastSent[w.id] === undefined ? Math.floor(Math.random() * w.quiz.length) : (lastSent[w.id] + 1) % w.quiz.length;
    lastSent[w.id] = i; sent = w.quiz[i];
  }
  opts = options(w);
}
/* 보기 — 품사가 같은 것을 먼저, 그 안에서는 낱말 수가 비슷한 것을 먼저. 답이 될 수 있는 말은 뺀다 */
function options(w) {
  const len = t => t.split(' ').length, got = [];
  const near = o => (o.lv !== w.lv ? 100 : 0) + (o.pos !== w.pos ? 10 : 0) + (mode === 'blank' ? Math.min(3, Math.abs(len(o.w) - len(w.w))) : 0);
  for (const o of shuffle([...ENG]).sort((a, b) => near(a) - near(b))) {
    if (got.length === 3) break;
    if (!kin(o, w) && !got.some(g => g.low === o.low || g.ko === o.ko) && !(sent && word(o.low).test(full(sent).toLowerCase()))) got.push(o);
  }
  return shuffle([w, ...got]).map(o => mode === 'blank' ? { id: o.id, text: o.w, sub: o.ko } : { id: o.id, text: o.ko, sub: o.w });
}

function answer(id) {
  if (picked) return;
  picked = id;
  const w = deck[0], b = cur(), again = b.known.has(w.id), early = again && !due(w.id);   // early = 틀린 단어에서 복습 날이 되기 전에 다시 푼 것
  if (id === w.id) {
    const s = again ? (b.rev[w.id]?.s ?? 0) + 1 : 0;
    if (!early) learn(b, w.id, s);
    if (!again) { const log = dayLog(); if (!log.ids.includes(w.id)) { log.ids.push(w.id); track(level + b.suffix); } write(dayKey(), log); }
    else track('rev');
    if (!bad.has(w.id)) { miss.delete(w.id); write('miss', [...miss]); }
    note = early ? (bad.has(w.id) ? '정답. 틀린 단어에는 남겨 둡니다.' : '정답. 틀린 단어에서 뺐습니다.') : s >= STEPS.length ? '정답. 복습을 모두 마쳤습니다.' : again ? `정답. ${STEPS[s]}일 뒤에 다시 묻습니다.` : `정답. 외운 단어로 옮기고 ${STEPS[s]}일 뒤에 다시 묻습니다.`;
  } else {
    if (again) forget(b, w.id);
    bad.add(w.id); miss.add(w.id); write('miss', [...miss]);
    note = again ? '오답. 못 외운 단어로 돌아갔습니다.' : '오답. 이 단어는 뒤에서 다시 나옵니다.';
  }
  render(); $('.go')?.focus({ preventScroll: true });
}
function next() {
  const w = deck.shift();
  if (w && (only === 'miss' ? picked !== w.id : !cur().known.has(w.id) || due(w.id))) deck.push(w);
  hush(); ask(); render(); scrollTo(0, 0); hear();
}

/* 듣기 문제는 단추를 누른 직후에만 읽는다 — 앱을 열 때 저절로 소리가 나지 않게 */
const hear = () => { if (view === 'card' && mode === 'hear' && deck[0] && !picked) sayWord(deck[0]); };
const soundBtn = (act, id, label, v = '') => `<button class="icon" data-act="${act}" data-id="${id}" data-v="${v}" aria-label="${label}">${ICON.sound}</button>`;
const markBtn = w => `<button class="icon ${marks.has(w.id) ? 'on' : ''}" data-act="mark" data-id="${w.id}" aria-pressed="${marks.has(w.id)}" aria-label="책갈피">${ICON.mark}</button>`;
const meta = w => [POS[w.pos], w.level, w.reg !== 'neutral' && w.reg, w.ipa].filter(Boolean).map(esc).join(' · ');
const extra = w => (w.syn?.length || w.cf?.length) ? `<div class="more">
  ${w.syn?.length ? `<p><b>유의어</b> ${w.syn.map(esc).join(', ')}</p>` : ''}
  ${w.cf?.length ? `<div><b>구분</b><ul>${w.cf.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}</div>` : '';

function cardView() {
  const all = only ? WORDS[level] : words(), w = deck[0], kn = all.filter(x => cur().known.has(x.id)).length;
  const log = dayLog(), left = all.filter(x => due(x.id)).length, limited = goal && !only;
  const seg = (v, n) => `<button data-act="mode" data-v="${v}" aria-pressed="${mode === v}">${n}</button>`;
  const bar = `<div class="stat"><button data-act="goal" aria-label="하루 분량 바꾸기, 지금 ${goal ? goal + '개' : '제한 없음'}">${
      limited ? `오늘 <b>${log.ids.length}</b> / ${target(log)}` : `오늘 <b>${log.ids.length}</b>개`}<i>${goal ? `하루 ${goal}개` : '제한 없음'}</i></button>
      ${left ? `<span>복습 <b>${left}</b></span>` : ''}<span class="r">외움 <b>${kn}</b> / ${all.length}</span></div>
    ${limited ? `<div class="gauge"><i style="width:${Math.min(100, log.ids.length / target(log) * 100)}%"></i></div>` : ''}
    <div class="bar"><div class="seg" role="group" aria-label="퀴즈 종류">${Object.entries(MODE).map(([k, n]) => seg(k, n)).join('')}</div><span class="gap"></span>${rangePick()}
    <button class="pill" data-act="shuffle">${ICON.mix}셔플</button></div>`;
  if (!w) {
    const end = (h, p, b) => bar + `<div class="empty"><h2>${h}</h2><p>${p}</p>${b}</div>`;
    const back = '<button class="pill" data-act="only">전체 단어로 풀기</button>';
    if (only === 'miss') return bad.size ? end('틀린 단어를 모두 풀었습니다', `이번에도 틀린 단어 ${bad.size}개는 남아 있습니다.`, '<button class="go again" data-act="shuffle">남은 단어 다시 풀기</button>' + back) : end('틀린 단어가 없습니다', '퀴즈에서 틀린 단어가 여기에 모입니다.', back);
    if (only && !all.some(x => marks.has(x.id))) return end('책갈피한 단어가 없습니다', '카드 오른쪽 위 책갈피를 누르면 여기에 모입니다.', back);
    if (limited && kn < all.length) return end('오늘 분량을 마쳤습니다', `오늘 ${log.ids.length}개를 외웠습니다. 남은 단어는 ${all.length - kn}개입니다.`, `<button class="go again" data-act="more">${goal}개 더 풀기</button>`);
    return end(`${only ? '책갈피한 단어를' : '여기 있는 단어를'} 모두 외웠습니다`, '복습할 날이 되면 퀴즈에 다시 나옵니다.', '<button class="pill" data-act="seeknown">외운 단어 보기</button>');
  }
  const ok = picked === w.id, mean = mode !== 'blank', ear = mode === 'hear' && !picked, s = ear ? null : sent || (mean || picked ? w.s[0] : null);
  const slot = !s?.b ? '' : picked ? `<span class="hit ${ok ? 'ok' : 'no'}">${esc(s.b)}</span>`
    : mean ? `<span class="target">${esc(s.b)}</span>` : '<span class="hole" role="img" aria-label="빈칸"></span>';
  const tag = due(w.id) && !picked ? '<span class="tag">복습</span>' : '';
  return bar + `<section class="card">
    <div class="top"><span class="ask">${ear ? '<small>듣고 뜻 고르기</small>' : mean ? `<span class="big" lang="en">${esc(w.w)}</span>` : esc(w.ko)} ${tag}</span>${mean && !ear ? soundBtn('sayword', w.id, '단어 듣기') : ''}${markBtn(w)}</div>
    ${ear ? `<div class="ear"><button class="bigplay" data-act="sayword" data-id="${w.id}" aria-label="소리 듣기">${ICON.sound}</button></div>` : ''}
    ${s ? `<p class="sent" lang="en">${esc(s.a)}${slot}${esc(s.c)}</p>
    <div class="row"><p>${mean && !picked ? '' : esc(s.ko)}</p>${soundBtn('saysent', w.id, '예문 듣기')}</div>` : ''}
    ${picked ? `${s?.note ? `<p class="tip">💡 ${esc(s.note)}</p>` : ''}<p class="note ${ok ? 'ok' : ''}" role="status">${note}</p>
    <div class="answer"><div><span class="w" lang="en">${esc(w.w)}</span>
      <div class="meta">${meta(w)}</div>${mean ? `<div>${esc(w.ko)}</div>` : ''}</div>
      ${soundBtn('sayword', w.id, '단어 듣기')}</div>` : ''}
  </section>
  <div class="opts ${mean ? 'one' : ''}">${opts.map(o => `<button data-act="pick" data-id="${o.id}" ${picked ? 'disabled' : ''}
    class="${picked ? (o.id === w.id ? 'right' : o.id === picked ? 'wrong' : '') : ''}"><span>${esc(o.text)}</span>${picked ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>
  ${picked && extra(w) ? `<section class="card side">${extra(w)}</section>` : ''}
  <button class="go ${picked ? '' : 'quiet'}" data-act="next">${picked ? '다음' : '건너뛰기'}</button>`;
}

/* ── 리스트 ── */
const FILTERS = { all: ['전체', () => true], todo: ['못 외움', w => !known.has(w.id)], known: ['외운 단어', w => known.has(w.id)], miss: ['틀린 단어', w => miss.has(w.id)], marks: ['책갈피', w => marks.has(w.id)] };
function listView() {
  return `<input class="search" id="q" type="search" placeholder="단어, 뜻, 예문 검색" aria-label="검색" autocomplete="off" autocapitalize="off">
    <div class="chips" id="chips"></div><div class="bar play"><button class="pill" id="playall" data-act="playall"></button><span class="meta">단어, 뜻, 예문 차례로 읽습니다</span></div><div id="rows"></div>`;
}
function fillChips() {
  const at = $('#chips').scrollLeft;
  $('#chips').innerHTML = Object.entries(FILTERS).map(([k, [n, f]]) =>
    `<button class="pill" data-act="filter" data-v="${k}" aria-pressed="${filter === k}">${n} ${words().filter(f).length}</button>`).join('')
    + rangePick() + `<button class="pill" data-act="sort" aria-label="정렬 바꾸기">${sort === 'abc' ? 'abc순' : '최근순'}</button>
    <button class="pill" data-act="rate" aria-label="읽는 속도 바꾸기">속도 ${RATES[ri]}×</button>`
    + (voices.length > 1 ? `<button class="pill" data-act="voices" aria-haspopup="dialog" aria-label="목소리 고르기, 지금 ${esc(voice?.name)}">${esc(voice?.name.replace(/\s*\(.*$/, ''))}${ICON.down}</button>` : '');
  $('#chips').scrollLeft = at;
}
function fillList() {
  fillChips();
  const q = query.trim().toLowerCase(), rows = words().filter(w => FILTERS[filter][1](w) && w.hay.includes(q));
  // 검색하면 단어 자체에 글자가 든 것을 먼저 보여 준다
  if (sort === 'abc') rows.sort((a, b) => a.low < b.low ? -1 : a.low > b.low ? 1 : 0);
  const hit = q ? rows.filter(w => w.low.includes(q)) : [], rest = q ? rows.filter(w => !w.low.includes(q)) : rows;
  const groups = new Map();
  const put = (k, w) => groups.has(k) ? groups.get(k).push(w) : groups.set(k, [w]);
  hit.forEach(w => put('단어', w));
  rest.forEach(w => put(q ? '뜻 · 예문' : sort === 'abc' ? (/^[a-z]/.test(w.low) ? w.low[0].toUpperCase() : '#') : w.at, w));
  $('#rows').innerHTML = [...groups].map(([k, ws]) => `<section class="group" style="contain-intrinsic-size:auto ${50 + ws.length * 68}px"><h2>${esc(k)}<span class="meta">${ws.length}개</span></h2>
    ${ws.map(w => {
      const op = opened.has(w.id);
      return `<div class="item" id="i-${w.id}"><div class="line">
        <button class="open" data-act="open" data-id="${w.id}" aria-expanded="${op}"><span class="w" lang="en">${esc(w.w)}</span><span class="ko">${esc(w.ko)}${BOOKS.mean.known.has(w.id) ? ' <span class="readok">뜻 ✓</span>' : ''}${BOOKS.hear.known.has(w.id) ? ' <span class="readok">듣기 ✓</span>' : ''}</span></button>
        ${soundBtn('sayword', w.id, '단어 듣기')}${markBtn(w)}
        <button class="know" data-act="know" data-id="${w.id}" aria-pressed="${known.has(w.id)}">외움</button></div>
        ${op ? `<div class="exa"><p class="meta">${meta(w)}</p><p class="meta" lang="en">${esc(w.def)}</p>
          ${w.s.map((s, i) => `<div class="row"><span class="sent" lang="en">${esc(s.a)}${s.b ? `<b>${esc(s.b)}</b>` : ''}${esc(s.c)}</span>${soundBtn('sayex', w.id, '예문 듣기', i)}</div>
          <p class="ko">${esc(s.ko)}</p>${s.note ? `<p class="tip">💡 ${esc(s.note)}</p>` : ''}`).join('')}${extra(w)}</div>` : ''}</div>`;
    }).join('')}</section>`).join('')
    || `<div class="empty"><p>${query ? '검색 결과가 없습니다.' : '여기에 해당하는 단어가 없습니다.'}</p></div>`;
  paintPlay();
}
/* ── 이어 듣기 — 지금 리스트에 보이는 순서대로 단어 · 뜻 · 예문을 읽는다 ── */
let playing = null, turn = 0, talk = [];
function paintPlay() {
  const b = $('#playall'); if (!b) return;
  b.innerHTML = playing ? ICON.pause + '멈추기' : ICON.play + '이어 듣기'; b.setAttribute('aria-pressed', !!playing);
  document.querySelectorAll('.item.now').forEach(e => e.classList.remove('now'));
  if (playing) document.getElementById('i-' + playing)?.classList.add('now');
}
function stopPlay() { if (!playing) return; turn++; playing = null; hush(); paintPlay(); }
function playFrom(id) {
  if (!window.speechSynthesis || (pickVoice() && !voice)) return say('.a');      // 못 읽는 까닭을 say 가 알려 준다
  const w = BY[id], my = ++turn, ko = speechSynthesis.getVoices().find(v => /^ko/i.test(v.lang));
  speechSynthesis.cancel(); playing = id; paintPlay();
  document.getElementById('i-' + id)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const line = (t, v, lang) => { const u = new SpeechSynthesisUtterance(t); u.lang = v?.lang || lang; if (v) u.voice = v; u.rate = v === ko ? 1 : RATES[ri]; return u; };
  talk = [line(spoken(w), voice, 'en-US'), ...(ko ? [line(w.ko.replace(/\([^)]*\)|~/g, ' '), ko)] : []), ...(w.s[0] ? [line(full(w.s[0]), voice, 'en-US')] : [])];
  talk.at(-1).onend = () => {
    if (my !== turn) return; track('heard');
    setTimeout(() => {
      if (my !== turn) return;
      const all = [...document.querySelectorAll('#rows .item')].map(e => e.id.slice(2)), n = all[all.indexOf(id) + 1];
      n ? playFrom(n) : (stopPlay(), toast('끝까지 들었습니다'));
    }, 600);
  };
  talk.at(-1).onerror = () => { if (my === turn) stopPlay(); };
  talk.forEach(u => speechSynthesis.speak(u));
}
/* ── 아래에서 올라오는 고르기 창 ── */
const sheet = document.createElement('dialog'); sheet.className = 'sheet'; document.body.append(sheet);
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
function openSheet(title, act, rows) {                  // rows = [값, 이름, 작은 글, 지금 고른 것인지]
  sheet.setAttribute('aria-label', title);
  sheet.innerHTML = `<div class="grab"><h2>${title}</h2><button class="pill" data-act="shut">닫기</button></div><div class="rows">${rows.map(([v, n, m, on]) =>
    `<button data-act="${act}" data-v="${esc(v)}" ${on ? 'aria-current="true"' : ''}><span><strong>${esc(n)}</strong><small>${esc(m)}</small></span>${on ? ICON.check : ''}</button>`).join('')}</div>`;
  if (!sheet.open) sheet.showModal();
  sheet.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

/* ── 그리기 · 누르기 ── */
function render() {
  $('#levels').innerHTML = LEVELS.map(l => `<button data-act="level" data-v="${l}" aria-pressed="${l === level && view !== 'stat'}">${LEVEL[l]}</button>`).join('');
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === view));
  if (view === 'stat') return STAT.draw();
  $('#main').innerHTML = view === 'card' ? cardView() : listView();
  if (view === 'list') { $('#q').value = query; fillList(); }
}
function paintTheme() {
  const dark = document.documentElement.dataset.theme === 'dark', b = $('#theme');
  b.innerHTML = dark ? ICON.sun : ICON.moon;
  b.setAttribute('aria-label', dark ? '라이트 모드로' : '다크 모드로');
  $('meta[name=theme-color]').content = dark ? '#111A21' : '#E8EEF0';
}
let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); }

const ACT = {
  range() {
    const card = view === 'card', p = pos(), n = f => WORDS[level].filter(f).length + '개';
    openSheet(card ? '퀴즈 범위' : '품사 고르기', 'pickrange', [['', '전체', n(() => true), !p && !(card && only)],
      ...(card ? Object.entries(ONLY).map(([k, [t, set]]) => ['only:' + k, t, n(w => set.has(w.id)), only === k]) : []),
      ...kinds(level).map(k => [k, POS[k], n(w => w.pos === k), p === k && !(card && only)])]);
  },
  pickrange(v) {
    sheet.close(); hush(); stopPlay();
    if (v.startsWith('only:')) only = v.slice(5); else { if (view === 'card') only = ''; write('pos.' + level, v); }
    if (view === 'card') { deal(); render(); hear(); } else fillList();
  },
  only() { only = ''; deal(); render(); hear(); },
  shut: () => sheet.close(),
  voices() { openSheet('목소리 고르기', 'voice', voices.map(v => [v.voiceURI, v.name, /^en[-_]GB/i.test(v.lang) ? '영국' : /^en[-_]US/i.test(v.lang) ? '미국' : v.lang, v === voice])); },
  voice(v) { keep('eng-voice', v); say('This is how I sound.'); fillChips(); ACT.voices(); },      // 창은 열어 둔다 — 여러 목소리를 견줘 볼 수 있게
  playall() { if (playing) return stopPlay(); const f = document.querySelector('#rows .item'); if (f) playFrom(f.id.slice(2)); },
  stat: (v, id) => STAT.act(v, id),
  theme() { const d = document.documentElement.dataset; d.theme = d.theme === 'dark' ? 'light' : 'dark'; write('theme', d.theme); paintTheme(); },
  level(v) {
    if (view === 'stat') view = read('view', 'card') === 'list' ? 'list' : 'card';          // 진도 화면에서 탭을 누르면 그 탭으로
    stopPlay(); level = v; write('level', v); query = ''; hush(); deal(); render(); scrollTo(0, 0); hear();
  },
  view(v) {
    if (v === view) return;
    view = v; stopPlay(); hush(); if (v === 'stat') STAT.enter(); else write('view', v);
    if (v === 'card') deal();                          // 리스트에서 바꾼 외움 · 책갈피를 반영
    render(); scrollTo(0, 0);
  },
  shuffle() { hush(); deal(); render(); if (deck.length) toast(`남은 ${deck.length}개를 섞었습니다`); },
  seeknown() { filter = 'known'; ACT.view('list'); },
  next, pick: (v, id) => answer(id),
  filter(v) { stopPlay(); filter = v; fillList(); },
  sort() { stopPlay(); sort = sort === 'abc' ? 'new' : 'abc'; write('sort', sort); fillList(); },
  rate() { ri = (ri + 1) % RATES.length; keep('eng-rate-i', ri); stopPlay(); hush(); fillChips(); },
  open(v, id) { opened.has(id) ? opened.delete(id) : opened.add(id); fillList(); },
  mark(v, id) { flip(marks, 'marks', id); view === 'list' ? fillList() : render(); },
  know(v, id) {                                       // 리스트의 외움은 빈칸 · 뜻을 함께 바꾼다
    const off = known.has(id);
    for (const b of Object.values(BOOKS)) off ? forget(b, id) : b.known.has(id) || learn(b, id);
    fillList();
  },
  mode(v) { mode = v; write('mode', v); hush(); deal(); render(); hear(); },
  goal() { goal = GOALS[(GOALS.indexOf(goal) + 1) % GOALS.length]; write('goal', goal); hush(); deal(); render(); },
  more() { const log = dayLog(); log.extra += goal; write(dayKey(), log); deal(); render(); },
  sayword: (v, id) => sayWord(BY[id]),
  sayex: (v, id) => say(full(BY[id].s[v])),
  saysent(v, id) {                                    // 풀기 전에는 빈칸을 읽지 않는다
    const s = sent || BY[id].s[0];
    picked || mode !== 'blank' ? say(full(s)) : say(s.a, s.c);
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) ACT[b.dataset.act](b.dataset.v, b.dataset.id);
});
document.addEventListener('input', e => { if (e.target.id === 'q') { stopPlay(); query = e.target.value; fillList(); } });
addEventListener('pagehide', hush);

/* 앱을 켜 둔 채 날이 바뀌면 새 하루 분량과 복습을 편다 */
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && view === 'stat') return render();
  if (!document.hidden && dealt !== today() && view === 'card') { deal(); render(); }
});

const STAT = makeSTAT();
/* 하루 기록이 생기기 전에 남은 오늘 분량을 한 번 옮긴다 */
if (!read('log', null)) {
  const l = {};
  for (const lv of LEVELS) for (const k in BOOKS) { const g = read(`day.${lv}.${k}`, null); if (g?.ids?.length) (l[g.d] ??= {})[lv + BOOKS[k].suffix] = g.ids.length; }
  write('log', l);
}
deal(); render(); paintTheme();
/* 홈 화면 앱은 다시 열어도 새로고침되지 않는다 — 열 때마다 새 버전을 확인하고, 있으면 한 번 새로 읽는다 */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1')) {
  const had = !!navigator.serviceWorker.controller;
  let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; location.reload(); } });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
