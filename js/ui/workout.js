import { state, saveActive, saveSession, saveKey } from '../store.js';
import * as L from '../logic.js';
import { PRIORITY, LANDING } from '../data.js';
import { addPlan } from './phase.js';
import { act, onInput, ask, esc, num, fmt, clock, mins, dateKo, toast, openSheet, closeSheet, chips, evalChips, repsText, goalText, loadHint, logText, logFull, field, check, alertUser, speak, plyoFields, readPlyo, $ } from './common.js';
import { RATINGS } from './home.js';
import { go, render } from '../app.js';
import { isNative, native } from '../native.js';

const S = () => state.active;
const PHASE = { warmup: '워밍업', plyo: '플라이오메트릭', routine: '루틴', hang: '데드행', prep: '워밍업 세트', main: '메인 운동', core: '코어·복근' };
/** 상태를 바꾸고 즉시 저장한 뒤 다시 그린다. */
const commit = () => { saveActive(); render(); };
const isEmptyWeight = (ex, w) => ex.load !== 'none' && w == null;
let weightWarned = null;
/** 중량이 비어 있으면 세트마다 한 번만 알리고 멈춘다. */
function needWeight(st) {
  const s = S(), key = `${s.id}/${s.cursor}/${st.logs.length}`;
  if (st.ex.load === 'none' || !isEmptyWeight(st.ex, draft().weight) || weightWarned === key) return false;
  weightWarned = key;
  $('#in-weight')?.focus();
  toast('중량을 입력하세요. 한 번 더 누르면 중량 없이 기록합니다.');
  return true;
}

function draft() {
  const s = S(), st = L.current(s);
  s.draft ||= L.makeDraft(st, L.lastRecord(state.sessions, s.dayId, st.ex.id), L.workWeight(s, st.ex));
  return s.draft;
}
/** 워밍업 세트의 기준이 되는 오늘 본세트 중량. 처음 열 때 지난 기록이나 목표에서 가져온다. */
function prepWork(s, st) {
  const main = s.steps.find((x) => x.phase !== 'prep' && x.ex.id === st.forId);
  if (st.work === undefined) st.work = main ? L.makeDraft({ ex: main.ex, logs: [] }, L.lastRecord(state.sessions, s.dayId, st.forId)).weight : null;
  return st.work;
}
const warmText = (st, k) => { const t = L.warmTarget(st, k); return `${t.weight == null ? `${t.pct}%` : `${fmt(t.weight)}kg`} × ${t.reps}회`; };
const tempoLine = (ex) => (ex.tempo ? `<p class="tempo">템포 · ${esc(ex.tempo)}</p>` : '');

/* ---------- 화면 ---------- */
export function workout() {
  const s = S();
  if (!s) return `<section class="card"><p>진행 중인 운동이 없습니다.</p><button class="btn primary" data-act="go" data-to="home">홈으로</button></section>`;
  if (s.stage === 'check') return checkView(s);
  if (s.stage === 'finish') return finishView(s);
  if (s.pausedAt != null) return `${head(s)}<section class="center"><p class="kicker">일시정지</p><h1>${esc(L.current(s).ex.name)}</h1><p class="muted">운동시간과 휴식 타이머가 멈춰 있습니다.</p><button class="btn primary big" data-act="wResume">계속하기</button><button class="btn" data-act="wEnd">${s.kind === 'routine' ? '루틴 종료' : '운동 종료'}</button></section>`;
  if (s.between) return betweenView(s);
  if (s.timer?.kind === 'rest') return restView(s);
  if (s.timer?.kind === 'ready') return readyView(s);
  if (s.timer?.kind === 'work') return workView(s);
  return setView(s);
}

function checkView(s) {
  const c = s.condition;
  const scale = [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']];
  return `<header class="top"><button class="icon" data-act="cancelCheck" aria-label="뒤로">←</button><b>${esc(s.name)} · 컨디션 체크</b><span></span></header>
  <section class="card"><p class="muted">선택 사항입니다. 바로 시작해도 됩니다.</p>
    <div class="q"><span>전날 수면시간</span>${chips('cond', [['5', '5시간 이하'], ['6', '6'], ['7', '7'], ['8', '8 이상']], c.sleep, 'data-k="sleep"')}</div>
    <div class="q"><span>피로도 <small>1 가벼움 – 5 매우 피곤</small></span>${chips('cond', scale, c.fatigue, 'data-k="fatigue"')}</div>
    <div class="q"><span>근육통 <small>1 없음 – 5 심함</small></span>${chips('cond', scale, c.soreness, 'data-k="soreness"')}</div>
    <div class="q"><span>통증이나 불편함</span>${chips('cond', [['false', '없음'], ['true', '있음']], c.pain, 'data-k="pain"')}</div>
    <label class="field"><span>메모</span><input type="text" value="${esc(c.memo)}" data-on="condMemo"></label>
  </section>
  ${s.type === 'LEG' && state.sessions.some((x) => x.type === 'SPRINT' && x.date === s.date) ? '<section class="card warn"><p>오늘 스프린트를 했습니다. 하체 보조 세트를 줄이거나 적응 모드로 진행하는 것을 검토하세요.</p></section>' : ''}
  ${c.pain ? '<section class="card warn"><p>통증이 있는 동작은 건너뛰거나 대체하세요. 통증이 이어지면 운동을 쉬고 전문가와 상의하는 것이 좋습니다.</p></section>' : c.fatigue >= 4 || c.soreness >= 4 ? '<section class="card warn"><p>피로나 근육통이 높습니다. 적응 모드로 줄이거나 하루 쉬는 것도 고려해 보세요.</p></section>' : ''}
  <section class="card"><h2>운동 모드</h2>${chips('wMode', [['adapt', '적응 모드'], ['normal', '정상 모드']], s.mode)}
    <p class="muted">${s.mode === 'adapt' ? '정규 세트의 약 70%, 목표 RIR 3~4로 진행합니다. 처음 1~2사이클에 권장합니다. 폭발력 운동과 노르딕 컬은 강도를 낮춰도 됩니다.' : '정규 프로그램의 세트와 목표 RIR을 그대로 적용합니다.'}</p>
    <p>본운동 예상 <b>${s.estMin}분</b></p></section>
  ${s.steps.some((x) => x.phase === 'plyo') ? '<section class="card"><p>점프 운동은 공간이 넓고 바닥이 적절할 때만 하세요. 어렵다면 해당 종목을 건너뛰어도 됩니다.</p></section>' : ''}
  <div class="dock"><button class="btn primary big" data-act="wStart">워밍업 시작</button></div>`;
}

function head(s) {
  const now = Date.now(), m = L.mainMs(s, now);
  const ph = L.current(s).phase;
  const list = s.steps.filter((x) => x.phase === ph);
  if (s.kind === 'routine') return `<header class="top"><button class="icon" data-act="go" data-to="home" aria-label="홈으로">←</button><div class="mid"><b>${esc(s.name)}</b><small>${s.cursor + 1}/${s.steps.length}</small></div><div class="mid right"><b id="elapsed" class="num">${clock(L.totalMs(s, now))}</b><small>예상 ${s.estMin}분</small></div></header>`;
  const level = L.noticeLevel(m);
  return `<header class="top"><button class="icon" data-act="go" data-to="home" aria-label="홈으로">←</button>
    <div class="mid"><b>${esc(s.name)}</b><small>${PHASE[ph]} ${list.indexOf(L.current(s)) + 1}/${list.length}</small></div>
    <div class="mid right"><b id="elapsed" class="num">${clock(m)}</b><small>본운동 / 90분</small></div></header>
    ${level > s.noticeAck ? notice(s, level) : ''}`;
}
function notice(s, level) {
  const left = Math.round(L.estimateMs(s.steps, undefined, s.gap) / L.MIN), core = Math.round(L.estimateMs(s.steps, ['core'], s.gap) / L.MIN);
  const text = {
    70: `70분이 지났습니다. 남은 운동은 약 ${left}분입니다.`,
    80: `80분이 지났습니다. 마무리를 준비하세요. 코어·복근에 약 ${core}분이 필요합니다.`,
    90: '목표 시간 90분에 도달했습니다. 종료하거나 보조 종목을 생략할 수 있습니다.',
    100: '최대 권장시간 100분에 도달했습니다. 하던 세트를 마치고 종료하는 것을 권장합니다.',
  }[level];
  return `<section class="card warn"><p>${text}</p><div class="pair"><button class="btn" data-act="wTrim">생략할 종목 고르기</button><button class="btn" data-act="wAck" data-v="${level}">계속하기</button></div></section>`;
}

function lastLine(s, st) {
  const r = L.lastRecord(state.sessions, s.dayId, st.ex.id);
  if (!r) return '<p class="last muted">지난 기록 없음</p>';
  const other = r.session.dayId === s.dayId ? '' : ` · ${esc(r.session.name)}`;
  return `<p class="last"><span class="muted">지난 기록 ${dateKo(r.session.date)}${other}</span><br>${r.step.logs.map((l) => esc(logFull(st.ex, l))).join('<br>')}</p>`;
}
const setChips = (st, i) => `<div class="sets">${Array.from({ length: st.sets }, (_, k) => (st.logs[k]
  ? `<button class="set done" data-act="wEditLog" data-s="${i}" data-l="${k}"><small>${k + 1}세트</small>${esc(logText(st.ex, st.logs[k]))}</button>`
  : `<span class="set${k === st.logs.length ? ' now' : ''}"><small>${k + 1}세트</small>${st.forId ? warmText(st, k) : '–'}</span>`)).join('')}</div>`;

/** 방금 끝낸 세트 평가. 휴식이 이미 시작된 상태에서 입력한다. */
function rateLast(st, i) {
  const k = st.logs.length - 1, l = st.logs[k];
  if (!l) return '';
  const x = `data-s="${i}" data-l="${k}"`;
  if (st.ex.evalType === 'plyo') return `<div class="q rate"><span>${k + 1}세트 · 폭발력이 유지됐나요?</span>${evalChips('wRate', st.ex, l.eval, x)}<span>착지는 안정적이었나요?</span>${chips('wLand', LANDING, l.landing, x)}<div class="pair"><button class="chip wide${l.pain ? ' on' : ''}" aria-pressed="${!!l.pain}" data-act="wPain" ${x}>불편감 있음</button><button class="chip wide" data-act="wEditLog" ${x}>접촉 ${fmt(l.contacts)}회 · 높이·거리</button></div>${l.pain ? '<p class="go">불편하면 남은 점프는 건너뛰세요.</p>' : l.eval === 'lost' || l.landing === 'bad' ? '<p class="go">폭발력이나 착지가 떨어졌습니다. 이 종목은 여기서 마쳐도 됩니다.</p>' : ''}</div>`;
  const title = { rir: '더 할 수 있었던 횟수 (RIR)', speed: '속도가 유지됐나요?', form: '자세는 어땠나요?' }[st.ex.evalType];
  if (!title) return st.ex.evalType === 'time' ? `<p class="muted">${k + 1}세트 ${esc(logFull(st.ex, l))}</p>` : '';
  return `<div class="q rate"><span>${k + 1}세트 · ${title}</span>${evalChips('wRate', st.ex, l.eval, x)}
    ${st.ex.evalType === 'rir' || st.ex.dist ? `<button class="chip wide${l.formBreak ? ' on' : ''}" aria-pressed="${l.formBreak}" data-act="wForm" ${x}>자세 무너짐</button>` : ''}${st.ex.dist && (l.formBreak || l.eval === 'lost' || l.eval === 'slower') ? '<p class="go">횟수를 채우지 않아도 됩니다.</p><button class="btn" data-act="wEnd">여기서 마치기</button>' : ''}</div>`;
}

function setView(s) {
  const st = L.current(s), { ex } = st, i = s.cursor;
  if (st.phase === 'warmup') return warmView(s, st);
  if (st.phase === 'routine') return routineView(s, st, i);
  if (st.forId) return prepView(s, st, i);
  if (st.phase === 'prep') return `${head(s)}<section class="exercise"><p class="kicker">${esc(ex.note)}</p><h1>메인 리프트 준비 세트</h1>
    <p>가벼운 중량부터 본세트 중량까지 단계적으로 올리세요. 본운동 시간에는 포함되지 않습니다.</p>
    ${lastLine(s, s.steps.find((x) => x.ex.name === ex.note && x.phase !== 'prep') || st)}</section>
    <div class="dock"><button class="btn primary big" data-act="wPrepDone">준비 완료</button><button class="btn ghost" data-act="wMenu">더보기</button></div>`;
  const over = s.restOverAt != null;
  const n = st.logs.length + 1;
  const timed = !!ex.seconds;
  const loaded = ex.load !== 'none', d = timed && !loaded ? null : draft();
  const oneRm = ex.id === 'speed-trapbar' ? (state.settings.trapbar1rm ? `<p class="muted">1RM ${fmt(state.settings.trapbar1rm)}kg 기준 40~50%: ${fmt(state.settings.trapbar1rm * 0.4)}~${fmt(state.settings.trapbar1rm * 0.5)}kg</p>` : '<p class="muted">설정에 트랩바 1RM을 입력하면 참고 범위를 보여줍니다.</p>') : '';
  return `${head(s)}
  <section class="exercise">
    ${over ? `<p class="go">휴식 종료 <span id="over" class="num">+${clock(Date.now() - s.restOverAt)}</span> · ${n}세트를 시작하세요</p>` : ''}
    <h1>${esc(ex.name)}</h1>${ex.en ? `<p class="muted">${esc(ex.en)}</p>` : ''}
    <div class="goal"><div><small>세트</small><b class="num">${n}<i>/${st.sets}</i></b></div><div><small>목표</small><b>${repsText(ex)}</b></div><div><small>${ex.evalType === 'rir' ? '강도' : '기준'}</small><b class="${goalText(ex).length > 8 ? 'long' : ''}">${esc(goalText(ex)) || '–'}</b></div><div><small>휴식</small><b>${ex.rest}초</b></div></div>
    ${tempoLine(ex)}<p class="cue">${esc(ex.cue)}</p>
    ${d ? `<div class="inputs">${loaded ? stepper('중량 kg', 'weight', d.weight, ex, loadHint(ex)) : ''}${timed ? '' : stepper(ex.unilateral ? '횟수 (한쪽)' : '횟수', 'reps', d.reps, ex, '')}</div>` : ''}
    ${setChips(st, i)}
    ${st.logs.length && st.logs[st.logs.length - 1].eval == null ? rateLast(st, i) : ''}
    ${lastLine(s, st)}${oneRm}
  </section>
  <div class="dock">${timed
    ? `<button class="btn primary big" data-act="wWork">${ex.unilateral ? (s.side === 'L' ? '왼쪽 ' : '오른쪽 ') : ''}${ex.seconds}초 시작</button>`
    : '<button class="btn primary big" data-act="wDone">세트 완료</button>'}<button class="btn ghost" data-act="wMenu">더보기</button></div>`;
}
const warmBox = (st, i) => `<p class="huge">${warmText(st, st.logs.length)}</p><p class="muted">본세트 중량의 ${L.warmTarget(st, st.logs.length).pct}%${st.ex.unilateral ? ' · 횟수는 한쪽 기준' : ''}${st.work ? '' : ' · 아래에 중량을 넣으면 kg으로 계산합니다'}</p>${setChips(st, i)}`;
function prepView(s, st, i) {
  const { ex } = st, n = st.logs.length + 1, over = s.restOverAt != null;
  prepWork(s, st);
  return `${head(s)}<section class="exercise">
    ${over ? `<p class="go">휴식 종료 <span id="over" class="num">+${clock(Date.now() - s.restOverAt)}</span> · 워밍업 ${n}세트를 시작하세요</p>` : ''}
    <p class="kicker">워밍업 세트 ${n}/${st.sets}</p><h1>${esc(ex.note)}</h1>
    <div id="warm" class="stack">${warmBox(st, i)}</div>${tempoLine(ex)}
    <div class="inputs">${stepper('오늘 본세트 중량 kg', 'work', st.work, ex, loadHint(ex))}</div>
    <p class="muted">힘들지 않게 몸만 푸는 세트입니다. 본운동 시간에는 포함되지 않습니다.</p></section>
    <div class="dock"><button class="btn primary big" data-act="wPrepSet">워밍업 세트 완료</button><div class="pair"><button class="btn ghost" data-act="wSkip">바로 본세트로</button><button class="btn ghost" data-act="wMenu">더보기</button></div></div>`;
}
/** 중량 칸에서 입력하는 값이 저장되는 곳 */
function setInput(k, v) {
  const s = S(), st = L.current(s);
  if (k === 'work') { st.work = v; $('#warm').innerHTML = warmBox(st, s.cursor); } else draft()[k] = v;
}
function stepper(label, k, v, ex, hint) {
  const locked = k !== 'reps' && ex.fixedWeight;
  const inc = k === 'reps' ? 1 : ex.load === 'dumbbell' ? 1 : 2.5;
  return `<div class="stepper"><small>${label}${hint ? ` · ${hint}` : ''}${locked ? ' · 고정' : ''}</small><div>
    <button data-act="wStep" data-k="${k}" data-d="${-inc}" aria-label="${label} 줄이기" ${locked ? 'disabled' : ''}>−</button>
    <input id="in-${k}" class="num" type="text" inputmode="${k === 'reps' ? 'numeric' : 'decimal'}" value="${v ?? ''}" placeholder="미설정" data-live="wDraft" data-k="${k}" aria-label="${label}" ${locked ? 'readonly' : ''}>
    <button data-act="wStep" data-k="${k}" data-d="${inc}" aria-label="${label} 늘리기" ${locked ? 'disabled' : ''}>+</button></div></div>`;
}

const sideOf = (s, st) => (st.ex.unilateral && st.ex.seconds ? (s.side === 'L' ? '왼쪽' : '오른쪽') : '');
function routineView(s, st, i) {
  const { ex } = st, n = st.logs.length + 1, next = s.steps.slice(i + 1).find((x) => x.status === 'pending');
  return `${head(s)}<section class="exercise">${s.restOverAt != null ? `<p class="go">휴식 종료 <span id="over" class="num">+${clock(Date.now() - s.restOverAt)}</span></p>` : ''}
    <p class="kicker">${st.sets > 1 ? `${n}/${st.sets}세트` : '1세트'}</p><h1>${esc(ex.name)}</h1><p class="huge">${repsText(ex)}</p>${ex.evalType === 'speed' && ex.note ? `<p>${esc(ex.note)}</p>` : ''}<p class="cue">${esc(ex.cue)}</p>
    ${st.logs.length && st.logs.at(-1).eval == null ? rateLast(st, i) : ''}${st.sets > 1 ? setChips(st, i) : ''}<p class="muted">다음: ${esc(next ? next.ex.name : '마무리')}</p></section>
    <div class="dock">${ex.seconds ? `<button class="btn primary big" data-act="wWork">${sideOf(s, st)} ${ex.seconds >= 120 ? ex.seconds / 60 + '분' : ex.seconds + '초'} 시작</button>` : `<button class="btn primary big" data-act="wRoutineSet">${st.sets > 1 ? `${n}세트 ` : ''}완료</button>`}
    <div class="pair"><button class="btn ghost" data-act="wSkip">건너뛰기</button><button class="btn ghost" data-act="wMenu">더보기</button></div></div>`;
}
function readyView(s) {
  const st = L.current(s);
  return `${head(s)}<section class="exercise rest"><p class="kicker">준비${st.sets > 1 ? ` · ${st.logs.length + 1}/${st.sets}세트` : ''}</p><h1>${esc(st.ex.name)}</h1>${sideOf(s, st) ? `<p class="huge">${sideOf(s, st)}</p>` : ''}${ring(s.timer)}<p class="cue">${esc(st.ex.cue)}</p>${timerPause(s.timer)}</section>
    <div class="dock"><button class="btn primary big" data-act="wWork">바로 시작</button><div class="pair"><button class="btn ghost" data-act="wSkip">건너뛰기</button><button class="btn ghost" data-act="wMenu">더보기</button></div></div>`;
}
/** 자동으로 이어지는 루틴의 음성 안내 */
export function announce(s, event) {
  if (!s.auto) return;
  const st = L.current(s), side = sideOf(s, st);
  if (s.stage === 'finish') return speak('모두 마쳤습니다.');
  if (s.timer?.kind === 'ready') return speak(event === 'side-end' ? `반대쪽으로 바꾸세요. ${side}.` : `${event === 'work-end' ? '다음, ' : ''}${st.ex.name}. ${side}`);
  if (event === 'work-start') return speak('시작');
  if (event === 'work-end') speak(`다음, ${st.ex.name}`);
}

function warmView(s, st) {
  const { ex } = st;
  const list = s.steps.filter((x) => x.phase === 'warmup');
  const next = list[list.indexOf(st) + 1];
  return `${head(s)}<section class="exercise"><p class="kicker">워밍업</p><h1>${esc(ex.name)}</h1>
    <p class="huge">${st.sets > 1 ? `${st.sets}세트 × ` : ''}${repsText(ex)}</p>${ex.cue ? `<p class="cue">${esc(ex.cue)}</p>` : ''}
    ${ex.evalType === 'stretch' ? `<div class="q"><span>가동범위 (선택)</span>${evalChips('wStretch', ex, st.eval)}</div>` : ''}
    <p class="muted">다음: ${esc(next ? next.ex.name : '데드행')}</p></section>
    <div class="dock">${ex.seconds ? `<button class="btn primary big" data-act="wWork">${repsText(ex)} 시작</button><button class="btn" data-act="wWarmDone">이미 완료</button>` : '<button class="btn primary big" data-act="wWarmDone">완료</button>'}
    <div class="pair"><button class="btn ghost" data-act="wSkip">건너뛰기</button><button class="btn ghost" data-act="wMenu">더보기</button></div></div>`;
}

const ring = (t) => {
  const r = L.remaining(t, Date.now());
  return `<div class="ring" id="ring" style="--p:${t.duration ? r / t.duration : 0}"><b id="left" class="num">${clock(r)}</b></div>`;
};
const timerPause = (t) => (t.pausedAt != null ? '<button class="btn" data-act="tResume">재개</button>' : '<button class="btn" data-act="tPause">일시정지</button>');
const restKeys = (t) => `<div class="trio"><button class="btn" data-act="tAdj" data-d="-15000">−15초</button>${timerPause(t)}<button class="btn" data-act="tAdj" data-d="15000">+15초</button></div>`;

function restView(s) {
  const st = L.current(s);
  const n = st.logs.length + 1;
  if (st.forId) prepWork(s, st);
  const what = st.forId ? warmText(st, st.logs.length) : `${st.ex.load === 'none' ? '' : (draft().weight == null ? '중량 미설정' : fmt(draft().weight) + 'kg') + ' × '}${repsText(st.ex)}`;
  return `${head(s)}<section class="exercise rest"><p class="kicker">휴식</p>${ring(s.timer)}${restKeys(s.timer)}
    ${rateLast(st, s.cursor)}
    <div class="next"><small>다음 세트</small><b>${esc(st.ex.name)}</b><span>${n}/${st.sets}세트 · ${what}</span>${tempoLine(st.ex)}</div>
    ${setChips(st, s.cursor)}</section>
    <div class="dock"><button class="btn big" data-act="tSkip">휴식 건너뛰기</button><button class="btn ghost" data-act="wMenu">더보기</button></div>`;
}
function workView(s) {
  const st = L.current(s);
  return `${head(s)}<section class="exercise rest"><p class="kicker">${st.phase === 'warmup' ? '워밍업' : st.phase === 'routine' ? `${st.sets > 1 ? `${st.logs.length + 1}/${st.sets}세트` : '진행 중'}${sideOf(s, st) ? ' · ' + sideOf(s, st) : ''}` : `${st.logs.length + 1}/${st.sets}세트${st.ex.unilateral ? (s.side === 'L' ? ' · 왼쪽' : ' · 오른쪽') : ''}`}</p><h1>${esc(st.ex.name)}</h1>${ring(s.timer)}
    <p class="cue">${esc(st.ex.cue)}</p>${timerPause(s.timer)}</section>
    <div class="dock"><button class="btn big" data-act="tStop">${st.phase === 'warmup' ? '완료하고 다음으로' : st.phase === 'routine' ? '여기까지 하고 다음' : '여기까지 기록'}</button>${st.phase === 'routine' ? '<div class="pair"><button class="btn ghost" data-act="wSkip">건너뛰기</button><button class="btn ghost" data-act="wMenu">더보기</button></div>' : ''}</div>`;
}
function betweenView(s) {
  const i = s.between.step, st = s.steps[i], n = L.nextPending(s), nx = s.steps[n];
  return `${head(s)}<section class="exercise"><p class="kicker">${st.status === 'skipped' ? '건너뜀' : '종목 완료'}</p><h1>${esc(st.ex.name)}</h1>
    ${s.timer ? `<div class="gap"><small>종목 사이 휴식</small><b id="left" class="num">${clock(L.remaining(s.timer, Date.now()))}</b></div>${restKeys(s.timer)}` : s.restOverAt != null ? `<p class="go">휴식 종료 <span id="over" class="num">+${clock(Date.now() - s.restOverAt)}</span> · 다음 운동을 시작하세요</p>` : ''}
    ${st.logs.length ? setChips(st, i) + rateLast(st, i) : ''}
    ${st.logs.length && st.phase !== 'hang' ? `<div class="q"><span>종목 전체 평가 (선택)</span>${chips('wOverall', RATINGS, st.overall, `data-s="${i}"`)}</div>` : ''}
    ${nx ? `<div class="next"><small>다음 · ${PHASE[nx.phase]}</small><b>${esc(nx.ex.name)}</b><span>${nx.phase === 'prep' ? `${nx.sets}세트` : `${nx.sets}세트 × ${repsText(nx.ex)}`}</span>${tempoLine(nx.ex)}</div>` : '<div class="next"><b>모든 운동을 마쳤습니다</b></div>'}</section>
    <div class="dock"><button class="btn primary big" data-act="${nx ? 'wNext' : 'wEnd'}">${nx ? '다음 운동' : '운동 평가로'}</button><button class="btn ghost" data-act="wMenu">더보기</button></div>`;
}

function routineFinish(s) {
  const done = s.steps.filter((x) => x.status === 'done').length, sprints = s.steps.find((x) => x.ex.id === 'sp-sprint')?.logs.length;
  const left = s.steps.some((x) => x.status === 'pending');
  return `<header class="top"><b>${esc(s.name)}</b></header>
  <section class="card"><div class="goal ${sprints ? 'three' : 'two'}"><div><small>시간</small><b class="num">${mins(L.totalMs(s, Date.now()))}</b></div><div><small>완료 종목</small><b class="num">${done}<i>/${s.steps.length}</i></b></div>${sprints ? `<div><small>질주</small><b class="num">${sprints}회</b></div>` : ''}</div>
  <div class="q"><span>난이도 (선택)</span>${chips('wRating', RATINGS, s.rating)}</div><label class="field"><span>메모</span><textarea rows="2" data-on="wMemo">${esc(s.memo)}</textarea></label>
  ${s.type === 'SPRINT' ? `<label class="check"><input type="checkbox" id="nextSprint" checked><span>${dateKo(L.addDays(s.date, 8))}에 다음 스프린트 예정 추가</span></label>` : ''}</section>
  <div class="stack">${L.hasLogs(s) ? '<button class="btn primary big" data-act="wSave" data-v="stay">저장하고 완료</button><p class="muted">8일 웨이트 순환은 바뀌지 않습니다.</p>' : '<p>완료한 종목이 없습니다.</p>'}${left ? '<button class="btn" data-act="wBack">루틴으로 돌아가기</button>' : ''}<button class="btn ghost danger" data-act="wDiscard">기록하지 않고 취소</button></div>`;
}
function finishView(s) {
  if (s.kind === 'routine') return routineFinish(s);
  const now = Date.now(), t = L.times(s, now), left = s.steps.filter((x) => x.status === 'pending' && x.phase !== 'prep');
  const next = L.dayIdOf(L.advance(state.cycle)).replace('_', ' '), week = s.dayNo == null;
  const sets = s.steps.filter((x) => ['plyo', 'main', 'core'].includes(x.phase)).reduce((a, x) => a + x.logs.length, 0);
  return `<header class="top"><b>${esc(s.name)} · 운동 평가</b></header>
  <section class="card"><div class="goal three"><div><small>본운동</small><b class="num">${mins(L.mainMs(s, now))}</b></div><div><small>예상</small><b class="num">${s.estMin}분</b></div><div><small>완료 세트</small><b class="num">${sets}</b></div></div>
    <dl class="kv"><dt>워밍업</dt><dd>${mins(t.warmup)}</dd>${t.plyo ? `<dt>플라이오메트릭</dt><dd>${mins(t.plyo)} · 접촉 ${L.contacts(s)}회</dd>` : ''}<dt>데드행</dt><dd>${mins(t.hang)}</dd><dt>워밍업 세트</dt><dd>${mins(t.prep)}</dd><dt>메인</dt><dd>${mins(t.main)}</dd><dt>코어·복근</dt><dd>${mins(t.core)}</dd><dt>타이머 휴식</dt><dd>${mins(L.restMs(s))}</dd></dl></section>
  <section class="card"><h2>오늘 운동은 어땠나요?</h2>${chips('wRating', RATINGS, s.rating)}<label class="field"><span>메모</span><textarea rows="2" data-on="wMemo">${esc(s.memo)}</textarea></label></section>
  ${!L.hasLogs(s) ? `<section class="card warn"><p>아직 기록한 세트가 없습니다. 이 단계를 넘기려면 취소한 뒤 홈에서 건너뛰기를 사용하세요.</p></section>
    <div class="stack">${left.length ? '<button class="btn primary big" data-act="wBack">운동으로 돌아가기</button>' : ''}<button class="btn danger" data-act="wDiscard">기록하지 않고 취소</button></div>`
    : week ? `<div class="stack"><button class="btn primary big" data-act="wSave" data-v="stay">저장하고 완료</button>${left.length ? `<p class="muted">남은 종목 ${left.length}개는 미완료로 남습니다.</p><button class="btn" data-act="wBack">운동으로 돌아가기</button>` : ''}<button class="btn ghost danger" data-act="wDiscard">기록하지 않고 취소</button></div>`
    : left.length ? `<section class="card warn"><h2>남은 종목 ${left.length}개</h2><p>${left.map((x) => esc(x.ex.name)).join(', ')}</p><p>완료한 세트는 어느 쪽을 골라도 저장됩니다.</p></section>
    <div class="stack"><button class="btn primary big" data-act="wSave" data-v="next">저장하고 ${esc(next)}로 넘어가기</button><button class="btn big" data-act="wSave" data-v="stay">저장하고 ${esc(s.name)} 유지하기</button><button class="btn" data-act="wBack">운동으로 돌아가기</button><button class="btn ghost danger" data-act="wDiscard">기록하지 않고 취소</button></div>`
    : `<div class="stack"><button class="btn primary big" data-act="wSave" data-v="next">저장하고 완료</button><p class="muted">다음 단계: ${esc(next)}</p></div>`}`;
}

/* ---------- 1초 갱신: 숫자만 바꾸고 입력 중인 화면은 다시 그리지 않는다 ---------- */
let lastLevel = 0, lastTick = Date.now();
export function tick(visible) {
  const s = S(), now = Date.now(), from = lastTick;
  lastTick = now;
  if (!s || s.stage !== 'run' || s.pausedAt != null) return;
  const lead = L.dueLead(s, from, now);
  if (lead) alertUser(s.timer.kind === 'work' ? 'tick' : 'lead' + lead);
  const events = L.settle(s, now);
  if (events.length) {
    alertUser(events.at(-1));
    setTimeout(() => announce(s, events.at(-1)), 700);
    saveActive();
    if (visible) { render(); }
    return;
  }
  if (!visible) return;
  const m = L.mainMs(s, now), level = L.noticeLevel(m);
  if (level !== lastLevel) { lastLevel = level; if (level > s.noticeAck) return void render(); }
  const set = (q, v) => { const el = $(q); if (el && el.textContent !== v) el.textContent = v; };
  set('#elapsed', clock(s.kind === 'routine' ? L.totalMs(s, now) : m));
  if (s.restOverAt != null) set('#over', '+' + clock(now - s.restOverAt));
  if (s.timer) { const r = L.remaining(s.timer, now); set('#left', clock(r)); $('#ring')?.style.setProperty('--p', s.timer.duration ? r / s.timer.duration : 0); }
}

/* ---------- 시트 ---------- */
function editLogSheet(si, li) {
  const st = S().steps[si], l = st.logs[li], { ex } = st;
  openSheet(`<h2>${esc(ex.name)} ${li + 1}세트</h2><form id="logForm" data-s="${si}" data-l="${li}">
    ${ex.load === 'none' ? '' : field(`중량 kg · ${loadHint(ex)}`, 'weight', l.weight, { attr: ex.fixedWeight ? 'readonly' : '' })}${ex.seconds ? field('시간 (초)', 'seconds', l.seconds) : field('횟수', 'reps', l.reps)}${plyoFields(ex, l)}
    ${check('자세 무너짐', 'formBreak', l.formBreak)}${field('메모', 'memo', l.memo, { text: true })}</form>
    <div class="q">${evalChips('wRateSheet', ex, l.eval, `data-s="${si}" data-l="${li}"`)}</div>
    <div class="stack"><button class="btn primary" data-act="wSaveLog">저장</button><button class="btn danger" data-act="wDelLog" data-s="${si}" data-l="${li}">이 세트 삭제</button><button class="btn ghost" data-act="closeSheet">닫기</button></div>`);
}

const canAct = () => { const s = S(); return s.stage === 'run' && !s.between; };
act({
  cancelCheck: () => { state.active = null; saveActive(); go('home'); },
  cond: (el) => { const { k, v } = el.dataset; S().condition[k] = k === 'pain' ? v === 'true' : Number(v); commit(); },
  wMode: (el) => {
    const s = S();
    s.mode = el.dataset.v;
    s.steps = L.buildSteps(state.program, s.dayId, s.mode);
    s.estMin = Math.round(L.estimateMs(s.steps, undefined, s.gap) / L.MIN);
    state.settings.mode = s.mode;
    saveKey('settings');
    commit();
  },
  wStart: () => { if (isNative) native('askNotifications').catch(() => {}); const now = Date.now(), s = S(); s.startedAt = now; s.date = L.localDate(now); if (!L.goNext(s, now)) L.toFinish(s, now); commit(); scrollTo(0, 0); },
  wWarmDone: () => { L.completeStep(S(), Date.now()); commit(); scrollTo(0, 0); },
  wPrepDone: () => { L.completeStep(S(), Date.now()); commit(); scrollTo(0, 0); },
  wPrepSet: () => { const s = S(), st = L.current(s), { weight, reps } = L.warmTarget(st, st.logs.length); L.completeSet(s, { weight, reps }, Date.now()); commit(); scrollTo(0, 0); },
  wWarmAdd: () => { if (!L.addWarmSet(S(), Date.now())) return toast('워밍업 세트는 본세트를 시작하기 전에 4세트까지 넣을 수 있습니다.'); closeSheet(); commit(); scrollTo(0, 0); },
  wStretch: (el) => { L.current(S()).eval = el.dataset.v; commit(); },
  wWork: () => { const st = L.current(S()); if (['main', 'core'].includes(st.phase) && S().side === 'L' && needWeight(st)) return; $('#toast').classList.remove('on'); L.startWork(S(), Date.now()); commit(); },
  tStop: () => { const s = S(), left = s.side === 'L'; L.stopWork(s, Date.now()); announce(s, left && s.side === 'R' ? 'side-end' : 'work-end'); commit(); },
  tAdj: (el) => { L.adjustTimer(S(), Number(el.dataset.d), Date.now()); commit(); tick(true); },
  tPause: () => { L.pauseTimer(S(), Date.now()); commit(); },
  tResume: () => { L.resumeTimer(S(), Date.now()); commit(); },
  tSkip: () => { L.skipRest(S(), Date.now()); commit(); scrollTo(0, 0); },
  wStep: (el) => {
    const { k, d } = el.dataset, old = k === 'work' ? L.current(S()).work : draft()[k];
    const v = Math.max(0, Math.round(((old ?? 0) + Number(d)) * 100) / 100);
    setInput(k, v);
    $('#in-' + k).value = v;
    saveActive();
  },
  wDone: () => {
    const s = S(), st = L.current(s), d = draft();
    if (d.reps == null) return toast('실제 횟수를 입력하세요.');
    if (needWeight(st)) return;
    $('#toast').classList.remove('on');
    L.completeSet(s, { weight: st.ex.load === 'none' ? null : d.weight, reps: d.reps }, Date.now());
    commit();
    scrollTo(0, 0);
  },
  wRate: (el) => { const { s, l, v } = el.dataset; L.editLog(S().steps[s], l, { eval: v }); commit(); },
  wRateSheet: (el) => { const { s, l, v } = el.dataset; L.editLog(S().steps[s], l, { eval: v }); saveActive(); el.parentElement.querySelectorAll('.chip').forEach((c) => { c.classList.toggle('on', c === el); c.setAttribute('aria-pressed', c === el); }); },
  wLand: (el) => { const { s, l, v } = el.dataset; L.editLog(S().steps[s], l, { landing: v }); commit(); },
  wPain: (el) => { const lg = S().steps[el.dataset.s].logs[el.dataset.l]; lg.pain = !lg.pain; commit(); },
  wRoutineSet: () => { const s = S(), { ex } = L.current(s); L.completeSet(s, { reps: ex.repMin }, Date.now()); announce(s, 'set'); commit(); scrollTo(0, 0); },
  wForm: (el) => { const lg = S().steps[el.dataset.s].logs[el.dataset.l]; lg.formBreak = !lg.formBreak; commit(); },
  wOverall: (el) => { S().steps[el.dataset.s].overall = el.dataset.v; commit(); },
  wNext: () => { L.goNext(S(), Date.now()); commit(); scrollTo(0, 0); },
  wEditLog: (el) => editLogSheet(Number(el.dataset.s), Number(el.dataset.l)),
  wSaveLog: () => {
    const f = $('#logForm'), st = S().steps[f.dataset.s], ex = st.ex;
    const v = { ...(ex.seconds ? { seconds: num(f.seconds.value) } : { reps: num(f.reps.value) }), ...(ex.load === 'none' ? {} : { weight: num(f.weight.value) }) };
    if ((ex.seconds ? v.seconds : v.reps) == null) return toast('숫자를 확인하세요.');
    if (f.weight?.value.trim() && v.weight == null) return toast('중량을 확인하세요.');
    L.editLog(st, f.dataset.l, { ...v, ...readPlyo(ex, f), formBreak: f.formBreak.checked, memo: f.memo.value });
    closeSheet(); commit();
  },
  wDelLog: (el) => { L.deleteLog(S(), Number(el.dataset.s), Number(el.dataset.l), Date.now()); closeSheet(); commit(); },
  wMenu: () => {
    const s = S(), st = L.current(s), run = canAct(), lift = run && !['warmup', 'prep', 'routine'].includes(st.phase);
    openSheet(`<h2>${esc(st.ex.name)}</h2><div class="grid2">
      ${lift || (s.between && !['warmup', 'routine'].includes(st.phase)) ? '<button class="btn" data-act="wAddSet">세트 추가</button>' : ''}
      ${lift ? `<button class="btn" data-act="wDelSet">세트 삭제</button><button class="btn" data-act="wReplace">대체 운동</button>` : ''}
      ${run && st.forId ? '<button class="btn" data-act="wAddSet">워밍업 세트 추가</button><button class="btn" data-act="wDelSet">워밍업 세트 삭제</button>' : ''}
      ${lift && L.canWarm(st.ex) && !st.logs.length ? '<button class="btn" data-act="wWarmAdd">워밍업 세트 추가</button>' : ''}
      ${run ? '<button class="btn" data-act="wSkip">운동 건너뛰기</button>' : ''}
      ${st.phase === 'warmup' ? '<button class="btn" data-act="wSkipWarm">워밍업 모두 건너뛰기</button>' : ''}
      <button class="btn" data-act="wList">종목 순서 보기</button><button class="btn" data-act="wPause">일시정지</button></div>
      <div class="stack"><div class="pair"><button class="btn" data-act="toggleSet" data-k="sound">알림음 ${state.settings.sound ? 'ON' : 'OFF'}</button><button class="btn" data-act="toggleSet" data-k="vibrate">진동 ${state.settings.vibrate ? 'ON' : 'OFF'}</button></div>
      <button class="btn danger" data-act="wEnd">운동 종료</button><button class="btn ghost" data-act="closeSheet">닫기</button></div>`);
  },
  wAddSet: () => { const st = L.current(S()); if (st.forId && !S().between && st.sets >= L.WARM_MAX) return toast('워밍업 세트는 4세트까지입니다.'); L.changeSets(S(), 1, Date.now()); closeSheet(); commit(); },
  wDelSet: () => { if (!L.changeSets(S(), -1, Date.now())) return toast('남은 세트가 없습니다. 운동 건너뛰기를 사용하세요.'); closeSheet(); commit(); },
  wSkip: () => { const s = S(); closeSheet(); L.skipStep(s, Date.now()); announce(s, 'set'); commit(); scrollTo(0, 0); },
  wSkipWarm: () => { const s = S(), now = Date.now(); s.steps.forEach((x) => { if (x.phase === 'warmup' && x.status === 'pending') x.status = 'skipped'; }); s.timer = null; closeSheet(); if (!L.goNext(s, now)) L.toFinish(s, now); commit(); },
  wPause: () => { L.pauseSession(S(), Date.now()); closeSheet(); commit(); },
  wResume: () => { L.resumeSession(S(), Date.now()); commit(); },
  wList: () => {
    const s = S();
    openSheet(`<h2>종목 순서</h2><p class="muted">기구를 쓸 수 없으면 다른 종목을 먼저 해도 됩니다. 남은 종목은 이후 차례로 안내합니다.</p><div class="list">${s.steps.map((x, i) => `<button class="line" data-act="wJump" data-i="${i}" ${x.status !== 'pending' || (i === s.cursor && !s.between) ? 'disabled' : ''}><span>${esc(x.ex.name)}<small>${PHASE[x.phase]}${['main', 'core'].includes(x.phase) ? ' · ' + PRIORITY[x.ex.priority] : ''}</small></span><span class="muted">${x.status === 'done' ? '완료' : x.status === 'skipped' ? '건너뜀' : i === s.cursor && !s.between ? '현재' : `${x.logs.length}/${x.sets}`}</span></button>`).join('')}</div><button class="btn ghost" data-act="closeSheet">닫기</button>`);
  },
  wJump: (el) => { L.goTo(S(), Number(el.dataset.i), Date.now()); closeSheet(); commit(); scrollTo(0, 0); },
  wReplace: () => {
    const { ex } = L.current(S());
    openSheet(`<h2>${esc(ex.name)} 대체</h2>${ex.alts?.length ? `<div class="stack">${ex.alts.map((a) => `<button class="btn" data-act="wReplaceTo" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div>` : '<p class="muted">프로그램 편집에서 대체 운동을 등록하면 여기에 표시됩니다.</p>'}
      ${field('직접 입력', 'altName', '', { text: true })}<div class="stack"><button class="btn primary" data-act="wReplaceTo">이 운동으로 바꾸기</button><button class="btn ghost" data-act="closeSheet">취소</button></div>`);
  },
  wReplaceTo: (el) => { const n = (el.dataset.v || $('[name=altName]').value).trim(); if (!n) return toast('운동명을 입력하세요.'); L.replaceExercise(S(), n); closeSheet(); commit(); },
  wAck: (el) => { S().noticeAck = Number(el.dataset.v); commit(); },
  wTrim: () => {
    const s = S(), rank = { assist: 0, trunk: 1, key: 2 };
    const list = s.steps.map((x, i) => ({ x, i })).filter(({ x }) => x.status === 'pending' && ['plyo', 'main', 'core'].includes(x.phase)).sort((a, b) => rank[a.x.ex.priority] - rank[b.x.ex.priority]);
    openSheet(`<h2>생략할 종목</h2><p class="muted">우선순위가 낮은 종목부터 표시합니다. 고른 종목만 건너뜁니다.</p><form id="trim">${list.map(({ x, i }) => `<label class="check"><input type="checkbox" value="${i}"><span>${esc(x.ex.name)}<small>${PRIORITY[x.ex.priority]} · 약 ${mins(L.stepMs(x, s.gap))}</small></span></label>`).join('') || '<p>남은 종목이 없습니다.</p>'}</form><div class="stack"><button class="btn primary" data-act="wTrimDo">선택한 종목 생략</button><button class="btn danger" data-act="wEnd">운동 종료</button><button class="btn ghost" data-act="closeSheet">닫기</button></div>`);
  },
  wTrimDo: () => { const s = S(), now = Date.now(); L.skipSteps(s, [...document.querySelectorAll('#trim input:checked')].map((c) => Number(c.value)), now); s.noticeAck = Math.max(s.noticeAck, L.noticeLevel(L.mainMs(s, now))); closeSheet(); commit(); },
  wEnd: () => { const s = S(), now = Date.now(); closeSheet(); L.resumeSession(s, now); L.toFinish(s, now); commit(); scrollTo(0, 0); },
  wBack: () => { L.goNext(S(), Date.now()); commit(); },
  wRating: (el) => { S().rating = el.dataset.v; commit(); },
  wSave: async (el) => {
    const s = S(), next = el.dataset.v === 'next' && s.dayNo != null, extra = {};
    // 스프린트는 속도가 떨어져 일찍 끝내도 완료로 본다.
    if (s.type === 'SPRINT' && s.steps.some((x) => x.ex.id === 'sp-sprint' && x.logs.length)) for (const x of s.steps) if (x.status === 'pending') x.status = x.logs.length ? 'done' : 'skipped';
    if ($('#nextSprint')?.checked) { addPlan(L.addDays(s.date, 8), 'SPRINT'); extra.settings = state.settings; }
    el.disabled = true;
    try {
      // 기록·순환 단계·진행 중 상태를 한 번에 저장해 중간에 끊겨도 어긋나지 않게 한다.
      await saveSession(L.finalize(s), { active: null, ...extra, ...(next ? { cycle: L.advance(state.cycle) } : {}) });
    } catch { el.disabled = false; return; }
    go('home');
    toast(next ? '저장했습니다. 다음 단계로 넘어갔습니다.' : s.dayNo == null ? '저장했습니다.' : '저장했습니다. 현재 단계를 유지합니다.');
  },
  wDiscard: async () => { if (await ask('이번 운동을 취소할까요?', '이번에 입력한 내용이 모두 삭제되며 되돌릴 수 없습니다. 순환 단계는 그대로입니다.', [['y', '삭제하고 취소', 'danger']])) { state.active = null; await saveActive(); go('home'); } },
});
onInput({
  condMemo: (el) => { S().condition.memo = el.value; saveActive(); },
  wMemo: (el) => { S().memo = el.value; saveActive(); },
  wDraft: (el) => { setInput(el.dataset.k, num(el.value)); saveActive(); },
});
