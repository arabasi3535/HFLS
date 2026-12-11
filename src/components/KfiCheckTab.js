// (v2.67.0) 기타 자료 › 소방용품 확인(공무원용)
//  · 승인번호(명판) — 한국소방산업기술원 공공데이터(승인정보·승인취소 정보)로 이 화면에서 판정
//  · 합격표시(제품마다 붙는 KC·방염 표시) — 공개 API가 없어 기술원 「합격표시조회」로 이동(영문·숫자 복사)
import { useState } from "react";
import { govToken, govLogout } from "../lib/gov";
import { copyText } from "../lib/share";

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
    <div className="kf-item">
      <div className="kf-item-h">
        <b>{x.gds || "-"}</b>
        <span className="kf-tag">{x.kind}</span>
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
      {x.fom && <div className="small muted kf-fom">{x.fom}</div>}
    </div>
  );
}

export default function KfiCheckTab() {
  const [no, setNo] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  const [en, setEn] = useState("");
  const [nu, setNu] = useState("");
  const [copied, setCopied] = useState("");

  const run = async (force) => {
    if (!no.trim() && !force) return;
    setBusy(true);
    setR(null);
    setR(await check(no.trim(), force));
    setBusy(false);
  };
  const cp = async (k, v) => {
    if (!v) return;
    if (await copyText(v)) {
      setCopied(k);
      setTimeout(() => setCopied(""), 1500);
    }
  };
  const statLine = (st) =>
    Object.entries(st || {})
      .map(([k, v]) => `${k} ${v.n.toLocaleString("ko-KR")}건${Object.keys(v.err || {}).length ? `(일부 실패: ${Object.keys(v.err)[0]})` : ""}`)
      .join(" · ");

  return (
    <div className="info kf">
      <div className="card prose">
        <div className="card-t">소방용품 확인</div>
        <p className="muted small kf-lead">
          형식승인을 받지 않았거나 제품검사·합격표시가 없는 소방용품은 판매·진열·공사 사용 금지(소방시설법 제37조제6항) — 승인번호와 합격표시를 함께 확인합니다.
        </p>
      </div>

      <div className="card prose">
        <div className="kf-h">
          <span className="kf-no">1</span>
          <b>승인번호</b>
          <span className="muted small">명판의 형식승인·성능인증 번호 — 이 화면에서 판정</span>
        </div>
        <form
          className="kf-row"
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
          <div className={`kf-res kf-${r.status}`}>
            {r.status === "ok" && (
              <>
                <div className="kf-verdict">✅ 승인 유효 — {r.no}</div>
                {r.aprv.map((x, i) => (
                  <Item key={i} x={x} />
                ))}
              </>
            )}
            {r.status === "cancel" && (
              <>
                <div className="kf-verdict">⛔ 승인 취소 — {r.no}</div>
                {r.rtrcn.map((x, i) => (
                  <Item key={i} x={x} cancel />
                ))}
                {r.aprv.length > 0 && <div className="muted small">승인 이력도 있습니다 — 취소일 전 제조품인지 제조연월로 확인하십시오.</div>}
              </>
            )}
            {r.status === "none" && (
              <>
                <div className="kf-verdict">❓ 기술원 공개 자료에 없음 — {r.no || "(빈 번호)"}</div>
                <div className="small">
                  번호 표기(한글·줄표)를 다시 확인하십시오.
                  {r.near && r.near.length > 0 && <> 비슷한 번호: {r.near.join(", ")}</>}
                </div>
                <a className="btn small kf-go" href={KFI_APRV} target="_blank" rel="noreferrer">
                  기술원 승인번호조회에서 확인 ↗
                </a>
              </>
            )}
            <div className="muted small kf-src">
              한국소방산업기술원 공공데이터(소방용품 승인정보·승인취소 정보) · 받은 시각 {when(r.at)} · {statLine(r.stat)}{" "}
              <button type="button" className="linklike" onClick={() => run(true)} disabled={busy}>
                지금 다시 받기
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card prose">
        <div className="kf-h">
          <span className="kf-no">2</span>
          <b>합격표시</b>
          <span className="muted small">제품마다 붙는 KC·방염 표시 — 공개 API가 없어 기술원 누리집에서 조회</span>
        </div>
        <div className="kf-row kf-mark">
          <label>
            영문
            <input value={en} onChange={(e) => setEn(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} placeholder="예: BAAA" maxLength={12} />
          </label>
          <label>
            숫자
            <input value={nu} onChange={(e) => setNu(e.target.value.replace(/\D/g, ""))} placeholder="예: 00000" inputMode="numeric" maxLength={10} />
          </label>
        </div>
        <div className="kf-acts">
          <button type="button" className="btn small" onClick={() => cp("en", en)} disabled={!en}>
            {copied === "en" ? "복사됨" : "영문 복사"}
          </button>
          <button type="button" className="btn small" onClick={() => cp("nu", nu)} disabled={!nu}>
            {copied === "nu" ? "복사됨" : "숫자 복사"}
          </button>
          <a className="btn small kf-go" href={KFI_MARK} target="_blank" rel="noreferrer">
            기술원 합격표시조회 열기 ↗
          </a>
        </div>
        <ol className="small muted kf-steps">
          <li>영문·숫자를 기술원 화면의 칸에 나눠 붙여 넣기</li>
          <li>조회목적(감리·소방검사·소비자·기타) 고르고 검색</li>
          <li>종별·제조업체·형식이 실물·명판과 같은지 확인</li>
        </ol>
      </div>
    </div>
  );
}
