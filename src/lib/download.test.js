// (v2.38.23) 내려받기 확인 — 모든 파일 내려받기가 같은 확인 창을 거치는지
import fs from "fs";
import path from "path";
import { createRoot } from "react-dom/client";
import { act } from "react";
import DownloadAsk from "../components/DownloadAsk";
import { askDownload, saveBlob, saveText, saveUrl, askLink, kindOf, sizeText, setDownloadHost } from "./download";
import { downloadBytes } from "./xlsx";

global.IS_REACT_ACT_ENVIRONMENT = true;
const SRC = path.join(__dirname, "..");
const flush = () => new Promise((r) => setTimeout(r, 0));

// ---------- 1. 코드 전체 검사 — 확인 없이 바로 받는 코드가 없을 것 ----------
function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.js$/.test(f) && !/\.test\.js$/.test(f)) out.push(p);
  }
  return out;
}
const FILES = walk(SRC).map((p) => [path.relative(SRC, p).replace(/\\/g, "/"), fs.readFileSync(p, "utf8")]);
const code = (rel) => FILES.find(([r]) => r === rel)[1];

test("a.download·download 속성·doc.save()·saveAs를 download.js 밖에서 쓰지 않음", () => {
  const bad = [];
  for (const [rel, s] of FILES) {
    if (rel === "lib/download.js") continue;
    const body = s.replace(/\/\/[^\n]*/g, "");
    [
      [/\.download\s*=/, "a.download ="],
      [/<a\b[^>]*\sdownload(=|\s|>)/, "<a download>"],
      [/\bdoc\.save\(/, "doc.save()"],
      [/\bsaveAs\(|msSaveBlob/, "saveAs"],
      [/\.setAttribute\(\s*["']download["']/, "setAttribute(download)"],
    ].forEach(([re, what]) => re.test(body) && bad.push(`${rel}: ${what}`));
  }
  expect(bad).toEqual([]);
});

// 내려받는 곳 목록 — 새로 생기거나 빠지면 이 표를 고치면서 확인 창을 거치는지 볼 것
const SPOTS = [
  ["App.js", /await downloadBytes\(buildingBook\(mode, inp\)/, "신축·기존 건축물 입력 내용(엑셀)"],
  ["App.js", /await downloadBytes\(buildingBook\(mode\)/, "신축·기존 건축물 빈 서식(엑셀)"],
  ["components/ResultView.js", /saveText\(toCSV\(rv\)/, "검토표 CSV"],
  ["components/InfoTabs.js", /saveText\(JSON\.stringify\(overrides/, "관리자 판정 설정 JSON"],
  ["components/InspectionReport.js", /await saveText\(data,/, "자체점검 보고서 입력 내용 JSON"],
  ["components/InspectionReport.js", /await downloadBytes\(reportBook/, "자체점검 보고서 빈 서식(엑셀)"],
  ["components/InspectionReport.js", /await saveBlob\(doc\.output\("blob"\), fname\)/, "자체점검 보고서 PDF"],
  ["components/MuInspection.js", /return saveBlob\(blob,/, "안전시설등 세부점검표 PDF"],
  ["components/MuInspection.js", /await saveText\(JSON\.stringify\(\{ type: "hfls-mu"/, "안전시설등 세부점검표 입력 내용 JSON"],
  ["components/MuInspection.js", /await downloadBytes\(muBook\(\)/, "안전시설등 세부점검표 빈 서식(엑셀)"],
  ["components/WmInspection.js", /return saveBlob\(blob,/, "위험물 점검표·안전카드 PDF"],
  ["components/WmInspection.js", /await saveText\(JSON\.stringify\(body/, "위험물 점검표 입력 내용 JSON(하나·전체)"],
  ["components/WmInspection.js", /await downloadBytes\(wmBook\(sub\)/, "위험물 점검표 빈 서식(엑셀)"],
  ["components/FieldTab.js", /const download = \(blob, name\) => saveBlob\(blob, name\)/, "현장 확인 PDF·백업(공통 함수)"],
  ["components/FjTab.js", /askLink\(a\.dl, a\.file/, "FJ 프로젝트 업무 도구(HTML)"],
  ["components/RefLinksTab.js", /askLink\(practiceUrl\(it\.f\), `\$\{it\.t\} 한눈에 보기\.pdf`/, "실무 한눈에 보기 PDF"],
  ["components/Profile.js", /askLink\(it\.dl,/, "제작자 정보 내려받기 자료"],
  ["components/LawHistTab.js", /askLink\(f\.url, f\.name, \{ external: true \}\)/, "고시·공고 첨부파일(법제처)"],
  ["components/LawHistTab.js", /askLink\(u, `\$\{\(view\.title/, "별표 원본 PDF·HWP·그림(법제처)"],
  ["lib/xlsx.js", /return saveBytes\(bytes, name, type\)/, "엑셀 내려받기(공통 함수)"],
];
test.each(SPOTS)("%s — %p 확인 창 거침 (%s)", (rel, re) => {
  expect(re.test(code(rel))).toBe(true);
});

test("FieldTab: PDF 저장은 공통 확인 창 하나만(예전 이 화면 전용 저장 확인 창 없음), 백업·공유 실패 시 저장도 download()로", () => {
  const s = code("components/FieldTab.js");
  expect(s).not.toMatch(/askSave|confirmSave|PDF로 저장하시겠습니까/);
  expect(s).toMatch(/if \(blob\) download\(blob, backupName\(\)\)/);
  expect(s).toMatch(/if \(await download\(blob, name\)\) flash/);
});

test("법제처 첨부·별표 파일 링크는 모두 확인 창을 거침", () => {
  const s = code("components/LawHistTab.js");
  const links = s.match(/<a [^>]*href=\{(f\.url|u)\}[^>]*>/g) || [];
  expect(links.length).toBe(2);
  links.forEach((l) => expect(l).toMatch(/onClick=\{askLink\(/));
});

test("확인 창은 앱 전체에 한 번 붙음(index.js)", () => {
  const s = code("index.js");
  expect(s).toMatch(/import DownloadAsk from "\.\/components\/DownloadAsk"/);
  expect(s).toMatch(/<DownloadAsk \/>/);
});

test("새 스타일 이름 dl-ask*가 앱 공통 이름과 겹치지 않음", () => {
  const css = fs.readFileSync(path.join(SRC, "styles.css"), "utf8");
  const names = new Set((css.match(/\.[a-z][\w-]*/gi) || []).map((x) => x.slice(1)));
  ["dl-ask", "dl-ask-bg", "dl-ask-name", "dl-ask-info", "dl-ask-note"].forEach((n) => expect(names.has(n)).toBe(true));
  // 다른 화면에서 같은 이름을 쓰지 않음
  const users = FILES.filter(([rel, s]) => /dl-ask/.test(s)).map(([rel]) => rel);
  expect(users).toEqual(["components/DownloadAsk.js"]);
});

// ---------- 2. 동작 ----------
test("종류·크기 글자", () => {
  expect(kindOf("a.pdf")).toBe("PDF 문서");
  expect(kindOf("a.xlsx")).toBe("엑셀 파일");
  expect(kindOf("a.csv")).toMatch(/^CSV/);
  expect(kindOf("a.json")).toMatch(/JSON/);
  expect(kindOf("개정고시.hwp")).toBe("한글 문서");
  expect(kindOf("NFTC 103.hwpx")).toBe("한글 문서");
  expect(kindOf("x.html")).toMatch(/^웹 문서/);
  expect(kindOf("모름")).toBe("파일");
  expect(sizeText(0)).toBe("");
  expect(sizeText(500)).toBe("500B");
  expect(sizeText(2048)).toBe("2.0KB");
  expect(sizeText(3 * 1024 * 1024)).toBe("3.0MB");
});

describe("확인 창 붙은 상태", () => {
  let box, root, clicks;
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  const origClick = HTMLAnchorElement.prototype.click;
  beforeEach(() => {
    clicks = [];
    URL.createObjectURL = () => "blob:test";
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = function () {
      clicks.push({ href: this.getAttribute("href"), download: this.download, target: this.target });
    };
    box = document.createElement("div");
    document.body.appendChild(box);
    root = createRoot(box);
    act(() => root.render(<DownloadAsk />));
  });
  afterEach(() => {
    act(() => root.unmount());
    box.remove();
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
    HTMLAnchorElement.prototype.click = origClick;
  });
  const dlg = () => box.querySelector('[role="dialog"]');
  const btn = (t) => [...box.querySelectorAll("button")].find((b) => b.textContent.trim() === t);

  test("누르자마자 받지 않음 → 「취소」면 받지 않음", async () => {
    let r;
    act(() => {
      saveText('{"a":1}', "입력내용.json").then((x) => (r = x));
    });
    expect(dlg()).not.toBeNull();
    expect(dlg().textContent).toMatch(/파일을 내려받으시겠습니까\?/);
    expect(dlg().textContent).toMatch(/입력내용\.json/);
    expect(dlg().textContent).toMatch(/JSON/);
    expect(clicks).toEqual([]);
    expect(document.activeElement).toBe(btn("취소")); // 잘못 누름 방지 — 처음 초점은 취소
    await act(async () => {
      btn("취소").click();
      await flush();
    });
    expect(r).toBe(false);
    expect(clicks).toEqual([]);
    expect(dlg()).toBeNull();
  });

  test("「내려받기」를 누르면 그 이름으로 받음(크기 표시)", async () => {
    let r;
    act(() => {
      saveBlob(new Blob(["x".repeat(3000)]), '보고서:"A".pdf').then((x) => (r = x));
    });
    expect(dlg().textContent).toMatch(/보고서_A_\.pdf/);
    expect(dlg().textContent).toMatch(/PDF 문서 · 2\.9KB/);
    await act(async () => {
      btn("내려받기").click();
      await flush();
    });
    expect(r).toBe(true);
    expect(clicks).toEqual([{ href: "blob:test", download: "보고서_A_.pdf", target: "" }]);
  });

  test("바깥을 누르면 취소", async () => {
    let r;
    act(() => {
      saveText("a", "a.csv", "text/csv").then((x) => (r = x));
    });
    await act(async () => {
      box.querySelector(".dl-ask-bg").click();
      await flush();
    });
    expect(r).toBe(false);
    expect(clicks).toEqual([]);
  });

  test("엑셀(downloadBytes)도 같은 창", async () => {
    let r;
    act(() => {
      downloadBytes(new Uint8Array([1, 2, 3]), "서식.xlsx").then((x) => (r = x));
    });
    expect(dlg().textContent).toMatch(/엑셀 파일/);
    await act(async () => {
      btn("내려받기").click();
      await flush();
    });
    expect(r).toBe(true);
    expect(clicks[0].download).toBe("서식.xlsx");
  });

  test("앱 안 자료 링크(askLink): 기본 동작 막고 확인 후 받기 + 횟수는 받았을 때만", async () => {
    const hit = jest.fn();
    const ev = { preventDefault: jest.fn() };
    let p;
    act(() => {
      p = askLink("/docs/practice/01.pdf", "01 한눈에 보기.pdf", { onDone: hit })(ev);
    });
    expect(ev.preventDefault).toHaveBeenCalled();
    await act(async () => {
      btn("취소").click();
      await flush();
    });
    expect(await p).toBe(false);
    expect(hit).not.toHaveBeenCalled();
    act(() => {
      p = askLink("/docs/practice/01.pdf", "01 한눈에 보기.pdf", { onDone: hit })(ev);
    });
    await act(async () => {
      btn("내려받기").click();
      await flush();
    });
    expect(await p).toBe(true);
    expect(hit).toHaveBeenCalledTimes(1);
    expect(clicks).toEqual([{ href: "/docs/practice/01.pdf", download: "01 한눈에 보기.pdf", target: "" }]);
  });

  test("법제처 파일(external): 확인 후 새 창으로, 창에 표시", async () => {
    act(() => {
      saveUrl("https://law.go.kr/flDownload.do?flSeq=1", "개정고시.hwp", { external: true });
    });
    expect(dlg().textContent).toMatch(/한글 문서 · 원본 사이트에서 받음\(새 창\)/);
    await act(async () => {
      btn("내려받기").click();
      await flush();
    });
    expect(clicks).toEqual([{ href: "https://law.go.kr/flDownload.do?flSeq=1", download: "", target: "_blank" }]);
  });

  test("앞 창이 열린 채 또 누르면 앞 요청은 취소, 새 창 하나만", async () => {
    let r1, r2;
    act(() => {
      saveText("1", "1.json").then((x) => (r1 = x));
    });
    act(() => {
      saveText("2", "2.json").then((x) => (r2 = x));
    });
    await act(flush);
    expect(r1).toBe(false);
    expect(box.querySelectorAll('[role="dialog"]').length).toBe(1);
    expect(dlg().textContent).toMatch(/2\.json/);
    await act(async () => {
      btn("내려받기").click();
      await flush();
    });
    expect(r2).toBe(true);
    expect(clicks.map((c) => c.download)).toEqual(["2.json"]);
  });
});

test("확인 창이 없는 환경은 브라우저 확인 창으로 물음 — 묻지 않고 받는 일 없음", async () => {
  setDownloadHost(null);
  const conf = jest.spyOn(window, "confirm").mockReturnValue(false);
  const act0 = jest.fn();
  expect(await askDownload({ name: "a.pdf" }, act0)).toBe(false);
  expect(conf).toHaveBeenCalledWith(expect.stringMatching(/내려받으시겠습니까\?[\s\S]*a\.pdf[\s\S]*PDF 문서/));
  expect(act0).not.toHaveBeenCalled();
  conf.mockReturnValue(true);
  expect(await askDownload({ name: "a.pdf" }, act0)).toBe(true);
  expect(act0).toHaveBeenCalledTimes(1);
  conf.mockRestore();
});
