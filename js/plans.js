// 프리시즌 훈련 데이터: 훈련 단계, 풋볼 운동 라이브러리, 독립 루틴, 팀 훈련 주간 계획.
import { CYCLE, blankExercise, defaultProgram, upgradeProgram, fillTempo } from './data.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const DAY_IDS = [...new Set(CYCLE.filter((id) => id !== 'REST'))];

/* ---------- 훈련 단계 ---------- */
export const PHASES = {
  BASE: { name: '기존 프로그램', period: '', goal: '처음부터 쓰던 8일 순환 프로그램', points: [], spans: [] },
  FOUNDATION: {
    name: 'FOUNDATION', period: '2027년 1월', from: '2027-01-01', to: '2027-01-31', goal: '근비대 및 기초근력', prio: [60, 25, 15],
    points: ['기존 웨이트를 유지하고 코어·복근 블록을 강화합니다.', 'LEG A 워밍업 직후에 저강도 플라이오메트릭을 넣고, 그만큼 스피드 트랩바와 레터럴 런지를 줄입니다.', '처음에는 Pogo Jump와 Snap Down 위주로 적응하세요.', '운동을 쉰 뒤에는 적응 모드로 시작하고, 충분히 회복됐을 때 정상 모드로 바꾸세요.'],
    spans: [['2027-01-01', '2027-01-10', '운동 재적응 · RIR 3~4'], ['2027-01-11', '2027-01-24', '근비대 및 기초근력'], ['2027-01-25', '2027-01-31', '피로도 확인 및 다음 단계 준비']],
  },
  PERFORMANCE: {
    name: 'PERFORMANCE', period: '2027년 2월', from: '2027-02-01', to: '2027-02-28', goal: '폭발력 및 풋볼 운동능력', prio: [30, 30, 40], draft: true,
    points: ['보조 종목의 세트를 줄이고 메인 복합운동은 3~6회 중심으로 합니다.', '폭발력 운동은 실패지점까지 하지 않고 충분히 쉽니다.', '아침 스프린트를 한 날은 저녁 하체 운동량을 줄이세요.', '햄스트링과 아킬레스건의 피로를 확인하세요.'],
    spans: [['2027-02-22', '2027-02-28', '누적 피로 감소에 집중']],
  },
  TEAM: {
    name: 'TEAM TRAINING', period: '2027년 3월부터', from: '2027-03-01', to: '9999-12-31', goal: '팀 훈련 우선 · 근력 유지', prio: [20, 30, 50], draft: true,
    points: ['8일 순환 대신 요일에 맞춰 진행합니다. 일요일 팀 훈련이 우선입니다.', '8일 순환의 현재 위치는 그대로 보관되며, 다른 단계를 적용하면 이어집니다.'], spans: [],
  },
};
export const PRIO_NAMES = ['근비대', '근력', '폭발력·민첩성·컨디셔닝'];
export const recommendedPhase = (date) => Object.keys(PHASES).find((k) => PHASES[k].from && date >= PHASES[k].from && date <= PHASES[k].to) || null;
export const phaseSpan = (phase, date) => PHASES[phase]?.spans.find(([a, b]) => date >= a && date <= b)?.[2] || '';

/** 요일별 팀 훈련 주간 계획 (0 = 일요일) */
export const WEEK = [{ type: 'TEAM' }, { rest: '회복 및 휴식' }, { day: 'T_LEG' }, { day: 'T_PUSH' }, { day: 'T_PULL' }, { day: 'T_UPPER', optional: true }, { rest: '가벼운 모빌리티 및 휴식' }];
export const TEAM_FROM = '2027-03-01';

/* ---------- 종목 ---------- */
const ex = (id, name, sets, reps, o = {}) => { const [a, b] = Array.isArray(reps) ? reps : [reps, reps]; return fillTempo(blankExercise({ id, name, sets, repMin: a, repMax: b, ...o })); };
const timed = (id, name, sets, seconds, o = {}) => fillTempo(blankExercise({ id, name, sets, seconds, ...o }));
const UNI = { unilateral: true };
const SPACE = '충분한 공간과 적절한 착지 바닥에서만 하세요. 아스팔트에서 반복 점프는 피합니다.';
const plyo = (id, name, sets, reps, rest, cue, o = {}) => ex(id, name, sets, reps, { rest, cue: `${cue} ${SPACE}`, evalType: 'plyo', note: '폭발력·착지', purpose: '플라이오메트릭', tempo: '짧고 폭발적으로 · 매번 자세를 다시 잡고', ...o });
const power = (id, name, sets, reps, rest, load, cue, o = {}) => ex(id, name, sets, reps, { rest, load, cue, evalType: 'speed', note: '속도 유지', purpose: '컨택 파워', tempo: '폭발적으로 밀고 · 통제하며 돌아오기', ...o });
const abs = (id, name, sets, reps, load, cue) => ex(id, name, sets, reps, { rest: 60, load, cue, evalType: 'rir', rirMin: 2, rirMax: 3, autoProgress: true, priority: 'trunk', purpose: '복근 근비대', tempo: '천천히 · 반동 없이' });
const brace = (o) => ({ priority: 'trunk', purpose: '코어 안정성', note: '자세 유지', rest: 45, ...UNI, ...o });

export const LIBRARY = [
  ['하체 플라이오메트릭', [
    plyo('pogo', 'Pogo Jump', 2, 10, 60, '무릎은 거의 펴고 발목으로 짧게 튕깁니다.', { tempo: '바닥에 짧게 닿고 빠르게' }),
    plyo('snap-down', 'Snap Down', 3, 3, 60, '점프가 아니라 착지·감속 준비 드릴입니다. 빠르게 내려앉아 흔들림 없이 멈춥니다.', { purpose: '착지·감속 드릴', tempo: '빠르게 내려앉고 · 2초 멈추기' }),
    plyo('cmj', 'Countermovement Jump', 3, 3, 90, '짧게 앉았다가 최대한 높이 뛰고 조용히 착지합니다.', { tempo: '빠르게 앉고 · 폭발적으로 점프' }),
    plyo('line-hop', 'Lateral Line Hop', 2, 10, 60, '양발로 선을 좌우로 짧게 넘습니다.', { tempo: '바닥에 짧게 닿고 빠르게' }),
    plyo('sl-lateral-hop', 'Single-Leg Lateral Hop', 2, 6, 90, '양발 홉에 적응하고 착지가 안정된 뒤에 하세요. 매번 멈춰서 균형을 잡습니다.', UNI),
    plyo('lateral-bound', 'Lateral Bound', 3, 3, 90, '옆으로 강하게 밀고 반대 발로 착지해 멈춥니다.', { ...UNI, tempo: '폭발적으로 밀고 · 착지에서 2초 멈추기' }),
  ]],
  ['컨택 파워 · 블록 셰딩', [
    plyo('plyo-pushup', 'Plyometric Push-up', 3, [3, 5], 90, '손이 뜰 만큼 폭발적으로 밀고 부드럽게 받습니다. 어려우면 손을 높은 곳에 둡니다.', { purpose: '컨택 파워', tempo: '통제하며 내리고 · 폭발적으로 밀기' }),
    power('landmine-press', 'Landmine Push Press', 3, 5, 120, 'machine', '다리 힘을 이어 받아 한 팔로 밀어 올립니다.', UNI),
    power('cable-press', 'Standing Cable Press', 3, 6, 90, 'machine', '몸통이 돌아가지 않게 버티며 한 팔로 밉니다.', UNI),
    ex('close-grip-bench', 'Close-Grip Bench Press', 3, [5, 6], { rest: 150, load: 'barbell', cue: '어깨너비로 잡고 팔꿈치를 몸 가까이 유지합니다.', evalType: 'rir', rirMin: 2, rirMax: 3, autoProgress: true, purpose: '컨택 파워', tempo: '천천히 2초 내리고 · 힘차게 올리기' }),
    power('single-cable-row', 'Standing Single-Arm Cable Row', 3, [6, 8], 90, 'machine', '선 자세를 유지하고 상대를 떼어내듯 강하게 당깁니다.', { ...UNI, purpose: '블록 셰딩', tempo: '폭발적으로 당기고 · 천천히 되돌리기' }),
    power('double-cable-press', 'Standing Double-Arm Cable Press', 3, [6, 8], 90, 'machine', '낮은 자세로 두 손을 함께 강하게 뻗습니다.'),
  ]],
];
const lib = (id, o = {}) => ({ ...clone(LIBRARY.flatMap(([, l]) => l).find((e) => e.id === id)), ...o });

const CORE = {
  LEG_A: (p) => [p('copenhagen', { sets: 2, seconds: 20 }), abs('reverse-crunch', '리버스 크런치', 3, 15, 'none', '다리를 흔들지 말고 골반을 바닥에서 말아 올립니다.')],
  PUSH_A: (p) => [p('pallof', { sets: 2 }), abs('cable-crunch', '중량 케이블 크런치', 3, [10, 15], 'machine', '엉덩이는 고정하고 갈비뼈를 골반 쪽으로 말아 내립니다.'), abs('hanging-knee-raise', '행잉 니 레이즈', 2, [10, 15], 'none', '반동 없이 골반을 말아 올립니다.')],
  PULL_A: () => [timed('suitcase-hold', '수트케이스 홀드', 2, 30, brace({ evalType: 'time', load: 'dumbbell', dbCount: 1, cue: '한 손에만 무게를 들고 몸이 기울지 않게 버팁니다.', tempo: '움직이지 않고 버티기 · 호흡 계속' })), abs('ab-rollout', '앱 롤아웃', 3, [8, 12], 'none', '허리가 꺾이지 않는 범위까지만 나갑니다.')],
  LEG_B: (p) => [p('dead-bug', { sets: 2 }), abs('reverse-crunch', '리버스 크런치', 3, 15, 'none', '다리를 흔들지 말고 골반을 바닥에서 말아 올립니다.')],
  PUSH_B: () => [ex('woodchop', '케이블 우드찹', 2, 10, brace({ load: 'machine', evalType: 'form', cue: '팔이 아니라 몸통으로 돌리고 골반은 버팁니다.', tempo: '힘차게 돌리고 · 천천히 되돌리기' })), abs('cable-crunch', '중량 케이블 크런치', 3, [10, 15], 'machine', '엉덩이는 고정하고 갈비뼈를 골반 쪽으로 말아 내립니다.'), abs('hanging-knee-raise', '행잉 니 레이즈', 2, [10, 15], 'none', '반동 없이 골반을 말아 올립니다.')],
  PULL_B: () => [timed('side-plank', '사이드 플랭크', 2, 30, brace({ evalType: 'time', cue: '머리부터 발끝까지 일직선을 유지합니다.', tempo: '움직이지 않고 버티기 · 호흡 계속' })), abs('ab-rollout', '앱 롤아웃', 3, [8, 12], 'none', '허리가 꺾이지 않는 범위까지만 나갑니다.')],
};
/** 사용자가 고쳐 쓰던 종목을 우선 가져오고, 없으면 기본값을 쓴다. */
const picker = (days) => {
  const all = (d) => Object.values(d).flatMap((x) => x.items), mine = all(days), base = all(defaultProgram().days);
  return (id, o = {}) => ({ ...clone(mine.find((e) => e.id === id) || base.find((e) => e.id === id)), ...o });
};
const cycleDays = (days) => Object.fromEntries(DAY_IDS.map((id) => [id, clone(days[id])]));
const cap = (items, id, sets) => { const e = items.find((x) => x.id === id); if (e) e.sets = Math.min(e.sets, sets); };

function foundation(days) {
  const out = cycleDays(days), pick = picker(days);
  // 중량 목표는 사용자가 정한 값을 유지한다.
  for (const id of DAY_IDS) out[id].items = [...out[id].items.filter((e) => e.priority !== 'trunk'), ...CORE[id](pick).map((e) => ({ ...e, targetWeight: days[id].items.find((x) => x.id === e.id)?.targetWeight ?? e.targetWeight }))];
  const leg = out.LEG_A.items;
  cap(leg, 'speed-trapbar', 2);
  cap(leg, 'lateral-lunge', 2);
  leg.unshift(lib('pogo'), lib('snap-down'), lib('line-hop'));
  out.LEG_A.focus = '하체 근력 · 저강도 플라이오메트릭';
  out.LEG_B.focus = '하체 근비대';
  return out;
}
const HEAVY = { bench: [4, 6], 'back-squat': [4, 6], ohp: [4, 6], rdl: [6, 6], trapbar: [3, 5] };
function performance(days) {
  const out = cycleDays(days);
  for (const id of DAY_IDS) for (const e of out[id].items) {
    if (e.priority === 'assist' && e.evalType === 'rir') e.sets = Math.max(1, e.sets - 1);
    if (HEAVY[e.id]) [e.repMin, e.repMax] = HEAVY[e.id];
  }
  const swap = (day, from, to) => { const l = out[day].items, i = l.findIndex((e) => e.id === from); if (i >= 0) l[i] = to; else l.push(to); };
  out.LEG_A.items = [lib('pogo'), lib('cmj'), lib('lateral-bound', { sets: 2 }), ...out.LEG_A.items.filter((e) => e.evalType !== 'plyo')];
  cap(out.LEG_B.items, 'leg-press', 2);
  swap('PUSH_B', 'seated-db-shoulder', lib('landmine-press', { priority: 'key' }));
  out.PUSH_B.items.unshift(lib('plyo-pushup'));
  swap('PULL_B', 'one-arm-row', lib('single-cable-row', { priority: 'key' }));
  const focus = { LEG_A: '플라이오메트릭 · 폭발력', PUSH_A: '가슴 근력 · 근비대 유지', PULL_A: '등 근력 유지', LEG_B: '업힐 스프린트 · 하체 근력', PUSH_B: '어깨 · 컨택 파워', PULL_B: '블록 셰딩 · 편측 당기기' };
  for (const id of DAY_IDS) out[id].focus = focus[id];
  return out;
}
function teamDays(days) {
  const p = picker(days), d = (id, name, type, focus, items) => [id, { id, name, type, focus, warmup: type, items }];
  return Object.fromEntries([
    d('T_LEG', '팀 · 하체', 'LEG', '하체 근력 · 폭발력', [lib('cmj'), p('trapbar', { sets: 3, repMin: 3, repMax: 5, warmSets: 3 }), p('bulgarian', { sets: 2 }), p('nordic', { sets: 2 }), p('calf-raise', { sets: 2 }), ...CORE.LEG_A(p).map((e) => ({ ...e, sets: 2 }))]),
    d('T_PUSH', '팀 · PUSH', 'PUSH', '상체 밀기 근력 유지', [p('bench', { sets: 3, repMin: 4, repMax: 6 }), lib('landmine-press', { priority: 'key' }), p('incline-db', { sets: 2 }), p('lateral-raise', { sets: 2 }), p('pushdown', { sets: 2 }), ...CORE.PUSH_A(p).slice(0, 2)]),
    d('T_PULL', '팀 · PULL', 'PULL', '상체 당기기 · 블록 셰딩', [p('assisted-pullup', { sets: 3 }), p('chest-row', { sets: 3 }), lib('single-cable-row'), p('face-pull', { sets: 2 }), p('hammer-curl', { sets: 2 }), ...CORE.PULL_A(p)]),
    d('T_UPPER', '팀 · 상체 보조', 'PUSH', '선택 · 가벼운 상체 보조', [p('db-shoulder', { sets: 2 }), p('lat-pulldown', { sets: 2 }), p('lateral-raise', { sets: 2 }), p('db-curl', { sets: 2 }), p('pushdown', { sets: 2 })]),
  ]);
}

/** 단계를 처음 적용할 때의 8일 프로그램. 지금 쓰는 프로그램의 수정 내용과 중량을 이어받는다. */
export function phaseDays(p, phase) {
  if (p.loaded === phase || phase === 'TEAM') return cycleDays(p.days);
  if (p.shelf[phase]) return clone(p.shelf[phase]);
  const base = p.loaded === 'BASE' ? p.days : p.shelf.BASE;
  if (phase === 'FOUNDATION') return foundation(base);
  return performance(p.loaded === 'FOUNDATION' ? p.days : p.shelf.FOUNDATION || foundation(base));
}
/** 사용자가 승인했을 때만 호출한다. 쓰던 프로그램은 shelf에 보관한다. */
export function applyPhase(p, phase) {
  if (phase !== 'TEAM' && p.loaded !== phase) {
    const next = phaseDays(p, phase);
    p.shelf[p.loaded] = cycleDays(p.days);
    delete p.shelf[phase];
    Object.assign(p.days, next);
    p.loaded = phase;
  }
  p.phase = phase;
  return p;
}
/** 한 날의 기본 구성. 편집 화면의 복원 버튼에서 쓴다. */
export function defaultDay(p, id) {
  const d = newProgram();
  return id.startsWith('T_') ? d.days[id] : applyPhase(d, p.loaded).days[id];
}
export function diffDays(a, b) {
  const text = (e) => `${e.sets}세트 × ${e.unilateral ? '좌우 각 ' : ''}${e.seconds ? `${e.seconds}초` : e.repMax !== e.repMin ? `${e.repMin}~${e.repMax}회` : `${e.repMin}회`}`;
  return DAY_IDS.map((id) => {
    const out = [];
    for (const e of b[id].items) { const o = a[id].items.find((x) => x.id === e.id); if (!o) out.push(`추가 · ${e.name} ${text(e)}`); else if (text(o) !== text(e)) out.push(`변경 · ${e.name} ${text(o)} → ${text(e)}`); }
    for (const e of a[id].items) if (!b[id].items.some((x) => x.id === e.id)) out.push(`제외 · ${e.name}`);
    return [b[id].name, out];
  }).filter(([, l]) => l.length);
}

/* ---------- 독립 루틴: 8일 순환과 따로 진행한다 ---------- */
const STOP = '저리거나 아프면 바로 멈추세요.';
export function defaultRoutines() {
  const r = (id, type, name, about, items, o = {}) => [id, { id, type, name, about, items, ...o }];
  const st = (id, name, seconds, sets, cue, o = UNI) => timed('nt-' + id, name, sets, seconds, { cue, ...o });
  return Object.fromEntries([
    r('MORNING', 'MORNING', 'MORNING MOBILITY', `10~15분 · 편안한 범위에서 천천히 시작하고 반동을 쓰지 않습니다. ${STOP}`, [
      ex('mo-ltr', 'Lower Trunk Rotation', 1, 10, { ...UNI, cue: '누워서 무릎을 모으고 좌우로 천천히 넘깁니다.' }),
      ex('mo-catcow', 'Cat-Cow', 1, 10, { cue: '호흡에 맞춰 등을 말고 폅니다.' }),
      ex('mo-ham', 'Active Hamstring Stretch', 2, 10, { ...UNI, cue: '누워서 허벅지를 잡고 무릎을 천천히 폅니다.' }),
      ex('mo-9090', '90/90 Hip Switch', 1, 10, { ...UNI, cue: '앉아서 무릎을 좌우로 천천히 넘깁니다.' }),
      ex('mo-rock', 'Adductor Rock Back', 1, 10, { ...UNI, cue: '한 다리를 옆으로 뻗고 엉덩이를 뒤로 보냅니다.' }),
      timed('mo-hipflexor', 'Hip Flexor Stretch', 1, 30, { ...UNI, cue: '엉덩이를 조이고 골반을 살짝 말아 앞쪽을 늘립니다.' }),
      ex('mo-openbook', 'Open Book Rotation', 1, 10, { ...UNI, cue: '옆으로 누워 가슴을 천천히 엽니다.' }),
      ex('mo-ankle', 'Ankle Mobility', 1, 10, { ...UNI, cue: '뒤꿈치를 붙이고 무릎을 앞으로 보냅니다.' }),
      ex('mo-bridge', 'Glute Bridge', 2, 10, { cue: '엉덩이 힘으로 올리고 위에서 1초 멈춥니다.' }),
      ex('mo-squat', 'Supported Squat', 1, 10, { cue: '기둥이나 문틀을 잡고 편한 깊이까지 앉습니다.' }),
    ], { auto: true }),
    r('AMCORE_A', 'AMCORE', 'AM CORE A', '5~8분 · 선택 · 4회 이상 더 할 수 있는 힘을 남기세요. 복근이 뻐근하면 쉬어도 됩니다.', [
      ex('am-deadbug', 'Dead Bug', 2, 8, { ...UNI, cue: '허리를 바닥에 붙인 채 팔다리를 뻗습니다.' }), ex('am-rcrunch', 'Reverse Crunch', 2, 10, { cue: '골반을 천천히 말아 올립니다.' }), timed('am-plank', 'Front Plank', 1, 30, { cue: '엉덩이를 조이고 일직선을 유지합니다.' }),
    ]),
    r('AMCORE_B', 'AMCORE', 'AM CORE B', '5~8분 · 선택 · 4회 이상 더 할 수 있는 힘을 남기세요. 복근이 뻐근하면 쉬어도 됩니다.', [
      ex('am-birddog', 'Bird Dog', 2, 8, { ...UNI, cue: '골반이 흔들리지 않게 팔다리를 뻗습니다.' }), timed('am-sideplank', 'Side Plank', 1, 20, { ...UNI, cue: '머리부터 발끝까지 일직선을 유지합니다.' }), ex('am-curlup', 'Curl-up', 2, 10, { cue: '허리 밑에 손을 넣고 머리와 어깨만 살짝 듭니다.' }),
    ]),
    r('SPRINT', 'SPRINT', 'UPHILL SPRINT', '8일에 1회 · 4회로 시작해 적응하면 4~6회. 속도가 떨어지거나 자세가 무너지면 횟수를 채우지 않고 끝냅니다.', [
      timed('sp-walk', '가벼운 걷기·조깅', 1, 300, { cue: '숨이 차지 않는 속도로 몸을 데웁니다.' }), timed('sp-dynamic', '동적 스트레칭', 1, 300, { cue: '엉덩이, 햄스트링, 발목을 풀어 줍니다.' }),
      ex('sp-askip', 'A-Skip', 2, 1, { dist: '20m', cue: '무릎을 들고 발을 몸 바로 아래로 내립니다.' }), ex('sp-build', '준비 질주', 3, 1, { dist: '1회', cue: '60% → 70% → 80%로 속도를 올립니다.' }),
      ex('sp-sprint', '업힐 스프린트', 4, 1, { dist: '20~30m', rest: 150, evalType: 'speed', note: '주관적 80~90%', cue: '몸을 앞으로 기울이고 바닥을 강하게 밉니다. 내려올 때는 걸어서 회복하세요.', tempo: '주관적 80~90% 강도' }),
    ]),
    r('NIGHT', 'NIGHT', 'NIGHT MOBILITY', `약 10분 · 통증이 아니라 편안한 당김을 느끼는 정도로 합니다. ${STOP}`, [
      st('ham', 'Supine Hamstring Stretch', 30, 2, '누워서 수건이나 스트랩을 발에 걸고 천천히 당깁니다.'), st('9090', '90/90 Hip Stretch', 30, 2, '앞다리 쪽으로 가슴을 천천히 숙입니다.'),
      st('hipflexor', 'Half-Kneeling Hip Flexor Stretch', 30, 2, '엉덩이를 조이고 골반을 앞으로 보냅니다.'), st('adductor', 'Adductor Stretch', 30, 1, '한 다리를 옆으로 뻗고 편하게 늘립니다.'),
      st('calf', 'Calf Stretch', 30, 1, '뒤꿈치를 바닥에 붙이고 벽을 밉니다.'), st('child', "Child's Pose", 60, 1, '30초만 해도 됩니다. 숨을 길게 내쉽니다.', {}),
    ], { auto: true }),
  ]);
}

/* ---------- 프로그램 준비 ---------- */
/** 예전 데이터에 새 항목만 더한다. 기존 종목·중량·순서는 바꾸지 않는다. */
export function ensureProgram(p) {
  upgradeProgram(p);
  p.phase ??= 'BASE';
  p.loaded ??= 'BASE';
  p.shelf ??= {};
  p.routines ??= defaultRoutines();
  if (!p.days.T_LEG) Object.assign(p.days, teamDays(p.days));
  return p;
}
export const newProgram = () => ensureProgram(defaultProgram());

/* ---------- 예정 ---------- */
export const PLAN_TYPES = ['SPRINT', 'TEAM', 'TEST'];
/** 한 달의 예정 목록. 직접 넣은 예정과 2027년 3월부터의 일요일 팀 훈련 */
export function plannedIn(settings, ym) {
  const out = (settings.plans || []).filter((x) => x.date.startsWith(ym)).map((x) => ({ ...x }));
  if (settings.teamSundays) {
    const [y, m] = ym.split('-').map(Number);
    for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
      const date = `${ym}-${String(d).padStart(2, '0')}`;
      if (new Date(y, m - 1, d).getDay() === 0 && date >= TEAM_FROM && !(settings.planOff || []).includes(date) && !out.some((x) => x.date === date && x.type === 'TEAM')) out.push({ date, type: 'TEAM', auto: true });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
export const planDone = (sessions, plan) => sessions.some((s) => s.date === plan.date && s.type === plan.type);
/** 월별 수행 횟수와 완료율. 매일 루틴은 처음 기록한 날부터 오늘까지의 날짜를 기준으로 센다. */
export function monthRates(sessions, settings, ym, today) {
  const days = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5) + 1;
  const [y, m] = ym.split('-').map(Number), end = [`${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`, today].sort()[0];
  const out = {};
  for (const t of ['MORNING', 'AMCORE', 'NIGHT', 'SPRINT', 'TEAM', 'TEST']) out[t] = { count: sessions.filter((s) => s.type === t && s.date.startsWith(ym)).length, of: null, done: null };
  for (const t of ['MORNING', 'NIGHT']) {
    const first = sessions.filter((s) => s.type === t).map((s) => s.date).sort()[0];
    const start = first && (first > `${ym}-01` ? first : `${ym}-01`);
    if (start && start <= end) Object.assign(out[t], { of: days(start, end), done: new Set(sessions.filter((s) => s.type === t && s.date >= start && s.date <= end).map((s) => s.date)).size });
  }
  for (const t of PLAN_TYPES) { const due = plannedIn(settings, ym).filter((x) => x.type === t && x.date <= today); if (due.length) Object.assign(out[t], { of: due.length, done: due.filter((x) => planDone(sessions, x)).length }); }
  return out;
}
