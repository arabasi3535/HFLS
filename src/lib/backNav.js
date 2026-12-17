// (v2.74.0) 휴대폰 뒤로가기 — 앱(창)이 꺼지지 않고 열린 창은 닫고, 하위 화면·하위 탭·탭은 이전 화면으로
//  · 되돌릴 것(열린 창, 이전 탭 등)이 있으면 브라우저 기록에 표시용 칸 1개를 넣어 둠 → 뒤로가기는 그 칸만 쓰고 앱 안에서 처리
//  · 되돌릴 것이 여러 개면 가장 나중에 생긴 것부터(창 → 하위 화면 → 하위 탭 → 탭)
//  · 버튼으로 닫아 되돌릴 것이 없어지면 넣어 둔 칸을 조용히 지움 → 뒤로가기를 두 번 누르는 일 없음
//  · 첫 화면(신축 건축물)에서 되돌릴 것이 없을 때만 기존처럼 앱을 나감
import { useCallback, useEffect, useRef, useState } from "react";
import { usePanelActive } from "./panel";

const MARK = "hflsBack";
const stack = []; // 등록 순서 = 화면이 열린 순서, 맨 뒤가 맨 위
let guarded = false; // 지금 기록 칸이 표시용 칸인지
let ignore = 0; // 스스로 지운(history.back) 칸의 popstate는 무시
let timer = null;
let installed = false;

const isGuard = (st) => !!(st && st[MARK]);
// #qa=·#share= 링크를 눌러 새 기록이 생긴 것(뒤로가기 아님) — App이 곧바로 주소에서 지움
const linkNav = () => /^#(qa|share)=/.test(window.location.hash || "");

function sync() {
  timer = null;
  if (stack.length && !guarded) {
    window.history.pushState({ ...(window.history.state || {}), [MARK]: 1 }, "");
    guarded = true;
  } else if (!stack.length && guarded) {
    ignore += 1;
    guarded = false;
    window.history.back();
  }
}
// 화면 처리(React 렌더)가 끝난 뒤 맞춤 — 닫힘·열림이 같은 순간에 일어나도 기록을 넣었다 뺐다 하지 않게
function schedule() {
  if (timer === null) timer = setTimeout(sync, 30);
}

function onPop(e) {
  const was = guarded;
  guarded = isGuard(e.state);
  if (ignore > 0) {
    ignore -= 1;
  } else if (was && !guarded && !linkNav()) {
    const top = stack[stack.length - 1];
    if (top) top.fn();
  }
  schedule();
}

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  guarded = isGuard(window.history.state); // 새로고침 전에 남은 표시용 칸
  window.addEventListener("popstate", onPop);
  schedule();
}

function register(fn) {
  install();
  const item = { fn };
  stack.push(item);
  schedule();
  return () => {
    const i = stack.indexOf(item);
    if (i >= 0) stack.splice(i, 1);
    schedule();
  };
}

/** active인 동안 뒤로가기를 누르면 onBack 실행(창 닫기 등). 창 컴포넌트는 열려 있는 동안 useBack(true, onClose) */
export function useBack(active, onBack) {
  const ref = useRef(onBack);
  ref.current = onBack;
  // (v2.38.25) 감춰 둔 탭(다른 탭을 보는 중)은 뒤로가기를 가로채지 않음 — 다시 보이면 다시 등록
  const vis = usePanelActive();
  const on = !!active && vis;
  useEffect(() => {
    if (!on) return undefined;
    return register(() => ref.current && ref.current());
  }, [on]);
}

/**
 * 탭·하위 탭 이동 기록 — 반환한 go(k)로 옮기면 뒤로가기로 직전 탭에 돌아감
 *  · 같은 탭은 한 번만 기억(오가도 뒤로가기 횟수가 늘지 않음)
 *  · home을 주면 다른 탭에서는 결국 home으로 돌아온 뒤 앱을 나감
 *  · ok(k)가 false인 탭(예: 관리자 해제 뒤 관리자 탭)은 건너뜀
 */
export function useBackHistory(value, setValue, home, ok) {
  const [hist, setHist] = useState([]);
  const hRef = useRef(hist);
  const vRef = useRef(value);
  vRef.current = value;
  const okRef = useRef(ok);
  okRef.current = ok;
  useBack(hist.length > 0 || (home !== undefined && value !== home), () => {
    const h = okRef.current ? hRef.current.filter((x) => okRef.current(x)) : hRef.current;
    const prev = h.length ? h[h.length - 1] : home;
    const rest = h.slice(0, -1);
    hRef.current = rest;
    setHist(rest);
    if (prev !== undefined && prev !== vRef.current) {
      vRef.current = prev;
      setValue(prev);
    }
  });
  return useCallback(
    (k) => {
      const cur = vRef.current;
      if (k === cur) return;
      // home으로 가면 기록을 비움(첫 화면에서 뒤로가기 = 앱 나가기)
      const next = home !== undefined && k === home ? [] : [...hRef.current.filter((x) => x !== cur && x !== k), cur];
      hRef.current = next;
      vRef.current = k;
      setHist(next);
      setValue(k);
    },
    [setValue, home]
  );
}
