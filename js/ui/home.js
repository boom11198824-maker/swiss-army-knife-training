import { state, saveSession, saveKey, saveActive } from '../store.js';
import * as L from '../logic.js';
import { act, ask, esc, tag, dateKo, mins, openSheet, closeSheet, field, toast, $ } from './common.js';
import { go, render } from '../app.js';

const recentLoad = (s) => {
  const rirs = s.steps.flatMap((x) => (x.ex.evalType === 'rir' ? x.logs : [])).filter((l) => l.eval != null).map((l) => Number(l.eval));
  return rirs.length ? `평균 RIR ${(rirs.reduce((a, b) => a + b, 0) / rirs.length).toFixed(1)}` : '';
};
export const RATINGS = [['5', '너무 쉬움'], ['4', '쉬움'], ['3', '할 만함'], ['2', '힘듦'], ['1', '한계']];

export function home() {
  const { cycle, active, program, settings, sessions } = state;
  const id = L.dayIdOf(cycle);
  const rest = id === 'REST';
  const day = program.days[id];
  const next = L.nextTraining(cycle);
  const last = sessions.find((s) => s.type !== 'REST');
  const est = day ? Math.round(L.estimateMs(L.buildSteps(program, id, settings.mode), undefined, program.gap) / L.MIN) : 0;
  const over = day && L.overruns(sessions, id);
  const rating = last && RATINGS.find(([v]) => v === String(last.rating))?.[1];

  const hero = active
    ? `<p class="kicker">진행 중인 운동</p><h1>${esc(active.name)}</h1><p>${dateKo(active.date)} 시작 · 저장된 지점부터 이어집니다.</p>
       <button class="btn primary big" data-act="resume">이어서 운동하기</button>`
    : rest
      ? `<p class="kicker">DAY ${String(cycle.dayNo).padStart(2, '0')}</p><h1>REST</h1><p>휴식 완료를 눌러야 다음 단계로 넘어갑니다.</p>
         <button class="btn primary big" data-act="restDone">휴식 완료</button>`
      : `<p class="kicker">DAY ${String(cycle.dayNo).padStart(2, '0')}</p><h1>${esc(day.name)}</h1><p>${esc(day.focus)}</p>
         <p class="est">본운동 예상 <b>${est}분</b> <span class="muted">/ 목표 90분</span></p>
         <button class="btn primary big" data-act="startWorkout">운동 시작</button>`;

  return `<header class="top"><b>SWISS ARMY KNIFE</b><span class="muted">${dateKo(L.localDate())}</span></header>
  <section class="hero">${hero}</section>
  ${over ? `<section class="card warn"><b>${esc(day.name)} 프로그램 검토</b><p>최근 3회 중 2회 이상 90분을 넘겼습니다. 세트나 보조 종목을 줄일지 확인해 보세요.</p><button class="btn" data-act="go" data-to="program/${id}">프로그램 보기</button></section>` : ''}
  <section class="card">
    <div class="row"><h2>사이클 ${cycle.cycleNo}</h2><span class="muted">${cycle.dayNo} / 8일차</span></div>
    <div class="track" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<i class="${i + 1 < cycle.dayNo ? 'past' : i + 1 === cycle.dayNo ? 'now' : ''}"></i>`).join('')}</div>
    <dl class="kv"><dt>다음 운동</dt><dd>DAY ${next.dayNo} · ${esc(program.days[L.dayIdOf(next)].name)}</dd><dt>운동 모드</dt><dd>${settings.mode === 'adapt' ? '적응 모드 (세트 약 70%)' : '정상 모드'}</dd></dl>
    ${active ? '' : `<div class="pair"><button class="btn" data-act="addRest">휴식일 추가</button><button class="btn" data-act="skipDay">이 단계 건너뛰기</button></div>`}
  </section>
  <section class="card"><h2>최근 운동</h2>${last
    ? `<button class="line" data-act="go" data-to="record/${esc(last.id)}"><span>${tag(last)} <span>${dateKo(last.date)}</span></span><span class="muted">${[L.totalMs(last) ? mins(L.totalMs(last)) : '', rating || recentLoad(last), last.status === 'partial' ? '미완료' : ''].filter(Boolean).join(' · ')}</span></button>`
    : '<p class="muted">아직 기록이 없습니다.</p>'}</section>`;
}

const restRecord = (date) => ({ id: L.uid(), dayId: 'REST', name: 'REST', type: 'REST', date, startedAt: null, createdAt: Date.now(), status: 'done', manual: true, steps: [], time: null, durMin: null, rating: null, memo: '' });

function restSheet(title, body, action) {
  const today = L.localDate();
  const last = state.sessions[0]?.date;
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
