// (v2.82.0) 민원 날짜계산기 — 달력 중심 화면: 달력 · 분야/업무/기준일 선택 · 자동 결과 · 상세 펼침 · 결과 아래 과태료 · 계산 원칙(표·도구)
// (v2.83.0) 분야 칩 줄바꿈 · 같은 일수·제재는 한 묶음 · 선임 → 선임신고 이어서 · 과태료 지연기간 분야
// (v2.38.31) 이어지는 단계 한 화면 — 기준일 + 단계마다 실제 날짜(선임일·신고일 …), 소방안전관리자는 확인필요 표시 없음
// (v2.38.30) 단순 판정기 — 업무 → (계산이 다를 때만 구분) → 기준일 → 결과(만료일·산정 내역) → 실제 날짜 판정 → 보기 전용 달력
import { createRoot } from "react-dom/client";
import { act } from "react";
import DateCalc from "./DateCalc";
import Tools from "./Tools";
import DATA from "../law/data/dateCalcData.json";
import HOL from "../law/data/holidaysKR.json";
import { makeCalendar, calcItem } from "../law/dateCalc";
import { curatedItems, taskList, sanctionInfo, calcKey, lateKey, NO_SANCTION, verdict } from "../law/dateCalcView";

// (v2.38.43) 결과서 — PDF 그리기는 빼고 결과서 내용(rep)만 받아 확인
jest.mock("../lib/calcPdf", () => ({
  makeCalcPdf: jest.fn((rep) => {
    global.__calcRep = rep;
    return Promise.resolve("B");
  }),
  calcFileName: () => "x.pdf",
}));
jest.mock("../lib/download", () => ({ ...jest.requireActual("../lib/download"), saveBlob: jest.fn() }));

const CAL = makeCalendar(HOL);
const BY = Object.fromEntries(curatedItems(DATA.items).map((i) => [i.id, i]));
/** 엔진 만료일(YYYY-MM-DD) */
const dl = (id, base) => calcItem(BY[id], { base }, CAL).deadline;
const WDK = ["일", "월", "화", "수", "목", "금", "토"];
const dotOf = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${y}. ${m}. ${d}.(${WDK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
};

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
// (v2.86.0) 선택지 5개 이상은 펼치는 목록, 4개 이하는 칩 — 어느 쪽이든 글자로 고름
// (v2.38.33) 펼치는 목록은 휴대폰 기본 선택 창(select)이 아니라 앱 안 목록(.dcx-dd)
const sel = (st) => st.querySelector(".dcx-dd");
const ddOpen = (st) => {
  if (!sel(st).querySelector(".dcx-dd-list")) click(sel(st).querySelector(".dcx-dd-btn"));
  return [...sel(st).querySelectorAll(".dcx-dd-list button")];
};
const choose = (st, text) => {
  if (!sel(st)) return click(btn(st, text));
  click(ddOpen(st).find((x) => x.textContent.includes(text)));
};
const chosen = (st) => (sel(st) ? sel(st).querySelector(".dcx-dd-btn span").textContent : st.querySelector("button.on").textContent);
const choices = (st) => {
  if (!sel(st)) return [...st.querySelectorAll("button")].map((x) => x.textContent);
  const wasOpen = !!sel(st).querySelector(".dcx-dd-list");
  const out = ddOpen(st).map((x) => x.textContent);
  if (!wasOpen) click(sel(st).querySelector(".dcx-dd-btn"));
  return out;
};
const step = (div, k) => [...div.querySelectorAll(".dcx-step")].find((x) => x.querySelector(".dcx-step-k").textContent === k);
// (v2.86.1) 처음엔 아무것도 고르지 않은 채 시작 — 아래 시험들은 고른 뒤 비어 있는 단계(업무·대상·기준일·구분)를 첫 항목으로 채워 이어 감
const empty = (st) => (sel(st) ? sel(st).querySelector(".dcx-dd-btn").classList.contains("blank") : !st.querySelector("button.on"));
const fillFirst = (div) => {
  for (let i = 0; i < 6; i++) {
    const st = ["업무", "구분"].map((k) => step(div, k)).find((x) => x && empty(x));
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
const baseInput = (div) => step(div, "날짜").querySelector('input.di-in');
const resDate = (div) => div.querySelector(".dcx-res-date b").textContent;
const setWide = (on) => {
  window.matchMedia = on ? () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) : undefined;
};
afterEach(() => setWide(false));
/** 소방안전관리자 › 선임·재선임까지 고른 화면 */
const mountCalc = () => {
  const r = mount(<DateCalc />);
  pick(step(r.div, "분야"), "소방안전관리자");
  return r;
};

/** 날짜 칸(기준일·선임일·신고일 …) */
const dateIn = (div, label) => div.querySelector(`.dcx-pickers input[aria-label="${label}"]`);
const res = (div) => [...div.querySelectorAll(".dcx-res")];
const resTitle = (div, k = 0) => res(div)[k].querySelector(".dcx-res-k span").textContent;
const resDateK = (div, k) => res(div)[k].querySelector(".dcx-res-date b").textContent;
const judges = (div) => [...div.querySelectorAll(".dcx-judge")];
const verdictText = (div, k = 0) => judges(div)[k].querySelector(".dcx-verdict").textContent;

test("첫 화면 — 업무만 고르면 기준일 + 단계 날짜 칸, 결과(만료일·산정 내역)가 달력 위", () => {
  const { div, root } = mountCalc();
  expect(div.querySelector(".dc-top-warn").textContent).toContain("법적 근거로 절대 사용하지 마세요");
  expect(choices(step(div, "분야"))).toEqual(["소방안전관리자", "자체점검", "소방훈련·안전진단", "위험물 안전관리", "공사업·관리업", "다중이용업"]);
  expect(choices(step(div, "업무"))).toEqual(["선임·선임신고", "선임기간 지정 통보", "실무교육·감독자 교육"]);
  expect(chosen(step(div, "업무"))).toBe("선임·선임신고");
  expect([...step(div, "구분").querySelectorAll(".dcx-opt")].map((x) => x.textContent)).toEqual(["선임(30일)30일 → 14일", "선임 연기 후 선임(3일)3일 → 14일"]);
  expect(step(div, "대상")).toBeUndefined();
  expect(step(div, "안내")).toBeUndefined();
  // 날짜 칸 3개 — 기준일·선임일·신고일
  expect([...div.querySelectorAll(".dcx-pickers input.di-in")].map((x) => x.getAttribute("aria-label"))).toEqual(["기준일", "선임일", "신고일"]);
  expect(div.querySelector(".dcx-wait").textContent).toBe("기준일 입력 시 만료일·산정 내역 표시");
  expect(div.querySelector(".dcx-cal")).toBeNull();
  setVal(baseInput(div), "2026-12-01");
  const main = div.querySelector(".dcx-main");
  expect([...main.children].map((x) => x.className.split(" ")[0])).toEqual(["dcx-pickers", "dcx-stages", "dcx-cal", "cs-bar"]); // 고르기 → 결과 → 달력 → 결과서(v2.38.43)
  expect([...main.querySelectorAll(".cs-bar button")].map((b) => b.disabled)).toEqual([false, false, false]);
  expect(main.querySelector(".cs-bar").textContent).toContain("민원 처리기한 산정 결과서");
  // 기준일만 — 선임 만료일만
  expect(res(div).length).toBe(1);
  expect(resTitle(div)).toBe("선임 만료일");
  expect(resDate(div)).toBe("2026. 12. 31.(목)");
  expect(div.querySelector(".dcx-stages .dcx-wait").textContent).toBe("선임일 입력 시 선임신고 만료일 표시");
  expect(div.querySelector(".dcx-res .dcx-calc .dcx-calc-h").textContent).toBe("산정 내역");
  expect(judges(div).length).toBe(0);
  expect(div.textContent).not.toContain("만원");
  expect(div.textContent).not.toMatch(/HW-0\d\d|SB-0\d\d|선임 안내 수령일/);
  act(() => root.unmount());
});

test("묶음 — 한 칸(단계) 안은 계산과 늦었을 때 제재가 같음, 44건 모두 들어감", () => {
  const list = curatedItems(DATA.items);
  const tasks = taskList(list);
  const sanc = Object.fromEntries(list.map((i) => [i.id, sanctionInfo(i, DATA.items, DATA.fines)]));
  const seen = new Set();
  let groups = 0;
  let stages = 0;
  const bases = ["2026-12-18", "2027-01-29", "2027-02-26", "2027-09-14", "2028-09-08", "2029-12-31"];
  for (const t of tasks)
    for (const g of t.groups) {
      groups += 1;
      for (const s of g.stages) {
        stages += 1;
        s.cases.forEach((c) => seen.add(c.id));
        expect(new Set(s.cases.map((c) => calcKey(c.item))).size).toBe(1);
        const keys = new Set(s.cases.filter((c) => sanc[c.id].kind).map((c) => lateKey(sanc[c.id])));
        expect(keys.size).toBeLessThanOrEqual(1);
        s.cases.filter((c) => !sanc[c.id].kind).forEach((c) => expect(NO_SANCTION.has(c.id)).toBe(true));
        for (const base of bases) expect(new Set(s.cases.map((c) => calcItem(c.item, { base }, CAL).deadline)).size).toBe(1);
      }
    }
  expect([...seen].sort()).toEqual(list.map((i) => i.id).sort()); // 44건 모두
  expect(seen.size).toBe(44);
  expect(groups).toBe(24);
  expect(stages).toBe(31);
});

test("회귀 — 화면 결과는 근거 데이터 항목을 그대로 계산한 만료일과 같음(44건 × 여러 날)", () => {
  const raw = new Map(DATA.items.map((i) => [i.id, i]));
  for (const i of curatedItems(DATA.items))
    for (const base of ["2026-12-18", "2027-05-31", "2028-02-29", "2030-12-31"]) expect(calcItem(i, { base }, CAL).deadline).toEqual(calcItem(raw.get(i.id), { base }, CAL).deadline);
  expect(dl("HW-071", "2026-12-18")).toBe("2027-01-04");
  expect(dl("HW-075", "2026-12-18")).toBe("2027-01-04");
  expect(dl("SB-044", "2027-01-15")).toBe("2027-02-05");
  expect(dl("HW-058", "2026-12-01")).toBe("2026-12-31");
  expect(dl("HW-069", "2028-09-08")).toBe("2028-10-10");
  expect(dl("HW-088", "2026-12-15")).toBe("2027-06-15");
  expect(dl("HW-065D", "2027-05-31")).toBe("2027-06-03");
  expect(dl("HW-065D", "2026-04-16")).toBe("2026-04-19");
});

test("선임 → 선임신고 한 화면 — 선임일을 넣으면 신고 만료일, 신고일까지 넣으면 두 단계 모두 판정", () => {
  setWide(true);
  const { div, root } = mountCalc();
  setVal(baseInput(div), "2026-12-01");
  setVal(dateIn(div, "선임일"), "2026-12-20");
  expect(res(div).length).toBe(2);
  expect(resTitle(div, 1)).toBe("선임신고 만료일");
  expect(resDateK(div, 1)).toBe("2027. 1. 4.(월)"); // 12. 20. + 14 = 1. 3.(일) → 1. 4.(월)
  expect(res(div)[1].querySelector(".dcx-res-meta").textContent).toContain("선임일 2026. 12. 20.(일) 기준");
  expect(res(div)[1].querySelector(".dcx-res-line").textContent).toContain("말일 휴일로");
  expect(verdictText(div, 0)).toContain("적합 — 기한 내");
  expect(div.querySelector(".dcx-cell.dl2").textContent).toContain("만료");
  expect(div.querySelector(".dcx-stages .dcx-wait")).toBeNull();
  // 신고일 — 넘기면 지연 과태료
  setVal(dateIn(div, "신고일"), "2027-02-10");
  expect(judges(div).length).toBe(2);
  expect(verdictText(div, 1)).toContain("기한 경과 37일");
  expect(judges(div)[1].querySelector(".dcx-kpi.amt b").textContent).toBe("100만원");
  expect(judges(div)[1].querySelector(".dcx-tier tr.on").textContent).toContain("1개월 이상 3개월 미만");
  expect(div.querySelectorAll(".dcx-cell.over").length).toBeGreaterThan(0);
  expect(div.querySelector(".dcx-pickers").textContent).toContain("우편은 도달일 기준");
  // 선임도 넘기면 — 벌금, 신고 만료일은 실제 선임일부터
  setVal(dateIn(div, "선임일"), "2027-01-05");
  expect(verdictText(div, 0)).toContain("기한 경과 5일");
  expect(verdictText(div, 0)).toContain("벌금 대상");
  expect(judges(div)[0].querySelector(".dcx-pen-big").textContent).toBe("벌금 — 300만원 이하 벌금");
  expect(judges(div)[0].textContent).toContain("화재예방법 제50조제3항제3호");
  expect(judges(div)[0].textContent).toContain("자료에 제재 조항 없음"); // 유예 후 사용개시 등 3건
  expect(resDateK(div, 1)).toBe("2027. 1. 19.(화)");
  // 선임일을 지우면 신고 단계는 사라짐 — 기준일만이면 만료일만
  click(btn(dateIn(div, "선임일").closest(".dcx-df"), "지우기"));
  expect(res(div).length).toBe(1);
  expect(judges(div).length).toBe(0);
  act(() => root.unmount());
});

test("소방안전관리자 — 확인필요 표시·문구 없음(근거 접기까지)", () => {
  const { div, root } = mountCalc();
  for (const [gi, base] of [
    [0, "2027-01-15"],
    [1, "2026-04-16"],
  ]) {
    click(step(div, "구분").querySelectorAll(".dcx-opt")[gi]);
    setVal(baseInput(div), base);
    setVal(dateIn(div, "선임일"), "2027-03-02");
    setVal(dateIn(div, "신고일"), "2027-05-02");
    div.querySelectorAll(".dcx-more").forEach((b) => click(b));
    div.querySelectorAll("details").forEach((d) => (d.open = true));
    const txt = div.querySelector(".dcx-main").textContent;
    expect(txt).not.toMatch(/확인\s?필요/);
    expect(div.querySelector(".dcx-b.need")).toBeNull();
  }
  for (const k of ["선임기간 지정 통보", "실무교육·감독자 교육"]) {
    pick(step(div, "업무"), k);
    setVal(baseInput(div), "2027-01-15");
    setVal(div.querySelectorAll(".dcx-pickers input.di-in")[1], "2028-12-29");
    div.querySelectorAll(".dcx-more").forEach((b) => click(b));
    expect(div.querySelector(".dcx-main").textContent.split("관련 해석례")[0]).not.toMatch(/확인\s?필요/);
  }
  // 다른 분야는 그대로
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "결과 보고·이행");
  click(step(div, "구분").querySelectorAll(".dcx-opt")[0]);
  setVal(baseInput(div), "2027-01-15");
  setVal(dateIn(div, "보고일"), "2027-02-01");
  expect(res(div)[1].querySelector(".dcx-b.need").textContent).toBe("확인필요");
  act(() => root.unmount());
});

test("자체점검 — 결과 보고 → 이행 완료 → 이행완료 보고가 이어서, 넘긴 날은 적색", () => {
  setWide(true);
  const { div, root } = mountCalc();
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "결과 보고·이행");
  expect(chosen(step(div, "구분"))).toContain("수리·정비(10일)");
  expect([...div.querySelectorAll(".dcx-pickers input.di-in")].map((x) => x.getAttribute("aria-label"))).toEqual(["기준일", "보고일", "이행 완료일", "완료 보고일"]);
  setVal(baseInput(div), "2027-01-15");
  expect(resDate(div)).toBe("2027. 2. 5.(금)");
  expect(resTitle(div)).toBe("결과 보고 만료일");
  expect(div.querySelector(".dcx-kpi")).toBeNull();
  setVal(dateIn(div, "보고일"), "2027-02-05");
  expect(verdictText(div)).toContain("만료일 당일");
  setVal(dateIn(div, "보고일"), "2027-02-20");
  expect(verdictText(div)).toContain("기한 경과 15일");
  expect(judges(div)[0].querySelector(".dcx-kpi.amt b").textContent).toBe("100만원");
  expect(div.querySelectorAll(".dcx-cell.over").length).toBe(14); // 2/6~2/19
  expect(div.querySelector(".dcx-cell.act:not(.ok)").textContent).toContain("보고");
  expect(div.querySelector(".dcx-sw.over")).not.toBeNull();
  // 이행계획 완료 — 보고일부터 10일
  expect(resTitle(div, 1)).toBe("이행계획 완료 만료일");
  const d2 = dl("SB-046", "2027-02-20");
  expect(resDateK(div, 1)).toBe(dotOf(d2));
  setVal(dateIn(div, "이행 완료일"), "2027-03-01");
  expect(resTitle(div, 2)).toBe("이행완료 보고 만료일");
  expect(resDateK(div, 2)).toBe(dotOf(dl("SB-048", "2027-03-01")));
  // 철거·교체 — 20일
  click(step(div, "구분").querySelectorAll(".dcx-opt")[1]);
  expect(dateIn(div, "보고일").value).toBe(""); // 구분을 바꾸면 실제 날짜는 비움
  setVal(dateIn(div, "보고일"), "2027-02-20");
  expect(resDateK(div, 1)).toBe(dotOf(dl("SB-047", "2027-02-20")));
  act(() => root.unmount());
});

test("달력은 보기 전용 — 날짜를 눌러도 기준일·만료일이 바뀌지 않음", () => {
  const { div, root } = mountCalc();
  setVal(baseInput(div), "2026-12-01");
  expect(div.querySelectorAll(".dcx-grid button").length).toBe(0);
  expect(div.querySelector(".dcx-pick")).toBeNull();
  const cell = [...div.querySelectorAll(".dcx-cell")].find((x) => (x.getAttribute("aria-label") || "").startsWith("2026. 12. 10."));
  click(cell);
  expect(baseInput(div).value).toBe("2026-12-01");
  expect(resDate(div)).toBe("2026. 12. 31.(목)");
  act(() => root.unmount());
});

test("모든 업무·구분 — 결과·근거에 계산 기호 없음, 실제 날짜를 넘기면 제재 표시", () => {
  const { div, root } = mountCalc();
  let visits = 0;
  for (const t of choices(step(div, "분야"))) {
    pick(step(div, "분야"), t);
    const tasks = [...step(div, "업무").querySelectorAll("button")].map((x) => x.textContent);
    for (const k of tasks) {
      click([...step(div, "업무").querySelectorAll("button")].find((x) => x.textContent === k));
      const n = step(div, "구분") ? step(div, "구분").querySelectorAll(".dcx-opt").length : 1;
      for (let j = 0; j < n; j++) {
        if (step(div, "구분")) click(step(div, "구분").querySelectorAll(".dcx-opt")[j]);
        setVal(baseInput(div), "2027-03-02");
        const ins = [...div.querySelectorAll(".dcx-pickers input.di-in")].slice(1);
        ins.forEach((x, i) => setVal(div.querySelectorAll(".dcx-pickers input.di-in")[i + 1], `${2028 + i}-12-2${i}`)); // 모두 넘김
        expect(res(div).length).toBe(ins.length);
        visits += 1;
        judges(div).forEach((jx, i) => {
          expect(jx.querySelector(".dcx-verdict").className).toContain("late");
          expect(/과태료|벌금|제재 조항|예고안/.test(jx.textContent)).toBe(true);
        });
        div.querySelectorAll(".dcx-more").forEach((b) => click(b));
        const txt = div.querySelector(".dcx-stages").textContent.split("관련 해석례")[0];
        if (/\bP\d+\b|\bMB\b|§|\d{4}-\d{2}-\d{2}/.test(txt)) throw new Error(`${k}: ${txt.match(/.{0,40}(\bP\d+\b|\bMB\b|§|\d{4}-\d{2}-\d{2}).{0,40}/)[0]}`);
      }
    }
  }
  expect(visits).toBe(24);
  act(() => root.unmount());
});

test("휴대폰 폭 — 달력 한 달씩, 월 전환 버튼", () => {
  const { div, root } = mountCalc();
  setVal(baseInput(div), "2026-12-18");
  expect(div.querySelectorAll(".dcx-month").length).toBe(1);
  const sw = [...div.querySelectorAll(".dcx-mswitch button")];
  expect(sw.map((x) => x.textContent)).toEqual(["12월기준", "1월만료"]);
  expect(sw[1].className).toBe("on"); // 만료일 달을 보여 줌
  click(sw[0]);
  expect(div.querySelector(".dcx-cell.base")).not.toBeNull();
  act(() => root.unmount());
});

test("계산 원칙 — 비교표·비교 도구·지연기간 원칙, 유형을 누르면 그 업무로", () => {
  const { div, root } = mountCalc();
  const tabs = () => [...div.querySelectorAll(".dc-tabs button")].map((x) => `${x.textContent}${x.className === "on" ? "*" : ""}`);
  click(btn(div.querySelector(".dc-tabs"), "계산 원칙"));
  expect(tabs()).toEqual(["기한 산정", "계산 원칙*"]);
  const head = [...div.querySelectorAll(".dcx-mtable thead th")].map((x) => x.textContent);
  expect(head.slice(1).map((x) => x.split(/대부분|자체|권익|행정/)[0])).toEqual(["민법 방식", "근무일 계산", "초일 산입", "민원 처리기간"]);
  expect([...div.querySelectorAll(".dcx-cmp tr")].length).toBe(3);
  // (v2.38.32) 과태료 지연기간 유형 12개 바로가기는 뺌 — 원칙 표만
  expect(div.querySelectorAll(".dcx-dbtn").length).toBe(0);
  expect(div.querySelector(".dcx-dlist")).toBeNull();
  expect(div.querySelector(".dcx-rtable")).not.toBeNull();
  click(btn(div.querySelector(".dc-tabs"), "기한 산정"));
  pick(step(div, "분야"), "위험물 안전관리");
  pick(step(div, "업무"), "안전관리자 선임·선임신고");
  expect(choices(step(div, "업무"))).toEqual(["안전관리자 선임·선임신고", "정기점검·지위승계·용도폐지"]);
  expect([...div.querySelectorAll(".dcx-pickers input.di-in")].map((x) => x.getAttribute("aria-label"))).toEqual(["기준일", "선임일", "신고일"]);
  setVal(baseInput(div), "2026-12-01");
  setVal(dateIn(div, "선임일"), "2026-12-25");
  expect(resDateK(div, 1)).toBe("2027. 1. 8.(금)");
  setVal(dateIn(div, "신고일"), "2027-02-10");
  expect(judges(div)[1].querySelector(".dcx-kpi.amt b").textContent).toBe("350만원");
  act(() => root.unmount());
});

test("공휴일 10년치 — 2028년 이후는 예정일 안내, 바닥글에 범위", () => {
  const { div, root } = mountCalc();
  expect(div.querySelector(".dc-foot").textContent).toContain("공휴일: 2026·2027년 확정, 2028~2035년 예정(법정 규칙 산정·임시공휴일 미반영)");
  setVal(baseInput(div), "2026-12-01");
  expect(div.querySelector(".dcx-res-note")).toBeNull();
  setVal(baseInput(div), "2028-09-08");
  expect(resDate(div)).toBe("2028. 10. 10.(화)");
  expect(div.querySelector(".dcx-res-note").textContent).toContain("2028년 공휴일은 법정 규칙으로 산정한 예정일");
  const cell = [...div.querySelectorAll(".dcx-cell")].find((x) => (x.getAttribute("aria-label") || "").startsWith("2028. 10. 9."));
  expect(cell.getAttribute("aria-label")).toContain("한글날(예정)");
  act(() => root.unmount());
});

test("초기화 단추는 화면 안에 없음 — 다시 그리면 처음 상태(아무것도 안 고름)", () => {
  let { div, root } = mountCalc();
  setVal(baseInput(div), "2027-01-15");
  setVal(dateIn(div, "선임일"), "2027-02-20");
  expect([...div.querySelectorAll("button")].some((x) => /초기화/.test(x.textContent))).toBe(false);
  act(() => root.unmount());
  ({ div, root } = mount(<DateCalc />));
  expect(chosen(step(div, "분야"))).toBe("분야 선택");
  expect(sel(step(div, "분야")).querySelector(".dcx-dd-btn.blank")).not.toBeNull();
  expect(step(div, "업무")).toBeUndefined();
  expect(step(div, "날짜")).toBeUndefined();
  expect(div.querySelector(".dcx-wait").textContent).toBe("분야 선택 시 다음 단계 표시");
  choose(step(div, "분야"), "소방안전관리자");
  expect(step(div, "업무").querySelector("button.on")).toBeNull();
  expect(div.querySelector(".dcx-wait").textContent).toBe("업무 선택 시 다음 단계 표시");
  choose(step(div, "업무"), "선임·선임신고");
  expect(step(div, "구분").querySelector(".dcx-opt.on")).toBeNull();
  expect(step(div, "날짜")).toBeUndefined();
  expect(div.querySelector(".dcx-wait").textContent).toBe("구분 선택 시 다음 단계 표시");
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

test("실무교육 — 법정 기한 + 처분 기준일(달의 말일), 그 사이 이수는 과태료 아님", () => {
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "실무교육·감독자 교육");
  expect([...step(div, "구분").querySelectorAll(".dcx-opt b")].map((x) => x.textContent)).toEqual(["소방안전관리자 실무교육", "보조자 실무교육(지정된 사람)", "업무대행 감독자 교육"]);
  setVal(baseInput(div), "2026-12-15");
  expect(resDate(div)).toBe("2027. 6. 15.(화)");
  expect(div.querySelector(".dcx-res-x").textContent).toContain("2027. 6. 30.(수)");
  expect(div.querySelector(".dcx-cell.dl2").textContent).toContain("처분");
  setVal(dateIn(div, "이수일"), "2027-06-20");
  expect(judges(div)[0].querySelector(".dcx-verdict").className).toContain("grace");
  expect(verdictText(div)).toContain("과태료·행정처분 대상 아님");
  setVal(dateIn(div, "이수일"), "2027-07-01");
  expect(verdictText(div)).toContain("과태료 대상");
  expect(judges(div)[0].querySelector(".dcx-pen-big").textContent).toContain("과태료 50만원");
  click(step(div, "구분").querySelectorAll(".dcx-opt")[2]);
  expect(div.querySelector(".dcx-res-x")).toBeNull();
  act(() => root.unmount());
});

test("선임 연기 — 연기기한 3일(휴일 미연장) → 선임신고 14일", () => {
  const { div, root } = mountCalc();
  click(step(div, "구분").querySelectorAll(".dcx-opt")[1]);
  setVal(baseInput(div), "2026-04-16");
  expect(resTitle(div)).toBe("선임(연기기한) 만료일");
  expect(resDate(div)).toBe("2026. 4. 19.(일)");
  setVal(dateIn(div, "선임일"), "2026-04-21");
  expect(judges(div)[0].textContent).toContain("자료에 제재 조항 없음");
  expect(resDateK(div, 1)).toBe(dotOf(dl("HW-071", "2026-04-21")));
  act(() => root.unmount());
});

test("하자보수·점검인력 — 행정처분은 근거 접기, 하자는 기준일부터 경과일로 과태료, 예고안 미공포 표시", () => {
  const { div, root } = mountCalc();
  pick(step(div, "분야"), "공사업·관리업");
  pick(step(div, "업무"), "공사·감리");
  click([...step(div, "구분").querySelectorAll(".dcx-opt")].find((x) => x.textContent.includes("하자보수")));
  setVal(baseInput(div), "2027-01-15");
  expect(resDate(div)).toBe("2027. 1. 18.(월)");
  setVal(dateIn(div, "보수일"), "2027-01-25");
  expect(div.querySelector(".dcx-kpi em").textContent).toBe("기준일부터 경과");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("60만원");
  click(div.querySelector(".dcx-more"));
  expect(div.querySelector(".dcx-detail").textContent).toContain("관련 행정처분");
  expect(div.querySelector(".dcx-detail").textContent).not.toContain("지급보증");
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "관리업자·기록표");
  click([...step(div, "구분").querySelectorAll(".dcx-opt")].find((x) => x.textContent.includes("배치상황")));
  setVal(baseInput(div), "2027-01-15");
  setVal(dateIn(div, "통보일"), "2027-02-25");
  expect(judges(div)[0].textContent).toContain("예고안 미공포");
  expect(judges(div)[0].textContent).not.toContain("만원");
  act(() => root.unmount());
});

test("verdict — 만료일 당일은 적합, 다음 날부터 1일 경과, 벌금은 문구", () => {
  const s = { kind: "벌금", headline: "300만원 이하 벌금", lines: [], fines: [] };
  expect(verdict({ base: "2027-01-01", deadline: "2027-01-31", actual: "2027-01-31", s }).state).toBe("ok");
  expect(verdict({ base: "2027-01-01", deadline: "2027-01-31", actual: "2027-02-01", s })).toMatchObject({ state: "late", days: 1, kind: "벌금", headline: "300만원 이하 벌금" });
  expect(verdict({ base: "2027-01-01", deadline: "2027-01-31", actual: "2027-02-01", s: { kind: null } })).toMatchObject({ state: "late", kind: null });
});

test("(v2.38.33) 분야 목록 — 휴대폰 기본 선택 창 없이 앱 안에서 펼쳐 고름, 처음 고른 것이 바로 반영", () => {
  const { div, root } = mount(<DateCalc />);
  const st = () => step(div, "분야");
  expect(div.querySelector("select")).toBeNull(); // 날짜계산기에는 기본 선택 창이 없음
  const b = st().querySelector(".dcx-dd-btn");
  expect(b.textContent).toContain("분야 선택");
  expect(b.getAttribute("aria-expanded")).toBe("false");
  expect(st().querySelector(".dcx-dd-list")).toBeNull();
  click(b); // 펼침
  const opts = [...st().querySelectorAll('.dcx-dd-list [role="option"]')];
  expect(opts.map((x) => x.textContent)).toEqual(["소방안전관리자", "자체점검", "소방훈련·안전진단", "위험물 안전관리", "공사업·관리업", "다중이용업"]);
  click(opts[1]); // 맨 처음 고르기 — 한 번에 반영
  expect(chosen(st())).toBe("자체점검");
  expect(st().querySelector(".dcx-dd-list")).toBeNull(); // 고르면 접힘
  expect(step(div, "업무")).not.toBeUndefined();
  // 바깥을 누르면 접힘
  click(st().querySelector(".dcx-dd-btn"));
  expect(st().querySelector(".dcx-dd-list")).not.toBeNull();
  act(() => document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })));
  expect(st().querySelector(".dcx-dd-list")).toBeNull();
  act(() => root.unmount());
});

test("(v2.38.32) 날짜 칸은 옆으로 나란히 — 한 줄(그리드) 안에 기준일·선임일·신고일", () => {
  const { div, root } = mountCalc();
  const grid = step(div, "날짜").querySelector(".dcx-dates");
  expect([...grid.querySelectorAll(".dcx-df .dcx-df-k")].map((x) => x.textContent)).toEqual(["기준일", "선임일", "신고일"]);
  expect(div.querySelectorAll(".dcx-pickers .dcx-dates").length).toBe(1);
  act(() => root.unmount());
});

test("결과서 — 단계별 만료일·실제 날짜 판정(과태료 구간)·근거가 결과서에 들어감", async () => {
  const { div, root } = mountCalc();
  setVal(baseInput(div), "2026-12-01");
  setVal(dateIn(div, "선임일"), "2026-12-20");
  setVal(dateIn(div, "신고일"), "2027-02-10");
  await act(async () => btn(div.querySelector(".cs-bar"), "PDF 저장").dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const r = global.__calcRep;
  if (process.env.DUMP) console.log(JSON.stringify(r, null, 1));
  expect(r.title).toBe("민원 처리기한 산정 결과서");
  expect(r.sub).toContain("소방안전관리자");
  expect(r.result.tone).toBe("bad");
  const txt = JSON.stringify(r);
  expect(txt).toContain("2027. 1. 4.(월)"); // 선임신고 만료일
  expect(txt).toContain("기한 경과 37일");
  expect(txt).toContain("100만원");
  expect(r.basis.length).toBeGreaterThan(0);
  expect(r.warn).toContain("법적 근거로 사용할 수 없습니다");
  act(() => root.unmount());
});
