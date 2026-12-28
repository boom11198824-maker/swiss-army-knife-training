// 기본 운동 프로그램. 화면 코드와 분리된 순수 데이터이며, 앱에서 수정한 내용은 IndexedDB에 따로 저장된다.

export const CYCLE = ['LEG_A', 'PUSH_A', 'PULL_A', 'REST', 'LEG_B', 'PUSH_B', 'PULL_B', 'REST'];

export const TYPES = {
  LEG: { label: '레그', cls: 't-leg' },
  PUSH: { label: '푸시', cls: 't-push' },
  PULL: { label: '풀', cls: 't-pull' },
  REST: { label: 'REST', cls: 't-rest' },
  SPRINT: { label: '업힐', cls: 't-sprint' },
  MOBILITY: { label: '모빌리티', cls: 't-mob' },
  MORNING: { label: 'MORNING MOBILITY', cls: 't-morning', dot: true },
  AMCORE: { label: 'AM CORE', cls: 't-core', dot: true },
  NIGHT: { label: 'NIGHT MOBILITY', cls: 't-night', dot: true },
  TEAM: { label: '팀 훈련', cls: 't-team' },
  TEST: { label: '테스트', cls: 't-test' },
};

export const PRIORITY = { key: '핵심', assist: '보조', trunk: '코어·복근' };
export const EVAL = { rir: '일반 웨이트 (RIR)', speed: '폭발력 (속도 유지)', plyo: '플라이오메트릭 (폭발력·착지)', form: '자세 교정 (자세 완성도)', time: '시간 기반 (목표시간)', stretch: '스트레칭 (가동범위)', none: '평가 없음' };
export const LOAD = { barbell: '바벨 (바 포함 총중량)', dumbbell: '덤벨 (한 손 기준)', machine: '머신·케이블 (표시 중량)', none: '맨몸 (중량 없음)' };
export const EVAL_CHOICES = {
  rir: [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5+']],
  speed: [['keep', '속도 유지'], ['slower', '약간 저하'], ['lost', '크게 저하']],
  plyo: [['keep', '폭발력 유지'], ['slower', '약간 저하'], ['lost', '크게 저하']],
  form: [['good', '좋음'], ['ok', '보통'], ['broken', '무너짐']],
  stretch: [['good', '편안함'], ['tight', '뻣뻣함'], ['pain', '불편함 있음']],
};

export const LANDING = [['good', '안정'], ['ok', '약간 흔들림'], ['bad', '불안정']];

const BASE = {
  en: '', sets: 1, repMin: null, repMax: null, seconds: null, rirMin: null, rirMax: null, note: '',
  evalType: 'none', rest: 0, tempo: '', load: 'none', dbCount: 2, unilateral: false,
  targetWeight: null, fixedWeight: false, autoProgress: false, priority: 'assist', purpose: '', cue: '', alts: [],
};
/** 종목별 템포 안내. 프로그램 편집에서 바꿀 수 있다. */
const T = {
  boom: '폭발적으로 올리고 · 내릴 때는 통제', power: '천천히 2~3초 내리고 · 힘차게 올리기', pull: '힘차게 당기고 · 천천히 2~3초 되돌리기',
  slow: '1~2초 올리고 · 천천히 3초 내리기', core: '천천히 · 반동 없이', hold: '움직이지 않고 버티기 · 호흡 계속',
};
const TEMPO = {
  'speed-trapbar': T.boom, trapbar: '1~2초 내리고 · 힘차게 올리기', bulgarian: T.power, 'lateral-lunge': '천천히 2초 앉고 · 힘차게 밀어 돌아오기', nordic: '하강 3~5초',
  'leg-curl': T.slow, 'calf-raise': '위에서 1초 멈추고 · 천천히 3초 내리기', tibialis: '끝까지 당겨 1초 멈추고 · 천천히 내리기', copenhagen: T.hold, 'reverse-crunch': T.core,
  bench: T.power, 'incline-db': T.power, 'cable-fly': '1~2초 모으고 · 천천히 3초 벌리기', 'db-shoulder': T.power, 'lateral-raise': T.slow, pushdown: '힘차게 펴고 · 천천히 2~3초 되돌리기', 'oh-triceps': '힘차게 펴고 · 천천히 3초 늘리기',
  pallof: '천천히 밀고 · 2초 버티기', 'cable-crunch': T.core, 'assisted-pullup': '힘차게 당기고 · 천천히 3초 내려오기', 'conv-deadlift': '상승 3초 / 하강 3초', 'chest-row': T.pull, 'cable-row': T.pull, 'lat-pulldown': T.pull,
  'reverse-pec': '1~2초 벌리고 · 천천히 3초 되돌리기', 'hammer-curl': T.slow, 'side-plank': T.hold, 'hanging-knee-raise': T.core,
  'back-squat': T.power, rdl: '천천히 3초 내리고 · 힘차게 올리기', 'leg-press': T.power, 'db-lunge': T.power, 'leg-extension': '1~2초 펴서 멈추고 · 천천히 3초 내리기', 'hip-adduction': '1~2초 모으고 · 천천히 3초 벌리기', 'dead-bug': '천천히 뻗고 · 천천히 돌아오기',
  ohp: '힘차게 밀고 · 천천히 2~3초 내리기', 'seated-db-shoulder': T.power, 'chest-press': T.power, 'one-arm-row': T.pull, 'straight-arm': T.pull, 'face-pull': '당겨서 1초 멈추고 · 천천히 되돌리기', 'db-curl': T.slow, 'ab-rollout': '천천히 3초 나가고 · 통제하며 돌아오기',
};
/** 기본 워밍업 세트 수: 그날의 첫 중량 종목. 트랩바는 스피드 세트로 이미 몸이 풀려 1세트만 둔다. */
const WARM_SETS = { 'speed-trapbar': 2, trapbar: 1, bench: 3, 'conv-deadlift': 2, 'back-squat': 3, ohp: 3 };
export const PROGRAM_V = 2;
export const GAP = 120;
/** 예전 버전에서 고친 프로그램에 새 항목만 채운다. 사용자가 바꾼 값은 건드리지 않는다. */
export function upgradeProgram(p) {
  if (p.v >= PROGRAM_V) return p;
  for (const d of Object.values(p.days)) for (const e of d.items) { e.tempo ||= TEMPO[e.id] || ''; e.warmSets ??= WARM_SETS[e.id] || 0; }
  p.gap ??= GAP;
  p.v = PROGRAM_V;
  return p;
}
export const fillTempo = (e) => ({ ...e, tempo: e.tempo || TEMPO[e.id] || '', warmSets: e.warmSets ?? 0 });
export const blankExercise = (o) => ({ ...BASE, alts: [], ...o });

const range = (v) => (Array.isArray(v) ? { repMin: v[0], repMax: v[1] } : { repMin: v, repMax: v });
/** RIR로 평가하는 웨이트 종목 */
const lift = (id, name, en, sets, reps, rir, rest, load, cue, o = {}) => {
  const [rirMin, rirMax] = Array.isArray(rir) ? rir : [rir, rir];
  return blankExercise({ id, name, en, sets, ...range(reps), rirMin, rirMax, rest, load, cue, evalType: 'rir', autoProgress: true, purpose: '근비대', ...o });
};
/** 자세·속도로 평가하는 종목. 자동 증량 대상이 아니다. */
const skill = (id, name, en, sets, reps, note, rest, load, cue, o = {}) =>
  blankExercise({ id, name, en, sets, ...range(reps), note, rest, load, cue, evalType: 'form', purpose: '자세 교정', ...o });
const hold = (id, name, en, sets, seconds, rest, cue) =>
  blankExercise({ id, name, en, sets, seconds, rest, cue, note: '자세 유지', evalType: 'time', unilateral: true, priority: 'trunk', purpose: '코어 안정성' });

const KEY = { priority: 'key', purpose: '근력' };
const TRUNK = { priority: 'trunk', purpose: '코어 안정성' };
const UNI = { unilateral: true };

const assistedPullup = () => skill('assisted-pullup', '발 보조 풀업', 'Foot-Assisted Pull-up', 4, 8, '자세 교정', 90, 'none', '발을 바닥에 대고 필요한 만큼만 보조합니다. 어깨를 먼저 내린 뒤 당기세요.', { priority: 'key' });
const formDeadlift = () => skill('conv-deadlift', '컨벤셔널 데드리프트', 'Conventional Deadlift', 3, 6, '60kg 고정', 120, 'barbell', '3초 올리고 3초 내립니다. 허리 중립과 바의 수직 경로를 유지하세요.', { priority: 'key', targetWeight: 60, fixedWeight: true });
const pallof = () => skill('pallof', '팔로프 프레스', 'Pallof Press', 2, 10, '자세 유지', 45, 'machine', '몸통이 케이블 쪽으로 돌아가지 않게 버팁니다.', { ...TRUNK, ...UNI });
const cableCrunch = () => lift('cable-crunch', '케이블 크런치', 'Cable Crunch', 3, [12, 15], 2, 60, 'machine', '엉덩이는 고정하고 갈비뼈를 골반 쪽으로 말아 내립니다.', TRUNK);
const kneeRaise = () => skill('hanging-knee-raise', '행잉 니 레이즈', 'Hanging Knee Raise', 2, [10, 15], '자세 유지', 60, 'none', '반동 없이 골반을 말아 올립니다.', TRUNK);
const reverseCrunch = (reps) => lift('reverse-crunch', '리버스 크런치', 'Reverse Crunch', 2, reps, 2, 60, 'none', '다리를 흔들지 말고 골반을 바닥에서 말아 올립니다.', TRUNK);
const pushdown = () => lift('pushdown', '케이블 푸시다운', 'Cable Pushdown', 3, 12, 2, 60, 'machine', '팔꿈치를 옆구리에 고정하고 끝까지 폅니다.');
const calf = (reps) => lift('calf-raise', '카프레이즈', 'Calf Raise', 3, reps, 2, 60, 'machine', '아래에서 충분히 늘리고 위에서 잠깐 멈춥니다.');

const day = (id, name, type, focus, warmup, items) => ({ id, name, type, focus, warmup, items });

const w = (id, name, sets, reps, o = {}) => blankExercise({ id, name, sets, repMin: reps, repMax: reps, ...o });
const wt = (id, name, seconds) => blankExercise({ id, name, sets: 1, seconds, evalType: 'none' });
const hamstring = (sets) => w('active-hamstring', 'Active Hamstring Stretch', sets, 10, { ...UNI, evalType: 'stretch', cue: '반동 없이 통증이 없는 범위까지만 움직입니다.' });

export function defaultProgram() {
  return upgradeProgram({
    hang: { sets: 5, seconds: 30, rest: 60 },
    warmups: {
      LEG: [
        wt('bike', '실내 자전거', 300), hamstring(2),
        w('leg-swing-fb', '전후 Leg Swing', 1, 15, UNI), w('leg-swing-side', '좌우 Leg Swing', 1, 15, UNI),
        w('hip-switch', '90/90 Hip Switch', 1, 10, UNI), w('rock-back', 'Adductor Rock Back', 1, 10, UNI),
        w('ankle-df', 'Ankle Dorsiflexion', 1, 10, UNI), w('glute-bridge', 'Glute Bridge', 2, 12), w('bw-squat', 'Bodyweight Squat', 2, 10),
      ],
      PUSH: [
        wt('light-cardio', '가벼운 유산소', 180), w('arm-circle', 'Arm Circle', 1, 15, { note: '전후 각' }),
        w('pass-through', 'Band Pass Through', 2, 10), w('pull-apart', 'Band Pull Apart', 2, 15), w('scap-pushup', 'Scapular Push-up', 2, 10),
        w('band-er', 'Band External Rotation', 2, 12, UNI), w('pushup', 'Push-up', 1, 10),
      ],
      PULL: [
        wt('bike', '실내 자전거', 180), w('cat-cow', 'Cat-Cow', 1, 10), w('t-spine', 'T-Spine Rotation', 1, 10, UNI), hamstring(1),
        w('hip-hinge', '맨몸 힙힌지', 2, 10), w('pull-apart', 'Band Pull Apart', 2, 15), w('scap-pullup', 'Scapular Pull-up', 2, 6),
      ],
    },
    days: {
      LEG_A: day('LEG_A', 'LEG A', 'LEG', '폭발력 · 편측 근력 · 풋볼 운동능력', 'LEG', [
        skill('speed-trapbar', '스피드 트랩바 데드리프트', 'Speed Trap Bar Deadlift', 4, 3, '1RM 40~50%, 속도 유지', 90, 'barbell', '매 회 최대한 빠르게 밀어 올립니다. 속도가 떨어지면 세트를 끝내세요.', { evalType: 'speed', priority: 'key', purpose: '폭발력' }),
        lift('trapbar', '트랩바 데드리프트', 'Trap Bar Deadlift', 3, 5, 3, 180, 'barbell', '발 전체로 바닥을 밀고 허리 중립을 유지합니다.', KEY),
        lift('bulgarian', '불가리안 스플릿 스쿼트', 'Bulgarian Split Squat', 3, 8, [2, 3], 120, 'dumbbell', '앞발 전체로 밀고 골반을 수평으로 유지합니다.', { ...UNI, priority: 'key', purpose: '편측 근력' }),
        lift('lateral-lunge', '덤벨 레터럴 런지', 'Dumbbell Lateral Lunge', 3, 8, 3, 90, 'dumbbell', '엉덩이를 뒤로 빼며 앉고 디딘 발로 밀어 돌아옵니다.', { ...UNI, purpose: '측면 움직임' }),
        skill('nordic', '노르딕 햄스트링 컬', 'Nordic Hamstring Curl', 2, [4, 6], '자세 유지, 보조 허용', 120, 'none', '3~5초 동안 내려가고 손으로 밀어 올라옵니다. 자세가 무너지면 세트를 끝내세요.', { purpose: '감속 능력' }),
        lift('leg-curl', '시티드 레그 컬', 'Seated Leg Curl', 2, 12, 2, 90, 'machine', '엉덩이를 붙이고 천천히 되돌립니다.'),
        calf(12),
        skill('tibialis', '티비알리스 레이즈', 'Tibialis Raise', 2, 15, '맨몸', 45, 'none', '뒤꿈치를 고정하고 발끝을 끝까지 당깁니다.', { purpose: '하퇴 강화' }),
        hold('copenhagen', '코펜하겐 플랭크', 'Copenhagen Plank', 2, 20, 60, '어깨부터 무릎까지 일직선을 유지합니다.'),
        reverseCrunch([12, 15]),
      ]),
      PUSH_A: day('PUSH_A', 'PUSH A', 'PUSH', '가슴 중심', 'PUSH', [
        lift('bench', '바벨 벤치프레스', 'Barbell Bench Press', 4, 6, [2, 3], 180, 'barbell', '견갑을 모아 고정하고 발로 바닥을 밉니다.', KEY),
        lift('incline-db', '인클라인 덤벨 프레스', 'Incline Dumbbell Press', 3, [8, 10], 2, 120, 'dumbbell', '팔꿈치를 과하게 벌리지 말고 가슴 위로 밉니다.', { priority: 'key' }),
        lift('cable-fly', '케이블 플라이', 'Cable Fly', 3, [12, 15], [1, 2], 60, 'machine', '팔꿈치 각도를 유지하며 가슴으로 모읍니다.'),
        lift('db-shoulder', '덤벨 숄더 프레스', 'Dumbbell Shoulder Press', 2, 15, 3, 90, 'dumbbell', '허리를 꺾지 말고 갈비뼈를 내린 채 밉니다.'),
        lift('lateral-raise', '레터럴 레이즈', 'Lateral Raise', 3, [15, 20], [1, 2], 60, 'dumbbell', '반동 없이 팔꿈치로 들어 올립니다.'),
        pushdown(),
        lift('oh-triceps', '오버헤드 트라이셉스 익스텐션', 'Overhead Triceps Extension', 2, 12, 2, 60, 'machine', '팔꿈치 위치를 고정하고 충분히 늘립니다.'),
        pallof(), cableCrunch(),
      ]),
      PULL_A: day('PULL_A', 'PULL A', 'PULL', '등 두께', 'PULL', [
        assistedPullup(), formDeadlift(),
        lift('chest-row', '체스트 서포티드 로우', 'Chest-Supported Row', 4, 8, 2, 120, 'machine', '가슴을 패드에 붙이고 팔꿈치를 뒤로 당깁니다.', { priority: 'key' }),
        lift('cable-row', '시티드 케이블 로우', 'Seated Cable Row', 3, [10, 12], 2, 90, 'machine', '상체를 흔들지 말고 견갑을 모읍니다.'),
        lift('lat-pulldown', '랫풀다운', 'Lat Pulldown', 3, 12, 2, 90, 'machine', '어깨를 내리고 팔꿈치를 옆구리로 당깁니다.'),
        lift('reverse-pec', '리버스 펙덱', 'Reverse Pec Deck', 3, 15, [1, 2], 60, 'machine', '승모가 솟지 않게 뒤 어깨로 벌립니다.'),
        lift('hammer-curl', '해머 컬', 'Hammer Curl', 3, [10, 12], 2, 60, 'dumbbell', '팔꿈치를 고정하고 반동을 쓰지 않습니다.'),
        hold('side-plank', '사이드 플랭크', 'Side Plank', 2, 30, 45, '머리부터 발끝까지 일직선을 유지합니다.'),
        kneeRaise(),
      ]),
      LEG_B: day('LEG_B', 'LEG B', 'LEG', '근력 및 근비대', 'LEG', [
        lift('back-squat', '바벨 백스쿼트', 'Barbell Back Squat', 4, [6, 8], [2, 3], 180, 'barbell', '복압을 채우고 발 전체로 밀어 올라옵니다.', KEY),
        lift('rdl', '루마니안 데드리프트', 'Romanian Deadlift', 3, 8, 3, 120, 'barbell', '허리 중립이 유지되는 범위까지만 엉덩이를 뒤로 보냅니다.', KEY),
        lift('leg-press', '레그프레스', 'Leg Press', 3, [10, 12], 2, 120, 'machine', '골반이 말리지 않는 깊이까지 내립니다.', { priority: 'key' }),
        lift('db-lunge', '덤벨 런지', 'Dumbbell Lunge', 3, 10, [2, 3], 90, 'dumbbell', '무릎과 발끝 방향을 맞춥니다.', { ...UNI, purpose: '편측 근력' }),
        lift('leg-extension', '레그 익스텐션', 'Leg Extension', 3, [12, 15], [1, 2], 60, 'machine', '위에서 잠깐 멈추고 천천히 내립니다.'),
        lift('leg-curl', '시티드 레그 컬', 'Seated Leg Curl', 3, 12, 2, 60, 'machine', '엉덩이를 붙이고 천천히 되돌립니다.'),
        lift('hip-adduction', '힙 어덕션', 'Hip Adduction', 2, 15, 2, 60, 'machine', '반동 없이 안쪽 허벅지로 모읍니다.'),
        calf(15),
        skill('dead-bug', '데드버그', 'Dead Bug', 2, 10, '자세 유지', 45, 'none', '허리를 바닥에 붙인 채 팔다리를 뻗습니다.', { ...TRUNK, ...UNI }),
        reverseCrunch(15),
      ]),
      PUSH_B: day('PUSH_B', 'PUSH B', 'PUSH', '어깨 중심', 'PUSH', [
        lift('ohp', '바벨 오버헤드 프레스', 'Barbell Overhead Press', 4, 6, [2, 3], 180, 'barbell', '엉덩이와 복부를 조이고 바를 머리 위로 밉니다.', KEY),
        lift('seated-db-shoulder', '시티드 덤벨 숄더 프레스', 'Seated Dumbbell Shoulder Press', 3, [8, 10], 2, 120, 'dumbbell', '등을 붙이고 갈비뼈를 내린 채 밉니다.', { priority: 'key' }),
        lift('lateral-raise', '레터럴 레이즈', 'Lateral Raise', 4, [12, 15], [1, 2], 60, 'dumbbell', '반동 없이 팔꿈치로 들어 올립니다.', { priority: 'key' }),
        lift('incline-db', '인클라인 덤벨 프레스', 'Incline Dumbbell Press', 3, 15, 3, 90, 'dumbbell', '팔꿈치를 과하게 벌리지 말고 가슴 위로 밉니다.'),
        lift('chest-press', '체스트프레스 머신', 'Chest Press Machine', 2, 15, [2, 3], 90, 'machine', '등을 붙이고 일정한 속도로 밉니다.'),
        lift('cable-fly', '케이블 플라이', 'Cable Fly', 2, 15, 2, 60, 'machine', '팔꿈치 각도를 유지하며 가슴으로 모읍니다.'),
        pushdown(), pallof(), cableCrunch(),
      ]),
      PULL_B: day('PULL_B', 'PULL B', 'PULL', '등 너비', 'PULL', [
        assistedPullup(), formDeadlift(),
        lift('lat-pulldown', '랫풀다운', 'Lat Pulldown', 4, [8, 10], 2, 120, 'machine', '어깨를 내리고 팔꿈치를 옆구리로 당깁니다.', { priority: 'key' }),
        lift('one-arm-row', '원암 덤벨 로우', 'One-Arm Dumbbell Row', 3, 10, 2, 90, 'dumbbell', '몸통을 고정하고 팔꿈치를 골반 쪽으로 당깁니다.', { ...UNI, dbCount: 1 }),
        lift('straight-arm', '스트레이트 암 풀다운', 'Straight-Arm Pulldown', 3, [12, 15], 2, 60, 'machine', '팔을 편 채 광배로 끌어내립니다.'),
        lift('face-pull', '페이스풀', 'Face Pull', 3, 15, [2, 3], 60, 'machine', '손을 귀 옆으로 당기며 어깨를 바깥으로 돌립니다.'),
        lift('db-curl', '덤벨 컬', 'Dumbbell Curl', 3, [10, 12], 2, 60, 'dumbbell', '팔꿈치를 고정하고 천천히 내립니다.'),
        skill('ab-rollout', '앱 롤아웃', 'Ab Rollout', 2, [6, 10], '자세 유지', 60, 'none', '허리가 꺾이지 않는 범위까지만 나갑니다.', TRUNK),
        kneeRaise(),
      ]),
    },
  });
}

export const defaultSettings = () => ({ sound: true, vibrate: true, wakeLock: true, mode: 'adapt', trapbar1rm: null, height: null, bestSmm: null, lastBackup: null, voice: true, teamSundays: true, plans: [], planOff: [], phaseHide: null });
export const defaultCycle = () => ({ dayNo: 1, cycleNo: 1 });
