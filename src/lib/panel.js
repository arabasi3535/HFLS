// (v2.38.25) 탭을 옮겨도 입력·검색 내용 유지 — 한 번 연 탭(하위 탭)은 지우지 않고 감춰 둠
//  · Pane: show가 false면 화면에서만 감춤(display:none) — 입력·검색 결과·불러온 목록이 그대로 남음
//  · usePanelActive(): 지금 보이는 탭 안인지 — 감춰진 탭은 뒤로가기를 가로채지 않고, 영상·카메라는 멈춤
//  · 탭 사이 이동 요청(질의회신 바로 검색, 보조 계산기 하위 탭 열기)은 이미 열려 있는 탭도 받도록 창 이벤트(hfls-go)로 보냄
import { createContext, createElement, useContext, useEffect, useRef } from "react";
import { useDbg } from "./dbg";

const Active = createContext(true);

export const usePanelActive = () => useContext(Active);

export function Pane({ show, children, ...rest }) {
  const parent = useContext(Active);
  useDbg("Pane:" + (rest["data-k"] || "?"));
  return createElement(
    Active.Provider,
    { value: parent && !!show },
    createElement("div", { ...rest, className: `tab-pane${show ? "" : " tab-pane-off"}`, "aria-hidden": show ? undefined : true }, children)
  );
}

export const GO_EVENT = "hfls-go";

/** 다른 탭(이미 열려 있을 수도 있음)에 이동 요청 — detail: { to: "etc"|"qa"|"tools", sub?, q? } */
export function sendGo(detail) {
  try {
    window.dispatchEvent(new CustomEvent(GO_EVENT, { detail }));
  } catch (e) {
    /* 오래된 브라우저 — 처음 여는 탭은 저장값으로 열림 */
  }
}

/** to가 맞는 이동 요청을 받으면 fn(detail) */
export function useGo(to, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const on = (e) => {
      const d = e && e.detail;
      if (d && d.to === to) ref.current(d);
    };
    window.addEventListener(GO_EVENT, on);
    return () => window.removeEventListener(GO_EVENT, on);
  }, [to]);
}

/** (v2.38.25) 감춰지면 닫기 — 카메라·크게 보기 창이 다른 탭에서 계속 켜져 있지 않게 */
export function useCloseWhenHidden(onClose) {
  const active = usePanelActive();
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!active && ref.current) ref.current();
  }, [active]);
}
