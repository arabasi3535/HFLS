// (v2.65.0) 요약본 PDF 되살리기 — 복원 코드 / 옛 인쇄본(보이는 글자) — 가상 자료
import { packRestore, findRestore } from "./share";
import { parseSummary, isSummaryText } from "./summaryPdf";
import { USES, USE_GROUPS } from "../law/uses";
import { subName, groupLabel } from "../components/Wizard";

const R = (text) => ({ text });

test("복원 코드 — 줄바꿈·공백이 끼어도 입력·검토 선택 그대로", () => {
  const input = { action: "new", name: "○○빌딩", grp: "1", use: "apt", area: "15500", gf: "12", bf: "3", floors: [{ level: 1, area: "1033.33", windowless: false }], f: { households: "800" } };
  const sel = { memo: "보완 요청 — 제연설비 도면", excl: { spk: "사유" } };
  const code = packRestore("new", input, sel);
  const broken = `앞 글자 ${code.slice(0, 40)}\n${code.slice(40, 90)}  \n ${code.slice(90)} 뒤 글자`;
  const r = findRestore(broken);
  expect(r.mode).toBe("new");
  expect(r.input).toEqual(input);
  expect(r.sel).toEqual(sel);
  expect(findRestore(packRestore("existing", input, {})).mode).toBe("existing");
  expect(findRestore("HFLS1:n.abc:END")).toBeNull(); // 깨진 코드
  expect(findRestore("아무 글자")).toBeNull();
});

test("요약본 제목 — 모든 용도가 서로 다르게 찍힘(거꾸로 찾기 가능)", () => {
  const t = (u) => {
    const g = USE_GROUPS.find((x) => x.no === u.no);
    const sn = subName(u, "");
    const gl = g && g.no !== "-" ? groupLabel(g.no, g.label, "") : "";
    return gl && gl !== sn ? `${gl} — ${sn}` : sn;
  };
  const all = USES.map(t);
  expect(new Set(all).size).toBe(all.length);
});

test("옛 요약본(복원 코드 없음) — 보이는 글자로 되살림", () => {
  const pages = [
    [
      R("26. 12. 11. 오후 1:21  소방시설 적용·안전관리 검토 시스템(공무원용)"),
      R("소방시설 적용·안전관리 검토서 (요약)"),
      R("가상 빌딩"),
      R("작성일 2026.12.11."),
      R("신축 건축물 · 공동주택 — 아파트등(5층 이상)"),
      R("지상 3층 · 지하 1층 · 연면적 3,100㎡"),
      R("기준일(오늘) 2026.12.11.  소방시설법 체계  소방시설법 시행령 별표4"),
      R("층별 바닥면적  3층 700㎡  2층 800㎡  1층 800㎡  지하 1층 800㎡ 무창층"),
      R("입력·선택 사항  세대수 40세대  건물 내부 차고·주차장 합계 800㎡  그중 지하 차고·주차장 800㎡  승강기 설치: 있음  특별피난계단·비상용(피난용) 승강기 승강장 있음"),
      R("설치 대상 9종  현행 기준  연혁 확인"),
      R("https://hfls.vercel.app  1/2"),
    ],
    [R("담당자 의견"), R("보완 요청 1건"), R("https://hfls.vercel.app  2/2"), R("26. 12. 11. 오후 1:21  소방시설 적용·안전관리 검토 시스템(공무원용)"), R("둘째 줄"), R("업무 참고용(법적 효력 없음) — 최종 판단은 …")],
  ];
  expect(isSummaryText(pages.flat().map((r) => r.text).join("\n"))).toBe(true);
  const r = parseSummary(pages);
  expect(r.mode).toBe("new");
  expect(r.input).toMatchObject({ name: "가상 빌딩", grp: "1", use: "apt", area: "3100", gf: "3", bf: "1", date: "" });
  expect(r.input.floors.map((f) => [f.level, f.area])).toEqual([[-1, "800"], [1, "800"], [2, "800"], [3, "700"]]);
  expect(r.input.f).toEqual({ households: "40", parkingInside: "800", ugParking: "800", aptElevator: "yes", specialStairs: true });
  expect(r.sel.memo).toBe("보완 요청 1건\n둘째 줄");
});

test("옛 요약본 — 기존 건축물(건축허가일, 무창층)", () => {
  const pages = [
    [
      R("소방시설 적용·안전관리 검토서 (요약)"),
      R("작성일 2026.12.11."),
      R("기존 건축물 · 근린생활시설 — 일반 근린생활"),
      R("지상 5층 · 연면적 2,000㎡"),
      R("건축허가일 2010.05.03.  소방시설법 체계  …"),
      R("층별 바닥면적  5층 400㎡  4층 400㎡ 무창층  3층 400㎡  2층 400㎡  1층 400㎡"),
      R("설치 대상 5종"),
    ],
  ];
  const r = parseSummary(pages);
  expect(r.mode).toBe("existing");
  expect(r.input.date).toBe("2010-05-03");
  expect(r.input.floors.find((f) => f.level === 4).windowless).toBe(true);
  expect(r.miss).toContain("사용승인일");
});

test("(v2.66.0) QR 공유 주소 — 빈 값 덜고 검토 선택까지, QR 글자에서 되살림", () => {
  const { makeShareUrl, readShareText } = require("./share");
  const input = { action: "new", name: "", date: "", grp: "1", use: "apt", area: "15500", gf: "2", bf: "0", occ: "", useArea: "", floors: [{ level: 1, area: "", windowless: false }, { level: 2, area: "700", windowless: true }], f: { households: "800", x: "", y: false }, completed: "", extExceptions: {} };
  const url = makeShareUrl("new", input, "https://hfls.vercel.app/", { memo: "의견", excl: {}, sub: { a: false } });
  const r = readShareText(`  ${url}\n`);
  expect(r.mode).toBe("new");
  expect(r.input).toEqual({ action: "new", grp: "1", use: "apt", area: "15500", gf: "2", bf: "0", floors: [{ level: 1, area: "", windowless: false }, { level: 2, area: "700", windowless: true }], f: { households: "800" } });
  expect(r.sel).toEqual({ memo: "의견", sub: { a: false } });
  expect(readShareText("https://example.com")).toBeNull();
  expect(makeShareUrl("new", input, "https://hfls.vercel.app/").length).toBeLessThan(400);
});
