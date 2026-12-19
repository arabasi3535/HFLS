// (v2.38.42) 날짜 칸 — 앱 안 달력 + 직접 입력(휴대폰 기본 날짜 창의 첫 「확인」 미반영 문제 대응)
import { createRoot } from "react-dom/client";
import { act, useState } from "react";
import DateInput, { parseDate } from "./DateInput";

global.IS_REACT_ACT_ENVIRONMENT = true;

test("여러 모양의 날짜를 읽음", () => {
  expect(parseDate("2026-12-19")).toBe("2026-12-19");
  expect(parseDate("20261219")).toBe("2026-12-19");
  expect(parseDate("2026.3.5")).toBe("2026-03-05");
  expect(parseDate("2026. 3. 5.")).toBe("2026-03-05");
  expect(parseDate("2026/03/05")).toBe("2026-03-05");
  expect(parseDate("2026년 3월 5일")).toBe("2026-03-05");
  expect(parseDate("2026-02-30")).toBeNull();
  expect(parseDate("2026-13-01")).toBeNull();
  expect(parseDate("202612")).toBeNull();
  expect(parseDate("")).toBeNull();
});

function Box({ init = "", min, max, log }) {
  const [v, setV] = useState(init);
  return (
    <>
      <DateInput value={v} label="기준일" min={min} max={max} onChange={(x) => (log.push(x), setV(x))} />
      <button type="button" className="ext" onClick={() => setV("2030-01-02")}>
        바깥
      </button>
      <output>{v}</output>
    </>
  );
}
const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
const type = (el, v) =>
  act(() => {
    setter.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
const click = (el) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
function mount(props) {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  const log = [];
  act(() => root.render(<Box {...props} log={log} />));
  return { div, root, log, inp: div.querySelector("input.di-in"), out: () => div.querySelector("output").textContent };
}

test("직접 입력 — 날짜가 완성되는 순간 반영, 지우면 빈 값", () => {
  const { root, log, inp, out } = mount({});
  type(inp, "2026-1");
  expect(log).toEqual([]);
  type(inp, "20261219");
  expect(out()).toBe("2026-12-19");
  expect(inp.value).toBe("2026-12-19");
  type(inp, "");
  expect(out()).toBe("");
  act(() => root.unmount());
});

test("잘못 적고 칸을 떠나면 안내, 값은 그대로", () => {
  const { div, root, inp, out } = mount({ init: "2026-01-05" });
  type(inp, "2026-02-30");
  act(() => inp.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
  expect(out()).toBe("2026-01-05");
  expect(div.querySelector(".di-bad")).not.toBeNull();
  act(() => root.unmount());
});

test("달력 — 날짜를 한 번 누르면 바로 반영되고 닫힘", () => {
  const { div, root, out } = mount({ init: "2026-12-01" });
  click(div.querySelector(".di-cal"));
  const pop = document.querySelector(".di-pop");
  expect(pop.querySelector(".di-title").textContent).toContain("2026년 12월");
  click(pop.querySelector('[data-date="2026-12-24"]'));
  expect(out()).toBe("2026-12-24");
  expect(document.querySelector(".di-pop")).toBeNull();
  expect(div.querySelector("input.di-in").value).toBe("2026-12-24");
  act(() => root.unmount());
});

test("달력 — 달·해 넘기기와 연도 고르기", () => {
  const { div, root, out } = mount({ init: "2026-12-01" });
  click(div.querySelector(".di-cal"));
  const q = (s) => document.querySelector(s);
  click(q('[aria-label="다음 달"]'));
  expect(q(".di-title").textContent).toContain("2027년 1월");
  click(q('[aria-label="이전 해"]'));
  expect(q(".di-title").textContent).toContain("2026년 1월");
  click(q(".di-title"));
  click([...document.querySelectorAll(".di-years button")].find((b) => b.textContent === "2019"));
  expect(q(".di-title").textContent).toContain("2019년 1월");
  click(q('[data-date="2019-01-15"]'));
  expect(out()).toBe("2019-01-15");
  act(() => root.unmount());
});

test("범위 밖 날짜는 누를 수 없음 · 바깥에서 값이 바뀌면 칸도 바뀜", () => {
  const { div, root, inp } = mount({ init: "2026-12-10", min: "2026-12-05", max: "2026-12-20" });
  click(div.querySelector(".di-cal"));
  expect(document.querySelector('[data-date="2026-12-04"]').disabled).toBe(true);
  expect(document.querySelector('[data-date="2026-12-21"]').disabled).toBe(true);
  click(document.querySelector('.di-fb:last-child'));
  click(div.querySelector(".ext"));
  expect(inp.value).toBe("2030-01-02");
  act(() => root.unmount());
});
