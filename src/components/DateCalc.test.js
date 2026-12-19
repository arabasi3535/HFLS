// (v2.82.0) 민원 날짜계산기 — 달력 중심 화면: 달력 · 분야/업무/기준일 선택 · 자동 결과 · 상세 펼침 · 결과 아래 과태료 · 계산 원칙(표·도구)
// (v2.83.0) 분야 칩 줄바꿈 · 같은 일수·제재는 한 묶음 · 선임 → 선임신고 이어서 · 과태료 지연기간 분야
// (v2.38.30) 단순 판정기 — 업무 → (계산이 다를 때만 구분) → 기준일 → 결과(만료일·산정 내역) → 실제 날짜 판정 → 보기 전용 달력
import { createRoot } from "react-dom/client";
import { act } from "react";
import DateCalc from "./DateCalc";
import Tools from "./Tools";
import DATA from "../law/data/dateCalcData.json";
import HOL from "../law/data/holidaysKR.json";
import { makeCalendar, calcItem } from "../law/dateCalc";
import { curatedItems, taskList, sanctionInfo, calcKey, lateKey, NO_SANCTION, verdict } from "../law/dateCalcView";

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
const baseInput = (div) => step(div, "날짜").querySelector('input[type="date"]');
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

const actInput = (div) => div.querySelector('.dcx-judge input[type="date"]');
const verdictText = (div) => div.querySelector(".dcx-verdict").textContent;

test("첫 화면 — 업무만 고르면 기준일 하나, 결과(만료일·산정 내역)가 달력 위", () => {
  const { div, root } = mountCalc();
  expect(div.querySelector(".dc-top-warn").textContent).toContain("법적 근거로 절대 사용하지 마세요");
  expect(choices(step(div, "분야"))).toEqual(["소방안전관리자", "자체점검", "소방훈련·안전진단", "위험물 안전관리", "공사업·관리업", "다중이용업"]);
  expect(sel(step(div, "분야")).className).toContain("w-big"); // 6개 → 펼치는 목록
  expect(chosen(step(div, "업무"))).toBe("선임·재선임");
  // 대상(관리자·보조자)·기준일 종류(사용승인일·권리 취득일·해임일 …)는 고르지 않음
  expect(step(div, "대상")).toBeUndefined();
  expect(step(div, "기준일")).toBeUndefined();
  expect(step(div, "구분")).toBeUndefined();
  expect(step(div, "안내")).toBeUndefined();
  expect(step(div, "날짜").querySelector(".dcx-date > span").textContent).toBe("기준일");
  expect(step(div, "날짜").querySelector(".dcx-hint")).toBeNull();
  expect(div.querySelector(".dcx-wait").textContent).toBe("기준일 입력 시 만료일·산정 내역 표시");
  expect(div.querySelector(".dcx-cal")).toBeNull();
  setVal(baseInput(div), "2026-12-01");
  const main = div.querySelector(".dcx-main");
  expect([...main.children].map((x) => x.className.split(" ")[0])).toEqual(["dcx-pickers", "dcx-panel", "dcx-cal"]); // 고르기 → 결과 → 달력
  expect(div.querySelector(".dcx-res-k span").textContent).toBe("소방안전관리자·보조자 선임 만료일");
  expect(div.querySelector(".dcx-res-k .dcx-b").textContent).toBe("일부 확인필요");
  expect(resDate(div)).toBe("2026. 12. 31.(목)");
  // 산정 내역은 결과 창에 바로
  const calc = div.querySelector(".dcx-res .dcx-calc");
  expect(calc.querySelector(".dcx-calc-h").textContent).toBe("산정 내역");
  expect(calc.querySelectorAll("li").length).toBeGreaterThan(0);
  expect(div.textContent).not.toMatch(/HW-0\d\d|SB-0\d\d|선임 안내 수령일/);
  act(() => root.unmount());
});

test("묶음 — 한 화면 안은 계산(방식·일수·휴일 연장)과 늦었을 때 제재가 같음, 44건 모두 한 번씩", () => {
  const cal = makeCalendar(HOL);
  const list = curatedItems(DATA.items);
  const tasks = taskList(list);
  const sanc = Object.fromEntries(list.map((i) => [i.id, sanctionInfo(i, DATA.items, DATA.fines)]));
  const seen = [];
  let groups = 0;
  const bases = ["2026-12-18", "2027-01-29", "2027-02-26", "2027-09-14", "2028-09-08", "2029-12-31"];
  for (const t of tasks)
    for (const g of t.groups) {
      groups += 1;
      seen.push(...g.cases.map((c) => c.id));
      expect(new Set(g.cases.map((c) => calcKey(c.item))).size).toBe(1);
      // 제재 자료가 있는 항목끼리는 같은 제재(없는 항목은 「자료에 제재 조항 없음」 한 줄)
      const keys = new Set(g.cases.filter((c) => sanc[c.id].kind).map((c) => lateKey(sanc[c.id])));
      expect(keys.size).toBeLessThanOrEqual(1);
      g.cases.filter((c) => !sanc[c.id].kind).forEach((c) => expect(NO_SANCTION.has(c.id)).toBe(true));
      for (const base of bases) {
        const ds = g.cases.map((c) => calcItem(c.item, { base }, cal).deadline);
        expect(new Set(ds).size).toBe(1);
      }
    }
  expect(seen.length).toBe(44);
  expect(new Set(seen).size).toBe(44);
  expect(list.map((i) => i.id).sort()).toEqual([...seen].sort());
  expect(groups).toBe(27); // 예전 32묶음(대상·기준일 카드) → 27화면
});

test("회귀 — 화면 결과는 근거 데이터 항목을 그대로 계산한 만료일과 같음(44건 × 여러 날)", () => {
  const cal = makeCalendar(HOL);
  const raw = new Map(DATA.items.map((i) => [i.id, i]));
  for (const i of curatedItems(DATA.items))
    for (const base of ["2026-12-18", "2027-05-31", "2028-02-29", "2030-12-31"]) {
      const a = calcItem(i, { base }, cal);
      const b = calcItem(raw.get(i.id), { base }, cal);
      expect(a.deadline).toEqual(b.deadline);
    }
  // 예전 시험에서 확인한 값
  const by = Object.fromEntries(curatedItems(DATA.items).map((i) => [i.id, i]));
  const dl = (id, base) => {
    const r = calcItem(by[id], { base }, cal);
    return r.deadline.toISOString ? r.deadline.toISOString().slice(0, 10) : r.deadline;
  };
  expect(dl("HW-071", "2026-12-18")).toBe("2027-01-04");
  expect(dl("HW-075", "2026-12-18")).toBe("2027-01-04");
  expect(dl("SB-044", "2027-01-15")).toBe("2027-02-05");
  expect(dl("HW-058", "2026-12-01")).toBe("2026-12-31");
  expect(dl("HW-069", "2028-09-08")).toBe("2028-10-10");
  expect(dl("HW-088", "2026-12-15")).toBe("2027-06-15");
  expect(dl("HW-065D", "2027-05-31")).toBe("2027-06-03");
  expect(dl("HW-065D", "2026-04-16")).toBe("2026-04-19");
});

test("판정 — 실제 날짜를 넣었을 때만, 기한 내면 적합 · 넘기면 과태료 구간·금액, 넘긴 날은 달력에 적색", () => {
  setWide(true);
  const { div, root } = mountCalc();
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "점검 결과 보고");
  expect(step(div, "구분").querySelector(".dcx-opt.on b").textContent).toBe("결과 보고(관계인 → 소방서)");
  setVal(baseInput(div), "2027-01-15");
  expect(resDate(div)).toBe("2027. 2. 5.(금)");
  const j = div.querySelector(".dcx-judge");
  expect(j.querySelector(".dcx-date > span").textContent).toBe("실제 보고일");
  // 넣기 전에는 과태료 금액이 없음
  expect(div.querySelector(".dcx-kpi")).toBeNull();
  expect(div.querySelector(".dcx-tier")).toBeNull();
  expect(div.querySelector(".dcx-verdict")).toBeNull();
  expect(div.textContent).not.toContain("만원");
  setVal(actInput(div), "2027-02-05");
  expect(verdictText(div)).toContain("적합 — 기한 내");
  expect(div.querySelector(".dcx-kpi")).toBeNull();
  expect(div.querySelector(".dcx-cell.act.ok")).not.toBeNull();
  setVal(actInput(div), "2027-02-01");
  expect(verdictText(div)).toContain("만료일 4일 전");
  setVal(actInput(div), "2027-02-20");
  expect(verdictText(div)).toContain("기한 경과 15일");
  expect(verdictText(div)).toContain("과태료 대상");
  expect(div.querySelector(".dcx-tier tr.on").textContent).toContain("10일 이상 1개월 미만");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("100만원");
  expect(div.querySelectorAll(".dcx-cell.over").length).toBe(14); // 2/6~2/19 적색
  expect(div.querySelector(".dcx-cell.act:not(.ok)").textContent).toContain("보고");
  expect(div.querySelector(".dcx-sw.over")).not.toBeNull();
  setVal(actInput(div), "2027-03-05"); // 1개월 경과
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("200만원");
  expect(resDate(div)).toBe("2027. 2. 5.(금)"); // 기준일·만료일은 그대로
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

test("선임 — 관리자·보조자·기준일 종류 상관없이 30일 한 화면, 넘기면 벌금(제재 자료 없는 건은 한 줄)", () => {
  const { div, root } = mountCalc();
  setVal(baseInput(div), "2027-01-15");
  expect(div.querySelector(".dcx-judge .dcx-date > span").textContent).toBe("실제 선임일");
  expect(div.querySelector(".dcx-judge").textContent).not.toContain("벌금");
  setVal(actInput(div), "2027-03-01");
  expect(verdictText(div)).toContain("벌금 대상");
  const j = div.querySelector(".dcx-judge");
  expect(j.querySelector(".dcx-pen-big").textContent).toBe("벌금 — 300만원 이하 벌금");
  expect(j.textContent).toContain("화재예방법 제50조제3항제3호");
  expect(j.querySelector(".dcx-mini").textContent).not.toBe("");
  expect(j.textContent).toContain("자료에 제재 조항 없음(확인필요)");
  // 근거 접기 안에 이 화면의 업무 12건
  click(div.querySelector(".dcx-more"));
  const det = div.querySelector(".dcx-detail");
  expect(det.textContent).toContain("이 화면의 업무(12건, 모두 30일)");
  expect(det.textContent).toContain("소방안전관리보조자 선임(신규)");
  expect(det.textContent.split("관련 해석례")[0]).not.toMatch(/\bP\d+\b|\bMB\b|§/);
  act(() => root.unmount());
});

test("선임신고 — 일반·건설현장 한 화면(14일·같은 지연 과태료), 말일 연장, 이어서 링크", () => {
  setWide(true);
  const { div, root } = mountCalc();
  setVal(baseInput(div), "2026-12-01");
  setVal(actInput(div), "2026-12-20");
  click(btn(div.querySelector(".dcx-judge"), "이어서"));
  expect(chosen(step(div, "업무"))).toBe("선임신고");
  expect(step(div, "구분")).toBeUndefined();
  expect(baseInput(div).value).toBe("2026-12-20"); // 실제 선임일이 기준일로
  expect(div.querySelector(".dcx-res-k span").textContent).toBe("소방안전관리자·보조자 선임신고 만료일");
  expect(resDate(div)).toBe("2027. 1. 4.(월)"); // +14 = 1. 3.(일) → 1. 4.(월)
  setVal(baseInput(div), "2026-12-18");
  expect(resDate(div)).toBe("2027. 1. 4.(월)");
  expect(div.querySelectorAll(".dcx-month").length).toBe(2);
  expect(div.querySelectorAll(".dcx-cell.count").length).toBe(14);
  expect(div.querySelectorAll(".dcx-cell.ext").length).toBe(3);
  expect(div.querySelector(".dcx-res-line").textContent).toContain("말일 휴일로 3일 연장 만료");
  expect(div.querySelector(".dcx-judge").textContent).toContain("우편은 접수기관 도달일 기준");
  setVal(actInput(div), "2027-02-10");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("100만원");
  // 성명 등 게시 과태료(판정과 무관)는 근거 접기에
  expect(div.querySelector(".dcx-judge").textContent).not.toContain("성명");
  click(div.querySelector(".dcx-more"));
  expect(div.querySelector(".dcx-detail").textContent).toContain("1차 50 · 2차 100 · 3차 이상 200만원");
  expect(div.querySelector(".dcx-detail a[href*='law.go.kr']")).not.toBeNull();
  expect(div.querySelector(".dcx-detail .dcx-fold.hl summary b").textContent).toBe("관련 해석례·판례");
  act(() => root.unmount());
});

test("44건 모두 — 업무·구분으로 고를 수 있고, 결과·근거에 계산 기호 없음, 넘기면 제재 표시", () => {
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
        expect(resDate(div)).toMatch(/^2027\. \d+\. \d+\.\([일월화수목금토]\)$/);
        const name = div.querySelector(".dcx-res-k span").textContent;
        visits += 1;
        setVal(actInput(div), "2028-12-29"); // 어느 기한이든 넘김
        const v = div.querySelector(".dcx-verdict");
        expect(v.className).toContain("late");
        const jt = div.querySelector(".dcx-judge").textContent;
        expect(/과태료|벌금|제재 조항|예고안/.test(jt)).toBe(true);
        click(div.querySelector(".dcx-more"));
        const txt = div.querySelector(".dcx-panel").textContent.split("관련 해석례")[0];
        if (/\bP\d+\b|\bMB\b|§|\d{4}-\d{2}-\d{2}/.test(txt)) throw new Error(`${name}: ${txt.match(/.{0,40}(\bP\d+\b|\bMB\b|§|\d{4}-\d{2}-\d{2}).{0,40}/)[0]}`);
      }
    }
  }
  expect(visits).toBe(27);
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

test("계산 원칙 — 비교표·비교 도구·지연기간 원칙, 유형을 누르면 그 업무로", () => {
  const { div, root } = mountCalc();
  const tabs = () => [...div.querySelectorAll(".dc-tabs button")].map((x) => `${x.textContent}${x.className === "on" ? "*" : ""}`);
  expect(tabs()).toEqual(["기한 산정*", "계산 원칙"]);
  click(btn(div.querySelector(".dc-tabs"), "계산 원칙"));
  expect(tabs()).toEqual(["기한 산정", "계산 원칙*"]);
  const head = [...div.querySelectorAll(".dcx-mtable thead th")].map((x) => x.textContent);
  expect(head.slice(1).map((x) => x.split(/대부분|자체|권익|행정/)[0])).toEqual(["민법 방식", "근무일 계산", "초일 산입", "민원 처리기간"]);
  expect([...div.querySelectorAll(".dcx-cmp tr")].length).toBe(3);
  expect(div.querySelector(".dcx-judge")).toBeNull();
  expect(div.querySelectorAll(".dcx-dbtn").length).toBe(12);
  click(btn(div.querySelector(".dcx-dlist"), "위험물안전관리자 선임신고 지연"));
  expect(tabs()).toEqual(["기한 산정*", "계산 원칙"]);
  expect(chosen(step(div, "분야"))).toBe("위험물 안전관리");
  expect(step(div, "구분").querySelector(".dcx-opt.on b").textContent).toBe("선임신고");
  setVal(baseInput(div), "2026-12-25"); // +14 = 2027. 1. 8.(금)
  expect(resDate(div)).toBe("2027. 1. 8.(금)");
  setVal(actInput(div), "2027-02-10");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("350만원");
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

test("초기화 단추는 화면 안에 없음 — 다시 그리면 처음 상태(아무것도 안 고름)", () => {
  let { div, root } = mountCalc();
  setVal(baseInput(div), "2027-01-15");
  setVal(actInput(div), "2027-02-20");
  expect([...div.querySelectorAll("button")].some((x) => /초기화/.test(x.textContent))).toBe(false);
  act(() => root.unmount());
  ({ div, root } = mount(<DateCalc />));
  expect(sel(step(div, "분야")).value).toBe("");
  expect(sel(step(div, "분야")).options[0].textContent).toBe("분야 선택");
  expect(step(div, "업무")).toBeUndefined();
  expect(step(div, "날짜")).toBeUndefined();
  expect(div.querySelector(".dcx-cal")).toBeNull();
  expect(div.querySelector(".dcx-wait").textContent).toBe("분야 선택 시 다음 단계 표시");
  choose(step(div, "분야"), "소방안전관리자");
  expect(step(div, "업무").querySelector("button.on")).toBeNull();
  expect(div.querySelector(".dcx-wait").textContent).toBe("업무 선택 시 다음 단계 표시");
  choose(step(div, "분야"), "자체점검");
  choose(step(div, "업무"), "점검 결과 보고");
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
  setVal(actInput(div), "2027-06-20");
  expect(div.querySelector(".dcx-verdict").className).toContain("grace");
  expect(verdictText(div)).toContain("과태료·행정처분 대상 아님");
  expect(div.querySelector(".dcx-judge").textContent).not.toContain("만원");
  setVal(actInput(div), "2027-07-01");
  expect(verdictText(div)).toContain("과태료 대상");
  expect(div.querySelector(".dcx-judge .dcx-pen-big").textContent).toContain("과태료 50만원");
  click(step(div, "구분").querySelectorAll(".dcx-opt")[2]); // 업무대행 감독자 — 처분 기준일 없음
  expect(div.querySelector(".dcx-res-x")).toBeNull();
  act(() => root.unmount());
});

test("선임 연기 — 연기기한 3일(확인필요·휴일 미연장) → 이어서 선임신고", () => {
  const { div, root } = mountCalc();
  pick(step(div, "업무"), "선임 연기");
  setVal(baseInput(div), "2026-04-16");
  expect(resDate(div)).toBe("2026. 4. 19.(일)");
  expect(div.querySelector(".dcx-res").textContent).toContain("확인필요");
  setVal(actInput(div), "2026-04-21");
  expect(div.querySelector(".dcx-judge").textContent).toContain("자료에 제재 조항 없음");
  click(btn(div.querySelector(".dcx-judge"), "이어서"));
  expect(baseInput(div).value).toBe("2026-04-21");
  expect(chosen(step(div, "업무"))).toBe("선임신고");
  click(div.querySelector(".dcx-more"));
  act(() => root.unmount());
});

test("하자보수·점검인력 — 행정처분은 근거 접기, 하자는 기준일부터 경과일로 과태료, 예고안 미공포 표시", () => {
  const { div, root } = mountCalc();
  pick(step(div, "분야"), "공사업·관리업");
  pick(step(div, "업무"), "공사·감리");
  click([...step(div, "구분").querySelectorAll(".dcx-opt")].find((x) => x.textContent.includes("하자보수")));
  setVal(baseInput(div), "2027-01-15"); // 3일 = 1. 18.(월)
  expect(resDate(div)).toBe("2027. 1. 18.(월)");
  setVal(actInput(div), "2027-01-25");
  expect(div.querySelector(".dcx-kpi em").textContent).toBe("기준일부터 경과");
  expect(div.querySelector(".dcx-kpi.amt b").textContent).toBe("60만원");
  click(div.querySelector(".dcx-more"));
  const det = div.querySelector(".dcx-detail");
  expect(det.textContent).toContain("관련 행정처분");
  expect(det.textContent).not.toContain("지급보증");
  pick(step(div, "분야"), "자체점검");
  pick(step(div, "업무"), "점검 결과 보고");
  click([...step(div, "구분").querySelectorAll(".dcx-opt")].find((x) => x.textContent.includes("배치상황")));
  setVal(baseInput(div), "2027-01-15");
  setVal(actInput(div), "2027-02-25");
  expect(div.querySelector(".dcx-judge").textContent).toContain("예고안 미공포");
  expect(div.querySelector(".dcx-judge").textContent).not.toContain("만원");
  act(() => root.unmount());
});

test("verdict — 만료일 당일은 적합, 다음 날부터 1일 경과, 벌금은 문구", () => {
  const s = { kind: "벌금", headline: "300만원 이하 벌금", lines: [], fines: [] };
  expect(verdict({ base: "2027-01-01", deadline: "2027-01-31", actual: "2027-01-31", s }).state).toBe("ok");
  const v = verdict({ base: "2027-01-01", deadline: "2027-01-31", actual: "2027-02-01", s });
  expect(v).toMatchObject({ state: "late", days: 1, kind: "벌금", headline: "300만원 이하 벌금" });
  expect(verdict({ base: "2027-01-01", deadline: "2027-01-31", actual: "2027-02-01", s: { kind: null } })).toMatchObject({ state: "late", kind: null });
});
