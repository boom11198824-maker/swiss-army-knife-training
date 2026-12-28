import { state, saveKey } from '../store.js';
import { blankExercise, PRIORITY, EVAL, LOAD, CYCLE } from '../data.js';
import { act, ask, esc, num, openSheet, closeSheet, field, select, check, repsText, goalText, toast, $ } from './common.js';
import { newProgram, applyPhase, defaultDay, defaultRoutines, LIBRARY, WEEK } from '../plans.js';
import { phaseCard, librarySheet } from './phase.js';
import { go, render, route } from '../app.js';

const WARM = { LEG: 'LEG 워밍업', PUSH: 'PUSH 워밍업', PULL: 'PULL 워밍업' };
const isRoutine = (k) => k.startsWith('r-');
const listOf = (key) => (isRoutine(key) ? state.program.routines[key.slice(2)]?.items : WARM[key.replace('w-', '')] && key.startsWith('w-') ? state.program.warmups[key.slice(2)] : state.program.days[key]?.items);
const key = () => route()[1];

export function program() {
  const k = key();
  if (k && listOf(k)) return detail(k);
  const p = state.program, all = defaultRoutines();
  const team = `<section class="card list"><h2>팀 훈련 주간</h2>${[2, 3, 4, 5].map((d) => { const x = p.days[WEEK[d].day]; return `<button class="line" data-act="go" data-to="program/${x.id}"><span><small>${'일월화수목금토'[d]}요일</small>${esc(x.name)}</span><span class="muted">${esc(x.focus.split(' · ')[0])} · ${x.items.length}종목</span></button>`; }).join('')}</section>`;
  return `<header class="top"><b>프로그램</b></header>${phaseCard()}${p.phase === 'TEAM' ? team : ''}
  <section class="card list"><h2>8일 순환${p.phase === 'TEAM' ? ' (보관 중)' : ''}</h2>${CYCLE.map((id, i) => (id === 'REST' ? `<div class="line"><span><small>DAY ${i + 1}</small>REST</span><span class="muted">회복</span></div>`
    : `<button class="line" data-act="go" data-to="program/${id}"><span><small>DAY ${i + 1}</small>${esc(p.days[id].name)}</span><span class="muted">${esc(p.days[id].focus.split(' · ')[0])} · ${p.days[id].items.length}종목</span></button>`)).join('')}</section>
  <section class="card list"><h2>워밍업</h2>${Object.entries(WARM).map(([id, n]) => `<button class="line" data-act="go" data-to="program/w-${id}"><span>${n}</span><span class="muted">${p.warmups[id].length}종목</span></button>`).join('')}
    <button class="line" data-act="pHang"><span>공통 데드행</span><span class="muted">${p.hang.sets}세트 × ${p.hang.seconds}초 · 휴식 ${p.hang.rest}초</span></button>
    <button class="line" data-act="pGap"><span>종목 사이 휴식</span><span class="muted">${p.gap}초</span></button></section>
  <section class="card list"><h2>독립 루틴</h2>${Object.keys(all).map((id) => { const r = p.routines[id]; return r ? `<button class="line" data-act="go" data-to="program/r-${id}"><span>${esc(r.name)}</span><span class="muted">${r.items.length}종목</span></button>` : `<div class="line"><span class="muted">${all[id].name} · 삭제됨</span><button class="btn small" data-act="rRestore" data-v="${id}">되살리기</button></div>`; }).join('')}</section>
  <button class="btn danger" data-act="pResetAll">전체 프로그램을 기본값으로 복원</button>`;
}

function detail(k) {
  const rt = isRoutine(k) ? state.program.routines[k.slice(2)] : null, warm = k.startsWith('w-') || !!rt, items = listOf(k), d = state.program.days[k];
  return `<header class="top"><button class="icon" data-act="go" data-to="program" aria-label="뒤로">←</button><b>${esc(rt ? rt.name : warm ? WARM[k.slice(2)] : `${d.name} · ${d.focus.split(' · ')[0]}`)}</b><span></span></header>
  ${rt ? `<p>${esc(rt.about)}</p><button class="btn primary" data-act="startRoutine" data-v="${rt.id}">지금 시작</button>` : ''}<p class="muted">여기서 고친 내용은 다음 운동부터 적용됩니다. 과거 기록과 진행 중인 운동은 바뀌지 않습니다.</p>
  <section class="card list">${items.map((e, i) => `<div class="edit"><button class="line" data-act="pEdit" data-i="${i}"><span>${esc(e.name)}<small>${e.sets}세트 × ${repsText(e)}${warm ? (e.rest ? ` · 휴식 ${e.rest}초` : '') : ` · ${esc(goalText(e))} · 휴식 ${e.rest}초`}</small>${e.tempo ? `<small>${esc(e.tempo)}</small>` : ''}${warm ? '' : `<small class="pri-${e.priority}">${PRIORITY[e.priority]}${e.load === 'none' ? '' : e.targetWeight == null ? ' · 중량 미설정' : ` · ${e.targetWeight}kg`}${e.warmSets ? ` · 워밍업 ${e.warmSets}세트` : ''}</small>`}</span></button>
    <button class="icon" data-act="pMove" data-i="${i}" data-d="-1" aria-label="${esc(e.name)} 위로" ${i ? '' : 'disabled'}>↑</button><button class="icon" data-act="pMove" data-i="${i}" data-d="1" aria-label="${esc(e.name)} 아래로" ${i < items.length - 1 ? '' : 'disabled'}>↓</button></div>`).join('')}</section>
  ${warm ? '' : '<p class="muted">중요도가 코어·복근인 종목은 순서와 관계없이 메인 운동 뒤에 진행합니다.</p>'}
  <div class="stack"><button class="btn primary" data-act="pEdit" data-i="-1">종목 추가</button>${warm ? '' : '<button class="btn" data-act="libAdd">풋볼 라이브러리에서 추가</button>'}<button class="btn danger" data-act="pReset">이 목록을 기본값으로 복원</button>${rt ? '<button class="btn ghost danger" data-act="rDelete">이 루틴 삭제</button>' : ''}</div>`;
}

function editSheet(i) {
  const rt = isRoutine(key()), warm = key().startsWith('w-') || rt;
  const e = i < 0 ? blankExercise({ name: '', sets: warm ? 1 : 3, repMin: 10, repMax: 10, rest: warm ? 0 : 90, ...(warm ? {} : { load: 'machine', evalType: 'rir', rirMin: 2, rirMax: 2 }) }) : listOf(key())[i];
  openSheet(`<h2>${i < 0 ? '종목 추가' : '종목 수정'}</h2><form id="exForm" data-i="${i}">
    ${field('운동명', 'name', e.name, { text: true })}${warm ? '' : field('영문명', 'en', e.en, { text: true })}
    <div class="grid2">${field('세트', 'sets', e.sets)}${field('시간(초) · 시간 종목만', 'seconds', e.seconds)}${field('최소 반복', 'repMin', e.repMin)}${field('최대 반복', 'repMax', e.repMax)}
    ${rt ? field('휴식(초)', 'rest', e.rest) + field('거리 (예: 20m, 선택)', 'dist', e.dist ?? '', { text: true }) : ''}${warm ? '' : `${field('목표 RIR 최소', 'rirMin', e.rirMin)}${field('목표 RIR 최대', 'rirMax', e.rirMax)}${field('목표 중량 kg', 'targetWeight', e.targetWeight)}${field('세트 사이 휴식(초)', 'rest', e.rest)}${field('워밍업 세트 (0~4)', 'warmSets', e.warmSets ?? 0)}`}</div>
    ${warm ? '' : `${select('중요도', 'priority', Object.entries(PRIORITY), e.priority)}${select('운동 종류 (중량 기준)', 'load', Object.entries(LOAD), e.load)}${select('평가 방식', 'evalType', Object.entries(EVAL).filter(([v]) => v !== 'stretch' && v !== 'none'), e.evalType)}
    ${select('덤벨 개수', 'dbCount', [[2, '양손에 하나씩 (2개)'], [1, '1개']], e.dbCount)}${field('템포', 'tempo', e.tempo, { text: true })}${field('운동 목적', 'purpose', e.purpose, { text: true })}${field('강도 메모', 'note', e.note, { text: true })}${field('대체 운동 (쉼표로 구분)', 'alts', (e.alts || []).join(', '), { text: true })}`}
    ${field('자세 안내', 'cue', e.cue, { text: true })}${check('편측 운동 (횟수·시간은 한쪽 기준)', 'unilateral', e.unilateral)}${warm ? '' : check('중량 고정', 'fixedWeight', e.fixedWeight) + check('자동 증량 추천 대상 (2차 기능에서 사용)', 'autoProgress', e.autoProgress)}</form>
    <div class="stack"><button class="btn primary" data-act="pSave">저장</button>${i < 0 || warm ? '' : `<button class="btn" data-act="libReplace" data-i="${i}">풋볼 라이브러리 종목으로 교체</button>`}${i < 0 ? '' : `<button class="btn danger" data-act="pDel" data-i="${i}">종목 삭제</button>`}<button class="btn ghost" data-act="closeSheet">취소</button></div>`);
}
const done = async (msg) => { await saveKey('program'); closeSheet(); render(); if (msg) toast(msg); };

act({
  pEdit: (el) => editSheet(Number(el.dataset.i)),
  pMove: (el) => { const l = listOf(key()), i = Number(el.dataset.i), j = i + Number(el.dataset.d); [l[i], l[j]] = [l[j], l[i]]; done(); },
  pSave: () => {
    const f = $('#exForm'), i = Number(f.dataset.i), l = listOf(key()), warm = key().startsWith('w-') || isRoutine(key());
    const old = i < 0 ? blankExercise({ id: 'u' + Date.now().toString(36) }) : l[i];
    const v = {};
    for (const el of f.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') v[el.name] = el.checked;
      else if (['sets', 'seconds', 'repMin', 'repMax', 'rirMin', 'rirMax', 'targetWeight', 'rest', 'warmSets'].includes(el.name)) {
        v[el.name] = num(el.value);
        if (el.value.trim() && v[el.name] == null) return toast('숫자 칸에는 0 이상의 숫자만 입력하세요.');
      } else v[el.name] = el.value.trim();
    }
    if (!v.name) return toast('운동명을 입력하세요.');
    if (!Number.isInteger(v.sets) || v.sets < 1 || v.sets > 20) return toast('세트는 1~20 사이의 정수로 입력하세요.');
    v.seconds ||= null;
    if (!v.seconds && !v.repMin) return toast('반복 횟수나 시간을 입력하세요.');
    if (!v.seconds) v.repMax = Math.max(v.repMin, v.repMax ?? v.repMin); else v.repMin = v.repMax = null;
    if (isRoutine(key())) v.rest ??= 0;
    if (!warm) {
      v.rest ??= 0;
      v.warmSets ??= 0;
      if (!Number.isInteger(v.warmSets) || v.warmSets > 4) return toast('워밍업 세트는 0~4 사이의 정수로 입력하세요.');
      if (v.warmSets && (v.load === 'none' || v.seconds)) return toast('워밍업 세트는 중량을 쓰는 종목에만 넣을 수 있습니다.');
      v.dbCount = Number(v.dbCount);
      v.alts = v.alts.split(',').map((x) => x.trim()).filter(Boolean);
      if (v.seconds) v.evalType = 'time'; else if (v.evalType === 'time') v.evalType = 'form';
      if (v.fixedWeight && v.targetWeight == null) return toast('중량을 고정하려면 목표 중량을 입력하세요.');
    }
    const next = { ...old, ...v };
    if (i < 0) l.push(next); else l[i] = next;
    done('저장했습니다.');
  },
  pDel: async (el) => { const i = Number(el.dataset.i), l = listOf(key()); if (l.length === 1) return toast('마지막 종목은 삭제할 수 없습니다.'); if (await ask('종목을 삭제할까요?', `${l[i].name}을(를) 프로그램에서 뺍니다. 과거 기록은 남습니다.`, [['y', '삭제', 'danger']])) { l.splice(i, 1); done(); } },
  pReset: async () => {
    if (!await ask('기본값으로 복원할까요?', '이 목록에서 수정한 내용이 사라집니다. 운동 기록은 그대로입니다.', [['y', '복원', 'danger']])) return;
    const k = key(), id = k.slice(2);
    if (isRoutine(k)) state.program.routines[id] = defaultRoutines()[id]; else if (k.startsWith('w-')) state.program.warmups[id] = newProgram().warmups[id]; else state.program.days[k] = defaultDay(state.program, k);
    done('복원했습니다.');
  },
  pResetAll: async () => { if (await ask('전체 프로그램을 복원할까요?', '모든 단계와 루틴의 수정 내용이 기본값으로 돌아갑니다. 사용 중인 훈련 단계, 운동 기록, 순환 위치는 그대로입니다.', [['y', '전체 복원', 'danger']])) { const { loaded, phase } = state.program; state.program = applyPhase(applyPhase(newProgram(), loaded), phase); done('복원했습니다.'); } },
  libAdd: () => librarySheet(-1),
  libReplace: (el) => librarySheet(Number(el.dataset.i)),
  libPick: async (el) => {
    const i = Number(el.dataset.i), l = listOf(key()), e = structuredClone(LIBRARY[el.dataset.g][1][el.dataset.k]);
    if (l.some((x, k) => x.id === e.id && k !== i)) return toast('이미 이 프로그램에 있는 종목입니다.');
    if (i < 0) l.push(e); else { e.priority = l[i].priority; l[i] = e; }
    done(i < 0 ? `${e.name}을(를) 추가했습니다.` : `${e.name}(으)로 바꿨습니다.`);
  },
  rDelete: async () => { const id = key().slice(2), r = state.program.routines[id]; if (await ask('루틴을 삭제할까요?', `${r.name}을(를) 홈과 프로그램에서 뺍니다. 지난 기록은 남고, 기본값으로 되살릴 수 있습니다.`, [['y', '루틴 삭제', 'danger']])) { delete state.program.routines[id]; await saveKey('program'); go('program'); } },
  rRestore: (el) => { state.program.routines[el.dataset.v] = defaultRoutines()[el.dataset.v]; done('되살렸습니다.'); },
  pHang: () => { const h = state.program.hang; openSheet(`<h2>공통 데드행</h2><form id="hang">${field('세트', 'sets', h.sets)}${field('수행시간(초)', 'seconds', h.seconds)}${field('휴식(초)', 'rest', h.rest)}</form><div class="stack"><button class="btn primary" data-act="pHangSave">저장</button><button class="btn ghost" data-act="closeSheet">취소</button></div>`); },
  pGap: () => openSheet(`<h2>종목 사이 휴식</h2><p class="muted">한 종목의 마지막 세트를 마치면 자동으로 시작합니다. 0이면 쓰지 않습니다.</p><form id="gap">${field('휴식(초)', 'gap', state.program.gap)}</form><div class="stack"><button class="btn primary" data-act="pGapSave">저장</button><button class="btn ghost" data-act="closeSheet">취소</button></div>`),
  pGapSave: () => { const v = num($('#gap').gap.value); if (v == null) return toast('숫자를 확인하세요.'); state.program.gap = v; done('저장했습니다. 다음 운동부터 적용됩니다.'); },
  pHangSave: () => {
    const f = $('#hang'), v = { sets: num(f.sets.value), seconds: num(f.seconds.value), rest: num(f.rest.value) };
    if (!Number.isInteger(v.sets) || v.sets > 20 || !v.seconds || v.rest == null) return toast('숫자를 확인하세요.');
    state.program.hang = v; done('저장했습니다.');
  },
});
