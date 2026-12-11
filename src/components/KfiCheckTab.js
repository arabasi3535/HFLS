// (v2.67.0) 기타 자료 › 소방용품 확인(공무원용)
//  · 승인번호(명판) — 한국소방산업기술원 공공데이터(승인정보·승인취소 정보)로 이 화면에서 판정
//  · 합격표시(제품 하나하나에 붙는 KC·방염·KFI 표시) — 공개 API가 없어 기술원 「합격표시조회」 바로가기만
//  (v2.67.1) 예시 그림: 한국소방산업기술원 「합격표시안내」·「형식승인」 안내 페이지 그림(public/kfi)
import { useState } from "react";
import { govToken, govLogout } from "../lib/gov";

const KFI_APRV = "https://www.kfi.or.kr/portal/openDataCtfcnAprv/openDataCtfcnAprv/opnCtfcnAprv.do?menuNo=500362";
const KFI_MARK = "https://www.kfi.or.kr/portal/openData/openData/opnPsmrk.do?menuNo=500336";
// (v2.69.1) 기술원 결과 화면을 번호가 채워진 채로 바로 엶 — 내 브라우저가 기술원에 직접 접속(서버가 기술원에 연결 못 해도 됨)
const aprvUrl = (no) => (String(no).trim() ? `${KFI_APRV}&searchYn=Y&ctfcnNo=${encodeURIComponent(String(no).trim())}` : KFI_APRV);
const markUrl = (pf, pn, pp) =>
  pf && pn ? `${KFI_MARK}&${new URLSearchParams({ searchGb: "01", hisMode: "Y", serMode: "Y", prfc: pf, psmrkNo: pn, checkPurpose: pp, serPrfc: pf, serPsmrkNo: pn, serCheckPurpose: pp })}` : KFI_MARK;
// 기술원 승인번호조회에서 확인한 실제 번호(2026. 12. 11.)
const EXAMPLES = [
  ["수소26-45", "소화기"],
  ["감26-108", "감지기"],
  ["수26-62", "수신기"],
  ["유26-168", "유도등"],
  ["완26-2", "완강기"],
];
const dt = (v) => (v ? `${String(v).slice(0, 10).replace(/-/g, ".")}.` : "-");
const when = (iso) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return `${d.toISOString().slice(0, 10).replace(/-/g, ".")}. ${d.toISOString().slice(11, 16)}`;
};

async function check(no, force) {
  return call({ no, ...(force ? { force: "1" } : {}) });
}
async function call(q) {
  const p = new URLSearchParams({ op: "kfi", k: govToken(), ...q });
  try {
    const r = await fetch(`/api/bld?${p}`);
    const j = await r.json();
    if (r.status === 401 && j && j.gov) govLogout();
    return j && typeof j === "object" ? j : { ok: false, error: `오류 ${r.status}` };
  } catch (e) {
    return { ok: false, error: "서버에 연결하지 못했습니다." };
  }
}

function Item({ x, cancel }) {
  return (
    <div className="kc-item">
      <div className="kc-item-h">
        <b>{x.gds || "-"}</b>
        {x.kind && <span className="kc-tag">{x.kind}</span>}
        <span className="muted small">{x.cmpy}</span>
      </div>
      <div className="small">
        {cancel ? (
          <>
            취소일 {dt(x.ymd)} · 사유 {x.why || "-"}
          </>
        ) : (
          <>승인일 {dt(x.ymd)}</>
        )}
      </div>
      {x.fom && <div className="small muted kc-fom">{x.fom}</div>}
    </div>
  );
}

function Related({ list }) {
  if (!list || !list.length) return null;
  return (
    <div className="kc-rel">
      <div className="small">
        <b>같은 번호의 변경 승인</b> <span className="muted">— 명판 번호 끝에 「-1」「-2」가 붙어 있으면 아래 형식과 맞춰 보십시오</span>
      </div>
      {list.map((x, i) => (
        <div key={i} className="small kc-rel-row">
          <b>{x.no}</b> · {dt(x.ymd)} · <span className="muted">{x.fom}</span>
        </div>
      ))}
    </div>
  );
}

function Examples({ items }) {
  return (
    <>
      <div className="kc-ex">
        {items.map((x) => (
          <figure key={x.src}>
            <img src={x.src} alt={x.cap} loading="lazy" />
            <figcaption>{x.cap}</figcaption>
          </figure>
        ))}
      </div>
      <div className="kc-ex-src">그림 출처: 한국소방산업기술원 누리집</div>
    </>
  );
}

export default function KfiCheckTab() {
  const [no, setNo] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);

  const [pf, setPf] = useState("");
  const [pn, setPn] = useState("");
  const [pp, setPp] = useState("009002");
  const [mBusy, setMBusy] = useState(false);
  const [m, setM] = useState(null);
  const run = async (force, n = no) => {
    if (!String(n).trim() && !force) return;
    setBusy(true);
    setR(null);
    setR(await check(String(n).trim(), force));
    setBusy(false);
  };
  const runMark = async () => {
    if (!pf || !pn) return;
    setMBusy(true);
    setM(null);
    setM(await call({ mark: "1", pf, pn, pp }));
    setMBusy(false);
  };
  const toAprv = (n) => {
    setNo(n);
    run(false, n);
    const el = document.querySelector(".kc");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const statLine = (st) =>
    Object.entries(st || {})
      .map(([k, v]) => `${k} ${v.n.toLocaleString("ko-KR")}건${Object.keys(v.err || {}).length ? `(일부 실패: ${Object.keys(v.err)[0]})` : ""}`)
      .join(" · ");

  return (
    <div className="info kc">
      <div className="card prose">
        <div className="card-t">소방용품 확인</div>
        <p className="muted small kc-lead">
          형식승인을 받지 않았거나 제품검사·합격표시가 없는 소방용품은 판매·진열·공사 사용 금지(소방시설법 제37조제6항) — 승인번호와 합격표시를 함께 확인합니다.
        </p>
      </div>

      <div className="card prose">
        <div className="kc-h">
          <span className="kc-no">1</span>
          <b>승인번호</b>
          <span className="kc-sub">모델(형식)마다 하나</span>
        </div>
        <p className="kc-desc">형식승인·성능인증을 받은 모델에 부여되는 번호입니다. 같은 모델이면 모든 제품이 같은 번호이며, 명판에 적혀 있습니다.</p>
        <div className="kc-eg">
          <span className="muted small">예시</span>
          {EXAMPLES.map(([n, k]) => (
            <button key={n} type="button" className="kc-chip" onClick={() => setNo(n)} title={`${k} — 눌러서 입력`}>
              {n} <span>{k}</span>
            </button>
          ))}
        </div>
        <form
          className="kc-row"
          onSubmit={(e) => {
            e.preventDefault();
            run(false);
          }}
        >
          <input value={no} onChange={(e) => setNo(e.target.value)} placeholder="예: 감26-108" aria-label="승인번호" maxLength={40} />
          <button type="submit" className="btn" disabled={busy || !no.trim()}>
            {busy ? "확인 중…" : "확인"}
          </button>
          <a className={`btn kc-open${no.trim() ? "" : " off"}`} href={aprvUrl(no)} target="_blank" rel="noreferrer" title="기술원 승인번호조회 결과를 새 창으로">
            기술원에서 보기 ↗
          </a>
        </form>
        {busy && <div className="muted small">기술원에서 찾는 중… (하루 처음 한 번은 승인취소 자료를 받느라 더 걸릴 수 있습니다)</div>}
        {r && !r.ok && (
          <div className="w-err">
            {r.error} — 「기술원에서 보기」로 기술원 결과를 바로 여십시오.
          </div>
        )}
        {r && r.ok && (
          <div className={`kc-res kc-${r.status}`}>
            {r.status === "ok" && (
              <>
                <div className="kc-verdict">✅ 승인 유효 — {r.no}</div>
                {r.aprv.map((x, i) => (
                  <Item key={i} x={x} />
                ))}
                <Related list={r.related} />
              </>
            )}
            {r.status === "cancel" && (
              <>
                <div className="kc-verdict">⛔ 승인 취소 — {r.no}</div>
                {r.rtrcn.map((x, i) => (
                  <Item key={i} x={x} cancel />
                ))}
                {r.aprv.length > 0 && <div className="muted small">승인 이력도 있습니다 — 취소일 전 제조품인지 제조연월로 확인하십시오.</div>}
              </>
            )}
            {r.status === "unknown" && (
              <>
                <div className="kc-verdict">⚠️ 확인 못 함 — {r.no}</div>
                <div className="small">기술원 누리집에 연결하지 못했고({r.siteErr || "원인 모름"}) 공공데이터에도 없습니다. 기술원 승인번호조회에서 직접 확인하십시오.</div>
                <a className="btn small kc-go" href={aprvUrl(r.no)} target="_blank" rel="noreferrer">
                  기술원 승인번호조회 결과 열기 ↗
                </a>
              </>
            )}
            {r.status === "none" && (
              <>
                <div className="kc-verdict">❓ 기술원 공개 자료에 없음 — {r.no || "(빈 번호)"}</div>
                <div className="small">
                  번호 표기(한글·줄표)를 다시 확인하십시오.
                  {r.near && r.near.length > 0 && <> 비슷한 번호: {r.near.join(", ")}</>}
                </div>
                <a className="btn small kc-go" href={aprvUrl(r.no)} target="_blank" rel="noreferrer">
                  기술원 승인번호조회 결과 열기 ↗
                </a>
              </>
            )}
            <div className="muted small kc-src">
              {r.src === "site" ? (
                <>
                  승인: 한국소방산업기술원 「승인번호조회」(실시간) · 취소: 기술원 공공데이터(승인취소 정보
                  {r.at ? `, 받은 시각 ${when(r.at)}` : ""}
                  {r.idxErr ? ` — 받지 못함: ${r.idxErr}` : ""})
                </>
              ) : (
                <>
                  기술원 누리집에 연결하지 못해({r.siteErr || "원인 모름"}) 공공데이터(승인정보·승인취소 정보)로 판정 · 받은 시각 {when(r.at)} · {statLine(r.stat)}
                  {r.apiVariant ? ` · 요청 조합 ${r.apiVariant}` : ""}
                </>
              )}{" "}
              <button type="button" className="linklike" onClick={() => run(true)} disabled={busy}>
                취소 자료 다시 받기
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card prose">
        <div className="kc-h">
          <span className="kc-no">2</span>
          <b>합격표시</b>
          <span className="kc-sub">제품 1개마다 하나</span>
        </div>
        <p className="kc-desc">제품검사(방염은 방염성능검사)에 합격한 제품 하나하나에 붙이는 증지·각인입니다. 영문과 일련번호로 되어 있어 제품마다 번호가 다릅니다.</p>
        <Examples
          items={[
            { src: "/kfi/mark-position.png", cap: "부착 위치 예(소화기 명판)" },
            { src: "/kfi/mark-kc.png", cap: "형식승인 제품검사(KC)" },
            { src: "/kfi/mark-flame.png", cap: "방염성능검사(KC 방염)" },
            { src: "/kfi/mark-kfi.png", cap: "KFI인정 제품검사(KFI)" },
          ]}
        />
        <form
          className="kc-row kc-mark"
          onSubmit={(e) => {
            e.preventDefault();
            runMark();
          }}
        >
          <label>
            영문
            <input value={pf} onChange={(e) => setPf(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} placeholder="예: BEVH" maxLength={12} aria-label="합격번호 영문" />
          </label>
          <label>
            숫자
            <input value={pn} onChange={(e) => setPn(e.target.value.replace(/\D/g, ""))} placeholder="예: 05047" inputMode="numeric" maxLength={10} aria-label="합격번호 숫자" />
          </label>
          <label>
            조회목적
            <select value={pp} onChange={(e) => setPp(e.target.value)} aria-label="조회목적">
              <option value="009001">감리</option>
              <option value="009002">소방검사</option>
              <option value="009003">소비자</option>
              <option value="009004">기타</option>
            </select>
          </label>
          <button type="submit" className="btn" disabled={mBusy || !pf || !pn}>
            {mBusy ? "확인 중…" : "확인"}
          </button>
          <a className={`btn kc-open${pf && pn ? "" : " off"}`} href={markUrl(pf, pn, pp)} target="_blank" rel="noreferrer" title="기술원 합격표시조회 결과를 새 창으로">
            기술원에서 보기 ↗
          </a>
        </form>
        <div className="muted small kc-note">기술원은 합격표시 조회 때 조회목적과 날짜를 기록합니다.</div>
        {m && !m.ok && (
          <div className="w-err">
            {m.error} — 「기술원에서 보기」로 기술원 결과를 바로 여십시오.
          </div>
        )}
        {m && m.ok && (
          <div className={`kc-res kc-${m.status}`}>
            {m.status === "ok" ? (
              <>
                <div className="kc-verdict">
                  ✅ 기술원 합격표시 확인 — {m.pf} {m.pn}
                </div>
                {m.items.map((x, i) => (
                  <div key={i} className="kc-item">
                    <div className="kc-item-h">
                      <b>{x.gds || "-"}</b>
                      <span className="muted small">{x.cmpy}</span>
                    </div>
                    <div className="small muted kc-fom">{x.fomNm || x.fom}</div>
                    {x.aprvNo && (
                      <div className="small">
                        승인번호{" "}
                        <button type="button" className="linklike" onClick={() => toAprv(x.aprvNo)} title="① 승인번호에서 승인 유효·취소 확인">
                          {x.aprvNo}
                        </button>{" "}
                        · 승인일 {dt(x.aprvYmd)}
                      </div>
                    )}
                    {x.inspKind && (
                      <div className="small">
                        {x.inspKind} · 검사일 {dt(x.inspYmd)} · 판정 <b>{x.verdict || "-"}</b>
                      </div>
                    )}
                    {(x.lot || x.qty || x.passNo) && (
                      <div className="small muted">
                        {[x.lot && `제조·로트번호 ${x.lot}`, x.qty && `수량 ${x.qty}`, x.passNo && `합격번호 ${x.passNo}`].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </div>
                ))}
                <div className="muted small kc-src">승인번호를 누르면 ①에서 승인 유효·취소를 확인합니다. · 출처: 한국소방산업기술원 「합격표시조회」(조회목적 {m.purpose})</div>
              </>
            ) : (
              <>
                <div className="kc-verdict">
                  ❓ 기술원 합격표시조회에 없음 — {m.pf} {m.pn}
                </div>
                <div className="small">영문·숫자를 증지 그대로 다시 확인하십시오(영문 줄표 포함 여부 등). 없으면 미검사·위조 표시일 수 있습니다.</div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
