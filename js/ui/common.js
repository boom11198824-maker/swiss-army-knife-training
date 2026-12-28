import { state } from '../store.js';
import { EVAL_CHOICES, LANDING, TYPES } from '../data.js';
import { evalText } from '../logic.js';
import { isNative, native } from '../native.js';

export const $ = (q, root = document) => root.querySelector(q);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** 숫자 입력 해석. 비었거나 잘못된 값은 0이 아니라 null */
export const num = (v) => {
  const t = String(v ?? '').trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
export const fmt = (n) => (n == null ? '–' : String(Math.round(n * 100) / 100));
export const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const mins = (ms) => `${Math.round(ms / 60000)}분`;
export const dateKo = (d) => { const [y, m, dd] = d.split('-').map(Number); return `${m}월 ${dd}일 (${'일월화수목금토'[new Date(y, m - 1, dd).getDay()]})`; };

/* ---------- 이벤트: data-act / data-on 속성을 이름으로 연결 ---------- */
const acts = {};
const inputs = {};
let lastDock = -1000;
export const act = (map) => Object.assign(acts, map);
export const onInput = (map) => Object.assign(inputs, map);
export function bindEvents() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    // 하단 큰 버튼은 화면이 바뀌어도 같은 자리에 있으므로, 연달아 눌려 다음 동작까지 실행되는 것을 막는다.
    if (el?.closest('.dock') && e.detail > 0) {
      if (e.timeStamp - lastDock < 500) return;
      lastDock = e.timeStamp;
    }
    if (el && !el.disabled) acts[el.dataset.act]?.(el, e);
  });
  document.addEventListener('change', (e) => { const n = e.target.dataset?.on; if (n) inputs[n]?.(e.target); });
  document.addEventListener('input', (e) => { const n = e.target.dataset?.live; if (n) inputs[n]?.(e.target); });
}

/* ---------- 시트 ---------- */
let resolver = null;
export function openSheet(html) {
  const el = $('#sheet');
  el.innerHTML = `<div class="scrim" data-act="closeSheet"></div><section class="sheet" role="dialog" aria-modal="true">${html}</section>`;
  el.hidden = false;
}
export function closeSheet(value) {
  $('#sheet').hidden = true;
  $('#sheet').innerHTML = '';
  const r = resolver;
  resolver = null;
  r?.(value);
}
/** 확인 시트. 선택한 버튼의 값을 돌려주고, 닫으면 undefined */
export function ask(title, body, buttons) {
  closeSheet();
  openSheet(`<h2>${esc(title)}</h2><p class="muted">${esc(body)}</p><div class="stack">${buttons.map(([v, label, cls = '']) => `<button class="btn ${cls}" data-act="answer" data-v="${v}">${esc(label)}</button>`).join('')}<button class="btn ghost" data-act="closeSheet">취소</button></div>`);
  return new Promise((r) => { resolver = r; });
}
act({ closeSheet: () => closeSheet(), answer: (el) => closeSheet(el.dataset.v) });

let toastT;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), 3200);
}

/* ---------- 공용 조각 ---------- */
export const repsText = (ex) => {
  const side = ex.unilateral ? '좌우 각 ' : ex.note === '전후 각' ? '전후 각 ' : '';
  if (ex.dist) return ex.dist;
  if (ex.seconds) return side + (ex.seconds >= 120 && ex.seconds % 60 === 0 ? `${ex.seconds / 60}분` : `${ex.seconds}초`);
  if (ex.repMin == null) return '';
  return side + (ex.repMax && ex.repMax !== ex.repMin ? `${ex.repMin}~${ex.repMax}회` : `${ex.repMin}회`);
};
export const rirText = (ex) => (ex.rirMin == null ? '' : `RIR ${ex.rirMax != null && ex.rirMax !== ex.rirMin ? `${ex.rirMin}~${ex.rirMax}` : ex.rirMin}`);
export const goalText = (ex) => (ex.evalType === 'rir' ? rirText(ex) : ex.note || (ex.seconds ? '시간 달성' : '')) || '';
export const loadHint = (ex) => ({ barbell: '바 포함 총중량', dumbbell: `한 손 기준${ex.dbCount === 1 ? ' · 1개 사용' : ''}`, machine: '기구 표시 중량', none: '맨몸' })[ex.load];
export const logText = (ex, l) => (ex.dist ? ex.dist : `${ex.load === 'none' ? '' : l.weight == null ? '중량 미기록 · ' : fmt(l.weight) + 'kg × '}${ex.seconds ? `${fmt(l.seconds)}초` : `${fmt(l.reps)}회`}`);
export const logFull = (ex, l) => [logText(ex, l), evalText(ex, l), l.landing ? `착지 ${LANDING.find(([v]) => v === l.landing)?.[1]}` : '', l.contacts != null ? `접촉 ${fmt(l.contacts)}회` : '', l.jump != null ? `${fmt(l.jump)}cm` : '', l.pain ? '불편감' : '', l.formBreak ? '자세 무너짐' : ''].filter(Boolean).join(' · ');
export const tag = (s) => `<span class="tag ${TYPES[s.type].cls}${s.status === 'partial' ? ' part' : ''}">${esc(s.name)}</span>`;
export const chips = (name, opts, val, extra = '') => `<div class="chips">${opts.map(([v, l]) => `<button class="chip${String(val) === v ? ' on' : ''}" aria-pressed="${String(val) === v}" data-act="${name}" data-v="${v}" ${extra}>${l}</button>`).join('')}</div>`;
export const evalChips = (name, ex, val, extra) => (EVAL_CHOICES[ex.evalType] ? chips(name, EVAL_CHOICES[ex.evalType], val, extra) : '');
export const field = (label, name, val, o = {}) => `<label class="field"><span>${label}</span><input name="${name}" value="${esc(val)}" ${o.type ? `type="${o.type}"` : `type="text"${o.text ? '' : ' inputmode="decimal"'}`} ${o.attr || ''} autocomplete="off"></label>`;
export const select = (label, name, opts, val) => `<label class="field"><span>${label}</span><select name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
export const check = (label, name, val) => `<label class="check"><input type="checkbox" name="${name}"${val ? ' checked' : ''}><span>${label}</span></label>`;
/** 플라이오메트릭 세트의 추가 입력 */
export const plyoFields = (ex, l) => (ex.evalType === 'plyo' ? `<div class="grid2">${field('지면 접촉 횟수', 'contacts', l.contacts)}${field('높이·거리 cm (선택)', 'jump', l.jump)}</div>${select('착지 안정성', 'landing', [['', '선택 안 함'], ...LANDING], l.landing ?? '')}${check('불편감 있음', 'pain', l.pain)}` : '');
export const readPlyo = (ex, f) => (ex.evalType === 'plyo' ? { contacts: num(f.contacts.value), jump: num(f.jump.value), landing: f.landing.value || null, pain: f.pain.checked } : {});

/* ---------- 알림음·진동 ---------- */
let audio;
export function unlockAudio() {
  try { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { /* 소리를 지원하지 않는 브라우저 */ }
}
const BEEPS = {
  'rest-end': [[300, 120, 300, 120, 300], [[988, 0, 0.18], [988, 0.28, 0.18], [1319, 0.56, 0.45]]],
  lead10: [[120], [[784, 0, 0.16]]],
  lead5: [[120, 100, 120], [[784, 0, 0.16], [784, 0.24, 0.16]]],
  tick: [[60], [[784, 0, 0.08]]],
  end: [[600], [[587, 0, 0.8]]],
};
BEEPS['work-start'] = BEEPS['rest-end'];
/** 스트레칭 음성 안내. 화면이 꺼져 있을 때는 알림음이 대신한다. */
export function speak(text) {
  if (!state.settings.voice || !state.settings.sound || document.hidden) return;
  if (isNative) return void native('speak', { text }).catch(() => {});
  if (!globalThis.speechSynthesis) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { lang: 'ko-KR' }));
}
/** 'rest-end' 세트 시작음(세 번), 'lead10'·'lead5' 예고음(한 번·두 번), 나머지는 종료음 */
export function alertUser(kind = 'rest-end') {
  if (isNative && document.hidden) return; // 화면이 꺼져 있으면 시스템 알람이 대신 울린다.
  const [pattern, notes] = BEEPS[kind] || BEEPS.end;
  if (state.settings.vibrate) navigator.vibrate?.(pattern);
  if (!state.settings.sound || audio?.state !== 'running') return;
  for (const [f, d, len] of notes) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + len);
  }
}
