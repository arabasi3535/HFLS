// (v2.73.0) 현장 검사 — 글자 다루기(순수 함수, 시험 가능)

export const KINDS = [
  { id: "comp", label: "완공검사", title: "소방시설 완공검사 지적사항" },
  { id: "fsi", label: "화재안전조사", title: "화재안전조사 지적사항" },
  { id: "etc", label: "현장 점검", title: "현장 점검 지적사항" },
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) || KINDS[0];

/** 자주 쓰는 지적 문구(누르면 내용에 넣음) */
export const PHRASES = [
  "감지기 정온식으로 변경",
  "감지기 미설치",
  "감지기 위치 부적정",
  "유도등 점등 불량",
  "유도등 미설치",
  "비상조명등 점등 불량",
  "소화기 압력 미달",
  "소화기 미비치",
  "SP헤드 살수 장애",
  "방화문 자동 닫힘 불량",
  "피난통로 물건 적치",
  "수신기 표시 불량",
];

const PLACE = /^(?:[가-힣A-Za-z0-9]*(?:실|장|방|홀|로비|복도|계단|주방|화장실|창고|사무실|객실|호|세대|현관|베란다|발코니|램프|피트|덕트|식당|매장|강당|교실|병실|대피실|기계실|전기실|발전기실|펌프실|주차장|옥상|옥탑))$/;
const FLOOR = /^(?:지하\s*\d+\s*층|지상\s*\d+\s*층|\d+\s*층|B\s*\d+|옥상|옥탑|지하|전층|각층|[가-힣A-Za-z0-9]+동)$/i;

/** 말한 문장 → { loc, text } — 앞부분 층·장소를 위치로(「3층 주방 감지기 정온식으로 변경」 → 3층 주방 / 감지기 정온식으로 변경) */
export function splitLoc(raw) {
  const s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return { loc: "", text: "" };
  // 쉼표가 있으면 그 앞이 위치
  const c = s.match(/^([^,，]{1,20})[,，]\s*(.+)$/);
  if (c) return { loc: c[1].trim(), text: c[2].trim() };
  const w = s.split(" ");
  const loc = [];
  let i = 0;
  // 「지하 1층」처럼 띄어 말한 층
  if (/^지하$|^지상$/.test(w[0]) && w[1] && /^\d+\s*층$/.test(w[1])) {
    loc.push(`${w[0]}${w[1]}`);
    i = 2;
  } else if (FLOOR.test(w[0])) {
    loc.push(w[0]);
    i = 1;
  }
  if (loc.length && w[i] && PLACE.test(w[i]) && w.length > i + 1) {
    loc.push(w[i]);
    i += 1;
  } else if (!loc.length && PLACE.test(w[0]) && w.length > 1) {
    loc.push(w[0]);
    i = 1;
  }
  if (!loc.length || i >= w.length) return { loc: "", text: s };
  return { loc: loc.join(" "), text: w.slice(i).join(" ") };
}

const safe = (v) => String(v || "").replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim().slice(0, 40) || "대상물";
const ymd = (d) => {
  const t = new Date(d || Date.now());
  const z = (n) => String(n).padStart(2, "0");
  return `${t.getFullYear()}${z(t.getMonth() + 1)}${z(t.getDate())}`;
};
/** 파일 이름 — 「○○근린생활시설_완공검사_지적사항_20261215.pdf」 */
export function fileName(insp, type = "지적사항", when) {
  return `${safe(insp && insp.name)}_${kindOf(insp && insp.kind).label.replace(/\s/g, "")}_${type}_${ymd(when || (insp && insp.at))}.pdf`;
}
export const backupName = () => `현장검사_백업_${ymd()}.json`;

/** 날짜 표시 「2026. 12. 15.(화) 14:05」 */
export function fmtWhen(v, time = true) {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const z = (n) => String(n).padStart(2, "0");
  const wd = "일월화수목금토"[d.getDay()];
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.(${wd})${time ? ` ${z(d.getHours())}:${z(d.getMinutes())}` : ""}`;
}
