// (v2.38.42) 날짜 칸 — 앱 안 달력·직접 입력(휴대폰 기본 날짜 창 대신)
import { createRoot } from "react-dom/client";
import { act, useState } from "react";
import DateInput, { parseDate } from "./DateInput";

global.IS_REACT_ACT_ENVIRONMENT = true;

test("글자 → 날짜", () => {
  expect(parseDate("2026-12-19")).toBe("2026-12-19");
  expect(parseDate("2026.12.9")).toBe("2026-12-09");
  expect(parseDate("2026. 12. 9.")).toBe("2026-12-09");
  expect(parseDate("2026/1/5")).toBe("2026-01-05");
  expect(parseDate("20261219")).toBe("2026-12-19");
  expect(parseDate("2026년 12월 19일")).toBe("2026-12-19");
  expect(parseDate("")).toBe("");
  expect(parseDate("2026-02-30")).toBeNull();
  expect(parseDate("2026-12")).toBeNull();
});

function Box({ log }) {
  const [v, setV] = useState("");
  return (
    <>
      <DateInput label="기준일" value={v} onChange={(x) => (log.push(x), setV(x))} />
      <button type="button" className="today" onClick={() => setV("2027-01-02")} />
      <i className="out">{v}</i>
    </>
  );
}
const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;

test("직접 입력 — 날짜가 되는 순간 한 번만 반영, 틀린 글자는 빨간 테두리", async () => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  const log = [];
  await act(async () => root.render(<Box log={log} />));
  const inp = div.querySelector("input[data-date]");
  for (const t of ["2026", "2026-1", "2026-12-1", "2026-12-19"]) {
    await act(async () => {
      setter.call(inp, t);
      inp.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  expect(div.querySelector(".out").textContent).toBe("2026-12-19");
  expect(log).toEqual(["2026-12-01", "2026-12-19"]);
  await act(async () => {
    setter.call(inp, "2026-13-01");
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(div.querySelector(".di").classList.contains("err")).toBe(true);
  expect(div.querySelector(".out").textContent).toBe("2026-12-19");
  // 밖에서 값을 바꾸면(「오늘」 단추 등) 칸 글자도 바뀜
  await act(async () => div.querySelector(".today").dispatchEvent(new MouseEvent("click", { bubbles: true })));
  expect(inp.value).toBe("2027-01-02");
  act(() => root.unmount());
});

test("앱 안 달력 — 첫 번째 고른 날짜가 바로 반영되고 닫힘", async () => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  const log = [];
  await act(async () => root.render(<Box log={log} />));
  const btn = div.querySelector(".di-btn");
  await act(async () => btn.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  expect(div.querySelector(".di-cal")).not.toBeNull();
  const d = [...div.querySelectorAll(".di-day")].find((b) => b.textContent === "10");
  await act(async () => d.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  expect(div.querySelector(".di-cal")).toBeNull();
  expect(log).toHaveLength(1);
  expect(div.querySelector(".out").textContent).toMatch(/^\d{4}-\d{2}-10$/);
  expect(div.querySelector("input[data-date]").value).toBe(log[0]);
  // 다시 열면 고른 달·날짜가 눌린 채
  await act(async () => btn.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  expect(div.querySelector('.di-day[aria-pressed="true"]').textContent).toBe("10");
  act(() => root.unmount());
});
