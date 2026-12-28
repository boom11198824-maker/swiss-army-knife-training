// 화면과 무관한 핵심 로직. 시간은 항상 인자로 받은 now(ms)를 기준으로 계산한다.
import { CYCLE, TYPES, EVAL_CHOICES } from './data.js';

export const MIN = 60000;
export const TARGET_MIN = 90;
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = (v) => JSON.parse(JSON.stringify(v));

/* ---------- 날짜: 기기 현지 시간 기준 ---------- */
export function localDate(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return localDate(new Date(y, m - 1, d + n, 12).getTime());
}

/* ---------- 8일 순환 ---------- */
export const dayIdOf = (cycle) => CYCLE[cycle.dayNo - 1];
export const advance = (c) => (c.dayNo >= CYCLE.length ? { dayNo: 1, cycleNo: c.cycleNo + 1 } : { ...c, dayNo: c.dayNo + 1 });
export function nextTraining(cycle) {
  let c = advance(cycle);
  while (dayIdOf(c) === 'REST') c = advance(c);
  return c;
}

/* ---------- 세션 생성 ---------- */
/** 적응 모드: 정규 세트의 약 70% (4→3, 3→2, 2→1) */
export const adaptSets = (n) => Math.max(1, Math.round(n * 0.7));
const step = (phase, ex, sets = ex.sets) => ({ phase, ex: clone(ex), sets, logs: [], status: 'pending', eval: null, overall: null });

export function buildSteps(program, dayId, mode) {
  const day = program.days[dayId];
  const { hang } = program;
  const hangEx = { id: 'dead-hang', name: '데드행', en: 'Dead Hang', sets: hang.sets, seconds: hang.seconds, rest: hang.rest, evalType: 'time', load: 'none', priority: 'key', cue: '어깨 힘을 완전히 놓지 말고 편하게 호흡합니다.', alts: [] };
  const steps = program.warmups[day.warmup].map((e) => step('warmup', e));
  if (hang.sets > 0) steps.push(step('hang', hangEx));
  const first = day.items.find((e) => e.load !== 'none') || day.items[0];
  if (first) steps.push(step('prep', { ...first, id: 'prep', name: '메인 리프트 준비 세트', en: '', evalType: 'none', sets: 1, rest: 0, unilateral: false, cue: '', note: first.name }));
  for (const e of day.items) {
    const ex = clone(e);
    if (mode === 'adapt' && ex.evalType === 'rir') { ex.rirMin = 3; ex.rirMax = 4; }
    steps.push(step(ex.priority === 'trunk' ? 'core' : 'main', ex, mode === 'adapt' ? adaptSets(ex.sets) : ex.sets));
  }
  // 코어·복근은 항상 메인 운동 뒤에 진행한다.
  const order = { warmup: 0, hang: 1, prep: 2, main: 3, core: 4 };
  return steps.sort((a, b) => order[a.phase] - order[b.phase]);
}

export function newSession(program, cycle, dayId, mode, now) {
  const day = program.days[dayId];
  const steps = buildSteps(program, dayId, mode);
  return {
    id: uid(), dayId, name: day.name, type: day.type, date: localDate(now), startedAt: now, endedAt: null,
    dayNo: cycle.dayNo, cycleNo: cycle.cycleNo, mode, status: 'active', manual: false,
    condition: { sleep: null, fatigue: null, soreness: null, pain: false, memo: '' },
    steps, cursor: 0, stage: 'check', between: null, side: 'L', sideSec: null, timer: null, restOverAt: null, draft: null,
    pausedAt: null, phase: null, phaseSince: null, time: { warmup: 0, hang: 0, prep: 0, main: 0, core: 0 },
    estMin: Math.round(estimateMs(steps) / MIN), noticeAck: 0, durMin: null, rating: null, memo: '',
  };
}

/** 과거 기록 입력용. 순환 단계와 무관하다. */
export function manualSession({ program, type, dayId, date, now }) {
  const day = dayId ? program.days[dayId] : null;
  return {
    id: uid(), dayId: dayId || type, name: day ? day.name : TYPES[type].label, type, date, startedAt: null, endedAt: null, createdAt: now,
    dayNo: null, cycleNo: null, mode: null, status: 'done', manual: true, durMin: null, rating: null, memo: '', time: null, estMin: null,
    steps: day ? buildSteps(program, dayId, 'normal').filter((s) => s.phase === 'main' || s.phase === 'core') : [],
  };
}

/* ---------- 경과시간 ---------- */
export function setPhase(s, phase, now) {
  if (s.phase && s.phaseSince != null) s.time[s.phase] += Math.max(0, now - s.phaseSince);
  s.phase = phase;
  s.phaseSince = phase ? now : null;
}
export function times(s, now) {
  const t = { ...(s.time || {}) };
  if (s.phase && s.phaseSince != null) t[s.phase] += Math.max(0, now - s.phaseSince);
  return t;
}
/** 본운동 = 데드행 + 메인 + 코어. 워밍업과 준비 세트는 제외한다. */
export function mainMs(s, now) { const t = times(s, now); return (t.hang || 0) + (t.main || 0) + (t.core || 0); }
export function totalMs(s, now = 0) {
  if (s.durMin != null) return s.durMin * MIN;
  return Object.values(times(s, now)).reduce((a, b) => a + b, 0);
}
export const restMs = (s) => s.steps.flatMap((x) => x.logs).reduce((a, l) => a + (l.rest || 0) * 1000, 0);

export function stepMs(st, setsLeft = st.sets - st.logs.length) {
  if (setsLeft <= 0) return 0;
  const { ex } = st;
  const work = ex.seconds ? (ex.seconds + 5) * (ex.unilateral ? 2 : 1) : ex.unilateral ? 70 : 40;
  return (setsLeft * work + (setsLeft - 1) * (ex.rest || 0) + 120) * 1000;
}
const COUNTED = ['hang', 'main', 'core'];
/** 남은 본운동 예상시간 (세트당 40초, 편측 70초, 종목 사이 휴식·이동 120초) */
export const estimateMs = (steps, phases = COUNTED) =>
  steps.filter((x) => x.status === 'pending' && phases.includes(x.phase)).reduce((a, x) => a + stepMs(x), 0);
export const noticeLevel = (ms) => [100, 90, 80, 70].find((m) => ms >= m * MIN) || 0;

/** 같은 프로그램의 최근 3회 중 2회 이상 90분을 넘겼는가 */
export function overruns(sessions, dayId) {
  const recent = sorted(sessions).filter((s) => s.dayId === dayId && s.time && s.status !== 'active').slice(0, 3);
  return recent.filter((s) => Math.min(mainMs(s, 0), s.durMin != null ? s.durMin * MIN : Infinity) > TARGET_MIN * MIN).length >= 2;
}

/* ---------- 운동 진행 ---------- */
export const nextPending = (s) => s.steps.findIndex((x) => x.status === 'pending');
export const current = (s) => s.steps[s.cursor];

export function goTo(s, i, now) {
  closeRest(s, now);
  Object.assign(s, { cursor: i, stage: 'run', between: null, timer: null, side: 'L', sideSec: null, restOverAt: null, draft: null });
  setPhase(s, s.steps[i].phase, now);
}
/** 남은 종목이 없으면 false */
export function goNext(s, now) {
  const i = nextPending(s);
  if (i < 0) return false;
  goTo(s, i, now);
  return true;
}
export function toFinish(s, now) {
  closeRest(s, now);
  Object.assign(s, { stage: 'finish', timer: null, between: null, restOverAt: null });
  setPhase(s, null, now);
  s.endedAt = now;
}

function closeRest(s, now) {
  const t = s.timer;
  if (t?.kind !== 'rest') return;
  const log = s.steps[t.step]?.logs[t.log];
  const end = t.pausedAt ?? now;
  if (log) log.rest = Math.max(0, Math.round((t.duration - Math.max(0, t.endsAt - end)) / 1000));
}

function endStep(s, i, status, now) {
  const st = s.steps[i];
  st.status = status;
  Object.assign(s, { timer: null, restOverAt: null, draft: null, side: 'L', sideSec: null });
  // 워밍업·준비 세트는 확인 화면 없이 바로 다음으로 넘어간다.
  if ((st.phase === 'warmup' || st.phase === 'prep') && goNext(s, now)) return;
  s.between = { step: i };
}
export function completeStep(s, now) { endStep(s, s.cursor, 'done', now); }
export function skipStep(s, now) { closeRest(s, now); endStep(s, s.cursor, 'skipped', now); }
export function skipSteps(s, idxs, now) {
  for (const i of idxs) if (s.steps[i].status === 'pending') s.steps[i].status = 'skipped';
  if (current(s).status !== 'pending' && !s.between && s.stage === 'run') { closeRest(s, now); s.timer = null; s.between = { step: s.cursor }; }
}

export const hitTarget = (ex, log) => (ex.seconds ? (log.seconds || 0) >= ex.seconds : ex.repMin == null ? null : (log.reps || 0) >= ex.repMin);

export function completeSet(s, { weight = null, reps = null, seconds = null }, at) {
  const st = current(s);
  const log = { weight, reps, seconds, eval: null, formBreak: false, memo: '', at, rest: null };
  log.hit = hitTarget(st.ex, log);
  if (st.ex.evalType === 'time') log.eval = log.hit ? 'hit' : 'miss';
  st.logs.push(log);
  Object.assign(s, { timer: null, restOverAt: null, draft: null, side: 'L', sideSec: null });
  if (st.logs.length >= st.sets) endStep(s, s.cursor, 'done', at);
  else if (st.ex.rest > 0) startTimer(s, 'rest', st.ex.rest * 1000, at, { step: s.cursor, log: st.logs.length - 1 });
}

/** 기록한 세트를 고친다. hit은 기록 당시 목표를 기준으로 다시 계산한다. */
export function editLog(st, i, patch) {
  Object.assign(st.logs[i], patch);
  st.logs[i].hit = hitTarget(st.ex, st.logs[i]);
  if (st.ex.evalType === 'time') st.logs[i].eval = st.logs[i].hit ? 'hit' : 'miss';
}
export function deleteLog(s, stepIdx, logIdx, now) {
  const st = s.steps[stepIdx];
  if (s.timer?.kind === 'rest' && s.timer.step === stepIdx) { closeRest(s, now); s.timer = null; }
  st.logs.splice(logIdx, 1);
  if (st.status === 'done') { st.status = 'pending'; goTo(s, stepIdx, now); }
}
export function changeSets(s, delta, now) {
  const i = s.between ? s.between.step : s.cursor;
  const st = s.steps[i];
  if (delta < 0 && st.sets <= Math.max(1, st.logs.length)) return false;
  st.sets += delta;
  if (st.status === 'pending' && st.logs.length >= st.sets) { closeRest(s, now); endStep(s, i, 'done', now); }
  if (delta > 0 && st.status !== 'pending') { st.status = 'pending'; goTo(s, i, now); }
  return true;
}
/** 대체 운동. 계획은 유지하되 이전 중량은 이어받지 않는다. */
export function replaceExercise(s, name) {
  const st = current(s);
  st.replaced = st.replaced || st.ex.name;
  st.ex = { ...st.ex, id: 'alt:' + name, name, en: '', cue: '', targetWeight: null, fixedWeight: false, autoProgress: false };
  s.draft = null;
}

/* ---------- 타이머: 종료 예정 시각을 저장하고 현재 시각과의 차이로 계산 ---------- */
export function startTimer(s, kind, duration, now, extra = {}) {
  s.timer = { kind, duration, endsAt: now + duration, pausedAt: null, ...extra };
  s.restOverAt = null;
}
export const remaining = (t, now) => Math.max(0, t.endsAt - (t.pausedAt ?? now));
export function adjustTimer(s, deltaMs, now) {
  const t = s.timer;
  if (!t) return;
  const ref = t.pausedAt ?? now;
  const next = Math.max(ref, t.endsAt + deltaMs);
  t.duration += next - t.endsAt;
  t.endsAt = next;
}
export function pauseTimer(s, now) { if (s.timer && s.timer.pausedAt == null) s.timer.pausedAt = now; }
export function resumeTimer(s, now) {
  const t = s.timer;
  if (t?.pausedAt != null) { t.endsAt += now - t.pausedAt; t.pausedAt = null; }
}
export function skipRest(s, now) { closeRest(s, now); s.timer = null; s.restOverAt = null; }
export function startWork(s, now) { startTimer(s, 'work', current(s).ex.seconds * 1000, now); }

function workDone(s, seconds, at) {
  const st = current(s);
  s.timer = null;
  if (st.phase === 'warmup') { completeStep(s, at); return 'work-end'; }
  if (st.ex.unilateral && s.side === 'L') { s.side = 'R'; s.sideSec = seconds; return 'side-end'; }
  completeSet(s, { seconds: st.ex.unilateral ? Math.min(seconds, s.sideSec ?? seconds) : seconds }, at);
  return 'work-end';
}
export function stopWork(s, now) {
  const t = s.timer;
  if (t?.kind !== 'work') return;
  workDone(s, Math.round((t.duration - remaining(t, now)) / 1000), t.pausedAt ?? now);
}
/** 지나간 타이머를 실제 시각 순서대로 처리한다. 새로고침이나 화면 잠금 뒤에도 같은 결과가 나온다. */
export function settle(s, now) {
  const events = [];
  while (s.stage === 'run' && s.timer && s.timer.pausedAt == null && now >= s.timer.endsAt) {
    const { kind, endsAt, duration } = s.timer;
    if (kind === 'rest') {
      closeRest(s, endsAt);
      s.timer = null;
      s.restOverAt = endsAt;
      events.push('rest-end');
    } else events.push(workDone(s, Math.round(duration / 1000), endsAt));
  }
  return events;
}

/** 지금부터 사용자가 아무것도 누르지 않을 때 울려야 할 알림 목록. 휴대폰이 잠겨도 울리도록 미리 예약하는 데 쓴다. */
export function upcoming(s) {
  const c = clone(s), out = [];
  while (c.stage === 'run' && c.timer && c.timer.pausedAt == null) {
    const at = c.timer.endsAt, before = current(c), warm = before.phase === 'warmup';
    const [kind] = settle(c, at);
    const st = c.steps[c.cursor], n = before.logs.length;
    const title = kind === 'rest-end' ? `${n + 1}/${before.sets}세트 시작` : kind === 'side-end' ? '왼쪽 끝 · 오른쪽 준비' : warm ? '워밍업 종목 완료' : c.timer ? `${n}세트 끝 · 휴식 ${before.ex.rest}초` : '종목 완료';
    out.push({ at, kind, tone: kind === 'rest-end' ? 'start' : 'end', title, body: warm && st !== before ? `다음: ${st.ex.name}` : before.ex.name });
  }
  return out;
}

export function pauseSession(s, now) {
  if (s.pausedAt != null) return;
  s.pausedAt = now;
  if (s.timer && s.timer.pausedAt == null) { s.timer.pausedAt = now; s.timer.bySession = true; }
  if (s.phase) { s.time[s.phase] += Math.max(0, now - s.phaseSince); s.phaseSince = null; }
}
export function resumeSession(s, now) {
  if (s.pausedAt == null) return;
  if (s.timer?.bySession) { resumeTimer(s, now); delete s.timer.bySession; }
  if (s.restOverAt != null) s.restOverAt += now - s.pausedAt;
  s.pausedAt = null;
  if (s.phase) s.phaseSince = now;
}

/** 저장용 기록으로 정리한다. 진행 상태 필드는 남기지 않는다. */
export function finalize(s) {
  const { stage, between, side, sideSec, timer, restOverAt, draft, pausedAt, phase, phaseSince, cursor, noticeAck, ...rec } = clone(s);
  rec.status = rec.steps.some((x) => x.status === 'pending') ? 'partial' : 'done';
  return rec;
}
export const hasLogs = (s) => s.steps.some((x) => x.logs.length || (x.phase === 'warmup' && x.status === 'done'));

/* ---------- 기록 조회 ---------- */
export const sorted = (sessions) => [...sessions].sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt || b.createdAt || 0) - (a.startedAt || a.createdAt || 0));
/** 같은 프로그램의 직전 기록을 우선하고, 없으면 다른 프로그램의 기록을 쓴다. */
export function lastRecord(sessions, dayId, exId) {
  const find = (list) => {
    for (const s of list) {
      const st = s.steps.find((x) => x.ex.id === exId && x.logs.length && x.phase !== 'prep');
      if (st) return { session: s, step: st };
    }
    return null;
  };
  const list = sorted(sessions);
  return find(list.filter((s) => s.dayId === dayId)) || find(list);
}
/** 다음 세트의 기본값: 직전 세트 → 직전 운동 기록 → 프로그램 목표 */
export function makeDraft(st, last) {
  const { ex, logs } = st;
  const prev = logs[logs.length - 1];
  const old = last?.step.logs[Math.min(logs.length, last.step.logs.length - 1)];
  const weight = ex.load === 'none' ? null : ex.fixedWeight ? ex.targetWeight : prev?.weight ?? old?.weight ?? ex.targetWeight;
  const reps = ex.seconds ? null : prev?.reps ?? old?.reps ?? ex.repMin;
  return { weight: weight ?? null, reps: reps ?? null };
}
/** 중량 볼륨(kg). 덤벨은 사용한 개수, 편측은 좌우를 합산한다. 맨몸·시간 종목은 null */
export function volume(st) {
  const { ex, logs } = st;
  if (ex.load === 'none' || ex.seconds || st.phase === 'warmup' || st.phase === 'prep') return null;
  const k = (ex.load === 'dumbbell' ? ex.dbCount || 2 : 1) * (ex.unilateral ? 2 : 1);
  return logs.reduce((a, l) => a + (l.weight || 0) * (l.reps || 0) * k, 0);
}
export function monthSummary(sessions, ym) {
  const list = sessions.filter((s) => s.date.startsWith(ym));
  const count = (t) => list.filter((s) => s.type === t).length;
  return {
    workouts: list.filter((s) => s.type !== 'REST').length, partial: list.filter((s) => s.status === 'partial').length,
    ms: list.reduce((a, s) => a + totalMs(s), 0), LEG: count('LEG'), PUSH: count('PUSH'), PULL: count('PULL'),
  };
}
export function evalText(ex, log) {
  if (!log?.eval) return '';
  if (ex.evalType === 'time') return log.eval === 'hit' ? '목표 달성' : '목표 미달';
  const c = EVAL_CHOICES[ex.evalType]?.find(([v]) => v === log.eval);
  return c ? (ex.evalType === 'rir' ? `RIR ${c[1]}` : c[1]) : '';
}

/* ---------- 백업 ---------- */
export const BACKUP = { app: 'swiss-army-knife', version: 1 };
export const makeBackup = (data, now) => ({ ...BACKUP, exportedAt: new Date(now).toISOString(), ...clone(data) });
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v));
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const badLog = (l) => !isObj(l) || ![l.weight, l.reps, l.seconds, l.rest].every(isNum);
const badEx = (e) => !isObj(e) || typeof e.id !== 'string' || typeof e.name !== 'string' || ![e.sets, e.repMin, e.repMax, e.seconds, e.rest, e.targetWeight].every(isNum) || (e.alts != null && !Array.isArray(e.alts));
const badStep = (x) => !isObj(x) || badEx(x.ex) || !Array.isArray(x.logs) || x.logs.some(badLog);
const badSession = (s) => !isObj(s) || typeof s.id !== 'string' || !DATE.test(s.date) || !TYPES[s.type] || !Array.isArray(s.steps) || s.steps.some(badStep) || !(s.time == null || (isObj(s.time) && Object.values(s.time).every(isNum)));

/** 문제가 있으면 오류 문구, 정상이면 null */
export function validateBackup(d) {
  if (!isObj(d) || d.app !== BACKUP.app) return '이 앱의 백업 파일이 아닙니다.';
  if (d.version !== BACKUP.version) return `지원하지 않는 백업 버전입니다. (파일: ${d.version}, 앱: ${BACKUP.version})`;
  if (!isObj(d.cycle) || !Number.isInteger(d.cycle.dayNo) || d.cycle.dayNo < 1 || d.cycle.dayNo > 8 || !Number.isInteger(d.cycle.cycleNo) || d.cycle.cycleNo < 1) return '순환 정보가 올바르지 않습니다.';
  const p = d.program;
  if (!isObj(p) || !isObj(p.hang) || ![p.hang.sets, p.hang.seconds, p.hang.rest].every(Number.isFinite) || !isObj(p.days) || !isObj(p.warmups)) return '프로그램 정보가 올바르지 않습니다.';
  for (const id of CYCLE) if (id !== 'REST' && (!isObj(p.days[id]) || !Array.isArray(p.days[id].items) || p.days[id].items.some(badEx))) return `${id} 프로그램이 올바르지 않습니다.`;
  for (const id of ['LEG', 'PUSH', 'PULL']) if (!Array.isArray(p.warmups[id]) || p.warmups[id].some(badEx)) return '워밍업 정보가 올바르지 않습니다.';
  if (!isObj(d.settings)) return '설정 정보가 올바르지 않습니다.';
  if (!Array.isArray(d.sessions) || d.sessions.some(badSession)) return '운동 기록이 올바르지 않습니다.';
  if (!Array.isArray(d.body) || d.body.some((b) => !isObj(b) || typeof b.id !== 'string' || !DATE.test(b.date) || ![b.weight, b.smm, b.bfm, b.pbf].every(isNum))) return '인바디 기록이 올바르지 않습니다.';
  if (d.active != null && (badSession(d.active) || !d.active.steps[d.active.cursor] || !isObj(d.active.time))) return '진행 중인 운동 정보가 올바르지 않습니다.';
  return null;
}
