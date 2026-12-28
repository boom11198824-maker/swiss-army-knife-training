import { state, saveSession, deleteSession } from '../store.js';
import * as L from '../logic.js';
import { TYPES } from '../data.js';
import { act, onInput, ask, esc, num, fmt, mins, dateKo, tag, openSheet, closeSheet, field, select, check, chips, evalChips, goalText, repsText, loadHint, logFull, toast, $ } from './common.js';
import { RATINGS } from './home.js';
import { go, render, route } from '../app.js';

let ym = L.localDate().slice(0, 7);
let picked = L.localDate();
const shift = (n) => { const [y, m] = ym.split('-').map(Number); ym = L.localDate(new Date(y, m - 1 + n, 1, 12).getTime()).slice(0, 7); };

export function records() {
  const [y, m] = ym.split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate(), today = L.localDate();
  const sum = L.monthSummary(state.sessions, ym);
  const cell = (d) => {
    const date = `${ym}-${String(d).padStart(2, '0')}`;
    const list = state.sessions.filter((s) => s.date === date).reverse(), body = state.body.some((b) => b.date === date);
    return `<button class="day${date === today ? ' today' : ''}${date === picked ? ' sel' : ''}" data-act="calPick" data-v="${date}" aria-label="${dateKo(date)} ${list.map((s) => esc(s.name)).join(', ')}${body ? ' 인바디' : ''}"><span class="dn">${d}${body ? '<i class="bodymark" title="인바디 측정">◆</i>' : ''}</span>${list.slice(0, 2).map(tag).join('')}${list.length > 2 ? `<small>+${list.length - 2}</small>` : ''}</button>`;
  };
  const list = state.sessions.filter((s) => s.date === picked), bodies = state.body.filter((b) => b.date === picked);
  return `<header class="top"><b>운동 기록</b></header>
  <section class="card"><div class="row"><button class="icon" data-act="calMove" data-d="-1" aria-label="이전 달">‹</button><h2>${y}년 ${m}월</h2><button class="icon" data-act="calMove" data-d="1" aria-label="다음 달">›</button><button class="btn small" data-act="calToday">오늘</button></div>
    <div class="cal head">${[...'일월화수목금토'].map((d) => `<span>${d}</span>`).join('')}</div><div class="cal">${'<span></span>'.repeat(lead)}${Array.from({ length: days }, (_, i) => cell(i + 1)).join('')}</div>
    <p class="muted legend"><span>◆ 인바디</span><span>점선 테두리: 미완료</span></p></section>
  <section class="card"><div class="goal three"><div><small>월간 운동</small><b class="num">${sum.workouts}회</b></div><div><small>운동시간</small><b class="num">${mins(sum.ms)}</b></div><div><small>미완료</small><b class="num">${sum.partial}회</b></div></div><p class="legend"><span class="tag t-leg">LEG ${sum.LEG}</span><span class="tag t-push">PUSH ${sum.PUSH}</span><span class="tag t-pull">PULL ${sum.PULL}</span></p></section>
  <section class="card list"><h2>${dateKo(picked)}</h2>${list.map((s) => `<button class="line" data-act="go" data-to="record/${esc(s.id)}"><span>${tag(s)}${s.status === 'partial' ? ' <span class="muted">미완료</span>' : ''}</span><span class="muted">${L.totalMs(s) ? mins(L.totalMs(s)) : '보기'}</span></button>`).join('')}
    ${bodies.map((b) => `<button class="line" data-act="go" data-to="body"><span>◆ 인바디</span><span class="muted">${b.weight == null ? '' : fmt(b.weight) + 'kg'}</span></button>`).join('')}
    ${list.length || bodies.length ? '' : '<p class="muted">기록이 없습니다.</p>'}
    ${picked <= today ? '<button class="btn" data-act="recAdd">이 날짜에 기록 추가</button>' : ''}</section>`;
}

const rec = () => state.sessions.find((s) => s.id === route()[1]);
const save = async (r) => { await saveSession(r); render(); };

export function record() {
  const s = rec();
  if (!s) return `<header class="top"><button class="icon" data-act="go" data-to="records" aria-label="뒤로">←</button><b>기록 없음</b><span></span></header>`;
  const steps = s.steps.map((x, i) => ({ x, i })).filter(({ x }) => !['warmup', 'prep'].includes(x.phase));
  const warm = s.steps.filter((x) => x.phase === 'warmup');
  return `<header class="top"><button class="icon" data-act="go" data-to="records" aria-label="뒤로">←</button><b>${esc(s.name)}</b><span class="muted">${s.status === 'partial' ? '미완료' : ''}</span></header>
  <section class="card"><div class="grid2">${field('날짜', 'date', s.date, { type: 'date', attr: 'data-on="recDate" required' })}${s.type === 'REST' ? '' : field('총 시간(분)', 'dur', s.durMin ?? (Math.round(L.totalMs(s) / L.MIN) || ''), { attr: 'data-on="recDur"' })}</div>
    ${s.time ? `<dl class="kv">${s.cycleNo ? `<dt>사이클</dt><dd>${s.cycleNo}회차 · DAY ${s.dayNo} · ${s.mode === 'adapt' ? '적응' : '정상'} 모드</dd>` : ''}<dt>본운동 실제 / 예상</dt><dd>${mins(L.mainMs(s, 0))} / ${s.estMin}분</dd><dt>워밍업 · 준비</dt><dd>${mins(s.time.warmup)} · ${mins(s.time.prep)}</dd><dt>데드행 · 메인 · 코어</dt><dd>${mins(s.time.hang)} · ${mins(s.time.main)} · ${mins(s.time.core)}</dd><dt>타이머 휴식</dt><dd>${mins(L.restMs(s))}</dd><dt>워밍업 완료</dt><dd>${warm.filter((x) => x.status === 'done').length}/${warm.length}</dd></dl>` : ''}
    ${s.type === 'REST' ? '' : `<div class="q"><span>전체 난이도</span>${chips('recRating', RATINGS, s.rating)}</div>`}
    <label class="field"><span>메모</span><textarea rows="2" data-on="recMemo">${esc(s.memo)}</textarea></label>
    ${s.status === 'partial' || (s.manual && s.steps.length) ? check('운동 완료로 표시', 'recDone', s.status === 'done').replace('name="recDone"', 'name="recDone" data-on="recDone"') : ''}</section>
  ${steps.map(({ x, i }) => { const v = L.volume(x); return `<section class="card list"><div class="row"><h3>${esc(x.ex.name)}</h3><span class="muted">${x.status === 'skipped' ? '건너뜀' : v ? `볼륨 ${fmt(v)}kg` : ''}</span></div><p class="muted">목표 ${x.sets}세트 × ${repsText(x.ex)} ${esc(goalText(x.ex))}${x.replaced ? ` · ${esc(x.replaced)} 대체` : ''}${x.overall ? ` · 종목 평가 ${RATINGS.find(([r]) => r === x.overall)?.[1] || ''}` : ''}</p>
    ${x.logs.map((l, k) => `<button class="line" data-act="recLog" data-s="${i}" data-l="${k}"><span><small>${k + 1}세트</small>${esc(logFull(x.ex, l))}</span><span class="muted">${l.hit === false ? '목표 미달' : ''}${l.memo ? ' 메모' : ''}</span></button>`).join('')}<button class="btn small" data-act="recLog" data-s="${i}" data-l="-1">세트 추가</button></section>`; }).join('')}
  <button class="btn danger" data-act="recDelete">이 기록 삭제</button><p class="muted">기록을 고치거나 지워도 현재 순환 단계는 바뀌지 않습니다.</p>`;
}

function logSheet(si, li) {
  const st = rec().steps[si], { ex } = st, l = st.logs[li] || { ...(st.logs.at(-1) || {}), eval: null, formBreak: false, memo: '' };
  openSheet(`<h2>${esc(ex.name)} ${li < 0 ? '세트 추가' : `${li + 1}세트`}</h2><form id="recForm" data-s="${si}" data-l="${li}" data-eval="${esc(l.eval ?? '')}">
    ${ex.seconds ? field('시간 (초)', 'seconds', l.seconds) : `${ex.load === 'none' ? '' : field(`중량 kg · ${loadHint(ex)}`, 'weight', l.weight)}${field('횟수', 'reps', l.reps)}`}${check('자세 무너짐', 'formBreak', l.formBreak)}${field('메모', 'memo', l.memo, { text: true })}</form>
    <div class="q">${evalChips('recEval', ex, l.eval)}</div><div class="stack"><button class="btn primary" data-act="recLogSave">저장</button>${li < 0 ? '' : '<button class="btn danger" data-act="recLogDel">이 세트 삭제</button>'}<button class="btn ghost" data-act="closeSheet">취소</button></div>`);
}
const copy = () => structuredClone(rec());

act({
  calMove: (el) => { shift(Number(el.dataset.d)); render(); },
  calToday: () => { picked = L.localDate(); ym = picked.slice(0, 7); render(); },
  calPick: (el) => { picked = el.dataset.v; render(); },
  recAdd: () => openSheet(`<h2>${dateKo(picked)} 기록 추가</h2><p class="muted">캘린더에만 기록되며 현재 순환 단계는 바뀌지 않습니다.</p><form id="addRec">${select('운동', 'kind', [...Object.values(state.program.days).map((d) => [d.id, d.name]), ['REST', 'REST'], ['SPRINT', '업힐 스프린트'], ['MOBILITY', '모빌리티·유연성']], 'LEG_A')}${field('운동시간(분, 선택)', 'dur', '')}</form><div class="stack"><button class="btn primary" data-act="recAddSave">추가</button><button class="btn ghost" data-act="closeSheet">취소</button></div>`),
  recAddSave: async () => {
    const f = $('#addRec'), k = f.kind.value, d = state.program.days[k];
    const s = L.manualSession({ program: state.program, type: d ? d.type : k, dayId: d ? k : null, date: picked, now: Date.now() });
    s.durMin = k === 'REST' ? null : num(f.dur.value);
    if (!TYPES[s.type]) return;
    closeSheet();
    await saveSession(s);
    if (k === 'REST') render(); else go('record/' + s.id);
  },
  recRating: (el) => save({ ...copy(), rating: el.dataset.v }),
  recLog: (el) => logSheet(Number(el.dataset.s), Number(el.dataset.l)),
  recEval: (el) => { $('#recForm').dataset.eval = el.dataset.v; el.parentElement.querySelectorAll('.chip').forEach((c) => { c.classList.toggle('on', c === el); c.setAttribute('aria-pressed', c === el); }); },
  recLogSave: async () => {
    const f = $('#recForm'), r = copy(), st = r.steps[f.dataset.s], i = Number(f.dataset.l), { ex } = st;
    const main = num(f[ex.seconds ? 'seconds' : 'reps'].value), weight = f.weight ? num(f.weight.value) : null;
    if (main == null || (f.weight?.value.trim() && weight == null)) return toast('숫자를 확인하세요.');
    const patch = { weight, reps: ex.seconds ? null : main, seconds: ex.seconds ? main : null, eval: f.dataset.eval || null, formBreak: f.formBreak.checked, memo: f.memo.value };
    if (i < 0) { st.logs.push({ at: null, rest: null }); st.status = 'done'; }
    L.editLog(st, i < 0 ? st.logs.length - 1 : i, patch);
    closeSheet(); await save(r);
  },
  recLogDel: async () => { const f = $('#recForm'), r = copy(); r.steps[f.dataset.s].logs.splice(Number(f.dataset.l), 1); closeSheet(); await save(r); },
  recDelete: async () => { const s = rec(); if (await ask('기록을 삭제할까요?', `${dateKo(s.date)} ${s.name} 기록이 삭제되며 되돌릴 수 없습니다.`, [['y', '삭제', 'danger']])) { await deleteSession(s.id); go('records'); } },
});
onInput({
  recDate: (el) => { if (!el.value) return render(); picked = el.value; ym = picked.slice(0, 7); save({ ...copy(), date: el.value }); },
  recDur: (el) => { const v = num(el.value); if (el.value.trim() && v == null) { toast('숫자를 확인하세요.'); return render(); } save({ ...copy(), durMin: v }); },
  recMemo: (el) => save({ ...copy(), memo: el.value }),
  recDone: (el) => save({ ...copy(), status: el.checked ? 'done' : 'partial' }),
});
