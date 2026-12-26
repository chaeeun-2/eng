/* 진도 화면 — 오늘 · 달력(데일리 트래커) · 전체 진도. 숫자는 이 기기에 남은 기록에서만 읽는다.
   하루 기록 log = { 날: { 단계+퀴즈(word · wordM · wordH · phrase …): 새로 외운 단어, rev: 복습, heard: 이어 들은 단어 } } */
function makeSTAT() {
  const KEYS = LEVELS.flatMap(l => Object.entries(BOOKS).map(([k, b]) => ({ key: l + b.suffix, l, b, name: `${LEVEL[l]} ${MODE[k]}` })));
  const fresh = d => KEYS.reduce((n, k) => n + (d[k.key] || 0), 0);
  let back = 0, sel = today();
  const dateOf = d => new Date(d * 864e5), name = d => { const t = dateOf(d); return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 ${'일월화수목금토'[t.getUTCDay()]}요일`; };
  const solved = d => fresh(d) + (d.rev || 0);
  const full = d => goal > 0 && KEYS.some(k => (d[k.key] || 0) >= goal);     // 어느 퀴즈든 하루 분량을 채운 날
  const gauge = (n, all) => `<div class="gauge"><i style="width:${all ? Math.min(100, n / all * 100) : 0}%"></i></div>`;
  const row = (t, n, all, more = '') => `<div class="prog"><p><span>${t}</span><span><b>${n.toLocaleString()}</b>${all ? ` / ${all.toLocaleString()}` : '개'}${more}</span></p>${all ? gauge(n, all) : ''}</div>`;
  const pct = (n, all) => all ? `<em>${n && n / all < .01 ? '1% 미만' : Math.floor(n / all * 100) + '%'}</em>` : '';

  function streak(log) {                                  // 오늘 아직 안 했으면 어제까지 이어진 날
    let d = today(), n = 0; const did = x => log[x] && solved(log[x]) + (log[x].heard || 0) > 0;
    if (!did(d)) d--;
    while (did(d)) { n++; d--; }
    return n;
  }
  function detail(log) {
    const d = log[sel] || {}, parts = [...KEYS.map(k => [k.name, d[k.key]]), ['복습', d.rev], ['들은 단어', d.heard]].filter(x => x[1]);
    return `<p class="day"><b>${name(sel)}</b> ${parts.length ? parts.map(([k, n]) => `<span>${k} ${n}</span>`).join('') : '<span>기록 없음</span>'}</p>`;
  }
  function calendar(log) {
    const now = dateOf(today()), first = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1), f = new Date(first), y = f.getUTCFullYear(), m = f.getUTCMonth();
    const start = first / 864e5, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), cells = [];
    for (let i = 0; i < f.getUTCDay(); i++) cells.push('<span></span>');
    for (let i = 0; i < days; i++) {
      const d = start + i, r = log[d] || {}, n = solved(r), lv = n >= 40 ? 3 : n >= 20 ? 2 : n || r.heard ? 1 : 0;
      cells.push(`<button data-act="stat" data-v="day" data-id="${d}" class="l${lv}" ${d > today() ? 'disabled' : ''} ${d === today() ? 'aria-current="date"' : ''} aria-pressed="${d === sel}" aria-label="${name(d)}, 푼 문제 ${n}개${full(r) ? ', 하루 분량 완료' : ''}"><span>${i + 1}</span><small>${full(r) ? '✓' : n || ''}</small></button>`);
    }
    return `<div class="calhead"><button class="icon" data-act="stat" data-v="move" data-id="1" aria-label="지난달">${ARROW('M14.500 6l-6 6 6 6')}</button><b>${y}년 ${m + 1}월</b><button class="icon" data-act="stat" data-v="move" data-id="-1" aria-label="다음 달" ${back ? '' : 'disabled'}>${ARROW('M9.500 6l6 6-6 6')}</button></div>
      <div class="cal">${[...'일월화수목금토'].map(x => `<i>${x}</i>`).join('')}${cells.join('')}</div>${detail(log)}
      <p class="key"><span class="l1"></span>1개부터 <span class="l2"></span>20개부터 <span class="l3"></span>40개부터<span class="r">✓ 하루 분량 완료</span></p>`;
  }
  const ARROW = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  function draw() {
    const log = read('log', {}), d = log[today()] || {}, n = streak(log);
    const late = KEYS.reduce((t, k) => t + WORDS[k.l].filter(w => k.b.known.has(w.id) && k.b.rev[w.id]?.d <= today()).length, 0);
    const now = KEYS.filter(k => d[k.key] || !k.b.suffix);         // 빈칸은 늘, 나머지는 오늘 푼 것만
    $('#main').innerHTML = `<section class="card stats"><h2>오늘 <span>${n ? `${n}일째 이어서` : ''}</span></h2>
        ${now.map(k => row(k.name, d[k.key] || 0, goal)).join('')}
        <div class="tiles">${[['새로 외움', fresh(d)], ['복습', d.rev || 0], ['들은 단어', d.heard || 0], ['틀린 단어', miss.size]].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>
        ${late ? `<p class="meta">지금 복습할 단어가 ${late}개 있습니다.</p>` : ''}</section>
      <section class="card stats"><h2>데일리 트래커</h2>${calendar(log)}</section>
      <section class="card stats"><h2>전체 진도</h2>
        ${KEYS.map(k => { const all = WORDS[k.l].length, got = WORDS[k.l].filter(w => k.b.known.has(w.id)).length; return row(k.name, got, all, pct(got, all)); }).join('')}</section>`;
  }
  return { draw, act(v, id) { if (v === 'move') { back = Math.max(0, back + +id); } else sel = +id; const y = scrollY; draw(); scrollTo(0, y); }, enter() { back = 0; sel = today(); } };
}
