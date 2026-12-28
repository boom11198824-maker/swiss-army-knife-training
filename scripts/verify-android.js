// 에뮬레이터에서 실제 서명된 APK를 설치해 잠금 중 알림, 오프라인 실행, 업데이트 후 기록 보존을 확인한다.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const PKG = 'com.swissarmyknife.training';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 5e7, timeout: 60000 });
const sh = (c) => adb('shell', c);
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const ok = (m) => console.log('PASS', m);
mkdirSync('verify', { recursive: true });
const shot = (n) => writeFileSync(`verify/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7, timeout: 30000 }));
async function until(fn, what, sec = 30) {
  let last;
  for (const end = Date.now() + sec * 1000; Date.now() < end; await sleep(0.5)) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } }
  throw new Error(`시간 초과: ${what} (${last})`);
}

let ws, id = 0;
async function connect() {
  ws?.close();
  const pid = await until(() => sh(`pidof ${PKG} || true`).trim(), 'app process');
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const page = await until(async () => (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost')), 'webview');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
}
function js(expression) {
  return new Promise((r, j) => {
    const n = ++id;
    const on = (e) => { const m = JSON.parse(e.data); if (m.id !== n) return; ws.removeEventListener('message', on); m.result.exceptionDetails ? j(new Error(m.result.exceptionDetails.exception?.description)) : r(m.result.result.value); };
    ws.addEventListener('message', on);
    ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } }));
  });
}
const click = (a, q = '') => js(`(()=>{const e=document.querySelector('[data-act="${a}"]${q}');if(!e)throw new Error('no ${a}: '+document.querySelector('#app').innerText.slice(0,200));e.click()})()`);
const text = () => js(`document.querySelector('#app').innerText`);
const fired = () => adb('logcat', '-d', '-s', 'ArmyKnife:I').split('\n').filter((l) => l.includes('fired'));
const uiTap = (re) => { sh('uiautomator dump /sdcard/u.xml >/dev/null 2>&1'); const x = sh('cat /sdcard/u.xml'); const m = [...x.matchAll(/<node [^>]*>/g)].map((n) => n[0]).find((n) => re.test(n)); if (!m) return false; const [, a, b, c, d] = m.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).map(Number); sh(`input tap ${(a + c) >> 1} ${(b + d) >> 1}`); return true; };

async function main() {
  console.log('Android', sh('getprop ro.build.version.release').trim());
  // 대조 시험: 어느 조건에서 화면 끄기가 실패하는지 단계별로 가린다.
  const offOn = async (name) => { console.log('TRY ', name); sh('input keyevent 223'); await sleep(8); sh('input keyevent 224'); await sleep(2); sh('wm dismiss-keyguard'); await sleep(1); ok(name); };
  await offOn('대조 A: 앱 설치 전 화면 끄기');
  sh('cmd connectivity airplane-mode enable');
  await offOn('대조 B: 비행기 모드 + 화면 끄기');
  sh('am start -W -a android.settings.SETTINGS');
  await offOn('대조 C: 다른 앱(설정)을 연 채 화면 끄기');
  adb('install', 'out/test-old.apk');
  sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
  sh('locksettings set-disabled false || true');
  sh(`am start -W -n ${PKG}/.MainActivity`);
  await connect();
  await until(async () => (await text()).includes('LEG A'), 'home');
  await sleep(2); shot('1-home');
  ok('비행기 모드에서 설치·실행');
  ws.close(); await offOn('앱 홈 화면을 연 채 화면 끄기'); await connect();
  const perms = sh(`dumpsys package ${PKG}`);
  assert.ok(!perms.includes('android.permission.INTERNET'));
  ok('인터넷 권한 없음');

  await click('startWorkout'); await sleep(0.5); await click('wStart'); await sleep(0.3);
  await click('wMenu'); await click('wSkipWarm'); await sleep(0.3);
  assert.match(await text(), /데드행/);
  await click('wWork');
  await until(() => sh('dumpsys alarm').includes(`${PKG}/.AlarmReceiver`) || sh('dumpsys alarm').includes('AlarmReceiver'), 'alarm booked', 10);
  shot('2-hang');
  // 잠금 + 배터리 사용. 절전(Doze)도 요청하지만 알람이 임박하면 시스템이 거부할 수 있다.
  adb('logcat', '-c');
  ws.close();
  sh('input keyevent 223'); await sleep(1);
  sh('dumpsys battery unplug'); console.log('절전 요청 결과:', sh('dumpsys deviceidle force-idle').trim());
  assert.match(sh('dumpsys power'), /mWakefulness=(Asleep|Dozing)/);
  await until(() => fired().some((l) => l.includes('kind=work-end') && l.includes('visible=false')), '데드행 종료 알림', 45);
  assert.match(sh('dumpsys notification --noredact'), new RegExp(`pkg=${PKG}[\\s\\S]*1세트 끝`));
  ok('화면 잠금 중 데드행 종료 알림');
  await until(() => fired().some((l) => l.includes('kind=rest-end') && l.includes('visible=false')), '휴식 종료 알림', 80);
  const tones = fired().map((l) => l.match(/tone=(\w+)/)[1]);
  assert.deepEqual(tones, ['end', 'lead10', 'lead5', 'start']);
  ok('화면 잠금 중 10초 전·5초 전 예고 알림');
  const note = sh('dumpsys notification --noredact');
  assert.match(note, /2\/5세트 시작/);
  assert.match(note, /mId='start_sound_vibrate'[^\n]*mImportance=4/);
  for (const l of fired()) { console.log('  ', l.trim()); assert.ok(Number(l.match(/delayMs=(-?\d+)/)[1]) < 2000, l); }
  ok('화면 잠금 중 휴식 종료(세트 시작) 알림, 지연 2초 미만');
  const audio = sh('dumpsys audio').split('\n').filter((l) => /tone|USAGE_ALARM/.test(l)).slice(-4);
  console.log('  audio:', audio.join('\n         '));
  console.log('  vibrator:', sh('dumpsys vibrator_manager || dumpsys vibrator').split('\n').filter((l) => l.includes(PKG)).slice(-2).join('\n         ') || '기록 없음');
  sh('input keyevent 224'); await sleep(1.5); shot('3-lockscreen');
  sh('dumpsys deviceidle unforce'); sh('dumpsys battery reset');
  sh('wm dismiss-keyguard'); await sleep(1);
  sh(`am start -W -n ${PKG}/.MainActivity`);
  await sleep(2); shot('4-resumed-2s');
  await connect();
  const t = await until(async () => { const x = await text(); return x.includes('2세트를 시작하세요') && x; }, '잠금 해제 후 복원');
  assert.match(t, /30초/);
  shot('4-resumed');
  ok('잠금 해제 후 진행 상태 복원');

  // 앱 프로세스가 종료돼도 예약된 알림이 울리는지
  await click('wWork'); await sleep(1);
  adb('logcat', '-c'); ws.close();
  sh('input keyevent 3'); await sleep(2); sh(`am kill ${PKG}`); await sleep(1);
  console.log('  process after kill:', sh(`pidof ${PKG} || true`).trim() || '종료됨');
  await until(() => fired().length > 0, '프로세스 종료 후 알림', 45);
  ok('앱이 메모리에서 내려가도 알림');
  sh(`am start -W -n ${PKG}/.MainActivity`); await connect();
  await until(async () => (await text()).includes('LEG A'), 'reopen');

  // 휴식 건너뛰기 → 예약 취소
  await until(() => js(`location.hash='workout',!!document.querySelector('[data-act=tSkip],[data-act=wWork]')`), 'workout view');
  if (await js(`!!document.querySelector('[data-act=tSkip]')`)) { await click('tSkip'); await sleep(1); }
  assert.ok(!/com\.swissarmyknife[^\n]*AlarmReceiver/.test(sh('dumpsys alarm').split('Past-due')[0].split('Alarm Stats')[0]));
  ok('휴식을 건너뛰면 예약된 알림 취소');

  await click('wMenu'); await click('wEnd'); await sleep(0.5);
  await click('wSave', '[data-v="next"]');
  // 저장 버튼에도 'PUSH A'가 적혀 있으므로 홈으로 돌아온 것까지 확인한다.
  await until(() => js(`location.hash==='#home'&&document.querySelector('.hero h1')?.innerText==='PUSH A'&&!!document.querySelector('[data-act=startWorkout]')`), 'saved');
  ok('운동 저장 후 PUSH A로 전환');

  // 밤 스트레칭: 잠긴 채로 준비 → 유지 → 좌우 변경이 이어지는지
  await click('startRoutine', '[data-v="NIGHT"]'); await sleep(1); shot('4-night');
  adb('logcat', '-c'); ws.close(); sh('input keyevent 223');
  await until(() => fired().length >= 4, '스트레칭 알림', 70);
  assert.deepEqual(fired().slice(0, 4).map((l) => l.match(/tone=(\w+)/)[1]), ['start', 'lead5', 'end', 'start']);
  for (const l of fired()) assert.ok(Number(l.match(/delayMs=(-?\d+)/)[1]) < 2000, l);
  sh('input keyevent 224'); await sleep(1); sh('wm dismiss-keyguard'); sh(`am start -W -n ${PKG}/.MainActivity`); await connect();
  await until(async () => (await text()).includes('오른쪽'), '스트레칭 복원');
  await click('wMenu'); await click('wEnd'); await sleep(0.5); await click('wDiscard'); await sleep(0.3); await click('answer');
  await until(() => js(`location.hash==='#home'&&document.querySelector('.hero h1')?.innerText==='PUSH A'&&!!document.querySelector('[data-act=startWorkout]')`), 'home after routine');
  ok('화면 잠금 중 스트레칭 시작·5초 전·좌우 변경 알림, 순환 단계 유지');

  // 백업 저장: 시스템 파일 저장 화면을 실제로 거친다.
  await js(`location.hash='settings'`); await sleep(0.7); shot('5-settings');
  await click('exportJson').catch(() => {});
  await until(() => uiTap(/text="(SAVE|Save|저장)"/), 'save button', 30);
  const file = await until(() => sh('ls /sdcard/Download/ /sdcard/Documents/ 2>/dev/null | grep swiss-army-knife || true').trim(), 'backup file', 15);
  // 파일이 먼저 생기고 내용이 뒤이어 써지므로 온전한 JSON이 될 때까지 읽는다.
  const backup = await until(() => JSON.parse(sh(`cat /sdcard/Download/${file} 2>/dev/null || cat /sdcard/Documents/${file}`)), 'backup content', 15);
  assert.equal(backup.sessions.length, 1);
  assert.equal(backup.cycle.dayNo, 2);
  ok(`JSON 백업 파일 저장 (${file})`);
  ws.close();

  // 실제 설치용 APK로 덮어쓰기 업데이트
  const ver = () => sh(`dumpsys package ${PKG}`).match(/versionCode=(\d+)/)[1];
  const before = ver();
  adb('install', '-r', 'out/army-knife.apk');
  assert.ok(Number(ver()) > Number(before));
  sh(`am start -W -n ${PKG}/.MainActivity`);
  const ui = await until(() => { sh('uiautomator dump /sdcard/u.xml >/dev/null 2>&1'); const x = sh('cat /sdcard/u.xml'); return x.includes('PUSH A') && x; }, '업데이트 후 홈', 40);
  shot('6-updated');
  assert.ok(ui.includes('LEG A') && !ui.includes('아직 기록이 없습니다'));
  ok(`업데이트 후 기록·순환 유지 (버전 ${before} → ${ver()})`);
}
main().then(() => process.exit(0), (e) => { console.error('FAIL', e); try { shot('fail'); writeFileSync('verify/logcat.txt', adb('logcat', '-d')); } catch {} process.exit(1); });
