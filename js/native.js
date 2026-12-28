// 안드로이드 앱에서만 쓰는 기능. 웹에서는 isNative가 false이고 아무 일도 하지 않는다.
import { upcoming } from './logic.js';

const cap = globalThis.Capacitor;
export const isNative = !!cap?.isNativePlatform?.();
export const native = (method, args = {}) => cap.nativePromise('Timer', method, args);

let booked = [];
/** 진행 중인 타이머에 맞춰 시스템 알람을 예약한다. 달라졌을 때만 호출이 나간다. */
export function syncAlarms(session, { sound, vibrate }) {
  if (!isNative) return;
  const now = Date.now();
  const next = session ? upcoming(session).filter((e) => e.at > now).map((e) => ({ ...e, sound, vibrate })) : [];
  const same = (a, b) => a.length === b.length && a.every((e, i) => JSON.stringify(e) === JSON.stringify(b[i]));
  // 시간이 지나 저절로 빠진 항목은 이미 울리는 중일 수 있으므로 건드리지 않는다.
  if (same(booked.filter((e) => e.at > now), next)) { booked = next; return; }
  booked = next;
  native('set', { events: next }).catch(() => { booked = []; });
}
