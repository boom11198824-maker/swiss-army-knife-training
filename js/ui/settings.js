import { state, saveKey, exportData, importData } from '../store.js';
import * as L from '../logic.js';
import { CYCLE } from '../data.js';
import { act, onInput, ask, num, field, select, chips, toast, closeSheet, alertUser, unlockAudio } from './common.js';
import { render } from '../app.js';

const tog = (k, name) => `<div class="row"><span>${name}</span><button class="btn small${state.settings[k] ? ' on' : ''}" aria-pressed="${state.settings[k]}" data-act="toggleSet" data-k="${k}">${state.settings[k] ? 'ON' : 'OFF'}</button></div>`;

export function settings() {
  const s = state.settings;
  return `<header class="top"><b>설정</b></header>
  <section class="card"><h2>운동 모드</h2>${chips('setMode', [['adapt', '적응 모드'], ['normal', '정상 모드']], s.mode)}<p class="muted">적응 모드는 세트를 약 70%로 줄입니다. 직접 바꾸기 전까지 자동으로 전환되지 않습니다.</p>
    ${field('트랩바 데드리프트 1RM (kg, 선택)', 'trapbar1rm', s.trapbar1rm, { attr: 'data-on="set1rm"' })}</section>
  <section class="card"><h2>타이머 알림</h2>${tog('sound', '알림음')}${tog('vibrate', '진동')}${tog('wakeLock', '운동 중 화면 켜두기')}<button class="btn" data-act="testAlert">알림 시험하기</button>
    <p class="muted">화면이 잠기거나 다른 앱을 쓰는 동안에는 알림이 늦거나 울리지 않을 수 있습니다. 남은 시간은 실제 시각으로 계산하므로 돌아오면 정확합니다.${'wakeLock' in navigator ? '' : ' 이 브라우저는 화면 켜두기를 지원하지 않습니다.'}${'vibrate' in navigator ? '' : ' 이 브라우저는 진동을 지원하지 않습니다.'}</p></section>
  <section class="card"><h2>순환 위치</h2>${select('현재 단계', 'dayNo', CYCLE.map((id, i) => [i + 1, `DAY ${i + 1} · ${id.replace('_', ' ')}`]), state.cycle.dayNo).replace('<select', '<select data-on="setDay"')}<p class="muted">단계를 잘못 넘겼을 때 바로잡는 용도입니다. 사이클 ${state.cycle.cycleNo}회차는 유지됩니다.</p></section>
  <section class="card"><h2>백업</h2><p>모든 기록은 이 기기의 브라우저에만 저장됩니다. 브라우저 데이터를 지우거나 폰을 바꾸면 사라지므로 정기적으로 백업하세요.</p><p class="muted">마지막 백업: ${s.lastBackup ? new Date(s.lastBackup).toLocaleString('ko-KR') : '없음'}</p>
    <div class="stack"><button class="btn primary" data-act="exportJson">JSON으로 내보내기</button><label class="btn file">JSON 불러오기<input type="file" accept=".json,application/json" data-on="importJson"></label></div>
    <p class="muted">PC와 폰은 자동으로 동기화되지 않습니다. 폰에서 내보낸 파일을 PC에서 불러오면 볼 수 있습니다.</p></section>`;
}
act({
  toggleSet: (el) => { const k = el.dataset.k; state.settings[k] = !state.settings[k]; saveKey('settings'); closeSheet(); render(); },
  setMode: (el) => { state.settings.mode = el.dataset.v; saveKey('settings'); render(); },
  testAlert: () => { unlockAudio(); setTimeout(alertUser, 100); },
  exportJson: async () => {
    const now = Date.now();
    state.settings.lastBackup = now;
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportData(now))], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `swiss-army-knife-${L.localDate(now)}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    await saveKey('settings');
    render();
  },
});
onInput({
  set1rm: (el) => { const v = num(el.value); if (el.value.trim() && !v) toast('숫자를 확인하세요.'); else state.settings.trapbar1rm = v; saveKey('settings'); render(); },
  setDay: async (el) => {
    const n = Number(el.value);
    if (state.active) toast('진행 중인 운동을 먼저 마치세요.');
    else if (await ask('순환 위치를 바꿀까요?', `DAY ${n} ${CYCLE[n - 1].replace('_', ' ')}(으)로 이동합니다.`, [['y', '변경', 'primary']])) { state.cycle = { ...state.cycle, dayNo: n }; await saveKey('cycle'); }
    render();
  },
  importJson: async (el) => {
    const file = el.files[0];
    el.value = '';
    if (!file) return;
    let d;
    try { d = JSON.parse(await file.text()); } catch { return toast('JSON 파일을 읽을 수 없습니다.'); }
    const err = L.validateBackup(d);
    if (err) return toast(err);
    if (!await ask('현재 데이터를 덮어쓸까요?', `이 기기의 운동 기록 ${state.sessions.length}개와 인바디 ${state.body.length}개가 백업 파일의 ${d.sessions.length}개와 ${d.body.length}개로 바뀝니다. 되돌릴 수 없습니다.`, [['y', '덮어쓰기', 'danger']])) return;
    try { await importData(d); toast('복원했습니다.'); } catch { /* 저장 오류는 store에서 알린다 */ }
    render();
  },
});
