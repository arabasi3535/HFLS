import { lazy, Suspense, useEffect, useState } from "react";
import { useGo } from "../lib/panel";
import PumpCalc from "./PumpCalc";
import HazmatCalc from "./HazmatCalc";
import CombustibleCalc from "./CombustibleCalc";
import AcademyCalc, { newUnit } from "./AcademyCalc";
import { windowlessFloor, occupancy, OCC_TYPES, areaVal } from "../law/tools";
import { useBackHistory } from "../lib/backNav";
import CalcShare from "./CalcShare";
import { useDbg, dbgLog } from "../lib/dbg";
import { windowlessReport, occReport, cbReport, hzReport, academyReport } from "../lib/calcReport";

const DateCalc = lazy(() => import("./DateCalc")); // (v2.76.0) 민원 날짜계산기 — 근거 데이터가 커서 열 때만 불러옴

// ============================================================
// 보조 계산기 탭 — 무창층 판정 · 수용인원 산정 · 특수가연물 배수 판정 · 소화펌프 용량 산정 · 위험물 지정수량 배수 판정 · 학원 다중이용업소 판단
// ============================================================

const KEY = "hfls_tools_v1";
/** (v2.38.20) 앱을 새로 열면 수용인원 「산정 구분」·특수가연물 「용도」는 전에 고른 값을 다시 채우지 않고 빈 칸으로 시작
 *  — 예전 판(용도 기본 공장)이 저장해 둔 값이 남아 「공장」이 골라진 채 보였음. 같은 창에서 탭을 옮겼다 돌아오면 그대로 둠 */
const SESSION = "hfls_tools_session";
export const freshStart = (v) => {
  const out = { ...v };
  if (out.cb) {
    const { use, ...rest } = out.cb;
    out.cb = rest;
  }
  if (out.occ) {
    const { type, ...rest } = out.occ;
    out.occ = rest;
  }
  return out;
};
const load = () => {
  let v;
  try {
    v = JSON.parse(localStorage.getItem(KEY) || "null") || {};
  } catch (e) {
    return {};
  }
  try {
    if (!sessionStorage.getItem(SESSION)) {
      sessionStorage.setItem(SESSION, "1");
      return freshStart(v);
    }
  } catch (e) {
    return freshStart(v);
  }
  return v;
};
const save = (v) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch (e) {
    /* 저장 불가 환경 */
  }
};
const fmt = (x, d = 2) => (x === null || x === undefined ? "—" : Number(x).toLocaleString("ko-KR", { maximumFractionDigits: d }));
const row0 = () => ({ w: "", h: "", cnt: "1", excluded: false });
const AREA_N = 8; // 면적 직접 입력 — 한 줄 칸 수
const areaRow = () => Array(AREA_N).fill("0");
const floor0 = (level) => ({ level, area: "", doors: level === 1 ? [row0()] : [], windows: [row0()], areas: areaRow() });

/** 개구부 면적 입력 — 「개구부 면적 계산」(가로×세로×개수)에서 나온 면적은 자동 칸(읽기 전용), 그 밖은 직접 입력(기본값 0) — 합계는 둘을 더함 */
function AreaInputs({ values, direct, auto = [], onChange }) {
  const vals = values && values.length ? values : areaRow();
  const set = (i, v) => onChange(vals.map((x, j) => (j === i ? v : x)));
  const autoSum = auto.reduce((s, a) => s + a.area, 0);
  return (
    <div className="tl-op tl-direct">
      <div className="tl-op-h">
        <span>
          개구부 면적 입력(㎡) <small className="tl-hint">면적*개수 가능(예: 2.4*3)</small>
        </span>
        <span className="tl-direct-act">
          <b>{fmt(direct + autoSum)}㎡</b>
          <button type="button" className="w-link" onClick={() => onChange([...vals, ...areaRow()])}>
            + 줄 추가
          </button>
          {vals.length > AREA_N && (
            <button type="button" className="w-link" onClick={() => onChange(vals.slice(0, vals.length - AREA_N))}>
              − 줄 삭제
            </button>
          )}
        </span>
      </div>
      <div className="tl-direct-grid">
        {auto.map((a, i) => (
          <input key={`a${i}`} className="tl-auto" type="text" readOnly value={fmt(a.area)} title={`개구부 면적 계산 — ${a.label}`} aria-label={`계산된 개구부 면적 ${i + 1}`} />
        ))}
        {vals.map((v, i) => {
          const val = areaVal(v);
          const bad = String(v).trim() !== "" && val === null;
          return (
            <input
              key={i}
              type="text"
              inputMode="decimal"
              value={v}
              title={bad ? "숫자 또는 면적*개수로 입력" : val !== null && /[*×xX]/.test(String(v)) ? `= ${fmt(val)}㎡` : ""}
              aria-label={`개구부 면적 ${i + 1}`}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set(i, e.target.value)}
              onBlur={(e) => e.target.value === "" && set(i, "0")}
            />
          );
        })}
      </div>
    </div>
  );
}

function OpeningTable({ title, rows, onChange }) {
  const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="tl-op">
      <div className="tl-op-h">
        <span>{title}</span>
        <button type="button" className="w-link" onClick={() => onChange([...rows, row0()])}>
          + 줄 추가
        </button>
      </div>
      <div className="tl-op-row tl-op-head">
        <span>가로(m)</span>
        <span>세로(m)</span>
        <span>개수</span>
        <span>면적(㎡)</span>
        <span title="창살·높이 1.2m 초과·도로/빈터 미접면·파괴 곤란 유리 등">제외</span>
        <span />
      </div>
      {rows.map((r, i) => (
        <div key={i} className={`tl-op-row ${r.counted === false && !r.empty ? "off" : ""}`}>
          <input type="number" inputMode="decimal" value={r.w} onChange={(e) => set(i, "w", e.target.value)} />
          <input type="number" inputMode="decimal" value={r.h} onChange={(e) => set(i, "h", e.target.value)} />
          <input type="number" inputMode="numeric" value={r.cnt} onChange={(e) => set(i, "cnt", e.target.value)} />
          <span className="tl-num" title={r.reason || ""}>
            {r.empty ? "—" : fmt(r.area)}
            {r.reason && !r.empty && r.reason !== "미입력" && <em>{r.reason}</em>}
          </span>
          <input type="checkbox" checked={!!r.excluded} onChange={(e) => set(i, "excluded", e.target.checked)} />
          <button type="button" className="tl-x" onClick={() => onChange(rows.filter((_, j) => j !== i))} title="삭제">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

const modeName = (m) => (m === "existing" ? "기존 건축물" : "신축 건축물");
const lvName = (l) => (l < 0 ? `지하 ${-l}층` : `지상 ${l}층`);

/** 입력 화면에서 보낸 층·바닥면적으로 계산기 층 목록 구성 — 새로 보낼 때마다 개구부 입력은 비우고 층·바닥면적(기본정보)만 가져옴 */
export function floorsFromLink(link) {
  const list = ((link && link.floors) || []).filter((f) => f && f.level).map((f) => ({ ...floor0(f.level), area: f.area ?? "" }));
  return list.length ? list : [floor0(1)];
}

/** 입력 화면에서 계산기를 열 때 계산기 상태 — 새로 보낸 것(at이 다름)이면 입력을 비우고 새로 시작, 같으면 그대로(계산기 탭 안에서 옮겼다 돌아온 경우)
 *  무창층: 층·바닥면적(기본정보)만 가져옴 / 수용인원: 입력 모두 비움(v2.44.0) */
export function linkedPart(prev, link) {
  if (prev && ((prev.link && prev.link.at === link.at) || prev.seenAt === link.at)) return prev;
  // (v2.55.0) 특수가연물 — 입력한 품명은 그대로 두고 연결·용도만 맞춤
  if (link.kind === "cb") return { ...(prev || {}), seenAt: undefined, link: { mode: link.mode, at: link.at }, use: link.use === "factory" ? "factory" : ["warehouse", "logistics"].includes(link.use) ? "warehouse" : (prev && prev.use) || "" }; // (v2.86.2) 공장·창고가 아니면 고르지 않은 채
  if (link.kind === "windowless") return { floors: floorsFromLink(link), link: { mode: link.mode, at: link.at, floors: (link.floors || []).filter((f) => f && f.level).map((f) => ({ level: f.level, area: f.area ?? "" })) } };
  return { link: { mode: link.mode, at: link.at } };
}

/** 「초기화」 — 층·바닥면적과 「입력에서 열었습니다」 연결까지 모두 지움(v2.49.0). 같은 입력에서 다시 채워지지 않게 seenAt만 기억 */
export function resetPart(kind, st) {
  const seen = st && (st.link ? st.link.at : st.seenAt);
  const base = kind === "windowless" ? { floors: [floor0(1)] } : {};
  return seen !== undefined ? { ...base, seenAt: seen } : base;
}

function Windowless({ st, setSt, onApply }) {
  useDbg("WL");
  const floors = st.floors && st.floors.length ? st.floors : [floor0(1)];
  const setFloors = (f) => setSt({ ...st, floors: f });
  const upd = (i, patch) => {
    dbgLog("upd" + JSON.stringify(patch) + " st=" + JSON.stringify(floors.map((f) => f.area)));
    setFloors(floors.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  };
  const addFloor = () => setFloors([...floors, floor0(Math.max(0, ...floors.map((f) => f.level)) + 1)]);
  const results = floors.map((fl) => ({ level: fl.level, ...windowlessFloor(fl) }));
  const ground = results.filter((r) => r.level > 0);
  const decided = ground.filter((r) => (r.status === "무창층" || r.status === "유창층") && !r.noInput);
  const link = st.link;
  const apply = () => {
    const v = {};
    for (const r of decided) v[r.level] = r.status === "무창층";
    onApply(link.mode, "windowless", v);
  };
  return (
    <div className="tl-body">
      {link && <div className="tl-linked">{modeName(link.mode)} 입력에서 열었습니다.</div>}
      {floors.map((fl, i) => {
        const r = results[i];
        if (fl.level < 0)
          return (
            <div key={i} className="tl-floor ug">
              <div className="tl-floor-h">
                <b>{lvName(fl.level)}</b>
                <span className="tl-ug-area">바닥면적 {fl.area !== "" && fl.area !== undefined ? `${fmt(fl.area)}㎡` : "—"}</span>
                <span className="tl-badge ug">지하층</span>
                <button type="button" className="tl-x" title="층 삭제" onClick={() => setFloors(floors.filter((_, j) => j !== i))}>
                  ×
                </button>
              </div>
            </div>
          );
        return (
          <div key={i} className={`tl-floor ${r.status === "무창층" ? "wl" : r.status === "유창층" ? "ok" : ""}`}>
            <div className="tl-floor-h">
              <b>{lvName(fl.level)}</b>
              <label className="tl-area">
                바닥면적(㎡)
                <input type="number" inputMode="decimal" value={fl.area} onChange={(e) => upd(i, { area: e.target.value })} />
              </label>
              <span className={`tl-badge ${r.status === "무창층" ? "wl" : r.status === "유창층" ? "ok" : ""}`}>{r.status}</span>
              {floors.length > 1 && (
                <button type="button" className="tl-x" title="층 삭제" onClick={() => setFloors(floors.filter((_, j) => j !== i))}>
                  ×
                </button>
              )}
            </div>
            <AreaInputs
              values={fl.areas}
              direct={r.direct}
              auto={[...r.doors.map((x) => ({ ...x, label: "문" })), ...r.windows.map((x) => ({ ...x, label: "창문" }))].filter((x) => x.counted && x.area > 0)}
              onChange={(areas) => upd(i, { areas })}
            />
            <details className="tl-calcbox">
              <summary>개구부 면적 계산</summary>
              {fl.level === 1 && <OpeningTable title="문(출입구)" rows={r.doors} onChange={(rows) => upd(i, { doors: rows.map(({ w, h, cnt, excluded }) => ({ w, h, cnt, excluded })) })} />}
              <OpeningTable title="창문" rows={r.windows} onChange={(rows) => upd(i, { windows: rows.map(({ w, h, cnt, excluded }) => ({ w, h, cnt, excluded })) })} />
            </details>
            {r.limit !== null && (
              <div className="tl-calc">
                유효 개구부 합계 <b>{fmt(r.sum)}㎡</b> {r.status === "무창층" ? "≤" : ">"} 바닥면적 {fmt(r.area)}㎡ × 1/30 = <b>{fmt(r.limit)}㎡</b>
                <span className="tl-ratio">(개구부 비율 {fmt(r.ratio * 100, 2)}% · 기준 3.33%)</span>
                {r.status === "무창층" && <div className="tl-need">유창층이 되려면 개구부가 {fmt(r.need)}㎡를 넘게 더 필요합니다.</div>}
              </div>
            )}
          </div>
        );
      })}
      <div className="tl-actions">
        <button type="button" className="w-reset" onClick={addFloor}>
          + 층 추가
        </button>
      </div>
      {link && onApply && (
        <div className="tl-apply">
          <div className="tl-apply-sum">
            {ground.map((r) => (
              <span key={r.level} className={`tl-badge ${r.noInput ? "" : r.status === "무창층" ? "wl" : r.status === "유창층" ? "ok" : ""}`}>
                {r.level}층 {r.noInput ? "개구부 미입력" : r.status}
              </span>
            ))}
          </div>
          {decided.length < ground.length && (
            <div className="w-hint">「입력 필요」·「개구부 미입력」 층은 반영하지 않고 입력 화면의 체크를 그대로 둡니다. 개구부가 전혀 없는 층은 입력 화면에서 직접 무창층에 체크하십시오.</div>
          )}
          <button type="button" className="w-run" disabled={!decided.length} onClick={apply}>
            판정 결과를 {modeName(link.mode)} 무창층 칸에 반영 →
          </button>
        </div>
      )}
      <details className="tl-ref">
        <summary>개구부 인정 요건 · 업무처리 지침</summary>
        <ul>
          <li>
            <b>정의</b>: 지상층 중 아래 요건을 모두 갖춘 개구부 면적 합계가 해당 층 바닥면적(건축법 시행령 제119조제1항제3호)의 <b>1/30 이하</b>인 층 — 소방시설법 시행령 제2조제1호
          </li>
          <li>가. 지름 50cm 이상의 원이 내접할 수 있을 것 — 가로·세로 중 하나라도 0.5m 미만이면 자동 제외. 창틀은 빼고 문이 열리는 부분 또는 파괴 가능한 유리 부분 치수로 입력</li>
          <li>나. 바닥면에서 개구부 밑부분까지 1.2m 이내 — 지름 50cm 원이 내접하는 부분의 하단 기준</li>
          <li>다. 도로(일반도로 4m, 막다른 도로 2m — 건축법 제2조제11호·제44조제1항 준용) 또는 차량이 진입할 수 있는 빈터를 향할 것</li>
          <li>라. 창살 그 밖의 장애물이 없을 것</li>
          <li>
            마. 내부 또는 외부에서 쉽게 파괴·개방할 수 있을 것 — 일반유리 6mm 이하, 강화유리 5mm 이하, 복층유리(일반 6mm 이하+공기층+일반 6mm 이하 / 강화 5mm 이하+공기층+강화 5mm 이하), 그 밖에 소방서장이 인정하는 것
          </li>
          <li>프로젝트창: 하부창이 요건을 갖추고 상부창이 쉽게 파괴 가능한 유리로서 지름 50cm 원이 내접하면 상·하부 모두 인정</li>
          <li>삼중유리: 지침의 인정 유리(일반·강화·복층)에 없고 일반적으로 쉽게 파괴하기 어려워 원칙적으로 인정하지 않음 — 관할 소방서와 협의 / 로이(Low-E)유리: 코팅 유리이므로 바탕 유리가 일반유리(6mm 이하)인지 강화유리(5mm 이하)인지로 판단(2025.9.16. 연찬)</li>
          <li>요건(나~마)을 갖추지 못한 개구부는 「제외」에 체크하십시오.</li>
        </ul>
        <div className="det-ref">출처: 「무창층 기준해석에 대한 업무처리 지침」(사용자 제공 자료)</div>
      </details>
    </div>
  );
}

function Occupancy({ st, setSt, onToAcademy, onApply }) {
  const v = { type: "", area: "", excl: "", staff: "", beds1: "", beds2: "", nobedArea: "", seatArea: "", fixedSeats: "", benchWidth: "", ...st };
  const set = (k, x) => setSt({ ...v, [k]: x });
  const r = occupancy(v);
  const t = OCC_TYPES.find((x) => x.id === v.type); // (v2.86.2) 처음엔 산정 구분을 고르지 않은 채 시작
  const F = ({ label, k, hint }) => (
    <label className="w-field">
      <span className="w-label">{label}</span>
      <input type="number" inputMode="decimal" value={v[k]} onChange={(e) => set(k, e.target.value)} />
      {hint && <span className="w-hint">{hint}</span>}
    </label>
  );
  return (
    <div className="tl-body">
      {st.link && <div className="tl-linked">{modeName(st.link.mode)} 입력에서 열었습니다.</div>}
      <label className="w-field">
        <span className="w-label">산정 구분(용도)</span>
        <select value={v.type} onChange={(e) => set("type", e.target.value)}>
          <option value="">산정 구분 선택</option>
          {OCC_TYPES.map((o) => (
            <option key={o.id} value={o.id}>
              {o.no} {o.label} — 예: {o.ex}
            </option>
          ))}
        </select>
      </label>
      {!t ? (
        <div className="dcx-wait" role="status">
          <b>산정 구분</b> 선택 시 다음 단계 표시
        </div>
      ) : (
        <>
        <div className="w-grid2">
          {(t.id === "bed" || t.id === "nobed") && F({ label: "종사자 수(명)", k: "staff" })}
          {t.id === "bed" && F({ label: "1인용 침대(개)", k: "beds1" })}
          {t.id === "bed" && F({ label: "2인용 침대(개)", k: "beds2", hint: "2개로 산정" })}
          {t.id === "bed" && F({ label: "온돌(침대 없는) 객실 바닥면적(㎡)", k: "nobedArea", hint: "침대 객실과 함께 있을 때 — ÷ 3㎡ 가산(복도·계단·화장실 제외)" })}
          {t.id !== "bed" && F({ label: "해당 용도 바닥면적 합계(㎡)", k: "area" })}
          {t.id !== "bed" && F({ label: "제외 면적(㎡)", k: "excl", hint: "복도(준불연재료 이상, 바닥~천장 벽 구획)·계단·화장실" })}
          {t.id === "hall" && F({ label: "관람석(의자 설치) 부분 면적(㎡)", k: "seatArea", hint: "의자 수로 산정하는 부분 — 면적 산정에서 제외" })}
          {t.id === "hall" && F({ label: "고정식 의자(석)", k: "fixedSeats" })}
          {t.id === "hall" && F({ label: "긴 의자 정면너비 합계(m)", k: "benchWidth", hint: "÷ 0.45m — 의자마다 나누어 소수점 이하를 버려 합산하는 방식과 다를 수 있음" })}
        </div>
        <div className="tl-result">
          {r.ok ? (
            <>
              <div className="tl-big">
                수용인원 <b>{r.result.toLocaleString("ko-KR")}</b>명
              </div>
              <ol className="tl-steps">
                {r.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
                <li>소수점 이하 반올림 → {r.result.toLocaleString("ko-KR")}명</li>
              </ol>
            </>
          ) : (
            <div className="w-err">{r.msg}</div>
          )}
        </div>
        </>
      )}
      <div className="tl-actions">
        {st.link && onApply && r.ok && (
          <button type="button" className="w-run" onClick={() => onApply(st.link.mode, "occ", r.result)}>
            수용인원 {r.result.toLocaleString("ko-KR")}명을 {modeName(st.link.mode)}에 반영 →
          </button>
        )}
        {onToAcademy && v.type === "class" && r.ok && (
          <button type="button" className="w-run" onClick={() => onToAcademy(v.area, v.excl)}>
            학원 다중이용업소 판단에 학원으로 추가 →
          </button>
        )}
      </div>
      <details className="tl-ref">
        <summary>산정 기준 — 소방시설법 시행령 제17조 [별표7]</summary>
        <ul>
          <li>제1호가목 침대가 있는 숙박시설: 종사자 수 + 침대 수(2인용 침대는 2개)</li>
          <li>제1호나목 침대가 없는 숙박시설: 종사자 수 + 숙박시설 바닥면적 합계 ÷ 3㎡</li>
          <li>제2호가목 강의실·교무실·상담실·실습실·휴게실: 바닥면적 합계 ÷ 1.9㎡</li>
          <li>제2호나목 강당, 문화 및 집회시설, 운동시설, 종교시설: 바닥면적 합계 ÷ 4.6㎡ (관람석의 고정식 의자 부분은 의자 수, 긴 의자는 정면너비 ÷ 0.45m)</li>
          <li>제2호다목 그 밖의 특정소방대상물: 바닥면적 합계 ÷ 3㎡</li>
          <li>비고1: 복도(「건축법 시행령」 제2조제11호 준불연재료 이상으로 바닥에서 천장까지 벽으로 구획한 것)·계단·화장실 바닥면적 제외 / 비고2: 소수점 이하 반올림</li>
          <li>고정식 의자 관람석이 있으면 (바닥면적 − 의자 설치 부분) ÷ 4.6㎡ + 고정식 의자 수로 합산 — 법제처 법령해석(별표7 제2호나목, 운동시설 관람석)</li>
        </ul>
      </details>
    </div>
  );
}

function Pump() {
  return (
    <div className="tl-body tl-pump">
      <div className="tl-intro tl-intro-row">
        <span>스프링클러설비 펌프 양정(H = H₁ + H₂ + 10m)·토출량·전동기 출력·수원 용량 계산 — NFPC·NFTC 103 기준.</span>
      </div>
      <PumpCalc />
    </div>
  );
}

const SUBS = [
  ["windowless", "무창층 판정"],
  ["occ", "수용인원 산정"],
  ["cb", "특수가연물 배수 판정"],
  ["haz", "위험물 지정수량 배수 판정"],
  ["academy", "학원 다중이용업소 판단"],
  ["dates", "민원 날짜계산기", true], // (v2.76.0) 검증 전 — 관리자 모드에서만 보임 / (v2.86.2) 소화펌프 앞으로
  ["pump", "소화펌프 용량 산정"],
];

export default function Tools({ link, onApply, adminMode }) {
  const subs = SUBS.filter((x) => !x[2] || adminMode);
  const [all, setAll] = useState(() => {
    dbgLog("load");
    return load();
  });
  dbgLog("rT" + JSON.stringify(all.windowless && all.windowless.floors ? all.windowless.floors.map((f) => f.area) : null));
  useDbg("Tools", all.windowless && all.windowless.floors ? all.windowless.floors.map((f) => f.area) : null);
  const [sub, setSub] = useState(() => {
    const s = link ? link.kind : all.sub;
    return subs.some(([k]) => k === s) ? s : "windowless"; // (v2.49.0) 착공·감리 판정 탭 삭제 — 결과 화면에서 바로 판정
  });
  const goSub = useBackHistory(sub, setSub, undefined, (k) => adminMode || k !== "dates"); // (v2.74.0) 휴대폰 뒤로가기 → 직전 하위 탭
  // (v2.76.0) 관리자 모드를 끄면 날짜계산기에서 첫 계산기로
  useEffect(() => {
    if (!adminMode && sub === "dates") setSub("windowless");
  }, [adminMode, sub]);
  // 입력 화면 → 무창층·수용인원 계산기 연결(새로 보낸 것만 반영)
  useEffect(() => {
    if (!link) return;
    setAll((p) => {
      const prev = p[link.kind] || {};
      const next = linkedPart(prev, link);
      return next === prev ? p : { ...p, [link.kind]: next };
    });
    setSub(link.kind);
  }, [link]);
  useEffect(() => save({ ...all, sub }), [all, sub]);
  // (v2.38.25) 영상 자료 「앱에서 해 보기」 — 이미 열려 있는 보조 계산기에도 하위 탭 이동 전달
  useGo("tools", (d) => d.sub && subs.some(([k]) => k === d.sub) && goSub(d.sub));
  const part = (k) => [all[k] || {}, (v) => setAll((p) => {
    dbgLog("set:" + k + " " + JSON.stringify(v && v.floors ? v.floors.map((f) => f.area) : "-") + " prev=" + JSON.stringify(p[k] && p[k].floors ? p[k].floors.map((f) => f.area) : "-"));
    return { ...p, [k]: v };
  })];
  const [pumpSeen, setPumpSeen] = useState(sub === "pump");
  useEffect(() => {
    if (sub === "pump") setPumpSeen(true);
  }, [sub]);
  const [wl, setWl] = part("windowless");
  const [oc, setOc] = part("occ");
  const [hz, setHz] = part("haz");
  const [cb, setCb] = part("cb");
  const [ac, setAc] = part("academy");
  const toAcademy = (area, excl) => {
    const floors = ac.floors && ac.floors.length ? ac.floors : [{ id: "f0", name: "1층", fireFloor: false, units: [] }];
    const f0 = floors[0];
    const blank = f0.units.length === 1 && f0.units[0].kind === "academy" && !f0.units[0].area && !f0.units[0].name;
    const u = newUnit({ area: area ?? "", excl: excl ?? "" });
    setAc({ ...ac, floors: [{ ...f0, units: blank ? [u] : [...f0.units, u] }, ...floors.slice(1)] });
    goSub("academy");
  };
  return (
    <div className="tools">
      <nav className="tl-tabs">
        {subs.map(([k, l]) => (
          <button key={k} type="button" className={sub === k ? "on" : ""} onClick={() => goSub(k)}>
            {l}
          </button>
        ))}
      </nav>
      {sub === "windowless" && <Windowless st={wl} setSt={setWl} onApply={onApply} />}
      {sub === "occ" && <Occupancy st={oc} setSt={setOc} onToAcademy={toAcademy} onApply={onApply} />}
      {sub === "cb" && <CombustibleCalc st={cb} setSt={setCb} onApply={onApply} />}
      {sub === "haz" && <HazmatCalc st={hz} setSt={setHz} />}
      {sub === "academy" && <AcademyCalc st={ac} setSt={setAc} />}
      {/* (v2.38.43) 결과서 — 미리보기·PDF 저장·공유하기(펌프·날짜계산기는 각 화면 안에) */}
      {sub === "windowless" && <CalcShare build={() => windowlessReport(wl)} wait="바닥면적과 개구부를 넣으면 결과서를 만들 수 있습니다." />}
      {sub === "occ" && <CalcShare build={() => occReport(oc)} wait="산정 구분과 면적(인원)을 넣으면 결과서를 만들 수 있습니다." />}
      {sub === "cb" && <CalcShare build={() => cbReport(cb)} wait="용도·품명·수량을 넣으면 결과서를 만들 수 있습니다." />}
      {sub === "haz" && <CalcShare build={() => hzReport(hz)} wait="물질과 수량을 넣으면 결과서를 만들 수 있습니다." />}
      {sub === "academy" && <CalcShare build={() => academyReport(ac)} wait="학원 바닥면적을 넣으면 결과서를 만들 수 있습니다." />}
      {adminMode && sub === "dates" && (
        <Suspense fallback={<div className="empty">불러오는 중…</div>}>
          <DateCalc />
        </Suspense>
      )}
      {/* 펌프 계산기는 한 번 연 뒤에는 다른 계산기로 바꿔도 입력값 유지 */}
      {pumpSeen && (
        <div style={{ display: sub === "pump" ? "block" : "none" }}>
          <Pump />
        </div>
      )}
    </div>
  );
}
