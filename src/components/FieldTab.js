// (v2.73.0) 현장 검사 — 완공검사·화재안전조사 현장에서 사진 + 말(또는 글)로 지적사항을 남기고 마무리 설명 · PDF 송부. (v2.74.2부터 일반용에도)
//  (v2.73.1) 「현장 확인 › 지적사항 기록」으로 옮김, 조치 확인(조치 후 사진·비교 PDF) 뺌 — 지적사항 정리·전달용
//  (v2.73.2) 사진을 누르면 동그라미·네모 표시(PhotoMark)
//  · 모든 기록·사진은 이 휴대폰(브라우저) 안에만 저장 — src/lib/fieldStore.js
//  · 말하기: 브라우저 음성 인식(안드로이드 크롬 등). 안 되면 키보드 마이크로 입력
//  (v2.75.0) 📷로 찍으면 바로 사진 표시 창 · 점검 정보의 「사진에 실제 날짜·시간과 장소 넣기」(src/lib/photoStamp.js)
//            · PDF 「보내기」(공유창·안드로이드 앱 공유·저장·메일·문자·내용 복사, src/lib/sendPdf.js)
import { useEffect, useRef, useState } from "react";
import { KINDS, kindOf, splitLoc, fileName, backupName, fmtWhen } from "../lib/fieldText";
import { listInsp, getInsp, saveInsp, deleteInsp, putPhoto, delPhotos, getPhoto, getPhotoRec, shrink, newId, exportAll, importAll } from "../lib/fieldStore";
import PhotoMark from "./PhotoMark";
import { useBack } from "../lib/backNav";
import { stampLines, fmtStamp, herePlace } from "../lib/photoStamp";
import { summaryText, mailtoUrl, smsUrl, isMobile, toFile, canShareFile, canShareNative, sharePdf } from "../lib/sendPdf";
import { copyText } from "../lib/share";

const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const INSPECTOR_KEY = "hfls:field:inspector";
const STAMP_KEY = "hfls:field:stamp"; // (v2.75.0) 새 검사의 「날짜·시간과 장소 넣기」 처음 값(지난번 선택)
const lsGet = (k) => {
  try {
    return localStorage.getItem(k) || "";
  } catch (e) {
    return "";
  }
};
const lsSet = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch (e) {
    /* 저장 불가 */
  }
};
const toLocalInput = (ms) => {
  const d = new Date(ms);
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
};

function Thumb({ id, big, onClick }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let u = "";
    let alive = true;
    getPhoto(id).then((b) => {
      if (b && alive) {
        u = URL.createObjectURL(b);
        setUrl(u);
      }
    });
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return <span className={big ? "fd-big" : "fd-th"} style={url ? { backgroundImage: `url(${url})` } : undefined} onClick={onClick} role={onClick ? "button" : undefined} />;
}

const download = (blob, name) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1500);
};

export default function FieldTab() {
  const [view, setView] = useState("home"); // home | setup | record | show
  const [list, setList] = useState([]);
  const [cur, setCur] = useState(null);
  const [form, setForm] = useState(null);
  const [draft, setDraft] = useState({ id: "", photos: [], loc: "", text: "" });
  const [listen, setListen] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [idx, setIdx] = useState(0);
  const [mark, setMark] = useState(null); // { pid, src, shapes }
  const [armed, setArmed] = useState(""); // (v2.73.5) 삭제 두 번 누르기(확인 창 대신)
  const [preview, setPreview] = useState(null); // { blob, name, pages }
  const [send, setSend] = useState(null); // (v2.75.0) 보내기 창 { blob, name }
  const [rev, setRev] = useState(0); // 표시 후 썸네일 다시 읽기
  const camRef = useRef(null);
  const albumRef = useRef(null);
  const backupRef = useRef(null);
  const recRef = useRef(null);
  const textRef = useRef(null);

  const reload = async () => setList(await listInsp());
  // (v2.74.0) 휴대폰 뒤로가기 — 설명 → 기록, 기록 → 목록(‹와 같음), 점검 정보 → 「취소」와 같음 · 미리보기 창은 닫기
  useBack(view !== "home", () => {
    if (view === "show") {
      setIdx(0);
      setView("record");
    } else if (view === "setup") {
      setView(form && form.id ? "record" : "home");
      setForm(null);
    } else {
      setView("home");
      reload();
    }
  });
  useBack(!!preview, () => setPreview(null));
  useBack(!!send, () => setSend(null));
  // (v2.75.0) 날짜·장소 넣기를 켠 검사 — 기록 화면에 들어오면 위치를 미리 물어 둠(허용 창을 먼저 띄우고, 사진 저장 때 빨리)
  const stampOn = !!(cur && cur.stamp);
  useEffect(() => {
    if (view === "record" && stampOn) herePlace().catch(() => {});
  }, [view, stampOn]);
  useEffect(() => {
    reload().catch(() => setMsg("이 브라우저는 기기 저장을 쓸 수 없습니다."));
    return () => recRef.current && recRef.current.abort();
  }, []);
  const flash = (m) => {
    setMsg(m);
    setTimeout(() => setMsg((x) => (x === m ? "" : x)), 2500);
  };
  const commit = async (next) => {
    await saveInsp(next);
    setCur(next);
  };
  const open = async (id, v = "record") => {
    const i = await getInsp(id);
    if (!i) return reload();
    setCur(i);
    setDraft({ id: "", photos: [], loc: "", text: "" });
    setIdx(0);
    setView(v);
  };

  // ---------- 점검 정보 ----------
  const startNew = () => {
    setForm({ id: "", kind: "comp", name: "", addr: "", party: "", inspector: lsGet(INSPECTOR_KEY), at: toLocalInput(Date.now()), stamp: lsGet(STAMP_KEY) === "1" });
    setView("setup");
  };
  const editInfo = () => {
    setForm({ ...cur, at: toLocalInput(cur.at), stamp: !!cur.stamp });
    setView("setup");
  };
  const saveForm = async () => {
    if (!form.name.trim()) return flash("대상물명을 입력하십시오.");
    lsSet(INSPECTOR_KEY, form.inspector.trim());
    lsSet(STAMP_KEY, form.stamp ? "1" : "0");
    const at = new Date(form.at).getTime() || Date.now();
    const base = form.id ? await getInsp(form.id) : { id: newId(), items: [] };
    const next = { ...base, kind: form.kind, name: form.name.trim(), addr: form.addr.trim(), party: form.party.trim(), inspector: form.inspector.trim(), at, stamp: !!form.stamp };
    await commit(next);
    setForm(null);
    setView("record");
    reload();
  };
  // 한 번 누르면 「한 번 더 누르면 삭제」, 3초 안에 다시 누르면 삭제(휴대폰 확인 창이 막히는 경우 대비)
  const arm = (key) => {
    if (armed === key) return true;
    setArmed(key);
    setTimeout(() => setArmed((x) => (x === key ? "" : x)), 3000);
    return false;
  };
  const remove = async (i) => {
    if (!arm("insp:" + i.id)) return;
    setArmed("");
    try {
      await deleteInsp(i);
      flash(`「${i.name}」 삭제`);
    } catch (e) {
      flash("삭제하지 못했습니다.");
    }
    setCur(null);
    setForm(null);
    setView("home");
    reload();
  };

  // ---------- 사진 ----------
  // (v2.75.0) fromCamera: 📷 단추로 찍은 사진 — 저장 뒤 바로 표시 창 · 날짜·장소 넣기를 켠 검사는 사진에 글자
  const onShot = async (e, fromCamera) => {
    const fs = [...(e.target.files || [])];
    e.target.value = "";
    if (!fs.length) return;
    const stamp = !!(cur && cur.stamp);
    setBusy(stamp ? "날짜·장소 넣는 중…" : "사진 저장 중…");
    const ids = [];
    try {
      for (const f of fs) {
        const id = newId();
        let lines = null;
        if (stamp) {
          try {
            lines = await stampLines(f, fromCamera);
          } catch (err) {
            lines = [fmtStamp(Date.now())];
          }
        }
        await putPhoto(id, await shrink(f, 1600, 0.82, lines));
        ids.push(id);
      }
    } catch (err) {
      flash("사진을 저장하지 못했습니다.");
    }
    setDraft((d) => ({ ...d, photos: [...d.photos, ...ids] }));
    setBusy("");
    if (fromCamera && ids.length) openMark(ids[ids.length - 1]);
  };
  const openMark = async (pid) => {
    const r = await getPhotoRec(pid);
    if (r) setMark({ pid, src: r.orig || r.blob, shapes: r.shapes || [] });
  };
  const saveMark = async (blob, shapes) => {
    const r = await getPhotoRec(mark.pid);
    const orig = (r && (r.orig || r.blob)) || mark.src;
    await putPhoto(mark.pid, shapes.length ? blob : orig, shapes.length ? { orig, shapes } : {});
    setMark(null);
    setRev((x) => x + 1);
  };
  const dropDraftPhoto = (pid) => setDraft((d) => ({ ...d, photos: d.photos.filter((x) => x !== pid) }));

  // ---------- 말하기 ----------
  const speak = () => {
    if (listen && recRef.current) return recRef.current.stop();
    if (!SR) {
      if (textRef.current) textRef.current.focus();
      return flash("키보드의 마이크 버튼으로 말씀하십시오.");
    }
    const rec = new SR();
    rec.lang = "ko-KR";
    rec.interimResults = true;
    rec.continuous = false;
    const base = draft.text ? `${draft.text} ` : "";
    let finalTxt = "";
    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalTxt += t;
        else interim += t;
      }
      setDraft((d) => ({ ...d, text: (base + finalTxt + interim).trim() }));
    };
    rec.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") flash("마이크 사용을 허용하십시오.");
      else if (ev.error === "network") flash("음성 인식은 인터넷 연결이 필요합니다.");
    };
    rec.onend = () => {
      setListen(false);
      recRef.current = null;
      setDraft((d) => {
        if (d.loc || !finalTxt) return d;
        const s = splitLoc(base + finalTxt);
        return s.loc ? { ...d, loc: s.loc, text: s.text } : d;
      });
    };
    recRef.current = rec;
    setListen(true);
    rec.start();
  };

  // ---------- 지적 추가·수정 ----------
  const addItem = async () => {
    let { loc, text } = draft;
    if (!loc && text) {
      const sp = splitLoc(text);
      if (sp.loc) ({ loc, text } = sp);
    }
    if (!text.trim() && !draft.photos.length) return flash("사진이나 내용을 넣으십시오.");
    const items = [...(cur.items || [])];
    if (draft.id) {
      const k = items.findIndex((x) => x.id === draft.id);
      const old = items[k];
      await delPhotos((old.photos || []).filter((p) => !draft.photos.includes(p)));
      items[k] = { ...old, loc: loc.trim(), text: text.trim(), photos: draft.photos };
    } else items.push({ id: newId(), loc: loc.trim(), text: text.trim(), photos: draft.photos });
    await commit({ ...cur, items });
    setDraft({ id: "", photos: [], loc: "", text: "" });
    flash(draft.id ? "수정했습니다." : `${items.length}번 저장`);
  };
  const editItem = (it) => {
    setDraft({ id: it.id, photos: [...(it.photos || [])], loc: it.loc || "", text: it.text || "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const delItem = async () => {
    const it = cur.items.find((x) => x.id === draft.id);
    if (!it || !arm("item:" + it.id)) return;
    setArmed("");
    await delPhotos(it.photos || []);
    await commit({ ...cur, items: cur.items.filter((x) => x.id !== it.id) });
    setDraft({ id: "", photos: [], loc: "", text: "" });
  };

  // ---------- PDF ----------
  const pdf = async (show) => {
    setBusy("PDF 만드는 중…");
    try {
      const { makeFieldPdf } = await import("../lib/fieldPdf");
      const name = fileName(cur, "지적사항", cur.at);
      if (show) {
        const r = await makeFieldPdf(cur, { pages: true });
        setPreview({ ...r, name });
      } else download(await makeFieldPdf(cur), name);
    } catch (e) {
      flash("PDF를 만들지 못했습니다.");
    }
    setBusy("");
  };

  // (v2.75.0) 보내기 — PDF를 먼저 만들어 두고 창을 엶(공유창은 단추를 누른 바로 그때 열어야 해서)
  const openSend = async (made) => {
    if (made) return setSend({ blob: made.blob, name: made.name });
    setBusy("PDF 만드는 중…");
    try {
      const { makeFieldPdf } = await import("../lib/fieldPdf");
      setSend({ blob: await makeFieldPdf(cur), name: fileName(cur, "지적사항", cur.at) });
    } catch (e) {
      flash("PDF를 만들지 못했습니다.");
    }
    setBusy("");
  };
  const sendTitle = () => `${kindOf(cur.kind).title} — ${cur.name}`;
  const doShare = async () => {
    const r = await sharePdf(send.blob, send.name, sendTitle());
    if (r === "shared") flash("공유했습니다.");
    else if (r === "fail" || r === "none") flash("공유창을 열지 못했습니다. PDF 저장 후 첨부하십시오.");
  };
  const doMail = () => {
    download(send.blob, send.name);
    const body = `${summaryText(cur)}\n\n※ 지적사항 PDF(${send.name})를 첨부합니다.`;
    setTimeout(() => {
      window.location.href = mailtoUrl(sendTitle(), body);
    }, 500);
    flash("PDF를 저장했습니다. 메일에 첨부하십시오.");
  };
  const doSms = () => {
    window.location.href = smsUrl(summaryText(cur));
  };
  const doCopy = async () => flash((await copyText(summaryText(cur))) ? "지적 내용을 복사했습니다." : "복사하지 못했습니다.");

  // ---------- 백업 ----------
  const doBackup = async () => {
    setBusy("백업 파일 만드는 중…");
    try {
      download(await exportAll(), backupName());
    } catch (e) {
      flash("백업하지 못했습니다.");
    }
    setBusy("");
  };
  const doRestore = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setBusy("불러오는 중…");
    try {
      flash(`${await importAll(f)}건 불러옴`);
      reload();
    } catch (err) {
      flash(err.message || "불러오지 못했습니다.");
    }
    setBusy("");
  };

  const items = (cur && cur.items) || [];
  const head = cur && (
    <div className="fd-head">
      <button type="button" className="fd-back" onClick={() => {
        setView("home");
        reload();
      }} aria-label="목록">
        ‹
      </button>
      <div className="fd-head-t">
        <b>{cur.name}</b>
        <span>
          {kindOf(cur.kind).label} · {fmtWhen(cur.at, false)}
        </span>
      </div>
      <button type="button" className="linklike small" onClick={editInfo}>
        정보
      </button>
    </div>
  );
  const steps = cur && (
    <div className="fd-steps">
      {[
        ["record", `기록 ${items.length}`],
        ["show", "설명"],
      ].map(([k, l]) => (
        <button key={k} type="button" className={view === k ? "on" : ""} onClick={() => {
            setIdx(0);
            setView(k);
          }}>
          {l}
        </button>
      ))}
    </div>
  );

  return (
    <div className="fd">
      {busy && <div className="fd-busy">{busy}</div>}
      {mark && <PhotoMark src={mark.src} shapes={mark.shapes} onDone={saveMark} onClose={() => setMark(null)} />}
      {msg && <div className="fd-msg">{msg}</div>}
      {preview && (
        <div className="fd-pv-bg" onClick={() => setPreview(null)}>
          <div className="fd-pv" onClick={(e) => e.stopPropagation()}>
            <div className="fd-pv-h">
              <span>{preview.name}</span>
              <button type="button" className="linklike" onClick={() => setPreview(null)}>
                닫기
              </button>
            </div>
            <div className="fd-pv-pages">
              {preview.pages.map((src, k) => (
                <img key={k} src={src} alt={`${k + 1}쪽`} />
              ))}
            </div>
            <div className="fd-acts">
              <button type="button" className="btn on" onClick={() => openSend(preview)}>
                보내기
              </button>
              <button type="button" className="btn" onClick={() => download(preview.blob, preview.name)}>
                PDF 저장
              </button>
              <button type="button" className="btn" onClick={() => setPreview(null)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
      {send && cur && (
        <div className="qs-bg fd-send-bg" onClick={() => setSend(null)}>
          <div className="qs fd-send" role="dialog" aria-modal="true" aria-label="지적사항 PDF 보내기" onClick={(e) => e.stopPropagation()}>
            <div className="fd-send-h">
              <b>지적사항 PDF 보내기</b>
              <span>{send.name}</span>
            </div>
            {(() => {
              const can = canShareFile(toFile(send.blob, send.name)) || canShareNative();
              return (
                <>
                  {can && (
                    <button type="button" className="fd-send-b main" onClick={doShare}>
                      <b>📤 공유하기</b>
                      <span>카카오톡·문자·메일·드라이브 등 휴대폰 공유창</span>
                    </button>
                  )}
                  <button type="button" className="fd-send-b" onClick={() => download(send.blob, send.name)}>
                    <b>💾 PDF 저장</b>
                    <span>이 기기에 파일로 저장</span>
                  </button>
                  <button type="button" className="fd-send-b" onClick={doMail}>
                    <b>✉️ 메일로 보내기</b>
                    <span>PDF를 저장하고 메일 앱을 엶 — 저장된 PDF를 첨부</span>
                  </button>
                  {isMobile() && (
                    <button type="button" className="fd-send-b" onClick={doSms}>
                      <b>💬 문자로 내용 보내기</b>
                      <span>지적 목록 글자만(사진·PDF는 빠짐)</span>
                    </button>
                  )}
                  <button type="button" className="fd-send-b" onClick={doCopy}>
                    <b>📋 내용 복사</b>
                    <span>지적 목록 글자 — 카카오톡 PC·메신저에 붙여 넣기</span>
                  </button>
                  {!can && <p className="muted small fd-send-tip">이 브라우저는 파일 공유창을 열 수 없습니다. PDF를 저장한 뒤 카카오톡·메일에 첨부하십시오.</p>}
                </>
              );
            })()}
            <div className="fd-acts">
              <button type="button" className="btn" onClick={() => setSend(null)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onShot(e, true)} />
      <input ref={albumRef} type="file" accept="image/*" multiple hidden onChange={(e) => onShot(e, false)} />
      <input ref={backupRef} type="file" accept="application/json,.json" hidden onChange={doRestore} />

      {view === "home" && (
        <div className="card fd-home">
          <button type="button" className="btn on fd-new" onClick={startNew}>
            + 새 검사
          </button>
          {list.length === 0 && <div className="muted small fd-empty">저장된 검사가 없습니다.</div>}
          {list.map((i) => {
            const n = (i.items || []).length;
            return (
              <div key={i.id} className="fd-row">
                <button type="button" className="fd-row-open" onClick={() => open(i.id)}>
                  <span className="fd-row-t">
                    <b>{i.name}</b>
                    <span>
                      {kindOf(i.kind).label} · {fmtWhen(i.at, false)}
                    </span>
                  </span>
                  <span className="fd-row-n">지적 {n}</span>
                </button>
                <button type="button" className={`fd-row-del${armed === "insp:" + i.id ? " armed" : ""}`} onClick={() => remove(i)} aria-label={`${i.name} 삭제`}>
                  {armed === "insp:" + i.id ? "삭제?" : "🗑"}
                </button>
              </div>
            );
          })}
          <div className="fd-bk muted small">
            기록은 이 휴대폰에만 저장됩니다 ·{" "}
            <button type="button" className="linklike" onClick={doBackup}>
              백업
            </button>{" "}
            ·{" "}
            <button type="button" className="linklike" onClick={() => backupRef.current && backupRef.current.click()}>
              불러오기
            </button>
          </div>
        </div>
      )}

      {view === "setup" && form && (
        <div className="card fd-form">
          <div className="fd-kinds" role="group" aria-label="검사 종류">
            {KINDS.map((k) => (
              <button key={k.id} type="button" className={form.kind === k.id ? "on" : ""} onClick={() => setForm({ ...form, kind: k.id })}>
                {k.label}
              </button>
            ))}
          </div>
          <label>
            대상물명
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="○○근린생활시설" autoFocus />
          </label>
          <label>
            소재지
            <input value={form.addr} onChange={(e) => setForm({ ...form, addr: e.target.value })} placeholder="안동시 ○○로 12" />
          </label>
          <label>
            관계자
            <input value={form.party} onChange={(e) => setForm({ ...form, party: e.target.value })} placeholder="△△소방(시공) 홍길동" />
          </label>
          <label>
            점검자
            <input value={form.inspector} onChange={(e) => setForm({ ...form, inspector: e.target.value })} placeholder="○○소방서 예방안전과" />
          </label>
          <label>
            일시
            <input type="datetime-local" value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })} />
          </label>
          <label className="fd-chk">
            <input type="checkbox" checked={!!form.stamp} onChange={(e) => setForm({ ...form, stamp: e.target.checked })} />
            <span>
              사진에 실제 날짜·시간과 장소 넣기
              <small>찍은 시각과 휴대폰 위치(허용 필요)를 사진 오른쪽 아래에 글자로 넣습니다. 주소는 OpenStreetMap으로 찾고, 안 되면 위도·경도로 넣습니다.</small>
            </span>
          </label>
          <div className="fd-acts">
            <button type="button" className="btn on" onClick={saveForm}>
              {form.id ? "저장" : "검사 시작"}
            </button>
            <button type="button" className="btn" onClick={() => {
                setView(form.id ? "record" : "home");
                setForm(null);
              }}>
              취소
            </button>
            {form.id && (
              <button type="button" className={`btn fd-del${armed === "insp:" + cur.id ? " armed" : ""}`} onClick={() => remove(cur)}>
                {armed === "insp:" + cur.id ? "한 번 더 누르면 삭제" : "삭제"}
              </button>
            )}
          </div>
        </div>
      )}

      {view === "record" && cur && (
        <>
          <div className="card fd-rec">
            {head}
            {steps}
            <div className="fd-big2">
              <button type="button" className="btn on" onClick={() => camRef.current && camRef.current.click()}>
                📷 사진
              </button>
              <button type="button" className={`btn on${listen ? " fd-live" : ""}`} onClick={speak}>
                {listen ? "● 듣는 중" : "🎤 말하기"}
              </button>
            </div>
            <div className="fd-album">
              <button type="button" className="linklike small" onClick={() => albumRef.current && albumRef.current.click()}>
                앨범에서 고르기
              </button>
              {cur.stamp && <span className="muted small fd-stamp-on"> · 📍 사진에 날짜·시간·장소 넣음</span>}
            </div>
            {draft.photos.length > 0 && (
              <div className="fd-ths">
                {draft.photos.map((p) => (
                  <span key={p + rev} className="fd-thw">
                    <Thumb id={p} onClick={() => openMark(p)} />
                    <span className="fd-pen" aria-hidden="true">✎</span>
                    <button type="button" aria-label="사진 빼기" onClick={() => dropDraftPhoto(p)}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <input className="fd-loc" value={draft.loc} onChange={(e) => setDraft({ ...draft, loc: e.target.value })} placeholder="위치 (3층 주방)" />
            <textarea ref={textRef} className="fd-txt" rows={2} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="지적 내용 (감지기 정온식으로 변경)" />
            <div className="fd-acts">
              <button type="button" className="btn on" onClick={addItem}>
                {draft.id ? "수정" : "저장"}
              </button>
              {(draft.id || draft.text || draft.loc || draft.photos.length > 0) && (
                <button type="button" className="btn" onClick={() => setDraft({ id: "", photos: [], loc: "", text: "" })}>
                  {draft.id ? "취소" : "비우기"}
                </button>
              )}
              {draft.id && (
                <button type="button" className={`btn fd-del${armed === "item:" + draft.id ? " armed" : ""}`} onClick={delItem}>
                  {armed === "item:" + draft.id ? "한 번 더 누르면 삭제" : "삭제"}
                </button>
              )}
            </div>
          </div>
          {items.length > 0 && (
            <div className="card fd-list">
              {items.map((it, i) => (
                <button key={it.id} type="button" className={`fd-item${draft.id === it.id ? " on" : ""}`} onClick={() => editItem(it)}>
                  {(it.photos || [])[0] ? <Thumb key={it.photos[0] + rev} id={it.photos[0]} /> : <span className="fd-th" />}
                  <span className="fd-item-t">
                    <span className="fd-no">{String(i + 1).padStart(2, "0")}</span>
                    {it.loc && <span className="fd-locc">{it.loc}</span>}
                    <span>{it.text || "(내용 없음)"}</span>
                  </span>
                </button>
              ))}
              <div className="fd-acts">
                <button type="button" className="btn on" onClick={() => pdf(true)}>
                  미리보기
                </button>
                <button type="button" className="btn on" onClick={() => openSend()}>
                  보내기
                </button>
                <button type="button" className="btn" onClick={() => pdf(false)}>
                  PDF 저장
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {view === "show" && cur && (
        <div className="card fd-show">
          {head}
          {steps}
          {items.length === 0 ? (
            <div className="muted small fd-empty">지적사항이 없습니다.</div>
          ) : (
            (() => {
              const it = items[Math.min(idx, items.length - 1)];
              return (
                <>
                  {(it.photos || [])[0] ? <Thumb key={it.photos[0] + rev} id={it.photos[0]} big /> : <span className="fd-big" />}
                  {(it.photos || []).length > 1 && (
                    <div className="fd-ths">
                      {it.photos.slice(1).map((p) => (
                        <Thumb key={p + rev} id={p} />
                      ))}
                    </div>
                  )}
                  <div className="fd-show-t">
                    <span className="fd-no">
                      {String(Math.min(idx, items.length - 1) + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
                    </span>
                    {it.loc && <span className="fd-locc">{it.loc}</span>}
                    <p>{it.text}</p>
                  </div>
                  <div className="fd-big2">
                    <button type="button" className="btn" onClick={() => setIdx(Math.max(0, idx - 1))} disabled={idx <= 0}>
                      ‹ 이전
                    </button>
                    <button type="button" className="btn" onClick={() => setIdx(Math.min(items.length - 1, idx + 1))} disabled={idx >= items.length - 1}>
                      다음 ›
                    </button>
                  </div>
                </>
              );
            })()
          )}
        </div>
      )}

    </div>
  );
}
