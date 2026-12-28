import { load, state, onSaveError } from './store.js';
import { bindEvents, act, $, closeSheet, unlockAudio, toast } from './ui/common.js';
import { home } from './ui/home.js';
import { workout, tick } from './ui/workout.js';
import { program } from './ui/program.js';
import { records, record } from './ui/records.js';
import { body } from './ui/body.js';
import { settings, refreshStatus } from './ui/settings.js';

import { isNative, native, syncAlarms } from './native.js';

const VIEWS = { home, workout, program, records, record, body, settings };
const NAV = [['home', '홈'], ['program', '프로그램'], ['records', '운동 기록'], ['body', '인바디'], ['settings', '설정']];

export const route = () => { const r = location.hash.slice(1).split('/'); return VIEWS[r[0]] ? r : ['home']; };
export function go(to) {
  if (location.hash === '#' + to) { closeSheet(); render(); scrollTo(0, 0); } else location.hash = to;
}
export function render() {
  const [v] = route();
  $('#app').innerHTML = VIEWS[v]();
  $('#app').className = v;
  $('#nav').hidden = v === 'workout';
  const tab = v === 'record' ? 'records' : v;
  $('#nav').innerHTML = NAV.map(([k, n]) => `<button data-act="go" data-to="${k}"${k === tab ? ' aria-current="page"' : ''}>${n}</button>`).join('');
  updateWakeLock();
  syncAlarms(state.active, state.settings);
}
act({ go: (el) => go(el.dataset.to) });

/* 운동 중 화면 켜두기: 화면이 다시 보일 때마다 새로 요청해야 한다. */
let lock = null, asking = false, awake = false;
async function updateWakeLock() {
  const want = state.settings.wakeLock && route()[0] === 'workout' && state.active?.stage === 'run' && state.active.pausedAt == null && document.visibilityState === 'visible';
  if (isNative) { if (want !== awake) { awake = want; native('keepAwake', { on: !!want }).catch(() => {}); } return; }
  if (!want) { lock?.release().catch(() => {}); lock = null; return; }
  if ((lock && !lock.released) || asking || !navigator.wakeLock) return;
  asking = true;
  try { lock = await navigator.wakeLock.request('screen'); } catch { lock = null; } finally { asking = false; }
}

const beat = () => { tick(route()[0] === 'workout'); syncAlarms(state.active, state.settings); };
async function start() {
  onSaveError((e) => toast(`저장에 실패했습니다. 저장 공간을 확인하세요. (${e?.name || '오류'})`));
  bindEvents();
  await load();
  addEventListener('hashchange', () => { closeSheet(); render(); scrollTo(0, 0); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { beat(); updateWakeLock(); if (isNative) refreshStatus().then(() => { if (route()[0] === 'settings') render(); }); } });
  document.addEventListener('pointerdown', unlockAudio);
  if (isNative) await refreshStatus();
  render();
  beat();
  setInterval(beat, 250);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw=1');
  if ('serviceWorker' in navigator && !local) navigator.serviceWorker.register('sw.js').catch(() => {});
}
start().catch((e) => { $('#app').textContent = `앱을 시작하지 못했습니다. 시크릿 모드라면 일반 창에서 열어 주세요. (${e?.message || e})`; });
