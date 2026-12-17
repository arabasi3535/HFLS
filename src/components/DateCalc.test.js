// (v2.82.0) 민원 날짜계산기 — 달력 중심 화면: 달력 · 분야/업무/기준일 선택 · 자동 결과 · 상세 펼침 · 결과 아래 과태료 · 계산 원칙(표·도구)
// (v2.83.0) 분야 칩 줄바꿈 · 같은 일수·제재는 한 묶음 · 선임 → 선임신고 이어서 · 과태료 지연기간 분야
import { createRoot } from "react-dom/client";
import { act } from "react";
import DateCalc from "./DateCalc";
import Tools from "./Tools";
import DATA from "../law/data/dateCalcData.json";
import HOL from "../law/data/holidaysKR.json";
import { makeCalendar, calcItem } from "../law/dateCalc";
import { curatedItems, taskList, groupCases, sanctionInfo } from "../law/dateCalcView";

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
// (v2.86.0) 선택지 5개 이상은 펼치는 목록(select), 4개 이하는 칩 — 어느 쪽이든 글자로 고름
const sel = (st) => st.querySelector("select");
const choose = (st, text) => {
  const s = sel(st);
  if (!s) return click(btn(st, text));
  const o = [...s.options].find((x) => x.value && x.textContent.includes(text));
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, o.value);
  act(() => s.dispatchEvent(new Event("change", { bubbles: true })));
};
const chosen = (st) => (sel(st) ? sel(st).selectedOptions[0].textContent : st.querySelector("button.on").textContent);
const choices = (st) => (sel(st) ? [...sel(st).options].filter((x) => x.value) : [...st.querySelectorAll("button")]).map((x) => x.textContent);
const step = (div, k) => [...div.querySelectorAll(".dcx-step")].find((x) => x.querySelector(".dcx-step-k").textContent === k);
// (v2.86.1) 처음엔 아무것도 고르지 않은 채 시작 — 아래 시험들은 고른 뒤 비어 있는 단계(업무·대상·기준일·구분)를 첫 항목으로 채워 이어 감
const empty = (st) => (sel(st) ? !sel(st).value : !st.querySelector("button.on"));
const fillFirst = (div) => {
  for (let i = 0; i < 6; i++) {
    const st = ["업무", "유형", "대상", "기준일", "구분"].map((k) => step(div, k)).find((x) => x && empty(x));
    if (!st) return;
    if (sel(st)) choose(st, choices(st)[0]);
    else click(st.querySelector("button"));
  }
};
const pick = (st, text) => {
  const root = st.closest(".dcx");
  choose(st, text);
  fillFirst(root);
};
const baseInput = (div) => step(div, "날짜").querySelector('input[type="date"]');
const resDate = (div) => div.querySelector(".dcx-res-date b").textContent;
const setWide = (on) => {
  window.matchMedia = on ? () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) : undefined;
};
afterEach(() => setWide(false));
/** 소방안전관리자 › 선임·재선임 › 소방안전관리자 › 첫 기준일까지 고른 화면 */
const mountCalc = () => {
  const r = mount(<DateCalc />);
  pick(step(r.div, "분야"), "소방안전관리자");
  return r;
};

test("첫 화면 — 경고 · 달력이 맨 위 · 분야 칩 줄바꿈 · 같은 30일은 기준일 칸 하나 + 안내", () => {
  const { div, root } = mountCalc();
  expect(div.querySelector(".dc-top-warn").textContent).toContain("법적 근거로 절대 사용하지 마세요");
  // (v2.84.0) 기준일은 비운 채 시작 — 넣기 전에는 달력·결과를 숨기고 한 줄 안내만
  expect(baseInput(div).value).toBe("");
  expect(div.querySelector(".dcx-cal")).toBeNull();
  expect(div.querySelector(".dcx-panel")).toBeNull();
  expect(div.querySelector(".dcx-wait").textContent).toBe("기준일 입력 시 달력·만료일 산정 결과 표시");
  setVal(baseInput(div), "2027-01-15");
  expect(div.querySelector(".dcx-wait")).toBeNull();
  const main = div.querySelector(".dcx-main");
  expect(main.firstElementChild.className).toContain("dcx-pickers"); // (v2.83.1) 고르기가 먼저
  expect(main.children[1].className).toContain("dcx-cal"); // 그 아래 달력
  expect(main.children[2].className).toContain("dcx-panel"); // 그 아래 결과
  expect(div.querySelector(".dcx-grid")).not.toBeNull();
  // (v2.86.0) 분야는 7개(5개 이상) → 펼치는 목록, 업무는 4개 → 칩 그대로
  expect(sel(step(div, "분야")).className).toContain("w-big");
  expect(choices(step(div, "분야"))).toEqual(["소방안전관리자", "자체점검", "소방훈련·안전진단", "위험물 안전관리", "공사업·관리업", "다중이용업", "과태료 지연기간"]);
  expect(sel(step(div, "업무"))).toBeNull();
  expect(step(div, "업무").querySelectorAll(".dcx-chips button").length).toBe(4);
  expect(chosen(step(div, "분야"))).toBe("소방안전관리자");
  expect(chosen(step(div, "업무"))).toBe("선임·재선임");
  expect(step(div, "대상").querySelector("button.on").textContent).toBe("소방안전관리자");
  // (v2.85.0) 선임 기준일 추가 — 벌금 같은 7건은 한 카드, 제재 미기재(지침·질의회신) 2건·건설현장 재선임은 따로
  // (v2.86.0) 카드에는 짧은 이름만(이름 2개까지 + 외 N), 전체 목록은 날짜 아래 안내 한 곳
  expect([...step(div, "기준일").querySelectorAll(".dcx-opt b")].map((x) => x.textContent)).toEqual(["사용승인일 · 권리 취득일 외 4", "사용개시일 · 감독자 교육기한 만료일", "해임일"]);
  expect(step(div, "날짜").querySelector(".dcx-date > span").textContent).toBe("기준일");
  expect(step(div, "날짜").querySelector(".dcx-hint").textContent).toBe("기준일 — 사용승인일(신축·증축·용도변경) · 권리 취득일(양수·경매 등) · 근무 종료일(해임·퇴직 → 재선임) · 권원 분리·조정일(관리 권원 분리) · 업무대행 종료일(대행계약 해지·종료) · 자격 정지·취소일(자격 정지·취소) (모두 30일)");
  expect(div.querySelector(".dcx-res-k span").textContent).toBe("소방안전관리자 선임·재선임 기한");
  expect(div.querySelector(".dcx-res").textContent).toContain("권리 취득일(양수·경매 등) 기준은 확인필요");
  expect(div.textContent).not.toMatch(/HW-0\d\d|SB-0\d\d/);
  click(btn(step(div, "대상"), "소방안전관리보조자"));
  expect(step(div, "기준일")).toBeUndefined();
  expect(step(div, "날짜").querySelector(".dcx-hint").textContent).toContain("사용승인일(신축) · 근무 종료일(해임·퇴직 → 재선임)");
  expect(div.querySelector(".dcx-res-k span").textContent).toBe("소방안전관리보조자 선임·재선임 기한");
  // 구분으로 고르던 업무 — 일수·과태료가 같으면 한 카드, 다르면 따로
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "보고 후 조치");
  expect([...step(div, "구분").querySelectorAll(".dcx-opt b")].map((x) => x.textContent)).toEqual(["이행계획 완료(수리·정비) · 이행완료 보고", "이행계획 완료", "점검기록표 게시"]);
  expect(step(div, "날짜").querySelector(".dcx-hint").textContent).toBe("기준일 — 이행계획 완료(수리·정비): 결과 보고일 · 이행완료 보고: 이행 완료일 (모두 10일)");
  pick(step(div, "분야"), "공사업·관리업");
  expect(step(div, "구분")).toBeUndefined(); // 공사업 신고 3건 모두 30일·같은 과태료
  expect(div.querySelector(".dcx-res-k span").textContent).toBe("공사업 변경·휴폐업·지위승계 신고 기한");
  act(() => root.unmount());
});

test("묶음 — 같은 묶음의 기한은 모두 같은 날(일수·셈법·제재 같음)", () => {
  const cal = makeCalendar(HOL);
  const list = curatedItems(DATA.items);
  const sanc = Object.fromEntries(list.map((i) => [i.id, sanctionInfo(i, DATA.items, DATA.fines)]));
  const key = (i) => (i.fineIds || []).slice().sort().join(",") || (sanc[i.id] && sanc[i.id].headline) || "";
  let groups = 0;
  let cases = 0;
  for (const t of taskList(list))
    for (const w of t.who || [null]) {
      const gs = groupCases(t.cases.filter((c) => !w || c.who === w), key);
      groups += gs.length;
      cases += gs.reduce((n, g) => n + g.cases.length, 0);
      for (const g of gs)
        for (const base of ["2026-12-18", "2027-02-26", "2029-09-14"]) {
          const ds = g.cases.map((c) => calcItem(c.item, { base }, cal).deadline);
          expect(new Set(ds).size).toBe(1);
        }
    }
  expect(cases).toBe(44); // (v2.85.0) 검토의견으로 10건 추가
  expect(groups).toBe(32); // 44건 → 32묶음(화면에서 32번 고르면 44건 모두)
});

test("선임신고 — 달력 산입·말일 연장·만료일, 결과 한 줄, 상세는 눌러서", () => {
  setWide(true);
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "선임신고");
  expect(step(div, "날짜").textContent).toContain("선임일");
  expect(step(div, "구분").querySelectorAll(".dcx-opt").length).toBe(2); // 과태료가 달라 따로
  setVal(baseInput(div), "2026-12-18");
  expect(resDate(div)).toBe("2027. 1. 4.(월)");
  expect(div.querySelectorAll(".dcx-month").length).toBe(2); // 넓은 화면: 12월·1월 나란히
  expect(div.querySelectorAll(".dcx-cell.count").length).toBe(14);
  expect(div.querySelectorAll(".dcx-cell.ext").length).toBe(3);
  expect(div.querySelector(".dcx-cell.dl").textContent).toContain("만료");
  expect(div.querySelector(".dcx-cell.base").textContent).toContain("기준");
  expect(div.querySelector(".dcx-res-line").textContent).toContain("말일 휴일로 3일 연장 만료");
  expect(div.querySelector(".dcx-detail")).toBeNull(); // 상세는 접힘
  click(div.querySelector(".dcx-more"));
  const det = div.querySelector(".dcx-detail");
  expect(det.textContent).toContain("산정 과정");
  expect(det.textContent).toContain("2027. 1. 1.(금)은 1월 1일 → 다음 날");
  expect(det.textContent.split("관련 해석례")[0]).not.toMatch(/\bP\d+\b|\bMB\b|§/);
  expect(det.querySelector('a[href*="law.go.kr"]')).not.toBeNull();
  act(() => root.unmount());
});

test("과태료 지연기간 — 결과 바로 아래 이행일 → 지연일수·구간·금액, 달력에 지연 표시", () => {
  setWide(true);
  const { div, root } = mountCalc();
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "점검 결과 보고");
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

test("벌금 대상 — 기한 경과 시 벌금 한 줄", () => {
  const { div, root } = mountCalc();
  setVal(baseInput(div), "2027-01-15");
  const pen = div.querySelector(".dcx-pen");
  expect(pen.querySelector(".dcx-b.pen").textContent).toBe("벌금");
  expect(pen.textContent).toContain("300만원 이하 벌금");
  expect(pen.querySelector('input[type="date"]')).toBeNull();
  act(() => root.unmount());
});

test("휴대폰 폭 — 달력 한 달씩, 월 전환 버튼", () => {
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "선임신고");
  setVal(baseInput(div), "2026-12-18");
  expect(div.querySelectorAll(".dcx-month").length).toBe(1);
  const sw = [...div.querySelectorAll(".dcx-mswitch button")];
  expect(sw.map((x) => x.textContent)).toEqual(["12월기준", "1월만료"]);
  expect(sw[1].className).toBe("on"); // 만료일 달을 보여 줌
  click(sw[0]);
  expect(div.querySelector(".dcx-cell.base")).not.toBeNull();
  act(() => root.unmount());
});

test("계산 원칙 — 비교표·비교 도구·지연기간 원칙(산정은 「기한 산정」의 분야에서)", () => {
  const { div, root } = mountCalc();
  const tabs = () => [...div.querySelectorAll(".dc-tabs button")].map((x) => `${x.textContent}${x.className === "on" ? "*" : ""}`);
  expect(tabs()).toEqual(["기한 산정*", "계산 원칙"]);
  click(btn(div.querySelector(".dc-tabs"), "계산 원칙"));
  expect(tabs()).toEqual(["기한 산정", "계산 원칙*"]);
  const head = [...div.querySelectorAll(".dcx-mtable thead th")].map((x) => x.textContent);
  expect(head.slice(1).map((x) => x.split(/대부분|자체|권익|행정/)[0])).toEqual(["민법 방식", "근무일 계산", "초일 산입", "민원 처리기간"]);
  expect(div.querySelector(".dcx-mtable td.n")).not.toBeNull();
  // 비교 도구 — 같은 기준일·기간, 방식별 만료일
  const cmp = [...div.querySelectorAll(".dcx-cmp tr")].map((x) => x.textContent);
  expect(cmp.length).toBe(3);
  expect(cmp[0]).toContain("민법 방식");
  expect(div.querySelector(".dcx-pen")).toBeNull(); // 원칙 화면엔 계산기 없음
  expect(div.querySelector(".dcx-kpi")).toBeNull(); // 금액 계산도 없음
  const links = div.querySelectorAll(".dcx-dbtn");
  expect(links.length).toBe(12);
  click(btn(div.querySelector(".dcx-dlist"), "위험물안전관리자 선임신고 지연"));
  expect(tabs()).toEqual(["기한 산정*", "계산 원칙"]);
  expect(chosen(step(div, "분야"))).toBe("과태료 지연기간");
  expect(chosen(step(div, "유형"))).toBe("위험물안전관리자 선임신고");
  setVal(baseInput(div), "2027-01-08");
  setVal(step(div, "이행").querySelector('input[type="date"]'), "2027-02-10");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("350만원");
  act(() => root.unmount());
});

test("34건 모두 — 분야·업무·대상·구분으로 고를 수 있고, 결과·상세에 계산 기호 없음", () => {
  const { div, root } = mountCalc();
  let visits = 0;
  const topics = choices(step(div, "분야")).filter((t) => t !== "과태료 지연기간");
  expect(topics.length).toBe(6);
  for (const t of topics) {
    pick(step(div, "분야"), t);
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
          visits += 1;
          click(div.querySelector(".dcx-more"));
          const txt = div.querySelector(".dcx-panel").textContent.split("관련 해석례")[0];
          if (/\bP\d+\b|\bMB\b|§|\d{4}-\d{2}-\d{2}/.test(txt)) throw new Error(`${name}: ${txt.match(/.{0,40}(\bP\d+\b|\bMB\b|§|\d{4}-\d{2}-\d{2}).{0,40}/)[0]}`);
          expect(div.querySelector(".dcx-pen .dcx-b").textContent).toMatch(/^(과태료|벌금|확인필요)$/);
        }
      }
    }
  }
  expect(visits).toBe(32);
  act(() => root.unmount());
});

test("선임 → 선임신고 — 30일 만료일(또는 실제 선임일)부터 14일 이어서", () => {
  setWide(true);
  const { div, root } = mountCalc();
  setVal(baseInput(div), "2026-12-01");
  expect(resDate(div)).toBe("2026. 12. 31.(목)");
  const ch = () => div.querySelector(".dcx-chain");
  expect(ch().textContent).toContain("이어서 소방안전관리자·보조자 선임신고");
  expect(ch().textContent).toContain("만료일 12. 31.(목)에 선임한 것으로 보아 산정");
  expect(ch().querySelector(".dcx-res-date b").textContent).toBe("2027. 1. 14.(목)");
  expect(div.querySelector(".dcx-cell.dl2").textContent).toContain("신고");
  setVal(ch().querySelector('input[type="date"]'), "2026-12-20"); // +14 = 1. 3.(일) → 1. 4.(월)
  expect(ch().querySelector(".dcx-res-date b").textContent).toBe("2027. 1. 4.(월)");
  expect(div.querySelector(".dcx-cell.sel").textContent).toContain("선임");
  expect(ch().querySelector(".dcx-warn")).toBeNull();
  expect(resDate(div)).toBe("2026. 12. 31.(목)"); // 선임 기한은 그대로
  // 달력에서 선임일 고르기
  click(btn(div.querySelector(".dcx-pick"), "선임일"));
  const cell = [...div.querySelectorAll(".dcx-cell")].find((x) => (x.getAttribute("aria-label") || "").startsWith("2027. 1. 5."));
  click(cell);
  expect(ch().querySelector(".dcx-warn").textContent).toContain("선임 기한 2026. 12. 31.(목) 경과");
  expect(ch().querySelector(".dcx-res-date b").textContent).toBe("2027. 1. 19.(화)");
  // 선임신고 화면으로 — 선임일이 기준일로
  click(btn(ch(), "선임신고 기한 산정"));
  expect(div.querySelector(".dcx-res-k span").textContent).toBe("소방안전관리자·보조자 선임신고 기한");
  expect(baseInput(div).value).toBe("2027-01-05");
  expect(resDate(div)).toBe("2027. 1. 19.(화)");
  expect(div.querySelector(".dcx-chain")).toBeNull();
  // 위험물안전관리자 재선임 → 선임신고
  pick(step(div, "분야"), "위험물 안전관리");
  expect(step(div, "기준일").querySelector(".dcx-opt.on b").textContent).toBe("근무 종료일");
  expect(ch().textContent).toContain("이어서 위험물안전관리자 선임신고");
  act(() => root.unmount());
});

test("과태료 지연기간 분야 — 만료일·이행일만 넣으면 바로 계산", () => {
  setWide(true);
  const { div, root } = mountCalc();
  pick(step(div, "분야"), "과태료 지연기간");
  const types = choices(step(div, "유형"));
  expect(types.length).toBe(12);
  expect(types).toContain("자체점검 결과 보고");
  pick(step(div, "유형"), "자체점검 결과 보고");
  expect(div.querySelector(".dcx-wait").textContent).toBe("만료일 입력 시 달력·지연일수·과태료 표시"); // (v2.84.0)
  expect(step(div, "이행")).toBeUndefined();
  setVal(baseInput(div), "2027-02-05");
  expect(div.querySelector(".dcx-kpi")).toBeNull();
  setVal(step(div, "이행").querySelector('input[type="date"]'), "2027-02-20");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("100만원");
  expect(div.querySelector(".dcx-tier tr.on").textContent).toContain("10일 이상 1개월 미만");
  expect(div.querySelectorAll(".dcx-cell.late").length).toBe(14);
  expect(div.querySelector(".dcx-cell.dl").textContent).toContain("만료");
  // 달력에서 이행일(기본) 고르기
  const cell = [...div.querySelectorAll(".dcx-cell")].find((x) => (x.getAttribute("aria-label") || "").startsWith("2027. 2. 10."));
  click(cell);
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("50만원");
  // 기한부터 계산 → 그 업무로
  click(btn(div.querySelector(".dcx-pen"), "기한 산정"));
  expect(chosen(step(div, "분야"))).toBe("자체점검");
  expect(div.querySelector(".dcx-res-k span").textContent).toContain("자체점검 결과 보고");
  act(() => root.unmount());
});

test("공휴일 10년치 — 2028년 이후는 예정일 안내, 바닥글에 범위", () => {
  const { div, root } = mountCalc();
  expect(div.querySelector(".dc-foot").textContent).toContain("공휴일: 2026·2027년 확정, 2028~2035년 예정(법정 규칙 산정·임시공휴일 미반영)");
  setVal(baseInput(div), "2026-12-01");
  expect(div.querySelector(".dcx-res-note")).toBeNull();
  setVal(baseInput(div), "2028-09-08"); // +30 = 10. 8.(일) → 10. 9.(월) 한글날 → 10. 10.(화)
  expect(resDate(div)).toBe("2028. 10. 10.(화)");
  expect(div.querySelector(".dcx-res-note").textContent).toContain("2028년 공휴일은 법정 규칙으로 산정한 예정일");
  const cell = [...div.querySelectorAll(".dcx-cell")].find((x) => (x.getAttribute("aria-label") || "").startsWith("2028. 10. 9."));
  expect(cell.getAttribute("aria-label")).toContain("한글날(예정)");
  act(() => root.unmount());
});

test("초기화 단추는 화면 안에 없음 — 맨 위 「보조 계산기」 탭 줄에서 지우면 다시 그려 처음 상태(기준일 비움)", () => {
  let { div, root } = mountCalc();
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "점검 결과 보고");
  setVal(baseInput(div), "2027-01-15");
  setVal(div.querySelector('.dcx-pen input[type="date"]'), "2027-02-20");
  expect(div.querySelector(".dcx-kpi.amt")).not.toBeNull();
  expect(div.querySelector(".dcx-reset")).toBeNull();
  expect([...div.querySelectorAll("button")].some((x) => /초기화/.test(x.textContent))).toBe(false);
  act(() => root.unmount());
  ({ div, root } = mount(<DateCalc />)); // 탭 초기화 = 화면을 새로 그림
  // (v2.86.1) 처음 열 때와 같은 빈 상태 — 분야만 보이고 아무것도 고르지 않음
  expect(sel(step(div, "분야")).value).toBe("");
  expect(step(div, "업무")).toBeUndefined();
  expect(step(div, "날짜")).toBeUndefined(); // (v2.84.0) 기준일도 비움 → 달력·결과 숨김
  expect(div.querySelector(".dcx-kpi")).toBeNull();
  expect(div.querySelector(".dcx-cal")).toBeNull();
  expect(div.querySelector(".dcx-wait").textContent).toBe("분야 선택 시 다음 단계 표시");
  act(() => root.unmount());
});

test("관련 해석례·판례 — 산정 과정·근거 안에서 강조 표시", () => {
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "선임신고");
  setVal(baseInput(div), "2027-01-15");
  click(div.querySelector(".dcx-more"));
  const f = div.querySelector(".dcx-detail .dcx-fold.hl");
  expect(f).not.toBeNull();
  expect(f.querySelector("summary b").textContent).toBe("관련 해석례·판례");
  expect(f.querySelector("summary .dcx-cnt").textContent).toMatch(/^\d+건$/);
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

// (v2.85.0) 주인 검토의견 반영 화면
test("(v2.85.0) 실무교육 — 법정 기한 + 처분 기준일(달의 말일), 안내 문구", () => {
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "실무교육·감독자 교육");
  expect([...step(div, "구분").querySelectorAll(".dcx-opt b")].map((x) => x.textContent)).toEqual(["소방안전관리자", "소방안전관리보조자", "업무대행 감독자"]);
  setVal(baseInput(div), "2026-12-15");
  expect(resDate(div)).toBe("2027. 6. 15.(화)");
  const x = div.querySelector(".dcx-res-x");
  expect(x.textContent).toContain("처분 기준일");
  expect(x.textContent).toContain("2027. 6. 30.(수)");
  expect(div.querySelector(".dcx-guide").textContent).toContain("이수기한이 속한 달의 말일까지 미이수");
  expect(div.querySelector(".dcx-cell.dl2").textContent).toContain("처분");
  click(step(div, "구분").querySelectorAll(".dcx-opt")[2]); // 업무대행 감독자 — 처분 기준일 없음
  expect(div.querySelector(".dcx-res-x")).toBeNull();
  act(() => root.unmount());
});

test("(v2.85.0) 양수·경매 등 — 선임 안내 수령일도 넣으면 따로 산정, 서면 안내 문구", () => {
  const { div, root } = mountCalc();
  expect(step(div, "안내")).toBeUndefined(); // 기준일 넣기 전에는 없음
  setVal(baseInput(div), "2026-12-01");
  const alt = step(div, "안내").querySelector('input[type="date"]');
  setVal(alt, "2026-12-10");
  expect(div.querySelector(".dcx-res-x").textContent).toContain("선임 안내 수령일 기준");
  expect(div.querySelector(".dcx-res-x").textContent).toContain("2027. 1. 11.(월)"); // 12.10. 다음 날부터 30일 = 1.9.(토) → 1.11.(월)
  expect(div.querySelector(".dcx-guide").textContent).toContain("선임 안내는 서면만 인정");
  click(step(div, "기준일").querySelectorAll(".dcx-opt")[1]); // 다른 묶음 — 안내 수령일 칸 없음
  expect(step(div, "안내")).toBeUndefined();
  act(() => root.unmount());
});

test("(v2.85.0) 선임 연기 — 연기기한 3일(확인필요) → 이어서 선임신고 14일", () => {
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "선임 연기");
  setVal(baseInput(div), "2027-05-31");
  expect(resDate(div)).toBe("2027. 6. 3.(목)");
  expect(div.querySelector(".dcx-res").textContent).toContain("확인필요");
  expect(div.querySelector(".dcx-guide").textContent).toContain("2급·3급만");
  expect(div.querySelector(".dcx-pen").textContent).toContain("제재 조항 미기재");
  expect(div.querySelector(".dcx-chain .dcx-res-date b").textContent).toBe("2027. 6. 17.(목)");
  act(() => root.unmount());
});

test("(v2.86.0) 선택지 5개 이상만 펼치는 목록 — 분야 7개·과태료 지연 유형은 목록, 업무·기준일·구분은 칩·카드", () => {
  const { div, root } = mountCalc();
  expect(sel(step(div, "분야"))).not.toBeNull();
  pick(step(div, "분야"), "과태료 지연기간");
  const types = choices(step(div, "유형"));
  expect(types.length).toBeGreaterThanOrEqual(5);
  expect(sel(step(div, "유형"))).not.toBeNull();
  pick(step(div, "분야"), "자체점검");
  expect(sel(step(div, "업무"))).toBeNull();
  expect(chosen(step(div, "분야"))).toBe("자체점검");
  act(() => root.unmount());
});

test("(v2.85.2) 선임 연기 — 연기기한 말일이 일요일이어도 연장 없음(운영기준 예시2), 선임신고는 민법 방식", () => {
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "선임 연기");
  setVal(baseInput(div), "2026-04-16");
  expect(resDate(div)).toBe("2026. 4. 19.(일)");
  expect(div.querySelector(".dcx-guide").textContent).toContain("연장하지 않음");
  expect(div.querySelector(".dcx-chain .dcx-res-date b").textContent).toBe("2026. 5. 4.(월)");
  act(() => root.unmount());
});

test("(v2.85.0) 선임신고 — 지연 과태료 + 성명 등 게시 과태료 별도 한 줄 · 도달주의", () => {
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "선임신고");
  setVal(baseInput(div), "2026-12-18");
  const pen = div.querySelector(".dcx-pen");
  expect(pen.querySelector(".dcx-tier")).not.toBeNull();
  expect(pen.textContent).toContain("별도");
  expect(pen.textContent).toContain("1차 50 · 2차 100 · 3차 이상 200만원");
  expect(div.querySelector(".dcx-guide").textContent).toContain("도달주의");
  act(() => root.unmount());
});

test("(v2.85.0) 하자보수 — 관련 행정처분 접기, 지급보증 과태료 연결 없음 · 점검인력 배치통보 과태료 미표시", () => {
  const { div, root } = mountCalc();
  pick(step(div, "분야"), "공사업·관리업");
  pick(step(div, "업무"), "공사·감리");
  click([...step(div, "구분").querySelectorAll(".dcx-opt")].find((x) => x.textContent.includes("하자보수")));
  setVal(baseInput(div), "2027-01-15");
  click(div.querySelector(".dcx-more"));
  const det = div.querySelector(".dcx-detail");
  expect(det.textContent).toContain("관련 행정처분");
  expect(det.textContent).toContain("영업정지 1개월");
  expect(det.textContent).not.toContain("지급보증");
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "점검 결과 보고");
  click([...step(div, "구분").querySelectorAll(".dcx-opt")].find((x) => x.textContent.includes("배치상황")));
  expect(div.querySelector(".dcx-pen").textContent).toContain("예고안 미공포");
  expect(div.querySelector(".dcx-pen").textContent).not.toContain("300만원");
  act(() => root.unmount());
});

test("(v2.86.1) 처음엔 아무것도 고르지 않은 채 시작 — 고른 만큼만 다음 단계", () => {
  const { div, root } = mount(<DateCalc />);
  const wait = () => div.querySelector(".dcx-wait").textContent;
  // 분야: 펼치는 목록, 빈 값 + 「분야 선택」 안내 항목(고를 수 없음)
  const f = sel(step(div, "분야"));
  expect(f.value).toBe("");
  expect(f.options[0].textContent).toBe("분야 선택");
  expect(f.options[0].disabled).toBe(true);
  expect(choices(step(div, "분야")).length).toBe(7);
  expect(step(div, "업무")).toBeUndefined();
  expect(step(div, "날짜")).toBeUndefined();
  expect(div.querySelector(".dcx-cal")).toBeNull();
  expect(wait()).toBe("분야 선택 시 다음 단계 표시");
  // 분야 → 업무 칩(아무것도 안 눌림)
  choose(step(div, "분야"), "소방안전관리자");
  expect(step(div, "업무").querySelector("button.on")).toBeNull();
  expect(step(div, "대상")).toBeUndefined();
  expect(wait()).toBe("업무 선택 시 다음 단계 표시");
  // 업무 → 대상(아무것도 안 눌림)
  choose(step(div, "업무"), "선임·재선임");
  expect(step(div, "대상").querySelector("button.on")).toBeNull();
  expect(step(div, "기준일")).toBeUndefined();
  expect(step(div, "날짜")).toBeUndefined();
  expect(wait()).toBe("대상 선택 시 다음 단계 표시");
  // 대상 → 기준일 카드(아무것도 안 눌림)
  click(btn(step(div, "대상"), "소방안전관리자"));
  expect(step(div, "기준일").querySelector(".dcx-opt.on")).toBeNull();
  expect(step(div, "날짜")).toBeUndefined();
  expect(wait()).toBe("기준일 선택 시 다음 단계 표시");
  // 기준일 카드 → 날짜 칸(비어 있음)
  click(step(div, "기준일").querySelectorAll(".dcx-opt")[2]);
  expect(baseInput(div).value).toBe("");
  expect(wait()).toBe("해임일 입력 시 달력·만료일 산정 결과 표시");
  setVal(baseInput(div), "2027-01-15");
  expect(div.querySelector(".dcx-cal")).not.toBeNull();
  // 대상·구분이 없는 업무 — 업무만 고르면 바로 날짜 칸
  choose(step(div, "분야"), "공사업·관리업");
  expect(step(div, "업무").querySelector("button.on")).toBeNull();
  expect(step(div, "날짜")).toBeUndefined();
  click(step(div, "업무").querySelector("button")); // 공사업 신고 3건 — 30일·같은 과태료라 한 묶음
  expect(step(div, "구분")).toBeUndefined();
  expect(step(div, "날짜")).not.toBeUndefined();
  // 과태료 지연 유형 — 펼치는 목록, 빈 값으로 시작
  choose(step(div, "분야"), "과태료 지연기간");
  expect(sel(step(div, "유형")).value).toBe("");
  expect(step(div, "날짜")).toBeUndefined();
  expect(wait()).toBe("유형 선택 시 다음 단계 표시");
  act(() => root.unmount());
});
