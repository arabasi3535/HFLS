import React from "react";
import { CB_ITEMS, CB_UNITS, cbItem, cbTotal, cbFmt, cbPile, cbDetail } from "../law/combustible";

// ============================================================
// 보조 계산기 — 특수가연물 배수 판정(v2.54.0)
// 품명 선택 → 저장·취급량 → 품명별 배수(화재예방법 시행령 별표2) → 공장·창고시설 소방시설 기준(소방시설법 시행령 별표4)
// ============================================================

let seq = 0;
const newRow = (patch = {}, key) => ({ key: key || `${Date.now()}-${seq++}`, item: "", amount: "", unit: "", ...patch });

const line0 = () => ({ a: "", h: "", w: "", n: "" });

/** 세부 계산 — ㎥: 바닥면적 × 높이 × 개수, kg: 질량 × 개수 (줄마다 더함) */
function Detail({ it, detail, setDetail }) {
  const lines = detail.lines && detail.lines.length ? detail.lines : [line0()];
  const setLine = (j, p) => setDetail({ ...detail, lines: lines.map((l, k) => (k === j ? { ...l, ...p } : l)) });
  const vol = it.u === "m3";
  const d = cbDetail(lines, it.u);
  const F = (j, k, label, unit) => (
    <label className="w-field">
      <span className="w-label">
        {label}({unit})
      </span>
      <input type="number" inputMode="decimal" min="0" value={lines[j][k]} onChange={(e) => setLine(j, { [k]: e.target.value })} />
    </label>
  );
  return (
    <div className="hz-pal cb-det">
      <div className="cb-det-h">{vol ? "쌓은 부분 바닥면적 × 높이 × 개수 — 줄마다 더함" : "1개(포대·롤·팔레트 등) 질량 × 개수 — 줄마다 더함"}</div>
      {lines.map((l, j) => (
        <div key={j} className="cb-det-row">
          {vol ? (
            <>
              {F(j, "a", "바닥면적", "㎡")}
              <span className="cb-x">×</span>
              {F(j, "h", "높이", "m")}
            </>
          ) : (
            F(j, "w", "1개 질량", "kg")
          )}
          <span className="cb-x">×</span>
          {F(j, "n", "개수", "개, 비우면 1")}
          <button type="button" className="tl-x" title="줄 삭제" onClick={() => setDetail({ ...detail, lines: lines.length > 1 ? lines.filter((_, k) => k !== j) : [line0()] })}>
            ×
          </button>
        </div>
      ))}
      <div className="cb-det-f">
        <button type="button" className="w-link" onClick={() => setDetail({ ...detail, lines: [...lines, line0()] })}>
          + 줄 추가(더하기)
        </button>
        {d.ok ? <small>{d.text}</small> : <span className="hz-need">{d.msg}</span>}
      </div>
    </div>
  );
}

function Row({ i, row, res, set, remove }) {
  const it = row.item ? cbItem(row.item) : null;
  const units = it ? CB_UNITS[it.u] : [];
  const detail = { on: false, lines: [], ...(row.detail || {}) };
  const setDetail = (d) => set({ detail: d });
  return (
    <div className="hz-row">
      <div className="hz-row-h">
        <b>#{i + 1}</b>
        <span className="hz-row-t">{it ? it.name : "품명 선택"}</span>
        <button type="button" className="tl-x" onClick={remove} title="삭제">
          ×
        </button>
      </div>
      <div className="hz-pick">
        <select value={row.item} onChange={(e) => set({ item: e.target.value, unit: "", detail: { on: false, lines: [] } })}>
          <option value="">품명 선택 — 화재예방법 시행령 별표2</option>
          {CB_ITEMS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} ({cbFmt(x.q)}
              {x.u === "kg" ? "kg" : "㎥"} 이상)
            </option>
          ))}
        </select>
      </div>
      {it && (
        <div className="hz-amt">
          <label className="w-field">
            <span className="w-label hz-amt-l">
              저장·취급량
              <button type="button" className={`hz-pal-btn ${detail.on ? "on" : ""}`} onClick={() => setDetail({ ...detail, on: !detail.on })}>
                {detail.on ? "직접 입력" : "세부 계산"}
              </button>
            </span>
            {detail.on ? (
              <input type="text" readOnly value={res.ok ? cbFmt(res.base) : ""} placeholder="아래 세부 계산" />
            ) : (
              <input type="number" inputMode="decimal" min="0" value={row.amount} onChange={(e) => set({ amount: e.target.value })} />
            )}
          </label>
          <label className="w-field">
            <span className="w-label">단위</span>
            {detail.on ? (
              <input type="text" readOnly value={units[0][1]} />
            ) : (
              <select value={row.unit || units[0][0]} onChange={(e) => set({ unit: e.target.value })}>
                {units.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </label>
          <div className="hz-out">
            {res.ok ? (
              <>
                <span>
                  기준 {cbFmt(it.q)}
                  {units[0][1]}
                </span>
                <b>{cbFmt(res.times)}배</b>
              </>
            ) : (
              <span className="hz-need">{res.msg}</span>
            )}
          </div>
        </div>
      )}
      {it && detail.on && <Detail it={it} detail={detail} setDetail={setDetail} />}
    </div>
  );
}

export default function CombustibleCalc({ st, setSt, onApply }) {
  const rows = st.rows && st.rows.length ? st.rows : [newRow({}, "r0")];
  const use = st.use || ""; // (v2.86.2) 처음엔 용도를 고르지 않은 채 시작 — 고른 뒤 품명 입력·결과 표시
  const roofNC = !!st.roofNC;
  const spray = !!st.spray;
  const setRows = (r) => setSt({ ...st, rows: r });
  const t = cbTotal(rows, { use, roofNC });
  const coal = t.rows.some((r) => r.ok && r.it.id === "coal" && r.times >= 1);
  const other = t.rows.some((r) => r.ok && r.it.id !== "coal" && r.times >= 1);
  const LV = {
    none: ["", "품명과 수량을 입력하세요."],
    over: ["over", "특수가연물에 해당 — 저장·취급 기준(쌓는 높이·면적·간격)과 특수가연물 표지 설치 대상입니다(화재예방법 시행령 제19조, 별표3)."],
    under: ["under", "모든 품명이 별표2 수량 미만 — 특수가연물에 해당하지 않습니다."],
    hold: ["", "판정 보류 — 품명을 고른 행 중 수량이 빠진 행이 있습니다."],
  };
  const [lc, lt] = LV[t.level];
  return (
    <div className="tl-body">
      {st.link && <div className="tl-linked">{st.link.mode === "existing" ? "기존 건축물" : "신축 건축물"} 입력에서 열었습니다.</div>}
      <div className="cb-opt">
        <label className="w-field">
          <span className="w-label">용도</span>
          <select value={use} onChange={(e) => setSt({ ...st, use: e.target.value })}>
            <option value="">용도 선택</option>
            <option value="factory">공장</option>
            <option value="warehouse">창고시설</option>
            <option value="other">그 밖의 용도</option>
          </select>
        </label>
        {(use === "factory" || use === "warehouse") && (
          <label className="cx-chk">
            <input type="checkbox" checked={roofNC} onChange={(e) => setSt({ ...st, roofNC: e.target.checked })} /> 지붕 또는 외벽이 불연재료가 아니거나 내화구조가 아님
          </label>
        )}
      </div>

      {!use ? (
        <div className="dcx-wait" role="status">
          <b>용도</b> 선택 시 다음 단계 표시
        </div>
      ) : (
        <>
      {rows.map((r, i) => (
        <Row
          key={r.key}
          i={i}
          row={r}
          res={t.rows[i]}
          set={(p) => setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x)))}
          remove={() => setRows(rows.length > 1 ? rows.filter((_, j) => j !== i) : [newRow()])}
        />
      ))}

      <div className="tl-actions">
        <button type="button" className="w-reset" onClick={() => setRows([...rows, newRow()])}>
          + 품명 추가
        </button>
        <button type="button" className="w-reset" onClick={() => {
            const seen = st.link ? st.link.at : st.seenAt; // 같은 입력에서 다시 연결되지 않게(무창층·수용인원과 같음)
            setSt({ rows: [newRow()], ...(seen !== undefined ? { seenAt: seen } : {}) }); // (v2.86.2) 용도까지 비움
          }}>
          초기화
        </button>
        {st.link && onApply && t.level !== "none" && t.level !== "hold" && (
          <button type="button" className="w-run" onClick={() => onApply(st.link.mode, "cb", t.max)}>
            최대 {cbFmt(t.max)}배를 {st.link.mode === "existing" ? "기존 건축물" : "신축 건축물"}에 반영 →
          </button>
        )}
      </div>

      <div className={`tl-result hz-total ${lc}`}>
        <div className="tl-big">
          품명별 최대 <b>{cbFmt(t.max)}</b>배
          {t.top && t.max > 0 && <small className="cb-top"> ({t.top.it.name})</small>}
        </div>
        {t.rows.some((r) => r.ok) && (
          <ol className="tl-steps">
            {t.rows.map((r, i) =>
              r.ok ? (
                <li key={i}>
                  {r.it.name}: {r.text}
                </li>
              ) : null
            )}
            {t.rows.filter((r) => r.ok).length > 1 && <li className="cb-sum">참고 — 품명별 배수 합계 {cbFmt(t.sum)}배 (별표2는 합산 규정 없음)</li>}
          </ol>
        )}
        <div className="hz-lv">{lt}</div>
        {t.isFW && t.level !== "none" && (
          <div className="cb-rules">
            <b>{use === "factory" ? "공장" : "창고시설"} — 배수에 따른 기준</b>
            {t.hits.length ? (
              <ul>
                {t.hits.map((h) => (
                  <li key={h.src + h.t}>
                    <span className="cb-at">{cbFmt(h.at)}배 이상</span> {h.t} <small>— {h.src}{h.note ? ` · ${h.note}` : ""}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="cb-none">500배 미만 — 배수에 따라 추가되는 소방시설 기준 없음</div>
            )}
            {t.near.length > 0 && (
              <div className="cb-next">
                다음 기준: {cbFmt(t.near[0].at)}배({t.near[0].t}) — 현재 최대 {cbFmt(t.max)}배
              </div>
            )}
            {use === "factory" && t.max >= 1 && <div className="cb-next">스프링클러설비 설치 시 헤드 기준개수 30개(공장 — 특수가연물 저장·취급, NFTC 103 표 2.1.1.1)</div>}
          </div>
        )}
      </div>

      {t.level === "over" && (
        <div className="tl-result cb-pile">
          <div className="cb-pile-h">
            <b>쌓아 저장하는 기준</b> <small>화재예방법 시행령 별표3 제1호</small>
            <label className="cx-chk">
              <input type="checkbox" checked={spray} onChange={(e) => setSt({ ...st, spray: e.target.checked })} /> 살수설비 또는 대형수동식소화기(방사범위에 포함) 설치
            </label>
          </div>
          <ul>
            {other && (
              <li>
                높이 <b>{cbPile(false, spray).h}m 이하</b>, 쌓는 부분 바닥면적 <b>{cbPile(false, spray).a}㎡ 이하</b>
              </li>
            )}
            {coal && (
              <li>
                석탄·목탄류: 높이 <b>{cbPile(true, spray).h}m 이하</b>, 바닥면적 <b>{cbPile(true, spray).a}㎡ 이하</b> (발전용 저장은 제외)
              </li>
            )}
            <li>품명별로 구분해 쌓기 · 쌓는 부분 사이 간격: 실내 1.2m 또는 쌓는 높이의 1/2 중 큰 값 이상, 실외 3m 또는 쌓는 높이 중 큰 값 이상</li>
            <li>실외: 대지경계선·도로·인접 건축물과 6m 이상(쌓는 높이보다 0.9m 이상 높은 내화구조 벽체를 설치하면 제외)</li>
            <li>실내: 주요구조부는 내화구조이면서 불연재료, 다른 품명과 같은 공간에 보관 금지(내화구조 벽으로 분리하면 제외)</li>
            <li>표지: 품명·최대저장수량(배수)·단위부피당 질량·관리책임자·연락처·화기엄금 — 0.3m × 0.6m 이상, 흰 바탕 검은 글씨(화기엄금은 붉은 바탕 흰 글씨)</li>
          </ul>
        </div>
      )}

        </>
      )}

      <details className="tl-ref">
        <summary>판정 기준·유의사항</summary>
        <ul>
          <li>품명·수량: 화재의 예방 및 안전관리에 관한 법률 시행령 제19조제1항 [별표2] — 표의 수량 이상이면 특수가연물</li>
          <li>합산: 별표2는 품명별 수량 기준이며 위험물(지정수량 배수 합산, 위험물안전관리법 제5조제5항)과 같은 합산 규정이 없어 품명별 배수로 판정합니다. 합계는 참고용입니다.</li>
          <li>배수 기준(공장·창고시설): 소방시설법 시행령 별표4 — 자동화재탐지설비 500배(제2호다목13)), 스프링클러설비 1천배(제1호라목9)가))·지붕/외벽 불연·내화 아님 500배(라목10)마)), 옥내소화전설비 750배(다목5)), 옥외소화전설비 750배(사목3)); 건축허가등 동의대상 750배(제7조제1항제9호)</li>
          <li>가연성 고체류·가연성 액체류·고무류·플라스틱류 등은 별표2 비고의 정의(인화점·연소열량·가연성 액체량 등)를 MSDS로 확인하십시오. 볏짚류 중 축산용도는 제외(비고 4).</li>
          <li>석탄·목탄류를 발전용으로 저장하는 경우는 쌓는 기준 적용 제외(별표3 제1호 단서).</li>
        </ul>
      </details>
    </div>
  );
}
