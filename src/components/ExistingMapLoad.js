// (v2.38.38) 「기존 건축물」 탭 — 지도에서 건물을 눌러 건축물대장 내용을 바로 넣기(공무원용)
//  · 건물 누르기 → 「이 건물의 건축물대장을 불러올까요?」 → 「불러오기」
//  · 이 지번의 주건축물(동)이 하나면 바로 넣고, 여러 동이거나 표제부가 없으면 「건축물대장」 탭으로 넘겨 동을 고르게 함
import { lazy, Suspense, useState } from "react";
import { EMPTY } from "./Wizard";
import { toExisting } from "../law/bldreg";
import { tileCfg, findAt, loadBld, mainTitles } from "../lib/vwMap";

const BldMap = lazy(() => import("./BldMap").catch(() => ({ default: () => <div className="br-err">지도를 불러오지 못했습니다.</div> })));

export default function ExistingMapLoad({ hasExisting, onApply, onPickDong }) {
  const [cfg, setCfg] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState(null); // { ok, text, notes }

  const toggle = async () => {
    if (open) return setOpen(false);
    setNote(null);
    if (!cfg || !cfg.ready) {
      setBusy("cfg");
      const r = await tileCfg();
      setBusy("");
      if (!r.ok) return setNote({ ok: false, text: `지도 설정을 받지 못했습니다(${r.error || "오류"}).` });
      if (!r.ready || !r.tile) return setNote({ ok: false, text: "지도는 준비 중입니다(지도 인증키 설정 전). 「건축물대장」 탭의 주소 검색을 이용하십시오." });
      setCfg(r);
    }
    setOpen(true);
  };

  const choose = async (a) => {
    setOpen(false);
    setBusy("bld");
    setNote({ ok: true, text: `${a.road || a.jibun} — 건축물대장을 받는 중…` });
    const r = await loadBld(a);
    setBusy("");
    if (!r.ok) return setNote({ ok: false, text: r.error || "건축물대장을 받지 못했습니다." });
    const ts = mainTitles(r);
    if (ts.length !== 1) {
      setNote(null);
      return onPickDong(a); // 여러 동이거나 표제부 없음 — 건축물대장 탭에서 고르기
    }
    const c = toExisting(r, ts[0], EMPTY);
    if (hasExisting && !window.confirm("「기존 건축물」에 입력한 내용을 이 건축물대장 내용으로 바꿀까요?")) return setNote(null);
    onApply(c.input);
    setNote({ ok: true, text: `${ts[0].newPlatPlc || ts[0].platPlc || a.road || a.jibun}${ts[0].bldNm ? ` (${ts[0].bldNm})` : ""}의 건축물대장 내용을 넣었습니다. 아래 입력을 확인하십시오.`, notes: c.notes || [] });
  };

  return (
    <div className="em">
      <button type="button" className="br-mapbtn" onClick={toggle} disabled={!!busy}>
        {busy === "cfg" ? "지도 준비 중…" : busy === "bld" ? "불러오는 중…" : open ? "지도 접기" : "🗺 지도에서 건축물대장 불러오기"}
      </button>
      {!open && !note && <small className="em-help">지도에서 건물을 누르면 그 건물의 층별 용도·면적·허가일을 아래 입력에 바로 넣습니다.</small>}
      {note && (
        <div className={note.ok ? "em-ok" : "br-warn"}>
          {note.text}
          {note.notes && note.notes.length > 0 && (
            <ul>
              {note.notes.slice(0, 4).map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {open && cfg && (
        <Suspense fallback={<div className="br-wait">지도를 불러오는 중…</div>}>
          <BldMap tile={cfg.tile} onFind={findAt} askQ="이 건물의 건축물대장을 불러올까요?" goLabel="불러오기" goWhat="그 건물의 건축물대장 내용을 아래 입력에 넣습니다" onChoose={choose} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
