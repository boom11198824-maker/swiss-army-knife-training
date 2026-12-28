import { state, saveKey, exportData, importData } from '../store.js';
import * as L from '../logic.js';
import { CYCLE } from '../data.js';
import { act, onInput, ask, num, field, select, chips, toast, closeSheet, alertUser, unlockAudio } from './common.js';
import { render } from '../app.js';
import { isNative, native } from '../native.js';

let st = { notifications: true, exact: true, battery: true };
export const refreshStatus = async () => { st = await native('status').catch(() => st); };
const state1 = (ok, name, page) => `<div class="row"><span>${name}</span>${ok ? '<span class="muted">허용됨</span>' : `<button class="btn small" data-act="openSys" data-v="${page}">허용하기</button>`}</div>`;
const lockCard = () => `<section class="card"><h2>잠금 중 알림</h2>${state1(st.notifications, '알림 권한', 'notifications')}${state1(st.battery, '배터리 사용 제한 해제', 'battery')}${st.exact ? '' : '<p>정확한 알람 권한이 꺼져 있어 알림이 늦을 수 있습니다.</p>'}<button class="btn" data-act="testLock">10초 뒤 알림 시험</button><p class="muted">버튼을 누르고 바로 화면을 잠그세요. 잠금 중 알림음은 폰의 알람 음량으로 울립니다.</p></section>`;

const tog = (k, name) => `<div class="row"><span>${name}</span><button class="btn small${state.settings[k] ? ' on' : ''}" aria-pressed="${state.settings[k]}" data-act="toggleSet" data-k="${k}">${state.settings[k] ? 'ON' : 'OFF'}</button></div>`;

export function settings() {
  const s = state.settings;
  return `<header class="top"><b>설정</b></header>
  <section class="card"><h2>운동 모드</h2>${chips('setMode', [['adapt', '적응 모드'], ['normal', '정상 모드']], s.mode)}<p class="muted">적응 모드는 세트를 약 70%로 줄입니다. 직접 바꾸기 전까지 자동으로 전환되지 않습니다.</p>
    ${field('트랩바 데드리프트 1RM (kg, 선택)', 'trapbar1rm', s.trapbar1rm, { attr: 'data-on="set1rm"' })}</section>
  <section class="card"><h2>타이머 알림</h2>${tog('sound', '알림음')}${tog('vibrate', '진동')}${tog('wakeLock', '운동 중 화면 켜두기')}${tog('voice', '스트레칭 음성 안내')}<button class="btn" data-act="testAlert">알림 시험하기</button>
    ${isNative ? '<p class="muted">앱을 보고 있을 때는 미디어 음량으로 울립니다.</p>' : `<p class="muted">화면이 잠기거나 다른 앱을 쓰는 동안에는 알림이 늦거나 울리지 않을 수 있습니다. 남은 시간은 실제 시각으로 계산하므로 돌아오면 정확합니다.${'wakeLock' in navigator ? '' : ' 이 브라우저는 화면 켜두기를 지원하지 않습니다.'}${'vibrate' in navigator ? '' : ' 이 브라우저는 진동을 지원하지 않습니다.'}</p>`}</section>${isNative ? lockCard() : ''}
  <section class="card"><h2>순환 위치</h2>${select('현재 단계', 'dayNo', CYCLE.map((id, i) => [i + 1, `DAY ${i + 1} · ${id.replace('_', ' ')}`]), state.cycle.dayNo).replace('<select', '<select data-on="setDay"')}<p class="muted">단계를 잘못 넘겼을 때 바로잡는 용도입니다. 사이클 ${state.cycle.cycleNo}회차는 유지됩니다.</p></section>
  <section class="card"><h2>캘린더</h2>${tog('teamSundays', '일요일 팀 훈련 예정 표시')}<p class="muted">2027년 3월부터 일요일마다 예정으로 표시합니다. 완료는 직접 기록합니다.</p></section>
  <section class="card"><h2>백업</h2><p>모든 기록은 ${isNative ? '이 폰의 앱 안에만 저장됩니다. 앱을 삭제하거나 앱 데이터를 지우면 사라지므로' : '이 기기의 브라우저에만 저장됩니다. 브라우저 데이터를 지우거나 폰을 바꾸면 사라지므로'} 정기적으로 백업하세요.</p><p class="muted">마지막 백업: ${s.lastBackup ? new Date(s.lastBackup).toLocaleString('ko-KR') : '없음'}</p>
    <div class="stack"><button class="btn primary" data-act="exportJson">JSON으로 내보내기</button><label class="btn file">JSON 불러오기<input type="file" accept=".json,application/json" data-on="importJson"></label></div>
    <p class="muted">PC와 폰은 자동으로 동기화되지 않습니다. 폰에서 내보낸 파일을 PC에서 불러오면 볼 수 있습니다.</p></section>`;
}
act({
  openSys: async (el) => { await native(el.dataset.v === 'notifications' ? 'askNotifications' : 'openSettings', { page: el.dataset.v }).catch(() => {}); await refreshStatus(); if (el.dataset.v === 'notifications' && !st.notifications) native('openSettings', { page: 'notifications' }); render(); },
  testLock: () => { const { sound, vibrate } = state.settings; native('test', { at: Date.now() + 10000, kind: 'test', tone: 'start', title: '알림 시험', body: '잠금 중 알림이 정상입니다.', sound, vibrate }).then(() => toast('10초 뒤에 울립니다. 지금 화면을 잠그세요.'), () => toast('알림을 예약하지 못했습니다.')); },
  toggleSet: (el) => { const k = el.dataset.k; state.settings[k] = !state.settings[k]; saveKey('settings'); closeSheet(); render(); },
  setMode: (el) => { state.settings.mode = el.dataset.v; saveKey('settings'); render(); },
  testAlert: () => { unlockAudio(); setTimeout(alertUser, 100); },
  exportJson: async () => {
    const now = Date.now(), name = `swiss-army-knife-${L.localDate(now)}.json`;
    if (isNative) {
      try {
        const { saved } = await native('saveFile', { name, data: JSON.stringify(exportData(now)) });
        if (!saved) return toast('저장을 취소했습니다.');
      } catch { return toast('파일을 저장하지 못했습니다.'); }
      state.settings.lastBackup = now;
      await saveKey('settings');
      render();
      return toast('백업 파일을 저장했습니다.');
    }
    state.settings.lastBackup = now;
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportData(now))], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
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
