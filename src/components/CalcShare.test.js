// (v2.38.43) 보조 계산기 결과서 단추 — 결과가 없으면 눌리지 않음, PDF 저장은 공통 내려받기, 공유는 기기 공유창
import { createRoot } from "react-dom/client";
import { act } from "react";
import CalcShare from "./CalcShare";
import { saveBlob } from "../lib/download";
import { sharePdf } from "../lib/sendPdf";

jest.mock("../lib/download", () => ({ saveBlob: jest.fn() }));
jest.mock("../lib/sendPdf", () => ({ sharePdf: jest.fn(() => Promise.resolve("ok")) }));
jest.mock("../lib/calcPdf", () => ({
  makeCalcPdf: jest.fn((rep, opt) => Promise.resolve(opt.pages ? { blob: "B", pages: ["data:image/jpeg;base64,AA"] } : "B")),
  calcFileName: (rep) => `${rep.kind}_20261219.pdf`,
}));
global.IS_REACT_ACT_ENVIRONMENT = true;

const REP = { kind: "무창층 판정", title: "무창층 판정 결과서", blocks: [] };
function mount(el) {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  act(() => root.render(el));
  return { div, root };
}
const click = async (el) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const btn = (d, t) => [...d.querySelectorAll("button")].find((b) => b.textContent === t);

test("결과가 없으면 세 단추가 눌리지 않고 안내만", () => {
  const { div, root } = mount(<CalcShare build={() => null} wait="바닥면적을 넣으면 됩니다." />);
  expect([...div.querySelectorAll(".cs-acts button")].map((b) => [b.textContent, b.disabled])).toEqual([["미리보기", true], ["PDF 저장", true], ["공유하기", true]]);
  expect(div.textContent).toContain("바닥면적을 넣으면 됩니다.");
  act(() => root.unmount());
});

test("PDF 저장 → 공통 내려받기, 공유하기 → 기기 공유창, 미리보기 → 쪽 그림", async () => {
  const { div, root } = mount(<CalcShare build={() => REP} />);
  await click(btn(div, "PDF 저장"));
  expect(saveBlob).toHaveBeenCalledWith("B", "무창층 판정_20261219.pdf");
  await click(btn(div, "공유하기"));
  expect(sharePdf).toHaveBeenCalledWith("B", "무창층 판정_20261219.pdf", "무창층 판정 결과서", undefined, "결과서 PDF 보내기");
  await click(btn(div, "미리보기"));
  const pv = div.querySelector(".fd-pv");
  expect(pv).not.toBeNull();
  expect(pv.querySelectorAll("img").length).toBe(1);
  await click(btn(pv, "닫기"));
  expect(div.querySelector(".fd-pv")).toBeNull();
  act(() => root.unmount());
});
