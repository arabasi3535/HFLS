// (v2.82.0) 민원 날짜계산기 — 달력 중심 화면: 달력 · 분야/업무/기준일 선택 · 자동 결과 · 상세 펼침 · 결과 아래 과태료 · 계산 원칙(표·도구)
import { createRoot } from "react-dom/client";
import { act } from "react";
import DateCalc from "./DateCalc";
import Tools from "./Tools";

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {}; // jsdom에 없음

function mount(el) {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  act(() => root.render(el));
  return { div, root };
}
const click = (el) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const setVal = (el, v) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  act(() => el.dispatchEvent(new Event("input", { bubbles: true })));
};
const btn = (root, text) => [...root.querySelectorAll("button")].find((x) => x.textContent.includes(text));
const step = (div, k) => [...div.querySelectorAll(".dcx-step")].find((x) => x.querySelector(".dcx-step-k").textContent === k);
const baseInput = (div) => step(div, "날짜").querySelector('input[type="date"]');
const resDate = (div) => div.querySelector(".dcx-res-date b").textContent;
const setWide = (on) => {
  window.matchMedia = on ? () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) : undefined;
};
afterEach(() => setWide(false));

test("첫 화면 — 경고 · 달력이 맨 위 · 분야·업무·기준일 선택 · 바로 결과", () => {
  const { div, root } = mount(<DateCalc />);
  expect(div.querySelector(".dc-top-warn").textContent).toContain("법적 근거로 절대 사용하지 마세요");
  const main = div.querySelector(".dcx-main");
  expect(main.firstElementChild.className).toContain("dcx-cal"); // 달력이 먼저
  expect(div.querySelector(".dcx-grid")).not.toBeNull();
  expect(step(div, "분야").querySelector("button.on").textContent).toBe("소방안전관리자");
  expect(step(div, "업무").querySelector("button.on").textContent).toBe("선임·재선임");
  expect(step(div, "대상").querySelector("button.on").textContent).toBe("소방안전관리자");
  const opts = [...step(div, "기준일").querySelectorAll(".dcx-opt")].map((x) => x.querySelector("b").textContent);
  expect(opts).toEqual(["사용승인일", "사용승인일", "권리 취득일", "해임·퇴직일"]); // 선임 신규·증축·양수·재선임을 하나로
  expect(div.querySelector(".dcx-res")).not.toBeNull(); // 날짜를 넣지 않아도 오늘 기준으로 결과
  expect(div.textContent).not.toMatch(/HW-0\d\d|SB-0\d\d/);
  click(btn(step(div, "대상"), "소방안전관리보조자"));
  expect([...step(div, "기준일").querySelectorAll(".dcx-opt b")].map((x) => x.textContent)).toEqual(["사용승인일", "해임·퇴직일"]);
  act(() => root.unmount());
});

test("선임신고 — 달력 산입·말일 연장·만료일, 결과 한 줄, 상세는 눌러서", () => {
  setWide(true);
  const { div, root } = mount(<DateCalc />);
  click(btn(step(div, "업무"), "선임신고"));
  expect(step(div, "날짜").textContent).toContain("선임일");
  setVal(baseInput(div), "2026-12-18");
  expect(resDate(div)).toBe("2027. 1. 4.(월)");
  expect(div.querySelectorAll(".dcx-month").length).toBe(2); // 넓은 화면: 12월·1월 나란히
  expect(div.querySelectorAll(".dcx-cell.count").length).toBe(14);
  expect(div.querySelectorAll(".dcx-cell.ext").length).toBe(3);
  expect(div.querySelector(".dcx-cell.dl").textContent).toContain("만료");
  expect(div.querySelector(".dcx-cell.base").textContent).toContain("기준");
  expect(div.querySelector(".dcx-res-line").textContent).toContain("말일이 휴일이라 3일 늦춰 만료");
  expect(div.querySelector(".dcx-detail")).toBeNull(); // 상세는 접힘
  click(div.querySelector(".dcx-more"));
  const det = div.querySelector(".dcx-detail");
  expect(det.textContent).toContain("계산 과정");
  expect(det.textContent).toContain("2027. 1. 1.(금)은 1월 1일 → 다음 날");
  expect(det.textContent.split("관련 해석례")[0]).not.toMatch(/\bP\d+\b|\bMB\b|§/);
  expect(det.querySelector('a[href*="law.go.kr"]')).not.toBeNull();
  act(() => root.unmount());
});

test("과태료 지연기간 — 결과 바로 아래 이행일 → 지연일수·구간·금액, 달력에 지연 표시", () => {
  setWide(true);
  const { div, root } = mount(<DateCalc />);
  click(btn(step(div, "분야"), "자체점검"));
  click(btn(step(div, "업무"), "점검 결과 보고"));
  expect(step(div, "구분").querySelector(".dcx-opt.on b").textContent).toBe("관계인 → 소방서");
  setVal(baseInput(div), "2027-01-15");
  expect(resDate(div)).toBe("2027. 2. 5.(금)");
  const pen = div.querySelector(".dcx-pen");
  expect(pen.textContent).toContain("과태료");
  const act1 = pen.querySelector('input[type="date"]');
  setVal(act1, "2027-02-20");
  expect(div.querySelector(".dcx-pen").textContent).toContain("15일");
  expect(div.querySelector(".dcx-tier tr.on").textContent).toContain("10일 이상 1개월 미만");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("100만원");
  expect(div.querySelector(".dcx-cell.act")).not.toBeNull();
  expect(div.querySelectorAll(".dcx-cell.late").length).toBe(14); // 2/6~2/19
  setVal(div.querySelector('.dcx-pen input[type="date"]'), "2027-03-05"); // 1개월 경과
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("200만원");
  // 달력에서 이행일 고르기
  click(btn(div.querySelector(".dcx-pick"), "이행일"));
  const cell = [...div.querySelectorAll(".dcx-cell")].find((x) => (x.getAttribute("aria-label") || "").startsWith("2027. 2. 10."));
  click(cell);
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("50만원");
  expect(resDate(div)).toBe("2027. 2. 5.(금)"); // 기준일은 그대로
  act(() => root.unmount());
});

test("벌금 대상 — 기한을 넘기면 벌금 한 줄", () => {
  const { div, root } = mount(<DateCalc />);
  const pen = div.querySelector(".dcx-pen");
  expect(pen.querySelector(".dcx-b.pen").textContent).toBe("벌금");
  expect(pen.textContent).toContain("300만원 이하 벌금");
  expect(pen.querySelector('input[type="date"]')).toBeNull();
  act(() => root.unmount());
});

test("휴대폰 폭 — 달력 한 달씩, 월 전환 버튼", () => {
  const { div, root } = mount(<DateCalc />);
  click(btn(step(div, "업무"), "선임신고"));
  setVal(baseInput(div), "2026-12-18");
  expect(div.querySelectorAll(".dcx-month").length).toBe(1);
  const sw = [...div.querySelectorAll(".dcx-mswitch button")];
  expect(sw.map((x) => x.textContent)).toEqual(["12월기준", "1월만료"]);
  expect(sw[1].className).toBe("on"); // 만료일 달을 보여 줌
  click(sw[0]);
  expect(div.querySelector(".dcx-cell.base")).not.toBeNull();
  act(() => root.unmount());
});

test("계산 원칙 — 비교표·비교 도구·지연기간 구간표(계산은 계산기에서)", () => {
  const { div, root } = mount(<DateCalc />);
  const tabs = () => [...div.querySelectorAll(".dc-tabs button")].map((x) => `${x.textContent}${x.className === "on" ? "*" : ""}`);
  expect(tabs()).toEqual(["기한 계산*", "계산 원칙"]);
  click(btn(div.querySelector(".dc-tabs"), "계산 원칙"));
  expect(tabs()).toEqual(["기한 계산", "계산 원칙*"]);
  const head = [...div.querySelectorAll(".dcx-mtable thead th")].map((x) => x.textContent);
  expect(head.slice(1).map((x) => x.split(/대부분|자체|권익|행정/)[0])).toEqual(["민법 방식", "근무일 계산", "초일 산입", "민원 처리기간"]);
  expect(div.querySelector(".dcx-mtable td.n")).not.toBeNull();
  // 비교 도구 — 같은 기준일·기간, 방식별 만료일
  const cmp = [...div.querySelectorAll(".dcx-cmp tr")].map((x) => x.textContent);
  expect(cmp.length).toBe(3);
  expect(cmp[0]).toContain("민법 방식");
  expect(div.querySelector(".dcx-pen")).toBeNull(); // 원칙 화면엔 계산기 없음
  const rows = div.querySelectorAll(".dcx-dtable tr");
  expect(rows.length).toBe(12);
  click(btn(div.querySelector(".dcx-dtable"), "위험물안전관리자 선임신고 지연"));
  expect(tabs()).toEqual(["기한 계산*", "계산 원칙"]);
  expect(div.querySelector(".dcx-res-k span").textContent).toBe("위험물안전관리자 선임신고 기한");
  expect(step(div, "분야").querySelector("button.on").textContent).toBe("위험물 안전관리");
  setVal(baseInput(div), "2026-12-25"); // 만료 2027. 1. 8.(금)
  expect(resDate(div)).toBe("2027. 1. 8.(금)");
  setVal(div.querySelector('.dcx-pen input[type="date"]'), "2027-02-10");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("350만원");
  act(() => root.unmount());
});

test("34건 모두 — 분야·업무·대상·기준일로 고를 수 있고, 결과·상세에 계산 기호 없음", () => {
  const { div, root } = mount(<DateCalc />);
  const seen = new Set();
  const topics = [...step(div, "분야").querySelectorAll("button")].map((x) => x.textContent);
  expect(topics.length).toBe(6);
  for (const t of topics) {
    click(btn(step(div, "분야"), t));
    const tasks = [...step(div, "업무").querySelectorAll("button")].map((x) => x.textContent);
    for (const k of tasks) {
      click([...step(div, "업무").querySelectorAll("button")].find((x) => x.textContent === k));
      const whos = step(div, "대상") ? [...step(div, "대상").querySelectorAll("button")].map((x) => x.textContent) : [null];
      for (const w of whos) {
        if (w) click([...step(div, "대상").querySelectorAll("button")].find((x) => x.textContent === w));
        const optStep = step(div, "기준일") || step(div, "구분");
        const n = optStep ? optStep.querySelectorAll(".dcx-opt").length : 1;
        for (let j = 0; j < n; j++) {
          if (optStep) click((step(div, "기준일") || step(div, "구분")).querySelectorAll(".dcx-opt")[j]);
          setVal(baseInput(div), "2027-03-02");
          expect(resDate(div)).toMatch(/^2027\. \d+\. \d+\.\([일월화수목금토]\)$/);
          const name = div.querySelector(".dcx-res-k span").textContent;
          seen.add(name);
          click(div.querySelector(".dcx-more"));
          const txt = div.querySelector(".dcx-panel").textContent.split("관련 해석례")[0];
          if (/\bP\d+\b|\bMB\b|§|\d{4}-\d{2}-\d{2}/.test(txt)) throw new Error(`${name}: ${txt.match(/.{0,40}(\bP\d+\b|\bMB\b|§|\d{4}-\d{2}-\d{2}).{0,40}/)[0]}`);
          expect(div.querySelector(".dcx-pen .dcx-b").textContent).toMatch(/^(과태료|벌금)$/);
        }
      }
    }
  }
  expect(seen.size).toBe(34);
  act(() => root.unmount());
});

test("보조 계산기 — 관리자 모드에서만 민원 날짜계산기 하위 탭", () => {
  const a = mount(<Tools />);
  expect(a.div.textContent).not.toContain("민원 날짜계산기");
  act(() => a.root.unmount());
  const b = mount(<Tools adminMode />);
  expect(b.div.textContent).toContain("민원 날짜계산기");
  act(() => b.root.unmount());
});
