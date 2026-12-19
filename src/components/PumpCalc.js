// ============================================================
// 소화펌프 용량 산정기 — 스프링클러 펌프 양정 계산기(sp-yangjeong) 원본 그대로 이식
//  · 계산 로직·데이터 표·입력 항목·기본값·문구는 원본(App.jsx)과 동일
//  · (v2.86.3) 화면 디자인만 다른 보조 계산기와 통일 — 원본 Tailwind(pump.css) 대신 앱 공통 색·카드(styles.css의 .pc-*)
// ============================================================
import { useState, useMemo } from "react";
import CalcShare from "./CalcShare";
import { pumpReport } from "../lib/calcReport";

// ─── DATA TABLES ───────────────────────────────────────────────────────────────

const PIPE_DIAMETERS = [25, 32, 40, 50, 65, 80, 100, 125, 150, 200];

// Table 1-3-8(A) : 일반강관 JIS G 3452, 100m당 마찰손실수두(m)
const TABLE_A = {
  1:  [28.36,  8.10,   3.85,   1.19,   0.35,  0.15,  null,  null,  null, null],
  2:  [102.23, 29.19,  13.86,  4.30,   1.28,  0.55,  0.15,  null,  null, null],
  3:  [216.44, 61.81,  29.35,  9.11,   2.70,  1.16,  0.32,  0.11,  null, null],
  4:  [368.54, 105.25, 49.97,  15.51,  4.60,  1.98,  0.54,  0.19,  null, null],
  5:  [556.88, 159.04, 75.51,  23.43,  6.95,  3.00,  0.82,  0.29,  0.12, null],
  6:  [780.27, 222.83, 105.80, 32.83,  9.73,  4.20,  1.15,  0.40,  0.17, null],
  7:  [null,   296.37, 140.72, 43.66,  12.95, 5.58,  1.53,  0.53,  0.23, null],
  8:  [null,   379.42, 180.15, 55.90,  16.57, 7.15,  1.96,  0.68,  0.30, null],
  9:  [null,   471.79, 224.01, 69.50,  20.61, 8.89,  2.43,  0.85,  0.37, 0.10],
  10: [null,   573.32, 272.21, 84.46,  25.04, 10.80, 2.96,  1.03,  0.45, 0.12],
  11: [null,   683.87, 324.70, 100.75, 29.87, 12.88, 3.53,  1.23,  0.53, 0.14],
  12: [null,   803.31, 381.41, 118.35, 35.09, 15.13, 4.14,  1.44,  0.63, 0.16],
  13: [null,   931.53, 442.29, 137.23, 40.69, 17.55, 4.80,  1.67,  0.73, 0.19],
  14: [null,   null,   507.28, 157.40, 46.67, 20.13, 5.51,  1.92,  0.83, 0.22],
  15: [null,   null,   576.34, 178.83, 53.02, 22.87, 6.26,  2.18,  0.95, 0.25],
  16: [null,   null,   649.43, 201.51, 59.75, 25.77, 7.05,  2.45,  1.07, 0.28],
  17: [null,   null,   726.51, 225.42, 66.84, 28.82, 7.89,  2.74,  1.19, 0.31],
  18: [null,   null,   807.54, 250.57, 74.29, 32.04, 8.77,  3.05,  1.33, 0.34],
  19: [null,   null,   892.49, 276.92, 82.11, 35.41, 9.69,  3.37,  1.47, 0.38],
  20: [null,   null,   981.33, 304.49, 90.28, 38.93, 10.66, 3.71,  1.61, 0.42],
  21: [null,   null,   null,   333.25, 98.81, 42.61, 11.66, 4.06,  1.76, 0.46],
  22: [null,   null,   null,   363.20, 107.69,46.44, 12.71, 4.42,  1.92, 0.50],
  23: [null,   null,   null,   394.33, 116.92,50.42, 13.80, 4.80,  2.09, 0.54],
  24: [null,   null,   null,   426.64, 126.50,54.55, 14.93, 5.19,  2.26, 0.59],
  25: [null,   null,   null,   460.10, 136.42,58.83, 16.10, 5.60,  2.43, 0.63],
  26: [null,   null,   null,   494.73, 146.69,63.26, 17.31, 6.02,  2.62, 0.68],
  27: [null,   null,   null,   530.50, 157.29,67.83, 18.56, 6.46,  2.81, 0.73],
  28: [null,   null,   null,   567.43, 168.24,72.55, 19.86, 6.91,  3.00, 0.78],
  29: [null,   null,   null,   605.48, 179.53,77.42, 21.19, 7.37,  3.20, 0.83],
  30: [null,   null,   null,   644.68, 191.15,82.43, 22.56, 7.85,  3.41, 0.89],
};

// Table 1-3-8(B) : 압력배관 JIS G 3454(Sch.40), 100m당 마찰손실수두(m)
const TABLE_B = {
  1:  [30.45,  8.32,   4.03,   1.22,   0.41,  0.18,  null,  null,  null, null],
  2:  [109.76, 30.00,  14.53,  4.38,   1.48,  0.65,  0.17,  null,  null, null],
  3:  [232.39, 63.53,  30.76,  9.28,   3.12,  1.37,  0.37,  0.13,  null, null],
  4:  [395.69, 108.17, 52.38,  15.79,  5.32,  2.33,  0.62,  0.22,  null, null],
  5:  [597.92, 163.45, 79.15,  23.87,  8.04,  3.51,  0.94,  0.33,  0.14, null],
  6:  [837.76, 229.01, 110.90, 33.44,  11.26, 4.92,  1.32,  0.47,  0.20, null],
  7:  [null,   304.59, 147.50, 44.47,  14.97, 6.55,  1.76,  0.62,  0.26, null],
  8:  [null,   389.94, 188.83, 56.94,  19.17, 8.36,  2.25,  0.80,  0.34, null],
  9:  [null,   484.88, 234.80, 70.80,  23.84, 10.42, 2.80,  0.99,  0.42, 0.11],
  10: [null,   589.22, 285.33, 86.04,  28.97, 12.67, 3.40,  1.21,  0.51, 0.13],
  11: [null,   702.84, 340.34, 102.62, 34.55, 15.11, 4.06,  1.44,  0.61, 0.16],
  12: [null,   825.60, 399.79, 120.55, 40.59, 17.75, 4.77,  1.69,  0.72, 0.18],
  13: [null,   957.37, 463.60, 139.79, 47.07, 20.58, 5.53,  1.96,  0.83, 0.21],
  14: [null,   null,   531.72, 160.33, 53.98, 23.61, 6.34,  2.25,  0.95, 0.24],
  15: [null,   null,   604.11, 182.16, 61.33, 26.82, 7.20,  2.55,  1.08, 0.28],
  16: [null,   null,   680.72, 205.26, 69.11, 30.22, 8.12,  2.88,  1.22, 0.31],
  17: [null,   null,   761.51, 229.62, 77.31, 33.81, 9.08,  3.22,  1.36, 0.35],
  18: [null,   null,   846.45, 255.23, 85.94, 37.58, 10.09, 3.58,  1.52, 0.39],
  19: [null,   null,   935.49, 282.08, 94.98, 41.53, 11.16, 3.95,  1.67, 0.43],
  20: [null,   null,   null,   310.16, 104.43,45.67, 12.27, 4.34,  1.84, 0.47],
  21: [null,   null,   null,   339.46, 114.30,49.98, 13.42, 4.76,  2.02, 0.51],
  22: [null,   null,   null,   369.96, 124.57,54.47, 14.63, 5.18,  2.20, 0.56],
  23: [null,   null,   null,   401.67, 135.24,59.14, 15.89, 5.63,  2.38, 0.61],
  24: [null,   null,   null,   434.58, 146.32,63.98, 17.19, 6.09,  2.58, 0.66],
  25: [null,   null,   null,   468.67, 157.80,69.00, 18.53, 6.57,  2.78, 0.71],
  26: [null,   null,   null,   503.94, 169.68,74.20, 19.93, 7.06,  2.99, 0.76],
  27: [null,   null,   null,   540.38, 181.96,79.56, 21.37, 7.57,  3.21, 0.82],
  28: [null,   null,   null,   577.99, 194.61,85.10, 22.86, 8.10,  3.43, 0.88],
  29: [null,   null,   null,   616.76, 207.68,90.81, 24.39, 8.64,  3.66, 0.93],
  30: [null,   null,   null,   656.68, 221.11,96.69, 25.97, 9.20,  3.90, 0.99],
};

// Table 1-3-9 : 관 부속 및 밸브류 상당 직관장(m)
// key: diameter, value: [90엘보, 45엘보, 분류T, 직류T, 게이트밸브, 볼밸브, 앵글밸브, 체크밸브]
const TABLE_9 = {
  25:  [0.90, 0.54, 1.50,  0.27, 0.18, 7.5,  4.5,  2.0],
  32:  [1.20, 0.72, 1.80,  0.36, 0.24, 10.5, 5.4,  2.5],
  40:  [1.50, 0.90, 2.10,  0.45, 0.30, 13.5, 6.5,  3.1],
  50:  [2.10, 1.20, 3.00,  0.60, 0.39, 16.5, 8.4,  4.0],
  65:  [2.40, 1.50, 3.60,  0.75, 0.48, 19.5, 10.2, 4.6],
  80:  [3.00, 1.80, 4.50,  0.90, 0.63, 24.0, 12.0, 5.7],
  100: [4.20, 2.40, 6.30,  1.20, 0.81, 37.5, 16.5, 7.6],
  125: [5.10, 3.00, 7.50,  1.50, 0.99, 42.0, 21.0, 10.0],
  150: [6.00, 3.60, 9.00,  1.80, 1.20, 49.5, 24.0, 12.0],
  200: [6.50, 3.70, 14.00, 4.00, 1.40, 70.0, 33.0, 15.0],
};

const FITTING_NAMES = ["90° 엘보", "45° 엘보", "분류 티(T)", "직류 티(T)", "게이트밸브", "볼밸브", "앵글밸브", "체크밸브"];

// 표 1-3-9 (주) 기준 동일 적용 항목
const FITTING_ALIASES = [
  "",                              // 90° 엘보
  "리듀서 포함",                    // 45° 엘보
  "",                              // 분류 티
  "커플링 포함",                    // 직류 티
  "",                              // 게이트밸브
  "오토밸브·글로브밸브 포함",        // 볼밸브
  "알람밸브·풋밸브·스트레이너 포함", // 앵글밸브
  "",                              // 체크밸브
];

function getTableValue(heads, diamIdx, pipeType) {
  const tbl = pipeType === "A" ? TABLE_A : TABLE_B;
  const row = tbl[heads];
  if (!row) return null;
  return row[diamIdx] ?? null;
}

let segId = 0;
const newSeg = (diam = 50) => ({
  id: ++segId,
  diameter: diam,
  pipeType: "A",
  headCount: 10,
  pipeLength: "",
  fittings: FITTING_NAMES.map(() => ""),
});

// ─── COMPONENTS ────────────────────────────────────────────────────────────────
// (v2.86.3) 디자인만 다른 보조 계산기와 통일 — 계산식·입력 항목·기본값·문구는 그대로, 클래스만 앱 공통 색·카드(pc-*)로

function Badge({ children, color = "orange" }) {
  const cls = color === "orange" ? "b" : color === "blue" ? "a" : "g";
  return <span className={`pc-badge ${cls}`}>{children}</span>;
}

function SectionCard({ step, title, sub, children }) {
  return (
    <div className="pc-card">
      <div className="pc-card-h">
        <div className="pc-step">{step}</div>
        <div>
          <div className="pc-card-t">{title}</div>
          {sub && <div className="pc-card-s">{sub}</div>}
        </div>
      </div>
      <div className="pc-card-b">{children}</div>
    </div>
  );
}

function NumInput({ label, unit, value, onChange, hint }) {
  return (
    <div className="pc-field">
      <label className="w-label">{label}</label>
      <div className="pc-in">
        <input
          type="number"
          step="any"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="pc-num"
          placeholder="0"
        />
        {unit && <span className="pc-unit">{unit}</span>}
      </div>
      {hint && <div className="w-hint">{hint}</div>}
    </div>
  );
}

function ResultRow({ label, value, unit, highlight }) {
  return (
    <div className={`pc-row${highlight ? " hl" : ""}`}>
      <span className="pc-row-k">{label}</span>
      <span className="pc-row-v">
        {value != null && !isNaN(value) ? Number(value).toFixed(3) : "—"} <span className="pc-u">{unit}</span>
      </span>
    </div>
  );
}

// ─── PIPE SEGMENT ──────────────────────────────────────────────────────────────

function PipeSegment({ seg, segNum, onChange, onRemove }) {
  const { pipeType, headCount, diameter } = seg;
  const diamIdx = PIPE_DIAMETERS.indexOf(diameter);
  const hc = Math.max(1, Math.min(30, parseInt(headCount) || 0));
  const tableVal = hc >= 1 && hc <= 30 ? getTableValue(hc, diamIdx, pipeType) : null;

  const fittingEqLen = seg.fittings.reduce((sum, qty, i) => {
    const q = Math.max(0, parseFloat(qty) || 0);
    const eqLen = TABLE_9[diameter]?.[i] ?? 0;
    return sum + q * eqLen;
  }, 0);

  const pipeLen = Math.max(0, parseFloat(seg.pipeLength) || 0);
  const totalEqLen = pipeLen + fittingEqLen;
  const frictionLoss = tableVal != null ? (totalEqLen / 100) * tableVal : null;
  const flowRate = hc * 80;

  return (
    <div className="pc-seg">
      {/* Header */}
      <div className="pc-seg-h">
        <div className="pc-seg-hl">
          <div className="pc-seg-n">
            {segNum}
          </div>
          <span className="pc-seg-d">φ{diameter}mm</span>
          <span className="pc-seg-k">배관 구간</span>
          {tableVal == null && hc > 0 && (
            <Badge color="gray">해당 관경 사용불가</Badge>
          )}
        </div>
        <button
          onClick={onRemove}
          className="tl-x"
        >✕</button>
      </div>

      <div className="pc-seg-b">

        {/* ① 배관 종류 + 헤드 개수 — 구간별 설정 */}
        <div className="pc-box pc-flow">
          <div className="pc-cap pc-full">
            ① 이 구간 설정
          </div>

          {/* 배관 종류 */}
          <div className="pc-field">
            <label className="w-label">배관 종류</label>
            <div className="pc-chips">
              <button
                onClick={() => onChange({ ...seg, pipeType: "A" })}
                className={pipeType === "A" ? "on" : ""}
              >
                일반강관
                <div className="pc-chip-s">JIS G 3452</div>
              </button>
              <button
                onClick={() => onChange({ ...seg, pipeType: "B" })}
                className={pipeType === "B" ? "on" : ""}
              >
                압력배관
                <div className="pc-chip-s">Sch.40</div>
              </button>
            </div>
          </div>

          {/* 헤드 개수 */}
          <div className="pc-field">
            <label className="w-label">헤드 개수</label>
            <div className="pc-in">
              <input
                type="number"
                min="1"
                max="30"
                value={headCount}
                onChange={e => {
                  const v = Math.max(1, Math.min(30, parseInt(e.target.value) || 1));
                  onChange({ ...seg, headCount: v });
                }}
                className="pc-num s"
              />
              <div className="pc-pill">
                <span className="pc-pill-k">토출량</span>
                <span className="pc-pill-v">{flowRate} Lpm</span>
              </div>
            </div>
            <div className="w-hint">1~30개 (1개당 80 Lpm)</div>
          </div>
        </div>

        {/* ② 관경 + 직관 길이 */}
        <div className="pc-flow">
          <div className="pc-field">
            <label className="w-label">② 관경 선택</label>
            <select
              value={diameter}
              onChange={e => onChange({ ...seg, diameter: Number(e.target.value) })}
              className="pc-sel"
            >
              {PIPE_DIAMETERS.map(d => (
                <option key={d} value={d}>{d}mm</option>
              ))}
            </select>
          </div>
          <NumInput
            label="직관 배관 길이"
            unit="m"
            value={seg.pipeLength}
            onChange={v => onChange({ ...seg, pipeLength: v })}
          />
        </div>

        {/* ③ 부속류 및 밸브류 */}
        <div>
          <div className="w-label">③ 부속류 및 밸브류 수량 (개)</div>
          <div className="pc-fit">
            {FITTING_NAMES.map((name, i) => (
              <div key={i} className="pc-field">
                <label className="pc-fit-k" title={name}>{name}</label>
                {FITTING_ALIASES[i] && (
                  <span className="pc-alias">= {FITTING_ALIASES[i]}</span>
                )}
                <div className="pc-in">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={seg.fittings[i]}
                    onChange={e => {
                      const newFit = [...seg.fittings];
                      newFit[i] = e.target.value;
                      onChange({ ...seg, fittings: newFit });
                    }}
                    className="pc-num f"
                    placeholder="0"
                  />
                  <span className="pc-unit s">
                    ×{TABLE_9[diameter]?.[i]?.toFixed(2)}m
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* 표 1-3-9 (주) 안내 박스 */}
          <div className="pc-note">
            <div className="pc-note-h">📋 표 1-3-9 (주) — 동일 적용 기준</div>
            <div className="pc-note-g">
              <div>• <span className="pc-em">리듀서</span> → 45° 엘보와 같이 적용</div>
              <div>• <span className="pc-em">커플링</span> → 직류 티(T)와 같이 적용</div>
              <div>• <span className="pc-em">오토밸브 · 글로브밸브</span> → 볼밸브와 같이 적용</div>
              <div>• <span className="pc-em">알람밸브 · 풋밸브 · 스트레이너</span> → 앵글밸브와 같이 적용</div>
              <div className="pc-full pc-mute">※ 엘보·티는 나사접합 기준 / 유니온·플랜지·소켓은 손실 미소하여 생략</div>
            </div>
          </div>
        </div>

        {/* 구간 계산 결과 */}
        <div className="pc-kpis pc-sep">
          <div className="pc-kpi">
            <div className="pc-kpi-k">직관 길이</div>
            <div className="pc-kpi-v">{pipeLen.toFixed(2)} m</div>
          </div>
          <div className="pc-kpi">
            <div className="pc-kpi-k">부속 등가길이</div>
            <div className="pc-kpi-v a">{fittingEqLen.toFixed(2)} m</div>
          </div>
          <div className="pc-kpi">
            <div className="pc-kpi-k">총 등가길이</div>
            <div className="pc-kpi-v">{totalEqLen.toFixed(2)} m</div>
          </div>
          <div className={`pc-kpi${frictionLoss != null ? " hl" : ""}`}>
            <div className="pc-kpi-k">구간 마찰손실</div>
            {frictionLoss != null ? (
              <div className="pc-kpi-v b">{frictionLoss.toFixed(3)} m</div>
            ) : (
              <div className="pc-kpi-v pc-mute">—</div>
            )}
          </div>
        </div>

        {/* 계산식 */}
        {tableVal != null && (
          <div className="pc-mono">
            표1-3-8({pipeType}) [{hc}개/{flowRate}Lpm, φ{diameter}mm] = {tableVal} m/100m
            &nbsp;→&nbsp; {totalEqLen.toFixed(2)}m ÷ 100 × {tableVal} = <span className="pc-b">{frictionLoss?.toFixed(3)} m</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── MAIN APP ──────────────────────────────────────────────────────────────────

export default function PumpCalc() {
  // H1 inputs
  const [dischargeHead, setDischargeHead] = useState(""); // 토출실양정 (m)
  const [suctionMode, setSuctionMode] = useState("direct"); // "direct" | "mmhg"
  const [suctionDirect, setSuctionDirect] = useState(""); // m
  const [suctionMmhg, setSuctionMmhg] = useState(""); // mmHg (연성계)

  // H2 inputs
  const [segments, setSegments] = useState([newSeg(50)]);

  // 전동기 출력
  const [pumpEff, setPumpEff] = useState("0.65");
  const [transCoef, setTransCoef] = useState("1.1");

  // 수원 용량
  const [useRoofTank, setUseRoofTank] = useState(false);
  const [runMin, setRunMin] = useState(20); // 29층 이하 20분 · 30~49층 40분 · 50층 이상 60분(NFTC 604)

  // ── Computed values ──────────────────────────────────────────────────────────
  const suctionHead = useMemo(() => {
    if (suctionMode === "direct") return parseFloat(suctionDirect) || 0;
    const mmhg = parseFloat(suctionMmhg) || 0;
    return mmhg * (133.322 / 9806.65);
  }, [suctionMode, suctionDirect, suctionMmhg]);

  const H1 = useMemo(() => {
    const dh = parseFloat(dischargeHead) || 0;
    return dh + suctionHead;
  }, [dischargeHead, suctionHead]);

  const segResults = useMemo(() => {
    return segments.map(seg => {
      const hc = Math.max(1, Math.min(30, parseInt(seg.headCount) || 0));
      const diamIdx = PIPE_DIAMETERS.indexOf(seg.diameter);
      const tableVal = hc >= 1 && hc <= 30
        ? getTableValue(hc, diamIdx, seg.pipeType)
        : null;
      const fittingEqLen = seg.fittings.reduce((sum, qty, i) => {
        const q = Math.max(0, parseFloat(qty) || 0);
        const eqLen = TABLE_9[seg.diameter]?.[i] ?? 0;
        return sum + q * eqLen;
      }, 0);
      const pipeLen = Math.max(0, parseFloat(seg.pipeLength) || 0);
      const totalEqLen = pipeLen + fittingEqLen;
      const frictionLoss = tableVal != null ? (totalEqLen / 100) * tableVal : null;
      return { seg, tableVal, fittingEqLen, pipeLen, totalEqLen, frictionLoss };
    });
  }, [segments]);

  const H2 = useMemo(() => {
    return segResults.reduce((sum, r) => sum + (r.frictionLoss ?? 0), 0);
  }, [segResults]);
  // 사용 불가 관경(표 값 없음) 구간이 있으면 양정·동력을 내지 않음
  const blocked = segResults.some((r) => r.frictionLoss == null);

  const H_total = H1 + H2 + 10;
  // 펌프 토출량 = 가장 많은 헤드수 구간 기준
  const maxHeadCount = segments.reduce((m, s) => Math.max(m, parseInt(s.headCount) || 0), 0);
  const flowRate = maxHeadCount * 80;

  // 전동기 출력  P(kW) = 0.163 × Q(m³/min) × H(m) / η × K
  const Q_m3min = flowRate / 1000;  // Lpm → m³/min
  const etaRaw = parseFloat(pumpEff);
  const etaOk = etaRaw > 0 && etaRaw <= 1; // 0·빈칸·1 초과는 계산하지 않음(0을 100%로 바꾸지 않음)
  const eta = etaOk ? etaRaw : NaN;
  const kRaw = parseFloat(transCoef);
  const K = kRaw > 0 ? kRaw : NaN;
  const motorPower = (0.163 * Q_m3min * H_total / eta) * K;
  const powerOk = !blocked && etaOk && kRaw > 0;

  // 수원 용량
  const waterVolL = flowRate * runMin;      // L (Lpm × 방사시간)
  const waterVolM3 = waterVolL / 1000;      // m³
  const roofTankM3 = waterVolM3 / 3;        // 옥상수조 = 수원의 1/3

  const addSegment = () => setSegments(prev => [...prev, newSeg(50)]);
  const removeSegment = (id) => setSegments(prev => prev.filter(s => s.id !== id));
  const updateSegment = (id, updated) =>
    setSegments(prev => prev.map(s => s.id === id ? updated : s));

  return (
    <div className="pc"><div className="pc-wrap">
      {/* ── Header ── */}
      <header className="pc-head">
        <div>
          <div className="pc-head-r">
            <div className="pc-head-i">🔥</div>
            <div>
              <h1 className="pc-head-t">
                스프링클러 펌프 양정 계산기
              </h1>
              <p className="pc-head-s">
                NFPC 103 · NFTC 103 기준 &nbsp;|&nbsp; 표 1-3-8(A/B) · 표 1-3-9 내장
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="pc-main">

        {/* ── STEP 1 : H1 ── */}
        <SectionCard
          step="1"
          title="H₁ · 건물높이의 실양정 (낙차 및 흡입수두)"
          sub="토출실양정 + 흡입실양정"
        >
          <div className="pc-two">
            {/* 토출실양정 */}
            <div className="pc-stack">
              <div className="pc-sub">① 토출 실양정</div>
              <NumInput
                label="펌프 중심 → 최상층 헤드 수직거리"
                unit="m"
                value={dischargeHead}
                onChange={setDischargeHead}
                hint="건물 높이 (실양정)"
              />
              <div className="pc-tip">
                최고위 말단 헤드 ~ 펌프축 중심까지의 수직거리
              </div>
            </div>

            {/* 흡입실양정 */}
            <div className="pc-stack">
              <div className="pc-sub">② 흡입 실양정</div>
              <div className="pc-chips">
                <button
                  onClick={() => setSuctionMode("direct")}
                  className={suctionMode === "direct" ? "on" : ""}
                >
                  직접 입력 (m)
                </button>
                <button
                  onClick={() => setSuctionMode("mmhg")}
                  className={suctionMode === "mmhg" ? "on" : ""}
                >
                  연성계 (mmHg)
                </button>
              </div>

              {suctionMode === "direct" ? (
                <NumInput
                  label="흡수면 → 펌프축 중심 수직거리"
                  unit="m"
                  value={suctionDirect}
                  onChange={setSuctionDirect}
                  hint="수조가 펌프보다 낮으면(흡입식) +, 수면이 펌프보다 높으면(압입식) − 로 입력"
                />
              ) : (
                <div className="pc-stack">
                  <NumInput
                    label="연성계 게이지 읽음값"
                    unit="mmHg"
                    value={suctionMmhg}
                    onChange={setSuctionMmhg}
                  />
                  <div className="pc-mono">
                    환산: {(parseFloat(suctionMmhg) || 0).toFixed(1)} mmHg
                    &nbsp;×&nbsp;0.01360 =&nbsp;
                    <span className="pc-a">{suctionHead.toFixed(4)} m</span>
                  </div>
                </div>
              )}
              <div className="pc-tip">
                흡수면 ~ 펌프축 중심까지 수직거리 (연성계 사용 시 자동환산)
              </div>
            </div>
          </div>

          {/* H1 결과 */}
          <div className="pc-kpis c3">
            <div className="pc-kpi">
              <div className="pc-kpi-k">토출 실양정</div>
              <div className="pc-kpi-v">{(parseFloat(dischargeHead)||0).toFixed(3)} m</div>
            </div>
            <div className="pc-kpi">
              <div className="pc-kpi-k">흡입 실양정</div>
              <div className="pc-kpi-v a">{suctionHead.toFixed(3)} m</div>
            </div>
            <div className="pc-kpi hl">
              <div className="pc-kpi-k">H₁ = 토출 + 흡입</div>
              <div className="pc-kpi-v b pc-lg">{H1.toFixed(3)} m</div>
            </div>
          </div>
        </SectionCard>

        {/* ── STEP 2 : H2 ── */}
        <SectionCard
          step="2"
          title="H₂ · 배관의 마찰손실수두"
          sub="구간별로 배관 종류·헤드개수·관경을 각각 설정"
        >
          {/* 배관 구간 목록 */}
          {segments.map((seg, i) => (
            <PipeSegment
              key={seg.id}
              seg={seg}
              segNum={i + 1}
              onChange={updated => updateSegment(seg.id, updated)}
              onRemove={() => removeSegment(seg.id)}
            />
          ))}

          <button
            onClick={addSegment}
            className="pc-add"
          >
            + 배관 구간 추가
          </button>

          {/* H2 집계 */}
          <div className="pc-sep">
            <div className="w-label">구간별 마찰손실 집계</div>
            <div className="pc-list">
              {segResults.map((r, i) => (
                <div key={r.seg.id} className="pc-row">
                  <span className="pc-row-k">
                    구간{i+1} &nbsp;φ{r.seg.diameter}mm
                    &nbsp;<span className="pc-mute pc-xs">
                      ({r.seg.pipeType === "A" ? "일반강관" : "압력배관"} / {r.seg.headCount}개 / 등가길이 {r.totalEqLen.toFixed(2)}m)
                    </span>
                  </span>
                  <span className={`pc-row-v${r.frictionLoss != null ? "" : " pc-mute"}`}>
                    {r.frictionLoss != null ? `${r.frictionLoss.toFixed(3)} m` : "계산불가"}
                  </span>
                </div>
              ))}
            </div>
            <div className="pc-row hl">
              <span className="pc-row-k">H₂ (마찰손실수두 합계)</span>
              <span className="pc-row-v">{H2.toFixed(3)} m</span>
            </div>
          </div>
        </SectionCard>

        {/* ── STEP 3 : 결과 ── */}
        <SectionCard
          step="3"
          title="최종 양정 H = H₁ + H₂ + 10m"
          sub="펌프 선정을 위한 최소 양정"
        >
          <div className="pc-list">
            <ResultRow label="H₁ · 건물높이의 실양정" value={H1} unit="m" />
            <ResultRow label="H₂ · 배관의 마찰손실수두" value={H2} unit="m" />
            <div className="pc-row">
              <span className="pc-row-k">헤드 방사압력 (고정값)</span>
              <span className="pc-row-v">10.000 <span className="pc-u">m</span></span>
            </div>
            <div className="pc-hr" />
            <div className="pc-total">
              <div>
                <div className="pc-total-k">H = H₁ + H₂ + 10</div>
                <div className="pc-total-f">
                  = {H1.toFixed(3)} + {H2.toFixed(3)} + 10.000
                </div>
              </div>
              <div className="pc-total-r">
                <div className="pc-total-l">펌프 최소 양정</div>
                <div className="pc-total-v">
                  {blocked ? "계산불가" : H_total.toFixed(2)}{!blocked && <span className="pc-u">m</span>}
                </div>
              </div>
            </div>
          </div>

          {blocked && (
            <div className="pc-warn">
              사용 불가 관경(표에 값이 없는 헤드 수·관경 조합) 구간이 있어 양정과 전동기 출력을 계산하지 않습니다 — 해당 구간의 관경을 키우십시오.
            </div>
          )}

          {/* 계산식 요약 */}
          <div className="pc-note">
            <div className="pc-note-h">계산식 요약</div>
            <div className="pc-mono-t">
              <div>H(m) = H₁ + H₂ + 10 &nbsp;&nbsp;[식 1-3-3]</div>
              <div className="pc-mute">─────────────────────────────</div>
              <div>
                H₁ = 토출실양정 + 흡입실양정
                &nbsp;= {(parseFloat(dischargeHead)||0).toFixed(3)} + {suctionHead.toFixed(3)}
                &nbsp;= <span className="pc-a">{H1.toFixed(3)} m</span>
              </div>
              <div>
                H₂ = Σ(등가길이 ÷ 100 × 100m당손실수두)
                &nbsp;= <span className="pc-a">{H2.toFixed(3)} m</span>
              </div>
              <div>
                H = {H1.toFixed(3)} + {H2.toFixed(3)} + 10
                &nbsp;= <span className="pc-b">{blocked ? "계산불가" : `${H_total.toFixed(2)} m`}</span>
              </div>
            </div>
          </div>

          {/* Info */}
          <div className="pc-kpis c2">
            <div className="pc-kpi">
              <div className="pc-kpi-k">최대 헤드 개수 (기준)</div>
              <div className="pc-kpi-v">{maxHeadCount} 개</div>
            </div>
            <div className="pc-kpi">
              <div className="pc-kpi-k">펌프 토출량 (Q)</div>
              <div className="pc-kpi-v">{flowRate} Lpm</div>
            </div>
          </div>
        </SectionCard>

        {/* ── STEP 4 : 전동기 출력 + 수원 용량 ── */}
        <SectionCard
          step="4"
          title="전동기 출력 및 수원 용량"
          sub="펌프 동력 산출 · 수원 및 옥상수조 용량 산정"
        >
          {/* ── 전동기 출력 ── */}
          <div className="pc-stack">
            <div className="pc-sub">① 전동기 출력 산출</div>
            <div className="pc-mono">
              P(kW) = 0.163 × Q(m³/min) × H(m) ÷ η × K
            </div>

            <div className="pc-two">
              {/* 펌프 효율 */}
              <div className="pc-field">
                <label className="w-label">
                  펌프 효율 η
                </label>
                <div className="pc-chips">
                  {["0.45","0.50","0.55","0.60","0.65","0.70","0.75","0.80"].map(v => (
                    <button key={v} onClick={() => setPumpEff(v)}
                      className={pumpEff === v ? "on" : ""}
                    >{v}</button>
                  ))}
                </div>
                <div className="pc-in">
                  <input type="number" step="0.01" min="0.1" max="1.0"
                    value={pumpEff}
                    onChange={e => setPumpEff(e.target.value)}
                    className="pc-num s"
                  />
                  <span className="pc-unit">직접 입력 가능</span>
                </div>
              </div>

              {/* 전달계수 */}
              <div className="pc-field">
                <label className="w-label">
                  전달계수 K
                </label>
                <div className="pc-chips">
                  {[
                    { label: "직결 1.1", val: "1.1" },
                    { label: "V벨트 1.2", val: "1.2" },
                    { label: "기어 1.15", val: "1.15" },
                  ].map(o => (
                    <button key={o.val} onClick={() => setTransCoef(o.val)}
                      className={transCoef === o.val ? "on" : ""}
                    >{o.label}</button>
                  ))}
                </div>
                <div className="pc-in">
                  <input type="number" step="0.01" min="1.0" max="2.0"
                    value={transCoef}
                    onChange={e => setTransCoef(e.target.value)}
                    className="pc-num s"
                  />
                  <span className="pc-unit">직접 입력 가능</span>
                </div>
              </div>
            </div>

            {/* 전동기 출력 결과 */}
            <div className="pc-kpis c3">
              <div className="pc-kpi">
                <div className="pc-kpi-k">Q (m³/min)</div>
                <div className="pc-kpi-v">{Q_m3min.toFixed(4)}</div>
              </div>
              <div className="pc-kpi">
                <div className="pc-kpi-k">H (m)</div>
                <div className="pc-kpi-v">{blocked ? "계산불가" : H_total.toFixed(3)}</div>
              </div>
              <div className="pc-kpi">
                <div className="pc-kpi-k">η × K</div>
                <div className="pc-kpi-v">{etaOk ? eta.toFixed(2) : "—"} × {kRaw > 0 ? K.toFixed(2) : "—"}</div>
              </div>
            </div>

            <div className="pc-total a">
              <div>
                <div className="pc-total-k">전동기 출력 P</div>
                <div className="pc-total-f">
                  {powerOk ? `= 0.163 × ${Q_m3min.toFixed(4)} × ${H_total.toFixed(2)} ÷ ${eta.toFixed(2)} × ${K.toFixed(2)}` : blocked ? "사용 불가 관경 구간이 있어 계산하지 않음" : "펌프 효율(0 초과 1 이하)·전달계수(0 초과)를 확인하십시오"}
                </div>
              </div>
              <div className="pc-total-r">
                <div className="pc-total-v">
                  {powerOk ? motorPower.toFixed(2) : "—"}{powerOk && <span className="pc-u">kW</span>}
                </div>
              </div>
            </div>
          </div>

          <div className="pc-hr" />

          {/* ── 수원 용량 ── */}
          <div className="pc-stack">
            <div className="pc-sub">② 수원 용량 산정</div>
            <div className="pc-mono">
              수원(L) = Q(Lpm) × {runMin}min &nbsp;|&nbsp; 옥상수조 = 수원 × 1/3 (유효수량 외 별도)
            </div>

            {/* 수원 기준값 */}
            <div className="pc-kpis c3">
              <div className="pc-kpi">
                <div className="pc-kpi-k">펌프 토출량 Q</div>
                <div className="pc-kpi-v">{flowRate} Lpm</div>
              </div>
              <div className="pc-kpi">
                <div className="pc-kpi-k">방사 시간</div>
                <select value={runMin} onChange={(e) => setRunMin(Number(e.target.value))} className="pc-sel">
                  <option value={20}>20 min (29층 이하)</option>
                  <option value={40}>40 min (30~49층)</option>
                  <option value={60}>60 min (50층 이상)</option>
                </select>
                <div className="pc-kpi-k">고층건축물 NFTC 604</div>
              </div>
              <div className="pc-kpi">
                <div className="pc-kpi-k">수원 (L)</div>
                <div className="pc-kpi-v">{waterVolL.toLocaleString()} L</div>
              </div>
            </div>

            {/* 주수원 */}
            <div className="pc-total v">
              <div>
                <div className="pc-total-k">주수원 용량</div>
                <div className="pc-total-f">
                  = {flowRate} Lpm × {runMin} min = {waterVolL.toLocaleString()} L
                </div>
              </div>
              <div className="pc-total-r">
                <div className="pc-total-v">
                  {waterVolM3.toFixed(2)}<span className="pc-u">m³</span>
                </div>
              </div>
            </div>

            {/* 옥상수조 선택 */}
            <div className="pc-opt">
              <div
                className="pc-opt-h"
                onClick={() => setUseRoofTank(v => !v)}
              >
                <div className={`pc-chk${useRoofTank ? " on" : ""}`}>
                  {useRoofTank && <span>✓</span>}
                </div>
                <div>
                  <div className="pc-opt-t">옥상수조 포함 (선택)</div>
                  <div className="pc-opt-s">NFPC 103 제4조 2항 — 유효수량 외 유효수량의 1/3 이상을 옥상에 별도 설치</div>
                </div>
              </div>

              {useRoofTank && (
                <div className="pc-opt-b">
                  <div className="pc-total">
                    <div>
                      <div className="pc-total-k">옥상수조 용량</div>
                      <div className="pc-total-f">
                        = {waterVolM3.toFixed(2)} m³ ÷ 3 = {roofTankM3.toFixed(2)} m³ (주수원의 1/3)
                      </div>
                    </div>
                    <div className="pc-total-r">
                      <div className="pc-total-v">
                        {roofTankM3.toFixed(2)}<span className="pc-u">m³</span>
                      </div>
                    </div>
                  </div>
                  <div className="pc-kpis c2">
                    <div className="pc-kpi">
                      <div className="pc-kpi-k">주수원 + 옥상수조 합계</div>
                      <div className="pc-kpi-v">
                        {(waterVolM3 + roofTankM3).toFixed(2)} m³
                      </div>
                    </div>
                    <div className="pc-kpi">
                      <div className="pc-kpi-k">옥상수조 비율</div>
                      <div className="pc-kpi-v b">{waterVolM3 > 0 ? `1/3 (${((roofTankM3 / waterVolM3) * 100).toFixed(1)}%)` : "—"}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </SectionCard>

        {/* (v2.38.43) 결과서 — 미리보기·PDF 저장·공유하기 */}
        <CalcShare
          build={() =>
            pumpReport({
              dischargeHead, suctionMode, suctionMmhg, suctionHead, H1, H2, H_total, blocked, segResults, maxHeadCount, flowRate,
              eta, etaOk, K, motorPower, powerOk, runMin, waterVolL, waterVolM3, roofTankM3, useRoofTank,
              fittingNames: FITTING_NAMES,
              eqLen: (d, k) => (TABLE_9[d] && TABLE_9[d][k]) || 0,
            })
          }
          wait={blocked ? "사용 불가 관경 구간이 있어 결과서를 만들 수 없습니다." : "토출 실양정과 배관 구간(헤드 개수)을 넣으면 결과서를 만들 수 있습니다."}
        />
        {/* Footer */}
        <div className="pc-foot">
          NFPC 103 / NFTC 103 스프링클러설비 · 표 1-3-8(A/B) · 표 1-3-9 기준<br/>
          소방설비기사 기계분야 실기 대비용 · 실무 참고용
        </div>
      </div>
    </div></div>
  );
}
