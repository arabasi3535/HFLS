// ============================================================
// (v2.65.0) 요약본 PDF(복원 코드가 없는 v2.64 이전 인쇄본) → 입력값 되살리기
//  · 보이는 글자에서 읽음: 신축/기존, 대상물 분류(용도 이름), 지상·지하 층수, 연면적, 건축허가일,
//    층별 바닥면적·무창층, 입력·선택 사항(inputSummary.js 라벨을 거꾸로 맞춤), 대상명
//  · 되살리지 못하는 것: 사용승인일, 복합건축물 층별 용도, 검토 선택(제외·대체·담당자 의견) → 안내
// ============================================================
import { USES, USE_GROUPS } from "../law/uses";
import { subName, groupLabel, syncFloors } from "../components/Wizard";
import { _keys } from "../law/inputSummary";

const nz = (s) => String(s || "").replace(/\s+/g, "");
const numOf = (s) => {
  const n = parseFloat(String(s).replace(/,/g, ""));
  return Number.isFinite(n) ? String(n) : "";
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const isSummaryText = (text) => /소방시설적용·안전관리검토서/.test(nz(text));

/** 요약본 머리의 용도 제목(Report.js useTitle과 같은 규칙) */
function useTitleOf(u, date) {
  const grp = USE_GROUPS.find((x) => x.no === u.no);
  const sn = subName(u, date);
  const gl = grp && grp.no !== "-" ? groupLabel(grp.no, grp.label, date) : "";
  return gl && gl !== sn ? `${gl} — ${sn}` : sn;
}

/**
 * @param {Array<Array<{text:string}>>} pages  rowsOf 결과(쪽별 줄)
 * @returns {{mode, input, sel, miss:string[]} | null}
 */
export function parseSummary(pages) {
  const lines = pages.flat().map((r) => r.text.replace(/\s{2,}/g, "  ").trim());
  const all = lines.join("\n");
  if (!isSummaryText(all)) return null;
  const flat = nz(all);
  const miss = [];

  // 신축/기존 + 용도
  const ui = lines.findIndex((l) => /^(신축|기존) 건축물\s*·/.test(l));
  if (ui < 0) return null;
  const mode = /^기존/.test(lines[ui]) ? "existing" : "new";
  const dm = /건축허가일(\d{4})\.(\d{2})\.(\d{2})\./.exec(flat);
  const date = mode === "existing" && dm ? `${dm[1]}-${dm[2]}-${dm[3]}` : "";
  const title = nz(lines[ui].replace(/^(신축|기존) 건축물\s*·/, ""));
  const u = USES.find((x) => nz(useTitleOf(x, date)) === title) || USES.find((x) => nz(useTitleOf(x, "")) === title);
  if (!u) miss.push("대상물 분류");

  // 규모
  const sc = lines.slice(ui + 1, ui + 4).join(" ");
  const gf = (/지상\s*(\d+)\s*층/.exec(sc) || [])[1] || "";
  const bf = (/지하\s*(\d+)\s*층/.exec(sc) || [])[1] || "0";
  const area = numOf((/연면적\s*([\d,.]+)\s*㎡/.exec(sc) || [])[1] || "");

  // 층별 바닥면적(「층별 바닥면적」 ~ 「입력·선택 사항」/「설치 대상」)
  const sect = (from, tos) => {
    const a = lines.findIndex((l) => nz(l).startsWith(from));
    if (a < 0) return "";
    let b = lines.findIndex((l, i) => i > a && tos.some((t) => nz(l).startsWith(t)));
    if (b < 0) b = Math.min(lines.length, a + 12);
    return lines.slice(a, b).join(" ").slice(from.length + 1);
  };
  const fs = sect("층별바닥면적", ["입력·선택사항", "설치대상", "설치할", "적용"]).replace(/^바닥면적/, "");
  const floors = [];
  const re = /(지하\s*)?(\d+)\s*층\s+([\d,.]+\s*㎡|—)(\s*무창층)?/g;
  let m;
  while ((m = re.exec(fs))) {
    const level = (m[1] ? -1 : 1) * Number(m[2]);
    if (floors.some((f) => f.level === level)) continue;
    floors.push({ level, area: m[3] === "—" ? "" : numOf(m[3]), windowless: level > 0 && !!m[4] });
  }
  if (/·/.test(fs) && u && u.id === "mixed") miss.push("복합건축물 층별 용도");

  // 입력·선택 사항 — 긴 라벨부터 맞추고, 맞춘 글자는 지워서 짧은 라벨이 다시 맞지 않게
  let it = nz(sect("입력·선택사항", ["설치대상", "설치할", "적용"]));
  const f = {};
  let occ = "";
  let useArea = "";
  const take = (rx) => {
    const r = rx.exec(it);
    if (r) it = it.replace(r[0], "");
    return r;
  };
  const { NUMS, PICKS, CHECKS } = _keys;
  let r = take(/수용인원([\d,.]+)명/);
  if (r) occ = numOf(r[1]);
  r = take(/이용도바닥면적합계([\d,.]+)㎡/);
  if (r) useArea = numOf(r[1]);
  for (const [k, [label, map]] of Object.entries(PICKS).sort((a, b) => b[1][0].length - a[1][0].length)) {
    for (const [v, show] of Object.entries(map)) if (take(new RegExp(`${esc(nz(label))}:${esc(nz(show))}`))) f[k] = v;
  }
  for (const [k, [label, unit]] of Object.entries(NUMS).sort((a, b) => b[1][0].length - a[1][0].length)) {
    r = take(new RegExp(`${esc(nz(label))}([\\d,.]+)${esc(unit)}`));
    if (r) f[k] = numOf(r[1]);
  }
  for (const [k, label] of Object.entries(CHECKS).sort((a, b) => b[1].length - a[1].length)) if (take(new RegExp(esc(nz(label))))) f[k] = true;

  // 대상명 — 제목 다음 줄(작성일 앞)
  const ti = lines.findIndex((l) => /소방시설 적용·안전관리 검토서/.test(l));
  const nm = ti >= 0 && lines[ti + 1] && !/^작성일/.test(lines[ti + 1]) ? lines[ti + 1].trim() : "";

  // 담당자 의견(신축 요약본) — 「담당자 의견」 다음 줄부터 「업무 참고용」 앞까지(쪽 머리·꼬리 줄 제외)
  const sel = {};
  const mi = lines.findIndex((l) => nz(l) === "담당자의견");
  if (mi >= 0) {
    const body = [];
    for (const l of lines.slice(mi + 1)) {
      if (/^업무 참고용/.test(l)) break;
      if (/^https?:\/\/\S+\s+\d+\/\d+$/.test(l) || /^\d{2}\. \d{1,2}\. \d{1,2}\. (오전|오후)/.test(l)) continue;
      body.push(l);
    }
    if (body.join("").trim()) sel.memo = body.join("\n").trim();
  }
  if (mode === "existing") miss.push("사용승인일");
  if (/\(제외\)/.test(flat)) miss.push("설치 제외 선택");
  const input = {
    action: "new",
    name: nm,
    date,
    grp: u ? u.no : "",
    use: u ? u.id : "",
    area,
    gf,
    bf,
    occ,
    useArea,
    floors,
    f,
  };
  // 입력 화면과 같은 층 목록(지하 깊은 층부터, 빈 층도 칸 유지)
  const byLv = new Map(floors.map((x) => [x.level, x]));
  input.floors = syncFloors(input).map((x) => byLv.get(x.level) || x);
  return { mode, input, sel, miss };
}
