// 훈련 단계 선택, 운동 라이브러리, 예정 관리
import { state, saveKey } from '../store.js';
import * as L from '../logic.js';
import * as P from '../plans.js';
import { TYPES } from '../data.js';
import { act, ask, esc, dateKo, field, select, openSheet, closeSheet, repsText, toast, $ } from './common.js';
import { render } from '../app.js';

/** 단계 선택 목록 (프로그램 화면) */
export function phaseCard() {
  const cur = state.program.phase, rec = P.recommendedPhase(L.localDate());
  return `<section class="card list"><h2>훈련 단계</h2>${Object.entries(P.PHASES).map(([k, v]) => `<button class="line" data-act="phOpen" data-v="${k}"><span>${v.name}<small>${v.period ? v.period + ' · ' : ''}${v.goal}</small></span><span class="${k === cur ? 'on-text' : 'muted'}">${k === cur ? '사용 중' : k === rec ? '권장' : '보기'}</span></button>`).join('')}</section>`;
}
/** 권장 단계 안내 (홈). 적용은 사용자가 직접 한다. */
export function phaseHint() {
  const today = L.localDate(), rec = P.recommendedPhase(today), cur = state.program.phase;
  if (rec && rec !== cur && state.settings.phaseHide !== rec) return `<section class="card"><p class="kicker">권장 훈련 단계</p><h2>${P.PHASES[rec].name} · ${P.PHASES[rec].goal}</h2><p class="muted">${P.PHASES[rec].period} 권장 단계입니다. 적용하기 전까지 지금 프로그램을 그대로 씁니다.</p><div class="pair"><button class="btn" data-act="phOpen" data-v="${rec}">변경 내용 보기</button><button class="btn ghost" data-act="phHide" data-v="${rec}">숨기기</button></div></section>`;
  return '';
}
export const phaseLine = () => { const c = state.program.phase, span = P.phaseSpan(c, L.localDate()); return c === 'BASE' ? '' : `${P.PHASES[c].name}${span ? ` · ${span}` : ''}`; };

/** 최근 4주의 실제 수행. 다음 단계의 세트를 정할 때 참고한다. */
function review() {
  const from = L.addDays(L.localDate(), -28), list = state.sessions.filter((s) => ['LEG', 'PUSH', 'PULL'].includes(s.type) && s.date >= from);
  if (!list.length) return '<p class="muted">최근 4주 운동 기록이 없어 참고할 수치가 없습니다.</p>';
  const logs = list.flatMap((s) => s.steps.filter((x) => x.phase === 'main' || x.phase === 'core').flatMap((x) => x.logs.map((l) => ({ ...l, rir: x.ex.evalType === 'rir' }))));
  const rir = logs.filter((l) => l.rir && l.eval != null).map((l) => Number(l.eval)), miss = logs.filter((l) => l.hit === false).length, over = list.filter((s) => s.time && L.mainMs(s, 0) > L.TARGET_MIN * L.MIN).length;
  return `<dl class="kv"><dt>최근 4주 운동</dt><dd>${list.length}회</dd><dt>평균 RIR</dt><dd>${rir.length ? (rir.reduce((a, b) => a + b, 0) / rir.length).toFixed(1) : '–'}</dd><dt>목표 반복 미달</dt><dd>${logs.length ? Math.round((miss / logs.length) * 100) : 0}%</dd><dt>90분 초과</dt><dd>${over}회</dd></dl><p class="muted">평균 RIR이 목표보다 낮거나 미달이 잦으면, 적용한 뒤 프로그램 편집에서 세트를 더 줄이세요.</p>`;
}

/** 종목 고르기: 편집 화면에서 추가하거나 지금 종목과 바꾼다. */
export function librarySheet(i) {
  openSheet(`<h2>${i < 0 ? '라이브러리에서 추가' : '라이브러리 종목으로 교체'}</h2><p class="muted">필요한 종목만 고르세요. 점프는 공간이 넓고 바닥이 적절한 곳에서만 합니다.</p>${P.LIBRARY.map(([name, list], g) => `<h3>${name}</h3><div class="list">${list.map((e, k) => `<button class="line" data-act="libPick" data-g="${g}" data-k="${k}" data-i="${i}"><span>${esc(e.name)}<small>${e.purpose}</small></span><span class="muted">${e.sets}세트 × ${repsText(e)}<br>휴식 ${e.rest}초</span></button>`).join('')}</div>`).join('')}<button class="btn ghost" data-act="closeSheet">닫기</button>`);
}

/* ---------- 예정 ---------- */
export function planRows(date) {
  const today = L.localDate();
  return P.plannedIn(state.settings, date.slice(0, 7)).filter((x) => x.date === date && !P.planDone(state.sessions, x)).map((x) => `<div class="line"><span><span class="tag plan ${TYPES[x.type].cls}">${TYPES[x.type].label}</span> <span class="muted">예정</span></span><span class="acts">${date <= today ? `<button class="btn small" data-act="${x.type === 'SPRINT' && date === today ? 'startRoutine' : 'recAdd'}" data-v="${x.type}">${x.type === 'SPRINT' && date === today ? '시작' : '완료 기록'}</button>` : ''}<button class="btn small ghost" data-act="planDel" data-d="${date}" data-v="${x.type}">예정 삭제</button></span></div>`).join('');
}
export function addPlan(date, type) {
  const s = state.settings;
  s.planOff = (s.planOff || []).filter((d) => !(type === 'TEAM' && d === date));
  if (!P.plannedIn(s, date.slice(0, 7)).some((x) => x.date === date && x.type === type)) s.plans = [...(s.plans || []), { date, type }];
}

act({
  phOpen: (el) => {
    const k = el.dataset.v, ph = P.PHASES[k], p = state.program, on = p.phase === k;
    const saved = k !== 'TEAM' && p.loaded !== k && p.shelf[k];
    const diff = on || k === 'TEAM' ? [] : P.diffDays(p.days, P.phaseDays(p, k));
    openSheet(`<h2>${ph.name}</h2><p>${ph.period ? ph.period + ' · ' : ''}${ph.goal}</p>
      ${ph.prio ? `<dl class="kv">${P.PRIO_NAMES.map((n, i) => `<dt>${n}</dt><dd>${ph.prio[i]}%</dd>`).join('')}</dl><p class="muted">훈련 방향을 나타내는 상대적인 우선순위이며 세트나 시간의 비율이 아닙니다.</p>` : ''}
      ${ph.points.length ? `<ul>${ph.points.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}${ph.spans.length ? `<dl class="kv">${ph.spans.map(([a, b, t]) => `<dt>${dateKo(a).split(' (')[0]}~${Number(b.slice(8))}일</dt><dd>${t}</dd>`).join('')}</dl>` : ''}
      ${k === 'TEAM' ? `<h3>주간 계획</h3><dl class="kv">${[1, 2, 3, 4, 5, 6, 0].map((d) => { const w = P.WEEK[d]; return `<dt>${'일월화수목금토'[d]}요일</dt><dd>${w.type ? '팀 훈련' : w.rest || `${p.days[w.day].focus}`}</dd>`; }).join('')}</dl>` : ''}
      ${ph.draft && !saved && !on ? `<section class="card warn"><p>${k === 'TEAM' ? '요일별 종목은 기존 종목으로 짠 초안입니다. 팀 훈련 강도에 맞춰 고치세요.' : '아래 구성은 초안입니다. 1월 기록을 보고 확정하세요.'}</p></section>` : ''}
      ${k === 'PERFORMANCE' && !on ? review() : ''}
      ${on ? '' : k === 'TEAM' ? '' : `<h3>${saved ? '보관해 둔 프로그램으로 바뀌는 내용' : '바뀌는 내용'}</h3>${diff.length ? diff.map(([n, l]) => `<details><summary>${n} · ${l.length}가지</summary><ul>${l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>`).join('') : '<p class="muted">바뀌는 종목이 없습니다.</p>'}`}
      <p class="muted">${on ? '지금 사용 중인 단계입니다. 종목은 아래 프로그램 목록에서 고칠 수 있습니다.' : '운동 기록과 8일 순환 위치는 바뀌지 않습니다. 지금 프로그램은 보관되어 언제든 되돌릴 수 있습니다.'}</p>
      <div class="stack">${on ? '' : `<button class="btn primary" data-act="phApply" data-v="${k}">${ph.name} 적용</button>`}<button class="btn ghost" data-act="closeSheet">닫기</button></div>`);
  },
  phApply: async (el) => {
    if (state.active) return toast('진행 중인 훈련을 먼저 마치세요.');
    P.applyPhase(state.program, el.dataset.v);
    await saveKey('program');
    closeSheet(); render(); scrollTo(0, 0);
    toast(`${P.PHASES[el.dataset.v].name}을(를) 적용했습니다.`);
  },
  phHide: (el) => { state.settings.phaseHide = el.dataset.v; saveKey('settings'); render(); toast('프로그램 화면에서 언제든 볼 수 있습니다.'); },
  planAdd: (el) => openSheet(`<h2>${dateKo(el.dataset.d)} 예정 추가</h2><form id="planForm" data-d="${el.dataset.d}">${select('훈련', 'type', P.PLAN_TYPES.map((t) => [t, TYPES[t].label]), 'SPRINT')}</form><div class="stack"><button class="btn primary" data-act="planSave">추가</button><button class="btn ghost" data-act="closeSheet">취소</button></div>`),
  planSave: async () => { const f = $('#planForm'); addPlan(f.dataset.d, f.type.value); await saveKey('settings'); closeSheet(); render(); },
  planDel: async (el) => {
    const { d, v } = el.dataset, s = state.settings;
    if (!await ask('예정을 삭제할까요?', `${dateKo(d)} ${TYPES[v].label} 예정만 지웁니다. 완료한 기록은 그대로입니다.`, [['y', '예정 삭제', 'danger']])) return;
    s.plans = (s.plans || []).filter((x) => !(x.date === d && x.type === v));
    if (v === 'TEAM') s.planOff = [...(s.planOff || []), d];
    await saveKey('settings'); render();
  },
});
