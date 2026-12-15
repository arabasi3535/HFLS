import { createRoot } from "react-dom/client";
import { act } from "react";
import UpdateNotice, { openNotice } from "./UpdateNotice";
import NOTICE from "../notice.json";
import { NOTICE_KEY } from "../lib/notice";

global.IS_REACT_ACT_ENVIRONMENT = true;
const cfg = { id: "t1", title: "현장 확인 탭이 추가되었습니다", intro: "설명", stepsTitle: "이렇게 쓰세요", steps: ["하나", "둘"], note: "※ 안내" };

function mount() {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  act(() => root.render(<UpdateNotice cfg={cfg} />));
  return { div, root };
}

test("처음엔 뜨고, 다시 보지 않기 후엔 안 뜸", () => {
  localStorage.removeItem(NOTICE_KEY);
  const a = mount();
  expect(a.div.textContent).toContain("현장 확인 탭이 추가되었습니다");
  expect(a.div.querySelectorAll("ol li")).toHaveLength(2);
  const never = [...a.div.querySelectorAll("button")].find((b) => b.textContent === "다시 보지 않기");
  act(() => never.click());
  expect(a.div.textContent).toBe("");
  act(() => a.root.unmount());
  const b = mount();
  expect(b.div.textContent).toBe("");
  act(() => b.root.unmount());
});

test("확인은 이번만 닫기", () => {
  localStorage.removeItem(NOTICE_KEY);
  const a = mount();
  act(() => [...a.div.querySelectorAll("button")].find((x) => x.textContent === "확인").click());
  expect(a.div.textContent).toBe("");
  act(() => a.root.unmount());
  const b = mount();
  expect(b.div.textContent).toContain("이렇게 쓰세요");
  act(() => b.root.unmount());
});

test("(v2.75.2) 버전 옆 배지를 누르면 「다시 보지 않기」 뒤에도 다시 뜸", () => {
  localStorage.removeItem(NOTICE_KEY);
  const a = mount();
  act(() => [...a.div.querySelectorAll("button")].find((x) => x.textContent === "다시 보지 않기").click());
  expect(a.div.textContent).toBe("");
  act(() => openNotice());
  expect(a.div.textContent).toContain("현장 확인 탭이 추가되었습니다");
  act(() => a.root.unmount());
});

test("(v2.75.2) 배지·팝업 문구는 사용자가 바꾸라고 할 때까지 고정", () => {
  expect(NOTICE.badge).toBe("현장 기록 보강");
  expect(NOTICE.title).toBe("현장 확인 탭이 추가되었습니다");
});
