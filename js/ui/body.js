import { state, saveBody, deleteBody, saveKey } from '../store.js';
import * as L from '../logic.js';
import { act, onInput, ask, num, fmt, dateKo, openSheet, closeSheet, field, toast, $ } from './common.js';
import { render } from '../app.js';

const F = [['weight', '체중', 'kg'], ['smm', '골격근량', 'kg'], ['bfm', '체지방량', 'kg'], ['pbf', '체지방률', '%']];
const diff = (a, b, unit) => { if (a == null || b == null) return ''; const d = Math.round((a - b) * 100) / 100; return `${d > 0 ? '+' : ''}${d}${unit === '%' ? '%p' : unit}`; };

export function body() {
  const { body: list, settings } = state, [a] = list;
  // 값이 비어 있는 측정은 건너뛰고 항목별 직전 측정과 비교한다.
  const prev = (k) => list.slice(1).find((x) => x[k] != null)?.[k];
  return `<header class="top"><b>인바디</b></header>
  <section class="card">${a ? `<p class="muted">최근 측정 ${dateKo(a.date)} ${a.time || ''}</p><div class="goal two">${F.map(([k, n, u]) => `<div><small>${n}</small><b class="num">${fmt(a[k])}<i>${a[k] == null ? '' : u}</i></b><small>${diff(a[k], prev(k), u) ? `직전 대비 ${diff(a[k], prev(k), u)}` : '&nbsp;'}</small></div>`).join('')}</div><p class="muted">측정 오차가 있으므로 한 번의 변화보다 여러 번의 흐름을 보세요.</p>` : '<p>아직 측정 기록이 없습니다.</p>'}
    <button class="btn primary" data-act="bEdit" data-id="">측정값 입력</button></section>
  <section class="card"><h2>기준 정보</h2><div class="grid2">${field('키 (cm)', 'height', settings.height, { attr: 'data-on="bBase"' })}${field('최고 골격근량 (kg)', 'bestSmm', settings.bestSmm, { attr: 'data-on="bBase"' })}</div><p class="muted">최고 골격근량은 측정 날짜를 모르는 참고값이라 기록 목록에는 넣지 않습니다.</p></section>
  ${list.length ? `<section class="card list"><h2>측정 기록</h2>${list.map((b) => `<button class="line" data-act="bEdit" data-id="${b.id.replace(/[^\w-]/g, '')}"><span>${b.date}<small>${b.time || ''}</small></span><span>${F.map(([k, , u]) => (b[k] == null ? '–' : fmt(b[k]) + u)).join(' · ')}</span></button>`).join('')}<p class="muted">체중 · 골격근량 · 체지방량 · 체지방률 순서</p></section>` : ''}`;
}
act({
  bEdit: (el) => {
    const b = state.body.find((x) => x.id === el.dataset.id), now = new Date();
    openSheet(`<h2>${b ? '측정값 수정' : '측정값 입력'}</h2><form id="bForm" data-id="${b ? el.dataset.id : ''}"><div class="grid2">${field('날짜', 'date', b?.date ?? L.localDate(), { type: 'date', attr: `max="${L.localDate()}"` })}${field('시간', 'time', b ? b.time : now.toTimeString().slice(0, 5), { type: 'time' })}${F.map(([k, n, u]) => field(`${n} (${u})`, k, b?.[k])).join('')}</div></form><p class="muted">모르는 항목은 비워 두세요.</p>
      <div class="stack"><button class="btn primary" data-act="bSave">저장</button>${b ? '<button class="btn danger" data-act="bDel">삭제</button>' : ''}<button class="btn ghost" data-act="closeSheet">취소</button></div>`);
  },
  bSave: async () => {
    const f = $('#bForm'), r = { id: f.dataset.id || L.uid(), date: f.date.value, time: f.time.value };
    if (!r.date) return toast('날짜를 입력하세요.');
    for (const [k, n] of F) { r[k] = num(f[k].value); if (f[k].value.trim() && r[k] == null) return toast(`${n} 값을 확인하세요.`); }
    if (F.every(([k]) => r[k] == null)) return toast('한 가지 이상 입력하세요.');
    if (r.pbf > 100) return toast('체지방률을 확인하세요.');
    closeSheet(); await saveBody(r); render();
  },
  bDel: async () => { const { id } = $('#bForm').dataset; if (await ask('측정 기록을 삭제할까요?', '되돌릴 수 없습니다.', [['y', '삭제', 'danger']])) { await deleteBody(id); render(); } },
});
onInput({ bBase: (el) => { const v = num(el.value); if (el.value.trim() && v == null) toast('숫자를 확인하세요.'); else state.settings[el.name] = v; saveKey('settings'); render(); } });
