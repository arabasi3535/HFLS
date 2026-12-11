// (v2.67.0) 기타 자료 › 소방용품 확인(공무원용)
//  · 승인번호(명판) — 한국소방산업기술원 공공데이터(승인정보·승인취소 정보)로 이 화면에서 판정
//  · 합격표시(제품 하나하나에 붙는 KC·방염·KFI 표시) — 공개 API가 없어 기술원 「합격표시조회」 바로가기만
//  (v2.67.1) 예시 그림: 한국소방산업기술원 「합격표시안내」·「형식승인」 안내 페이지 그림(public/kfi)
import { useState } from "react";
import { govToken, govLogout } from "../lib/gov";

const KFI_APRV = "https://www.kfi.or.kr/portal/openDataCtfcnAprv/openDataCtfcnAprv/opnCtfcnAprv.do?menuNo=500362";
const KFI_MARK = "https://www.kfi.or.kr/portal/openData/openData/opnPsmrk.do?menuNo=500336";
const dt = (v) => (v ? `${String(v).slice(0, 10).replace(/-/g, ".")}.` : "-");
const when = (iso) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return `${d.toISOString().slice(0, 10).replace(/-/g, ".")}. ${d.toISOString().slice(11, 16)}`;
};

async function check(no, force) {
  const p = new URLSearchParams({ op: "kfi", no, k: govToken(), ...(force ? { force: "1" } : {}) });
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
        <span className="kc-tag">{x.kind}</span>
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

  const run = async (force) => {
    if (!no.trim() && !force) return;
    setBusy(true);
    setR(null);
    setR(await check(no.trim(), force));
    setBusy(false);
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
          <span className="kc-sub">제품의 모델(형식) 하나</span>
        </div>
        <Examples items={[{ src: "/kfi/model-extinguisher.png", cap: "같은 모델은 같은 번호(명판)" }]} />
        <form
          className="kc-row"
          onSubmit={(e) => {
            e.preventDefault();
            run(false);
          }}
        >
          <input value={no} onChange={(e) => setNo(e.target.value)} placeholder="예: 소공20-17" aria-label="승인번호" maxLength={40} />
          <button type="submit" className="btn" disabled={busy || !no.trim()}>
            {busy ? "확인 중…" : "확인"}
          </button>
        </form>
        {busy && <div className="muted small">처음 한 번(하루 1회)은 기술원 자료 전체를 받느라 30초쯤 걸릴 수 있습니다.</div>}
        {r && !r.ok && <div className="w-err">{r.error}</div>}
        {r && r.ok && (
          <div className={`kc-res kc-${r.status}`}>
            {r.status === "ok" && (
              <>
                <div className="kc-verdict">✅ 승인 유효 — {r.no}</div>
                {r.aprv.map((x, i) => (
                  <Item key={i} x={x} />
                ))}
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
            {r.status === "none" && (
              <>
                <div className="kc-verdict">❓ 기술원 공개 자료에 없음 — {r.no || "(빈 번호)"}</div>
                <div className="small">
                  번호 표기(한글·줄표)를 다시 확인하십시오.
                  {r.near && r.near.length > 0 && <> 비슷한 번호: {r.near.join(", ")}</>}
                </div>
                <a className="btn small kc-go" href={KFI_APRV} target="_blank" rel="noreferrer">
                  기술원 승인번호조회에서 확인 ↗
                </a>
              </>
            )}
            <div className="muted small kc-src">
              한국소방산업기술원 공공데이터(소방용품 승인정보·승인취소 정보) · 받은 시각 {when(r.at)} · {statLine(r.stat)}{" "}
              <button type="button" className="linklike" onClick={() => run(true)} disabled={busy}>
                지금 다시 받기
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card prose">
        <div className="kc-h">
          <span className="kc-no">2</span>
          <b>합격표시</b>
          <span className="kc-sub">그 모델로 만든 제품 하나하나</span>
        </div>
        <Examples
          items={[
            { src: "/kfi/mark-position.png", cap: "부착 위치 예(소화기 명판)" },
            { src: "/kfi/mark-kc.png", cap: "형식승인 제품검사(KC)" },
            { src: "/kfi/mark-flame.png", cap: "방염성능검사(KC 방염)" },
            { src: "/kfi/mark-kfi.png", cap: "KFI인정 제품검사(KFI)" },
          ]}
        />
        <a className="btn kc-go" href={KFI_MARK} target="_blank" rel="noreferrer">
          기술원 합격표시조회 바로가기 ↗
        </a>
      </div>
    </div>
  );
}
