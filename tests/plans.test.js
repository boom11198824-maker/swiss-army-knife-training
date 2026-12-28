import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import * as P from '../js/plans.js';
import { defaultProgram, defaultCycle, defaultSettings, CYCLE } from '../js/data.js';

const T0 = new Date(2027, 0, 5, 22, 0, 0).getTime();
const sec = (n) => n * 1000;
const json = (v) => JSON.parse(JSON.stringify(v));
const IDS = CYCLE.filter((x) => x !== 'REST');

test('예전 프로그램에 새 항목만 더하고 기존 종목·중량·순서는 그대로', () => {
  const old = defaultProgram();
  old.days.PUSH_A.items[0].targetWeight = 85;
  old.days.PUSH_A.items.reverse();
  const before = json(old.days);
  const p = P.ensureProgram(old);
  for (const id of IDS) assert.deepEqual(json(p.days[id]), before[id]);
  assert.deepEqual([p.phase, p.loaded, Object.keys(p.routines).length], ['BASE', 'BASE', 5]);
  delete p.routines.NIGHT;
  assert.ok(!P.ensureProgram(p).routines.NIGHT, '삭제한 루틴은 되살아나지 않는다');
});

test('단계 적용: 보관·되돌리기, 사용자 중량 유지, 승인 전에는 원본 불변', () => {
  const p = P.newProgram();
  p.days.PUSH_A.items[0].targetWeight = 85;
  const base = json(p.days);
  P.phaseDays(p, 'FOUNDATION'); P.phaseDays(p, 'PERFORMANCE');
  assert.deepEqual(json(p.days), base);
  P.applyPhase(p, 'FOUNDATION');
  assert.equal(p.days.PUSH_A.items[0].targetWeight, 85);
  p.days.PUSH_A.items[1].sets = 1;
  P.applyPhase(p, 'PERFORMANCE');
  assert.equal(p.days.PUSH_A.items[0].targetWeight, 85);
  P.applyPhase(p, 'TEAM');
  assert.deepEqual([p.phase, p.loaded], ['TEAM', 'PERFORMANCE']);
  P.applyPhase(p, 'FOUNDATION');
  assert.equal(p.days.PUSH_A.items[1].sets, 1, '단계별 수정이 보관된다');
  P.applyPhase(p, 'BASE');
  for (const id of IDS) assert.deepEqual(json(p.days[id]), base[id]);
});

test('요청한 코어 블록과 플라이오메트릭 구성', () => {
  const p = P.applyPhase(P.newProgram(), 'FOUNDATION');
  const core = (id) => p.days[id].items.filter((e) => e.priority === 'trunk').map((e) => [e.name, e.sets, e.seconds || e.repMax, e.unilateral]);
  assert.deepEqual(core('LEG_A'), [['코펜하겐 플랭크', 2, 20, true], ['리버스 크런치', 3, 15, false]]);
  assert.deepEqual(core('PUSH_A'), [['팔로프 프레스', 2, 10, true], ['중량 케이블 크런치', 3, 15, false], ['행잉 니 레이즈', 2, 15, false]]);
  assert.deepEqual(core('PULL_A'), [['수트케이스 홀드', 2, 30, true], ['앱 롤아웃', 3, 12, false]]);
  assert.deepEqual(core('LEG_B'), [['데드버그', 2, 10, true], ['리버스 크런치', 3, 15, false]]);
  assert.deepEqual(core('PUSH_B'), [['케이블 우드찹', 2, 10, true], ['중량 케이블 크런치', 3, 15, false], ['행잉 니 레이즈', 2, 15, false]]);
  assert.deepEqual(core('PULL_B'), [['사이드 플랭크', 2, 30, true], ['앱 롤아웃', 3, 12, false]]);
  assert.deepEqual(p.days.LEG_A.items.slice(0, 3).map((e) => [e.name, e.sets, e.repMin, e.rest]), [['Pogo Jump', 2, 10, 60], ['Snap Down', 3, 3, 60], ['Lateral Line Hop', 2, 10, 60]]);
  const phases = L.buildSteps(p, 'LEG_A', 'normal').map((x) => x.phase).filter((x, i, a) => x !== a[i - 1]);
  assert.deepEqual(phases.slice(0, 5), ['warmup', 'plyo', 'hang', 'prep', 'main']);
  assert.equal(P.LIBRARY.flatMap(([, l]) => l).length, 12);
});

test('모든 단계의 본운동 예상시간은 90분 이내', () => {
  for (const ph of ['FOUNDATION', 'PERFORMANCE', 'TEAM']) {
    const p = P.applyPhase(P.newProgram(), ph);
    for (const id of ph === 'TEAM' ? ['T_LEG', 'T_PUSH', 'T_PULL', 'T_UPPER'] : IDS) assert.ok(L.newSession(p, defaultCycle(), id, 'normal', T0).estMin <= 90, ph + id);
  }
});

test('플라이오메트릭 기록: 접촉 횟수, RIR·자동 증량 제외', () => {
  const p = P.applyPhase(P.newProgram(), 'PERFORMANCE');
  const s = L.newSession(p, defaultCycle(), 'LEG_A', 'normal', T0);
  L.goTo(s, s.steps.findIndex((x) => x.ex.id === 'lateral-bound'), T0);
  L.completeSet(s, { reps: 3 }, T0);
  assert.equal(L.current(s).logs[0].contacts, 6);
  assert.equal(L.contacts(s), 6);
  assert.ok(P.LIBRARY[0][1].every((e) => e.evalType === 'plyo' && !e.autoProgress));
});

test('밤 스트레칭: 준비 → 유지 → 좌우 변경 → 다음 종목이 저절로 이어지고 순환 정보가 없다', () => {
  const s = L.newRoutine(P.newProgram(), 'NIGHT', T0);
  assert.deepEqual([s.timer.kind, s.cycleNo, s.dayNo, s.estMin], ['ready', null, null, 12]);
  assert.deepEqual(L.settle(s, T0 + sec(8)), ['work-start']);
  assert.deepEqual(L.settle(s, T0 + sec(38)), ['side-end']);
  assert.deepEqual([s.side, s.timer.kind], ['R', 'ready']);
  assert.deepEqual(L.settle(s, T0 + sec(76)), ['work-start', 'work-end']);
  assert.deepEqual([L.current(s).logs.length, s.timer.kind, s.side], [1, 'ready', 'L']);
  const heard = [];
  const h = L.newRoutine(P.newProgram(), 'NIGHT', T0); L.settle(h, T0 + sec(8));
  for (let t = 8000; t < 38000; t += 250) { const n = L.dueLead(h, T0 + t - 250, T0 + t); if (n) heard.push(n); }
  assert.deepEqual(heard, [5, 4, 3, 2, 1], '휴식용 10초 예고는 울리지 않는다');
  const all = L.newRoutine(P.newProgram(), 'NIGHT', T0), ev = L.upcoming(all);
  assert.ok(ev.length <= 64, String(ev.length));
  assert.equal(ev.at(-1).title, '루틴 완료');
  assert.deepEqual(ev.slice(0, 3).map((e) => [e.tone, (e.at - T0) / 1000]), [['start', 8], ['lead5', 33], ['end', 38]]);
  L.settle(all, T0 + sec(3600));
  assert.equal(all.stage, 'finish');
  assert.equal(L.finalize(all).status, 'done');
});

test('루틴: 횟수 종목 완료, 건너뛰기, 스프린트 휴식', () => {
  const s = L.newRoutine(P.newProgram(), 'SPRINT', T0);
  L.startWork(s, T0); L.settle(s, T0 + sec(300));
  L.skipStep(s, T0 + sec(300));
  assert.equal(L.current(s).ex.id, 'sp-askip');
  L.goTo(s, 4, T0 + sec(400));
  L.completeSet(s, { reps: 1 }, T0 + sec(400));
  assert.deepEqual([s.timer.kind, s.timer.duration], ['rest', sec(150)]);
  assert.equal(L.mainMs(s, T0 + sec(500)), 0);
});

test('권장 단계와 예정: 날짜별 표시, 일요일 팀 훈련, 완료율', () => {
  assert.deepEqual(['2026-12-28', '2027-01-01', '2027-02-28', '2027-03-01'].map(P.recommendedPhase), [null, 'FOUNDATION', 'PERFORMANCE', 'TEAM']);
  assert.equal(P.phaseSpan('FOUNDATION', '2027-01-10'), '운동 재적응 · RIR 3~4');
  const set = defaultSettings();
  assert.deepEqual(P.plannedIn(set, '2027-02'), []);
  assert.deepEqual(P.plannedIn(set, '2027-03').map((x) => x.date), ['2027-03-07', '2027-03-14', '2027-03-21', '2027-03-28']);
  set.planOff = ['2027-03-14']; set.plans = [{ date: '2027-03-10', type: 'SPRINT' }];
  assert.equal(P.plannedIn(set, '2027-03').length, 4);
  const log = (type, date) => ({ type, date, steps: [], status: 'done' });
  const r = P.monthRates([log('TEAM', '2027-03-07'), log('NIGHT', '2027-03-20'), log('NIGHT', '2027-03-20'), log('NIGHT', '2027-03-21')], set, '2027-03', '2027-03-22');
  assert.deepEqual([r.TEAM.of, r.TEAM.done, r.SPRINT.of, r.SPRINT.done, r.NIGHT.count, r.NIGHT.of, r.NIGHT.done], [2, 1, 1, 0, 3, 3, 2]);
});

test('백업: 새 데이터 왕복, 예전 백업 복원, 손상 파일 거부', () => {
  const p = P.applyPhase(P.newProgram(), 'FOUNDATION');
  const team = { ...L.manualSession({ program: p, type: 'TEAM', dayId: null, date: '2027-03-07', now: T0 }), extra: { contact: true, fatigue: '3' } };
  const testRec = { ...L.manualSession({ program: p, type: 'TEST', dayId: null, date: '2027-01-05', now: T0 }), extra: { reach: -4, s10: null } };
  const data = { program: p, cycle: defaultCycle(), settings: { ...defaultSettings(), plans: [{ date: '2027-01-08', type: 'SPRINT' }] }, active: L.newRoutine(p, 'NIGHT', T0), sessions: [team, testRec], body: [] };
  const b = json(L.makeBackup(data, T0));
  assert.equal(L.validateBackup(b), null);
  assert.equal(b.sessions[1].extra.reach, -4);
  assert.ok(L.validateBackup({ ...b, program: { ...b.program, routines: { X: { type: 'NIGHT', items: [] } } } }));
  assert.ok(L.validateBackup({ ...b, program: { ...b.program, shelf: { BASE: {} } } }));
  const old = json(L.makeBackup({ ...data, program: defaultProgram(), settings: {}, active: null, sessions: [] }, T0));
  assert.equal(L.validateBackup(old), null);
  assert.ok(P.ensureProgram(old.program).routines.MORNING);
  assert.equal(L.monthSummary([team, testRec, { ...team, type: 'NIGHT' }], '2027-03').workouts, 1);
});

test('중량을 들고 버티는 종목: 중량과 시간을 함께 기록하고 다음 세트로 이어진다', () => {
  const p = P.applyPhase(P.newProgram(), 'FOUNDATION');
  const s = L.newSession(p, defaultCycle(), 'PULL_A', 'normal', T0);
  L.goTo(s, s.steps.findIndex((x) => x.ex.id === 'suitcase-hold'), T0);
  s.draft = { ...L.makeDraft(L.current(s), null), weight: 24 };
  L.startWork(s, T0); L.settle(s, T0 + sec(30));
  L.startWork(s, T0 + sec(40)); L.settle(s, T0 + sec(70));
  const st = L.current(s);
  assert.deepEqual([st.logs[0].weight, st.logs[0].seconds, st.logs[0].eval], [24, 30, 'hit']);
  assert.equal(L.makeDraft(st, null).weight, 24);
  assert.equal(L.makeDraft({ ...st, logs: [] }, L.lastRecord([L.finalize(s)], 'PULL_A', 'suitcase-hold')).weight, 24);
  assert.equal(L.volume(st), null);
  L.goTo(s, s.steps.findIndex((x) => x.phase === 'hang'), T0);
  L.startWork(s, T0); L.settle(s, T0 + sec(30));
  assert.equal(L.current(s).logs[0].weight, null);
});
