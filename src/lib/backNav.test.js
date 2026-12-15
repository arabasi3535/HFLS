import { createRoot } from "react-dom/client";
import { useState } from "react";
import { useBack, useBackHistory } from "./backNav";

// (v2.74.0) 휴대폰 뒤로가기 — 표시용 기록 칸 1개로 창 닫기·이전 탭
global.IS_REACT_ACT_ENVIRONMENT = false; // 실제 브라우저처럼(뒤로가기 처리 중 화면 갱신이 바로 일어남)
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const onGuard = () => !!(window.history.state && window.history.state.hflsBack);
const back = async () => {
  window.history.back();
  await wait(150);
};

let api = {};
function Modal({ onClose }) {
  useBack(true, onClose);
  return <div id="modal">창</div>;
}
function Harness() {
  const [tab, setTab] = useState("new");
  const [open, setOpen] = useState(false);
  const goTab = useBackHistory(tab, setTab, "new");
  api = { goTab, setOpen, tab, open };
  return <div>{open && <Modal onClose={() => setOpen(false)} />}</div>;
}

let root;
beforeAll(async () => {
  const el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  root.render(<Harness />);
  await wait();
});

test("첫 화면, 아무것도 안 열림 — 기록 칸 없음(뒤로가기 = 앱 나가기)", () => {
  expect(onGuard()).toBe(false);
});

test("창 열고 뒤로가기 — 창만 닫히고 기록 칸이 남지 않음", async () => {
  const len = window.history.length;
  api.setOpen(true);
  await wait();
  expect(onGuard()).toBe(true);
  await back();
  expect(api.open).toBe(false);
  expect(onGuard()).toBe(false);
  expect(window.history.length).toBe(len + 1); // 앞으로 가기 칸만 남음(현재 위치는 원래 칸)
});

test("창을 버튼으로 닫으면 기록 칸을 지움 — 뒤로가기 두 번 누르지 않음", async () => {
  api.setOpen(true);
  await wait();
  expect(onGuard()).toBe(true);
  api.setOpen(false);
  await wait();
  expect(onGuard()).toBe(false);
});

test("탭 이동 → 뒤로가기는 직전 탭, 결국 첫 화면(신축) — 창이 열려 있으면 창 먼저", async () => {
  api.goTab("etc");
  api.goTab("tools");
  api.goTab("etc"); // 같은 탭은 한 번만 기억
  await wait();
  api.setOpen(true);
  await wait();
  await back();
  expect(api.open).toBe(false);
  expect(api.tab).toBe("etc"); // 창만 닫힘
  await back();
  expect(api.tab).toBe("tools");
  await back();
  expect(api.tab).toBe("new");
  expect(onGuard()).toBe(false);
});

test("첫 화면으로 직접 돌아오면 기록을 비움", async () => {
  api.goTab("guide");
  await wait();
  expect(onGuard()).toBe(true);
  api.goTab("new");
  await wait();
  expect(onGuard()).toBe(false);
});
