import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { defaultProgram, defaultCycle, defaultSettings, upgradeProgram } from '../js/data.js';

const T0 = new Date(2026, 11, 28, 19, 0, 0).getTime();
const sec = (n) => n * 1000;
const fresh = (dayId = 'LEG_A', mode = 'normal') => {
  const s = L.newSession(defaultProgram(), defaultCycle(), dayId, mode, T0);
  L.goNext(s, T0);
  return s;
};
const toPhase = (s, phase, now) => L.goTo(s, s.steps.findIndex((x) => x.phase === phase), now);

test('명세의 종목 수와 세트가 그대로 들어 있다', () => {
  const d = defaultProgram().days;
  const count = (id) => [d[id].items.length, d[id].items.reduce((a, e) => a + e.sets, 0)];
  assert.deepEqual(['LEG_A', 'PUSH_A', 'PULL_A', 'LEG_B', 'PUSH_B', 'PULL_B'].map(count), [[10, 26], [9, 25], [9, 27], [10, 28], [9, 26], [9, 27]]);
});

test('중량은 60kg 고정 데드리프트 외에는 모두 미설정', () => {
  const set = Object.values(defaultProgram().days).flatMap((d) => d.items).filter((e) => e.targetWeight != null);
  assert.ok(set.length === 2 && set.every((e) => e.id === 'conv-deadlift' && e.targetWeight === 60 && e.fixedWeight && !e.autoProgress));
});

test('8일 순환: DAY 8 다음은 DAY 1이고 사이클이 증가', () => {
  let c = defaultCycle();
  const seen = [];
  for (let i = 0; i < 8; i++) { seen.push(L.dayIdOf(c)); c = L.advance(c); }
  assert.deepEqual(seen, ['LEG_A', 'PUSH_A', 'PULL_A', 'REST', 'LEG_B', 'PUSH_B', 'PULL_B', 'REST']);
  assert.deepEqual(c, { dayNo: 1, cycleNo: 2 });
  assert.equal(L.dayIdOf(L.nextTraining({ dayNo: 7, cycleNo: 1 })), 'LEG_A');
});

test('적응 모드 세트 수와 목표 RIR, 데드행 유지', () => {
  assert.deepEqual([4, 3, 2, 1].map(L.adaptSets), [3, 2, 1, 1]);
  const s = fresh('PUSH_A', 'adapt');
  const bench = s.steps.find((x) => x.ex.id === 'bench');
  assert.deepEqual([bench.sets, bench.ex.rirMin, bench.ex.rirMax], [3, 3, 4]);
  assert.equal(s.steps.find((x) => x.phase === 'hang').sets, 5);
});

test('진행 순서: 워밍업 → 데드행 → (워밍업 세트 → 본세트) → 코어', () => {
  const phases = fresh().steps.map((x) => x.phase).filter((p, i, a) => p !== a[i - 1]);
  assert.deepEqual(phases, ['warmup', 'hang', 'prep', 'main', 'prep', 'main', 'core']);
});

test('세트 완료 시 휴식이 자동 시작되고 종료 시각 기준으로 끝난다', () => {
  const s = fresh();
  toPhase(s, 'main', T0);
  L.completeSet(s, { weight: 60, reps: 3 }, T0);
  assert.equal(s.timer.kind, 'rest');
  assert.equal(L.remaining(s.timer, T0 + sec(30)), sec(60));
  L.adjustTimer(s, 15000, T0 + sec(30));
  assert.equal(L.remaining(s.timer, T0 + sec(30)), sec(75));
  L.adjustTimer(s, -30000, T0 + sec(30));
  assert.equal(L.remaining(s.timer, T0 + sec(30)), sec(45));
  const back = JSON.parse(JSON.stringify(s)); // 새로고침
  assert.deepEqual(L.settle(back, T0 + sec(74)), []);
  assert.deepEqual(L.settle(back, T0 + sec(200)), ['rest-end']);
  assert.equal(back.restOverAt, T0 + sec(75));
  assert.equal(back.steps[back.cursor].logs[0].rest, 75);
});

test('휴식 일시정지와 건너뛰기', () => {
  const s = fresh();
  toPhase(s, 'main', T0);
  L.completeSet(s, { weight: 60, reps: 3 }, T0);
  L.pauseTimer(s, T0 + sec(10));
  assert.deepEqual(L.settle(s, T0 + sec(500)), []);
  L.resumeTimer(s, T0 + sec(500));
  assert.equal(L.remaining(s.timer, T0 + sec(500)), sec(80));
  L.skipRest(s, T0 + sec(510));
  assert.equal(s.timer, null);
  assert.equal(L.current(s).logs[0].rest, 20);
});

test('마지막 세트 뒤에는 종목 사이 휴식 120초', () => {
  const s = fresh();
  s.steps.forEach((x) => { if (['warmup', 'hang'].includes(x.phase)) x.status = 'done'; });
  toPhase(s, 'main', T0);
  for (let i = 0; i < 4; i++) L.completeSet(s, { weight: 60, reps: 3 }, T0 + i);
  assert.ok(s.between);
  assert.equal(L.current(s).status, 'done');
  assert.equal(s.timer.duration, sec(120));
  assert.deepEqual(L.upcoming(s).map((e) => [e.tone, e.title, e.body]).at(-1), ['start', '다음 운동 시작', '트랩바 데드리프트 워밍업']);
  assert.deepEqual(L.settle(s, T0 + sec(200)), ['rest-end']);
  assert.ok(s.between);
  L.goNext(s, T0 + sec(210));
  assert.equal(L.current(s).forId, 'trapbar');
  const off = fresh('PUSH_A'); off.gap = 0; toPhase(off, 'main', T0);
  for (let i = 0; i < 4; i++) L.completeSet(off, { weight: 60, reps: 6 }, T0);
  assert.equal(off.timer, null);
});

test('데드행: 30초 → 휴식 60초, 다음 세트는 직접 시작, 화면이 꺼져 있어도 복원', () => {
  const s = fresh();
  toPhase(s, 'hang', T0);
  L.startWork(s, T0);
  assert.deepEqual(L.settle(s, T0 + sec(35)), ['work-end']);
  assert.equal(s.timer.kind, 'rest');
  assert.equal(L.remaining(s.timer, T0 + sec(35)), sec(55));
  assert.deepEqual(L.settle(s, T0 + sec(600)), ['rest-end']);
  assert.equal(s.timer, null);
  assert.equal(L.current(s).logs.length, 1);
});

test('편측 시간 종목은 좌우를 합쳐 1세트', () => {
  const s = fresh();
  L.goTo(s, s.steps.findIndex((x) => x.ex.id === 'copenhagen'), T0);
  L.startWork(s, T0);
  assert.deepEqual(L.settle(s, T0 + sec(20)), ['side-end']);
  assert.equal(L.current(s).logs.length, 0);
  L.startWork(s, T0 + sec(30));
  L.stopWork(s, T0 + sec(42));
  assert.deepEqual([L.current(s).logs[0].seconds, L.current(s).logs[0].eval], [12, 'miss']);
});

test('본운동 시간은 데드행을 포함하고 워밍업·준비 세트·일시정지를 제외', () => {
  const s = fresh();
  toPhase(s, 'hang', T0 + 10 * L.MIN);
  toPhase(s, 'prep', T0 + 17 * L.MIN);
  toPhase(s, 'main', T0 + 25 * L.MIN);
  L.pauseSession(s, T0 + 30 * L.MIN);
  L.resumeSession(s, T0 + 50 * L.MIN);
  assert.equal(L.mainMs(s, T0 + 55 * L.MIN), 17 * L.MIN);
  assert.equal(L.totalMs(s, T0 + 55 * L.MIN), 35 * L.MIN);
  assert.deepEqual([69, 70, 85, 90, 101].map((m) => L.noticeLevel(m * L.MIN)), [0, 70, 80, 90, 100]);
});

test('세션 일시정지는 진행 중인 휴식 타이머도 멈춘다', () => {
  const s = fresh();
  toPhase(s, 'main', T0);
  L.completeSet(s, { weight: 60, reps: 3 }, T0);
  L.pauseSession(s, T0 + sec(30));
  assert.deepEqual(L.settle(s, T0 + sec(999)), []);
  L.resumeSession(s, T0 + sec(1000));
  assert.equal(L.remaining(s.timer, T0 + sec(1000)), sec(60));
});

test('목표 반복 미달과 한계 도달(RIR 0)은 따로 저장', () => {
  const s = fresh('PUSH_A');
  toPhase(s, 'main', T0);
  L.completeSet(s, { weight: 80, reps: 6 }, T0);
  const st = L.current(s);
  L.editLog(st, 0, { eval: '0' });
  assert.deepEqual([st.logs[0].hit, st.logs[0].eval], [true, '0']);
  L.editLog(st, 0, { reps: 5 });
  assert.deepEqual([st.logs[0].hit, st.logs[0].eval], [false, '0']);
});

test('세트 추가·삭제, 완료한 세트 삭제 시 다시 진행 상태', () => {
  const s = fresh('PUSH_A');
  toPhase(s, 'main', T0);
  L.completeSet(s, { weight: 80, reps: 6 }, T0);
  L.changeSets(s, -1, T0); L.changeSets(s, -1, T0);
  L.changeSets(s, -1, T0);
  assert.equal(L.current(s).status, 'done');
  assert.equal(L.changeSets(s, -1, T0), false);
  L.deleteLog(s, s.cursor, 0, T0);
  assert.deepEqual([L.current(s).status, L.current(s).logs.length, s.between], ['pending', 0, null]);
});

test('중간 종료해도 완료한 세트는 보존되고 미완료로 저장', () => {
  const s = fresh('PUSH_A');
  toPhase(s, 'main', T0);
  L.completeSet(s, { weight: 80, reps: 6 }, T0);
  L.toFinish(s, T0 + sec(60));
  const r = L.finalize(s);
  assert.equal(r.status, 'partial');
  assert.equal(r.steps.find((x) => x.ex.id === 'bench').logs[0].weight, 80);
  assert.ok(!('timer' in r) && !('cursor' in r));
});

test('프로그램을 바꿔도 과거 기록은 그대로', () => {
  const p = defaultProgram();
  const s = L.newSession(p, defaultCycle(), 'PUSH_A', 'normal', T0);
  p.days.PUSH_A.items[0].name = '변경됨';
  p.days.PUSH_A.items[0].sets = 9;
  const b = s.steps.find((x) => x.ex.id === 'bench');
  assert.deepEqual([b.ex.name, b.sets], ['바벨 벤치프레스', 4]);
});

test('이전 기록은 같은 프로그램을 우선', () => {
  const rec = (dayId, date, weight) => ({ id: dayId + date, dayId, date, steps: [{ phase: 'main', ex: { id: 'incline-db' }, logs: [{ weight, reps: 10 }] }] });
  const list = [rec('PUSH_A', '2026-12-01', 24), rec('PUSH_B', '2026-12-05', 18)];
  assert.equal(L.lastRecord(list, 'PUSH_A', 'incline-db').step.logs[0].weight, 24);
  assert.equal(L.lastRecord(list.slice(1), 'PUSH_A', 'incline-db').step.logs[0].weight, 18);
});

test('기본값: 직전 세트 → 지난 기록 → 목표, 고정 중량은 항상 60', () => {
  const ex = { load: 'barbell', repMin: 6, targetWeight: null };
  assert.deepEqual(L.makeDraft({ ex, logs: [] }, null), { weight: null, reps: 6 });
  assert.deepEqual(L.makeDraft({ ex, logs: [] }, { step: { logs: [{ weight: 80, reps: 7 }] } }), { weight: 80, reps: 7 });
  assert.deepEqual(L.makeDraft({ ex, logs: [{ weight: 82.5, reps: 5 }] }, { step: { logs: [{ weight: 80, reps: 7 }] } }), { weight: 82.5, reps: 5 });
  assert.equal(L.makeDraft({ ex: { ...ex, fixedWeight: true, targetWeight: 60 }, logs: [{ weight: 70, reps: 6 }] }, null).weight, 60);
});

test('볼륨: 덤벨 개수와 편측 좌우 합산, 맨몸 제외', () => {
  const v = (ex) => L.volume({ phase: 'main', ex, logs: [{ weight: 20, reps: 10 }] });
  assert.equal(v({ load: 'barbell' }), 200);
  assert.equal(v({ load: 'dumbbell', dbCount: 2 }), 400);
  assert.equal(v({ load: 'dumbbell', dbCount: 1, unilateral: true }), 400);
  assert.equal(v({ load: 'dumbbell', dbCount: 2, unilateral: true }), 800);
  assert.equal(v({ load: 'none' }), null);
});

test('최근 3회 중 2회 이상 90분 초과 시 검토 대상', () => {
  const r = (date, m) => ({ date, dayId: 'LEG_A', status: 'done', time: { main: m * L.MIN } });
  assert.equal(L.overruns([r('2026-12-01', 95), r('2026-12-09', 80)], 'LEG_A'), false);
  assert.equal(L.overruns([r('2026-12-01', 95), r('2026-12-09', 80), r('2026-12-17', 92)], 'LEG_A'), true);
});

test('월간 집계와 날짜 경계', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.localDate(new Date(2026, 11, 28, 0, 5).getTime()), '2026-12-28');
  const m = L.monthSummary([
    { date: '2026-12-01', type: 'LEG', status: 'done', durMin: 80 }, { date: '2026-12-02', type: 'REST', status: 'done', durMin: null, time: null },
    { date: '2026-12-02', type: 'PULL', status: 'partial', durMin: 30 }, { date: '2026-11-30', type: 'LEG', status: 'done', durMin: 80 },
  ], '2026-12');
  assert.deepEqual([m.workouts, m.partial, m.ms / L.MIN, m.LEG, m.PUSH, m.PULL], [2, 1, 110, 1, 0, 1]);
});

test('백업 왕복과 검증', () => {
  const s = fresh();
  const data = { program: defaultProgram(), cycle: defaultCycle(), settings: defaultSettings(), active: s, sessions: [L.finalize(s)], body: [{ id: 'b', date: '2026-12-28', weight: 80, smm: null, bfm: null, pbf: null }] };
  const b = JSON.parse(JSON.stringify(L.makeBackup(data, T0)));
  assert.equal(L.validateBackup(b), null);
  assert.ok(L.validateBackup({}));
  assert.ok(L.validateBackup({ ...b, version: 2 }));
  assert.ok(L.validateBackup({ ...b, cycle: { dayNo: 9, cycleNo: 1 } }));
  assert.ok(L.validateBackup({ ...b, sessions: [{ id: 'x' }] }));
  assert.ok(L.validateBackup({ ...b, body: [{ id: 'b', date: '2026-12-28', weight: '80' }] }));
});

test('본운동 예상시간', () => {
  for (const id of ['LEG_A', 'PUSH_A', 'PULL_A', 'LEG_B', 'PUSH_B', 'PULL_B']) {
    const m = L.newSession(defaultProgram(), defaultCycle(), id, 'normal', T0).estMin;
    console.log(id, m);
    assert.ok(m > 55 && m <= 90);
  }
});

test('잠금 중 알림 예약: 데드행 종료와 이어지는 휴식 종료를 미리 계산', () => {
  const s = fresh();
  toPhase(s, 'hang', T0);
  L.startWork(s, T0);
  const snap = JSON.stringify(s);
  assert.deepEqual(L.upcoming(s).map((e) => [e.kind, (e.at - T0) / 1000, e.title]), [['work-end', 30, '1세트 끝 · 휴식 60초'], ['lead', 80, '10초 뒤 2/5세트 시작'], ['lead', 85, '5초 뒤 2/5세트 시작'], ['rest-end', 90, '2/5세트 시작']]);
  assert.equal(JSON.stringify(s), snap);
  L.pauseTimer(s, T0 + sec(5));
  assert.deepEqual(L.upcoming(s), []);
});

test('잠금 중 알림 예약: 웨이트 휴식과 편측 시간 종목', () => {
  const s = fresh();
  toPhase(s, 'main', T0);
  L.completeSet(s, { weight: 60, reps: 3 }, T0);
  assert.deepEqual(L.upcoming(s).map((e) => [e.kind, (e.at - T0) / 1000, e.tone]), [['lead', 80, 'lead10'], ['lead', 85, 'lead5'], ['rest-end', 90, 'start']]);
  L.goTo(s, s.steps.findIndex((x) => x.ex.id === 'copenhagen'), T0);
  L.startWork(s, T0);
  assert.deepEqual(L.upcoming(s).map((e) => e.kind), ['side-end']);
});

test('예고: 10초·5초 전 한 번씩, 일시정지·조정·오래 멈춘 뒤에는 울리지 않는다', () => {
  const s = fresh();
  toPhase(s, 'main', T0);
  L.completeSet(s, { weight: 60, reps: 3 }, T0);
  const heard = [];
  for (let t = 0; t <= 90000; t += 250) { const n = L.dueLead(s, T0 + t - 250, T0 + t); if (n) heard.push([n, t / 1000]); }
  assert.deepEqual(heard, [[10, 80], [5, 85]]);
  assert.equal(L.dueLead(s, T0, T0 + sec(84)), null);
  L.adjustTimer(s, -sec(15), T0 + sec(72));
  assert.equal(L.dueLead(s, T0 + sec(72), T0 + sec(72.25)), null);
  L.pauseTimer(s, T0 + sec(68));
  assert.equal(L.dueLead(s, T0 + sec(69), T0 + sec(70)), null);
});

test('워밍업 세트: 중량 계산, 휴식, 본세트 연결, 시간 집계', () => {
  const s = fresh('PUSH_A');
  toPhase(s, 'prep', T0);
  const p = L.current(s);
  p.work = 82.5;
  assert.deepEqual([0, 1, 2].map((k) => L.warmTarget(p, k)).map((t) => [t.weight, t.reps]), [[32.5, 8], [50, 5], [65, 3]]);
  assert.equal(L.warmTarget({ ...p, work: 30 }, 0).weight, 20);
  assert.equal(L.warmTarget({ ...p, work: null }, 0).weight, null);
  L.completeSet(s, { weight: 32.5, reps: 8 }, T0);
  assert.equal(s.timer.duration, sec(60));
  L.settle(s, T0 + sec(60));
  L.completeSet(s, { weight: 50, reps: 5 }, T0 + sec(60));
  L.settle(s, T0 + sec(120));
  L.completeSet(s, { weight: 65, reps: 3 }, T0 + sec(120));
  assert.deepEqual([L.current(s).ex.id, s.between, s.timer.duration], ['bench', null, sec(90)]);
  assert.equal(L.upcoming(s).at(-1).title, '1/4세트 시작');
  L.settle(s, T0 + sec(210));
  assert.equal(L.mainMs(s, T0 + sec(210)), 0);
  assert.equal(L.mainMs(s, T0 + sec(220)), sec(10));
  assert.equal(L.makeDraft(L.current(s), null, L.workWeight(s, L.current(s).ex)).weight, 82.5);
  assert.equal(L.lastRecord([L.finalize(s)], 'PUSH_A', 'bench'), null);
});

test('워밍업 세트: 건너뛰기, 종목 이동, 직접 추가', () => {
  const s = fresh('PUSH_A');
  toPhase(s, 'prep', T0);
  L.skipStep(s, T0);
  assert.deepEqual([L.current(s).ex.id, s.timer], ['bench', null]);
  assert.equal(L.addWarmSet(s, T0), true);
  assert.deepEqual([L.current(s).forId, L.current(s).sets], ['bench', 1]);
  L.goTo(s, s.steps.findIndex((x) => x.ex.id === 'bench'), T0);
  L.completeSet(s, { weight: 80, reps: 6 }, T0);
  assert.equal(s.steps.find((x) => x.forId === 'bench').status, 'skipped');
  L.goTo(s, s.steps.findIndex((x) => x.ex.id === 'incline-db'), T0);
  assert.equal(L.addWarmSet(s, T0), true);
  assert.equal(s.steps[s.cursor + 1].ex.id, 'incline-db');
  L.goTo(s, s.steps.findIndex((x) => x.ex.id === 'bench'), T0);
  assert.equal(L.addWarmSet(s, T0), false);
});

test('모든 종목에 템포 안내가 있고, 예전 프로그램은 수정값을 지키며 새 항목만 채운다', () => {
  assert.ok(Object.values(defaultProgram().days).every((d) => d.items.every((e) => e.tempo)));
  const old = defaultProgram();
  delete old.v; delete old.gap;
  for (const d of Object.values(old.days)) for (const e of d.items) { delete e.warmSets; e.tempo = ''; }
  Object.assign(old.days.PUSH_A.items[0], { sets: 5, tempo: '내 템포' });
  const p = upgradeProgram(old), [bench, incline] = p.days.PUSH_A.items;
  assert.deepEqual([bench.sets, bench.tempo, bench.warmSets, p.gap, incline.warmSets], [5, '내 템포', 3, 120, 0]);
  assert.ok(incline.tempo);
  bench.tempo = ''; bench.warmSets = 0;
  assert.deepEqual([upgradeProgram(p).days.PUSH_A.items[0].tempo, bench.warmSets], ['', 0]);
});
