import { state, saveSession, saveKey, saveActive } from '../store.js';
import * as L from '../logic.js';
import * as P from '../plans.js';
import { TYPES } from '../data.js';
import { phaseHint, phaseLine } from './phase.js';
import { pickToday } from './records.js';
import { announce } from './workout.js';
import { act, ask, esc, tag, dateKo, mins, openSheet, closeSheet, field, toast, $ } from './common.js';
import { go, render } from '../app.js';
import { isNative, native } from '../native.js';

const recentLoad = (s) => {
  const rirs = s.steps.flatMap((x) => (x.ex.evalType === 'rir' ? x.logs : [])).filter((l) => l.eval != null).map((l) => Number(l.eval));
  return rirs.length ? `평균 RIR ${(rirs.reduce((a, b) => a + b, 0) / rirs.length).toFixed(1)}` : '';
};
export const RATINGS = [['5', '너무 쉬움'], ['4', '쉬움'], ['3', '할 만함'], ['2', '힘듦'], ['1', '한계']];

const LIFT = ['LEG', 'PUSH', 'PULL'];
const doneToday = (type) => state.sessions.filter((s) => s.type === type && s.date === L.localDate());
const row = (name, sub, done, btn) => `<div class="line"><span>${name}<small>${sub}</small></span>${done ? `<span class="on-text">${done}</span>` : ''}${btn}</div>`;
const startBtn = (id, again) => `<button class="btn small${again ? ' ghost' : ''}" data-act="startRoutine" data-v="${id}">${again ? '한 번 더' : '시작'}</button>`;

/** 오늘의 훈련. 각 루틴은 웨이트 순환과 따로 시작하고 완료한다. */
function todayCard(weight) {
  const r = state.program.routines, today = L.localDate(), rows = [];
  const daily = (id, sub) => { if (r[id]) { const n = doneToday(r[id].type).length; rows.push(row(esc(r[id].name), sub, n ? (n > 1 ? `완료 ${n}회` : '완료') : '', startBtn(id, n))); } };
  daily('MORNING', '10~15분');
  const cores = ['AMCORE_A', 'AMCORE_B'].filter((id) => r[id]);
  if (cores.length) {
    const last = state.sessions.find((s) => s.type === 'AMCORE'), id = cores.find((x) => x !== last?.dayId) || cores[0], n = doneToday('AMCORE').length;
    const recent = state.sessions.filter((s) => s.type === 'AMCORE' && s.date > L.addDays(today, -8)).length;
    rows.push(row(esc(r[id].name), `선택 · 5~8분 · 최근 8일 ${recent}회 (권장 2~4회)`, n ? '완료' : '', startBtn(id, n)));
  }
  const due = [L.addDays(today, -7), today].map((d) => d.slice(0, 7)).filter((x, i, a) => a.indexOf(x) === i).flatMap((ym) => P.plannedIn(state.settings, ym)).filter((x) => x.date <= today && x.date > L.addDays(today, -7) && !P.planDone(state.sessions, x));
  const sprint = due.filter((x) => x.type === 'SPRINT').at(-1);
  const sprinted = state.sessions.some((s) => s.type === 'SPRINT' && sprint && s.date >= sprint.date);
  if (r.SPRINT && ((sprint && !sprinted) || doneToday('SPRINT').length)) rows.push(row(esc(r.SPRINT.name), sprint && sprint.date < today ? `${dateKo(sprint.date)} 예정` : '오늘 예정', doneToday('SPRINT').length ? '완료' : '', doneToday('SPRINT').length ? '' : startBtn('SPRINT')));
  if (weight) rows.push(weight);
  for (const t of ['TEAM', 'TEST']) if (due.some((x) => x.type === t && x.date === today) || doneToday(t).length) rows.push(row(TYPES[t].label, t === 'TEAM' ? '훈련 후 완료 기록' : '측정한 항목만 입력', doneToday(t).length ? '완료' : '', doneToday(t).length ? '' : `<button class="btn small" data-act="logToday" data-v="${t}">완료 기록</button>`));
  daily('NIGHT', '약 10분');
  return `<section class="card list"><h2>오늘의 훈련</h2>${rows.join('')}</section>`;
}
const weightRow = (name, sub) => { const n = state.sessions.filter((s) => LIFT.includes(s.type) && s.date === L.localDate()); return n.length ? row(esc(n.map((s) => s.name).join(', ')), state.program.phase === 'TEAM' ? '오늘 웨이트' : `다음: ${esc(name)}`, '완료', '') : row(esc(name), sub, '', ''); };

/** 요일 기반 팀 훈련 모드의 홈. 8일 순환 위치는 읽지도 바꾸지도 않는다. */
function teamHome() {
  const { active, program, settings, sessions } = state, today = L.localDate(), dow = new Date().getDay(), plan = P.WEEK[dow], day = plan.day && program.days[plan.day];
  const monday = L.addDays(today, -((dow + 6) % 7));
  const est = (d) => Math.round(L.estimateMs(L.buildSteps(program, d, settings.mode), undefined, program.gap) / L.MIN);
  const hero = active ? activeHero(active)
    : day ? `<p class="kicker">${'일월화수목금토'[dow]}요일${plan.optional ? ' · 선택' : ''}</p><h1>${esc(day.name.replace('팀 · ', ''))}</h1><p>${esc(day.focus)}</p><p class="est">본운동 예상 <b>${est(day.id)}분</b></p><button class="btn primary big" data-act="startDay" data-v="${day.id}">운동 시작</button>${plan.optional ? '<p class="muted">피곤하면 쉬어도 됩니다.</p>' : ''}`
      : plan.type ? `<p class="kicker">일요일</p><h1>팀 훈련</h1><p>오늘은 팀 훈련이 우선입니다.</p>${doneToday('TEAM').length ? '<p class="on-text">완료했습니다.</p>' : '<button class="btn primary big" data-act="logToday" data-v="TEAM">완료 기록</button>'}`
        : `<p class="kicker">${'일월화수목금토'[dow]}요일</p><h1>REST</h1><p>${plan.rest}</p>`;
  const week = [1, 2, 3, 4, 5, 6, 0].map((d, i) => {
    const w = P.WEEK[d], date = L.addDays(monday, i), s = sessions.find((x) => x.date >= monday && x.date <= L.addDays(monday, 6) && (w.day ? x.dayId === w.day : w.type && x.type === w.type));
    const name = w.type ? '팀 훈련' : w.rest || program.days[w.day].name.replace('팀 · ', '') + (w.optional ? ' (선택)' : '');
    return `<div class="line"><span><small>${'일월화수목금토'[d]} ${Number(date.slice(8))}일${date === today ? ' · 오늘' : ''}</small>${esc(name)}</span>${s ? '<span class="on-text">완료</span>' : w.day && !active ? `<button class="btn small ghost" data-act="startDay" data-v="${w.day}">${d === dow ? '시작' : '오늘 하기'}</button>` : ''}</div>`;
  }).join('');
  return `<section class="hero">${hero}</section>${phaseHint()}${todayCard(day ? weightRow(day.name.replace('팀 · ', ''), `본운동 약 ${est(day.id)}분`) : '')}<section class="card list"><h2>이번 주</h2>${week}</section>`;
}
const activeHero = (active) => `<p class="kicker">진행 중인 ${active.kind === 'routine' ? '루틴' : '운동'}</p><h1>${esc(active.name)}</h1><p>${dateKo(active.date)} 시작 · 저장된 지점부터 이어집니다.</p>
       <button class="btn primary big" data-act="resume">이어서 하기</button>`;
const recentCard = (last, rating) => `<section class="card"><h2>최근 운동</h2>${last
    ? `<button class="line" data-act="go" data-to="record/${esc(last.id)}"><span>${tag(last)} <span>${dateKo(last.date)}</span></span><span class="muted">${[L.totalMs(last) ? mins(L.totalMs(last)) : '', rating || recentLoad(last), last.status === 'partial' ? '미완료' : ''].filter(Boolean).join(' · ')}</span></button>`
    : '<p class="muted">아직 기록이 없습니다.</p>'}</section>`;

export function home() {
  const { cycle, active, program, settings, sessions } = state;
  const id = L.dayIdOf(cycle);
  const rest = id === 'REST';
  const day = program.days[id];
  const next = L.nextTraining(cycle);
  const last = sessions.find(L.isTraining);
  const est = day ? Math.round(L.estimateMs(L.buildSteps(program, id, settings.mode), undefined, program.gap) / L.MIN) : 0;
  const over = day && L.overruns(sessions, id);
  const rating = last && RATINGS.find(([v]) => v === String(last.rating))?.[1];

  const top = `<header class="top"><b>SWISS ARMY KNIFE</b><span class="muted">${dateKo(L.localDate())}</span></header>${phaseLine() ? `<p class="muted">${phaseLine()}</p>` : ''}`;
  if (program.phase === 'TEAM') return top + teamHome() + recentCard(last, rating);

  const hero = active
    ? activeHero(active)
    : rest
      ? `<p class="kicker">DAY ${String(cycle.dayNo).padStart(2, '0')}</p><h1>REST</h1><p>휴식 완료를 눌러야 다음 단계로 넘어갑니다.</p>
         <button class="btn primary big" data-act="restDone">휴식 완료</button>`
      : `<p class="kicker">DAY ${String(cycle.dayNo).padStart(2, '0')}</p><h1>${esc(day.name)}</h1><p>${esc(day.focus)}</p>
         <p class="est">본운동 예상 <b>${est}분</b> <span class="muted">/ 목표 90분</span></p>
         <button class="btn primary big" data-act="startWorkout">운동 시작</button>`;

  return `${top}
  <section class="hero">${hero}</section>${phaseHint()}
  ${todayCard(rest ? weightRow('REST', '8일 순환 휴식') : weightRow(day.name, `본운동 약 ${est}분 · 최대 90분`))}
  ${over ? `<section class="card warn"><b>${esc(day.name)} 프로그램 검토</b><p>최근 3회 중 2회 이상 90분을 넘겼습니다. 세트나 보조 종목을 줄일지 확인해 보세요.</p><button class="btn" data-act="go" data-to="program/${id}">프로그램 보기</button></section>` : ''}
  <section class="card">
    <div class="row"><h2>사이클 ${cycle.cycleNo}</h2><span class="muted">${cycle.dayNo} / 8일차</span></div>
    <div class="track" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<i class="${i + 1 < cycle.dayNo ? 'past' : i + 1 === cycle.dayNo ? 'now' : ''}"></i>`).join('')}</div>
    <dl class="kv"><dt>다음 운동</dt><dd>DAY ${next.dayNo} · ${esc(program.days[L.dayIdOf(next)].name)}</dd><dt>운동 모드</dt><dd>${settings.mode === 'adapt' ? '적응 모드 (세트 약 70%)' : '정상 모드'}</dd></dl>
    ${active ? '' : `<div class="pair"><button class="btn" data-act="addRest">휴식일 추가</button><button class="btn" data-act="skipDay">이 단계 건너뛰기</button></div>`}
  </section>
  ${recentCard(last, rating)}`;
}

const restRecord = (date) => ({ id: L.uid(), dayId: 'REST', name: 'REST', type: 'REST', date, startedAt: null, createdAt: Date.now(), status: 'done', manual: true, steps: [], time: null, durMin: null, rating: null, memo: '' });

function restSheet(title, body, action) {
  const today = L.localDate();
  const last = state.sessions.find((s) => LIFT.includes(s.type) || s.type === 'REST')?.date;
  const guess = last && L.addDays(last, 1) <= today ? L.addDays(last, 1) : today;
  openSheet(`<h2>${title}</h2><p class="muted">${body}</p>${field('휴식한 날짜', 'restDate', guess, { type: 'date', attr: `max="${today}" required` })}<div class="stack"><button class="btn primary" data-act="${action}">저장</button><button class="btn ghost" data-act="closeSheet">취소</button></div>`);
}
const restDate = () => { const v = $('[name=restDate]').value; if (!v) toast('날짜를 입력하세요.'); return v; };

act({
  resume: () => go('workout'),
  startWorkout: () => {
    if (state.active) return go('workout');
    state.active = L.newSession(state.program, state.cycle, L.dayIdOf(state.cycle), state.settings.mode, Date.now());
    saveActive();
    go('workout');
  },
  startDay: (el) => {
    if (state.active) return go('workout');
    state.active = Object.assign(L.newSession(state.program, state.cycle, el.dataset.v, state.settings.mode, Date.now()), { dayNo: null, cycleNo: null });
    saveActive();
    go('workout');
  },
  startRoutine: (el) => {
    if (state.active) { toast('진행 중인 훈련을 먼저 마치세요.'); return go('workout'); }
    state.active = L.newRoutine(state.program, el.dataset.v, Date.now());
    if (isNative) native('askNotifications').catch(() => {});
    announce(state.active, 'start');
    saveActive();
    go('workout');
  },
  logToday: (el) => { pickToday(); go('records'); setTimeout(() => { const b = document.querySelector('[data-act="recAdd"]'); if (b) { b.dataset.v = el.dataset.v; b.click(); } }, 50); },
  restDone: () => restSheet('휴식 완료', '캘린더에 휴식을 기록하고 다음 단계로 넘어갑니다.', 'restDoneSave'),
  addRest: () => restSheet('휴식일 추가', '캘린더에 휴식만 기록합니다. 현재 순환 단계는 그대로입니다.', 'addRestSave'),
  restDoneSave: async () => { const d = restDate(); if (!d) return; closeSheet(); await saveSession(restRecord(d), { cycle: L.advance(state.cycle) }); render(); },
  addRestSave: async () => { const d = restDate(); if (!d) return; closeSheet(); await saveSession(restRecord(d)); render(); toast('휴식일을 기록했습니다.'); },
  skipDay: async () => {
    const id = L.dayIdOf(state.cycle);
    if (await ask('이 단계를 건너뛸까요?', `DAY ${state.cycle.dayNo} ${id.replace('_', ' ')}을 기록 없이 넘깁니다.`, [['y', '건너뛰기', 'primary']])) {
      state.cycle = L.advance(state.cycle);
      await saveKey('cycle');
      render();
    }
  },
});
