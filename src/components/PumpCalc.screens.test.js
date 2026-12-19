import { createRoot } from "react-dom/client";
import { act } from "react";
// (v2.86.3) 디자인만 바꾼 소화펌프 계산기가 바꾸기 전과 같은 화면 내용·입력·결과를 보이는지 확인.
// 기준값(__fixtures__/pumpCalcScreens.json)은 v2.86.2의 계산기(pump.css 시절)를 같은 조작으로 돌려 저장한 것 — 고치지 말 것.
import New from "./PumpCalc";
import gold from "./__fixtures__/pumpCalcScreens.json";
global.IS_REACT_ACT_ENVIRONMENT = true;
function mount(El) { const div = document.createElement("div"); document.body.appendChild(div); const root = createRoot(div); act(() => root.render(<El />)); return div; }
const setIn = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); act(() => el.dispatchEvent(new Event("input", { bubbles: true }))); };
const setSel = (el, v) => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, v); act(() => el.dispatchEvent(new Event("change", { bubbles: true }))); };
const click = (el) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const btn = (d, t, n = 0) => [...d.querySelectorAll("button")].filter((b) => b.textContent.trim() === t)[n];
// (v2.38.43) 결과서 단추 줄(.cs-bar)은 디자인 변경 뒤에 더한 것 — 기준값 비교에서 빼고 따로 확인
const out = (x) => !x.closest(".cs-bar");
const snap = (d) => {
  const cs = d.querySelector(".cs-bar");
  return {
    text: d.textContent.replace(cs ? cs.textContent : "\u0000", "").replace(/\s+/g, " "),
    inputs: [...d.querySelectorAll("input")].filter(out).map((x) => `${x.type}|${x.value}|${x.placeholder}|${x.min}|${x.max}|${x.step}`),
    selects: [...d.querySelectorAll("select")].filter(out).map((x) => `${x.value}|${[...x.options].map((o) => o.value + ":" + o.textContent).join(",")}`),
    buttons: [...d.querySelectorAll("button")].filter(out).map((x) => x.textContent.replace(/\s+/g, " ")),
  };
};
const steps = [
  (d) => {},
  (d) => setIn(d.querySelectorAll("input")[0], "45.3"),
  (d) => setIn(d.querySelectorAll("input")[1], "-2.5"),
  (d) => click(btn(d, "연성계 (mmHg)")),
  (d) => setIn(d.querySelectorAll("input")[1], "300"),
  (d) => setIn(d.querySelectorAll("input")[2], "30"),
  (d) => setSel(d.querySelectorAll("select")[0], "65"),
  (d) => setIn(d.querySelectorAll("input")[3], "12.5"),
  (d) => { const f = d.querySelectorAll("input"); setIn(f[4], "3"); setIn(f[6], "2"); setIn(f[9], "1"); setIn(f[10], "1"); setIn(f[11], "1"); },
  (d) => click(btn(d, "압력배관Sch.40")),
  (d) => click(btn(d, "+ 배관 구간 추가")),
  (d) => { const f = d.querySelectorAll("input"); setIn(f[12], "10"); setSel(d.querySelectorAll("select")[1], "25"); },
  (d) => { setSel(d.querySelectorAll("select")[1], "40"); setIn(d.querySelectorAll("input")[13], "40"); },
  (d) => click(btn(d, "0.70")),
  (d) => click(btn(d, "V벨트 1.2")),
  (d) => setSel(d.querySelectorAll("select")[2], "40"),
  (d) => click([...d.querySelectorAll("div")].find((x) => x.textContent.startsWith("옥상수조 포함 (선택)") && x.onclick !== undefined && x.children.length === 2 && x.querySelector("div div"))),
  (d) => setIn(d.querySelectorAll("input")[d.querySelectorAll("input").length - 2], "0"),
  (d) => setIn(d.querySelectorAll("input")[d.querySelectorAll("input").length - 2], "0.72"),
  (d) => click(btn(d, "직접 입력 (m)")),
  (d) => click(btn(d, "✕", 0)),
];
test("소화펌프 — 디자인 변경 전(v2.86.2)과 화면 내용·입력·결과가 같음", () => {
  const b = mount(New);
  steps.forEach((s, i) => { s(b); if (gold[i]) expect([i, snap(b)]).toEqual([i, gold[i]]); });
  expect(Object.keys(gold)).toEqual(["0", "8", "12", "16", "20"]);
  const t = snap(b).text;
  expect(t).toContain("161.68");
  expect(t).toContain("35.14");
  // 결과서 단추 — 토출 실양정이 있으면 눌림
  expect([...b.querySelectorAll(".cs-bar button")].map((x) => [x.textContent, x.disabled])).toEqual([["미리보기", false], ["PDF 저장", false], ["공유하기", false]]);
});
