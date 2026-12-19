// (v2.73.0) 현장 검사 — 완공검사·화재안전조사 현장에서 사진 + 말(또는 글)로 지적사항을 남기고 마무리 설명 · PDF 송부. (v2.74.2부터 일반용에도)
//  (v2.73.1) 「현장 확인 › 지적사항 기록」으로 옮김, 조치 확인(조치 후 사진·비교 PDF) 뺌 — 지적사항 정리·전달용
//  (v2.73.2) 사진을 누르면 동그라미·네모 표시(PhotoMark)
//  · 모든 기록·사진은 이 휴대폰(브라우저) 안에만 저장 — src/lib/fieldStore.js
//  · 말하기: 브라우저 음성 인식(안드로이드 크롬 등). 안 되면 키보드 마이크로 입력
//  (v2.75.0) 📷로 찍으면 바로 사진 표시 창 · 점검 정보의 「사진에 실제 날짜·시간과 장소 넣기」(src/lib/photoStamp.js)
//            · PDF 「보내기」(공유창·안드로이드 앱 공유·저장·메일·문자·내용 복사, src/lib/sendPdf.js)
//  (v2.75.3) 사진 글자 항목 순서 바꾸기(▲▼)·직접 입력 문구 추가(src/lib/stampItems.js), PDF 저장 전 확인 창, 버튼 색 통일
//  (v2.75.2) 사진 글자 체크박스 3개 — 일시 · 대상물명 · 장소(켠 것만, 이 순서로)
//  (v2.75.1) 날짜·시간 / 장소 체크박스 따로 · 점검 정보 예시 글자 삭제(대상물명 「필수」) · 미리보기 → PDF 저장 → 공유하기(누르면 바로 공유창)
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { IS_PUBLIC } from "../lib/edition";
import { tileCfg, findAt, findAddr, loadBld, nameOf } from "../lib/vwMap";
import { KINDS, kindOf, splitLoc, fileName, backupName, fmtWhen } from "../lib/fieldText";
import { listInsp, getInsp, saveInsp, deleteInsp, putPhoto, delPhotos, getPhoto, getPhotoRec, shrink, newId, exportAll, importAll } from "../lib/fieldStore";
import PhotoMark from "./PhotoMark";
import { useBack } from "../lib/backNav";
import { stampLines, fmtStamp, herePlace } from "../lib/photoStamp";
import { sharePdf } from "../lib/sendPdf";
import { saveBlob } from "../lib/download";
import { LABEL, ITEMS_KEY, MAX_TEXT, MAX_ITEMS, itemsOf, activeItems, labelOf, linesOpt, move, addText, removeAt, setAt, loadDefault } from "../lib/stampItems";

// (v2.38.37) 소재지 지도(브이월드) — 공무원용에서만, 누를 때만 받음
const BldMap = lazy(() => import("./BldMap").catch(() => ({ default: () => <div className="br-err">지도를 불러오지 못했습니다.</div> })));
const MAP_ON = !IS_PUBLIC;

const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const INSPECTOR_KEY = "hfls:field:inspector";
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

/** (v2.38.33) 이 탭 사용 방법 — 「새 검사」 옆 단추로 펼침
 *  (v2.38.34) 주인 요청으로 문구 다듬음 — 하는 순서대로, 한 줄에 한 동작, 「」 안은 화면의 단추·항목 이름 그대로(시험으로 확인) */
const HELP = [
  ["검사 시작", ["「+ 새 검사」를 누릅니다.", "검사 종류(완공검사·화재안전조사·현장 점검)를 고르고 대상물명을 입력합니다. 소재지·관계자·점검자는 필요할 때만 입력합니다.", "사진에 일시·대상물명·장소를 넣으려면 「사진에 글자 넣기」에서 해당 항목을 체크합니다.", "「검사 시작」을 누릅니다."]],
  ["지적사항 기록", ["「📷 사진」으로 촬영하거나 「앨범에서 고르기」로 사진을 첨부합니다.", "위치와 지적 내용을 입력합니다. 지원하는 휴대폰에서는 「🎤 말하기」로 음성 입력도 됩니다.", "「저장」을 누르면 아래 목록에 번호 순서대로 쌓입니다."]],
  ["사진에 표시", ["촬영한 사진은 표시 창이 바로 열립니다. 앨범에서 고른 사진은 사진을 누르면 열립니다.", "「○ 동그라미」 또는 「□ 네모」로 지적 부위를 표시하고 「완료」를 누릅니다."]],
  ["확인·수정", ["목록에서 지적사항을 누르면 내용을 고치거나 삭제할 수 있습니다.", "「설명」을 누르면 관계자에게 지적사항을 한 건씩 크게 보여 줄 수 있습니다.", "대상물명·사진 글자 등 검사 정보는 위쪽 「정보」에서 고칩니다."]],
  ["PDF 공유", ["목록 아래 「미리보기」로 내용을 확인합니다.", "「PDF 저장」으로 휴대폰에 저장하거나 「공유하기」로 문자·메일 등에 바로 보냅니다."]],
];
const HELP_NOTE = [
  "기록과 사진은 서버에 올라가지 않고, 이 휴대폰(브라우저)에만 대상별로 저장됩니다.",
  "다른 기기로 옮기거나 따로 보관하려면 첫 화면 아래 「백업」·「불러오기」를 이용합니다. 브라우저의 사이트 데이터를 지우면 기록도 함께 지워집니다.",
  "사진에 장소를 넣으면 위치를 주소로 바꾸기 위해 휴대폰 위치 좌표가 지도 서비스(OpenStreetMap)로 전송됩니다.",
  "공무원용에서는 소재지 옆 「🗺 지도」로 지도에서 건물을 눌러 주소를 넣고, 목록의 「📍」로 소재지 부근 지도를 봅니다. 누른 지점 좌표는 지번을 찾기 위해 브이월드(국토교통부)로 전송되고, 위치는 이 휴대폰에만 저장됩니다.",
];
export function FieldHelp() {
  return (
    <section className="fd-help" aria-label="지적사항 기록 사용 방법">
      <b className="fd-help-t">현장에서 지적사항을 사진과 함께 기록하고, PDF로 만들어 관계자에게 보낼 수 있습니다.</b>
      <ol className="fd-help-steps">
        {HELP.map(([h, lines]) => (
          <li key={h}>
            <b>{h}</b>
            <ul>
              {lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <div className="fd-help-note">
        <b>알아 둘 점</b>
        <ul>
          {HELP_NOTE.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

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

// (v2.38.23) 내려받기는 앱 공통 확인 창을 거침(src/lib/download.js) → true(받음)/false(취소)
const download = (blob, name) => saveBlob(blob, name);

export default function FieldTab() {
  const [view, setView] = useState("home"); // home | setup | record | show
  const [help, setHelp] = useState(false); // (v2.38.33) 「새 검사」 옆 「사용 방법」 창
  // (v2.38.37) 소재지 지도 — "pick": 점검 정보 소재지에 넣기 / { insp, at, shape }: 소재지 부근 보기
  const [fmap, setFmap] = useState(null);
  const [fmapCfg, setFmapCfg] = useState(null);
  const [fmapBusy, setFmapBusy] = useState("");
  const [nameSug, setNameSug] = useState(""); // (v2.38.38) 지도에서 고른 건물명 제안
  const [list, setList] = useState([]);
  const [cur, setCur] = useState(null);
  const [form, setForm] = useState(null);
  const formRef = useRef(null);
  formRef.current = form;
  const [draft, setDraft] = useState({ id: "", photos: [], loc: "", text: "" });
  const [listen, setListen] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [idx, setIdx] = useState(0);
  const [mark, setMark] = useState(null); // { pid, src, shapes }
  const [askDel, setAskDel] = useState(null); // (v2.75.4) 삭제 확인 창 — { insp } 또는 { item }(앱 안 창이라 휴대폰에서 막히지 않음)
  const [preview, setPreview] = useState(null); // { blob, name, pages }
  const [ready, setReady] = useState(null); // (v2.75.1) 공유창을 바로 못 열었을 때 「눌러서 공유」 { blob, name }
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
  useBack(!!ready, () => setReady(null));
  useBack(!!askDel, () => setAskDel(null));
  useBack(!!fmap && fmap !== "pick", () => setFmap(null));
  useEffect(() => {
    if (view !== "setup") setFmap((f) => (f === "pick" ? null : f));
  }, [view]);
  // (v2.75.0) 장소 넣기를 켠 검사 — 기록 화면에 들어오면 위치를 미리 물어 둠(허용 창을 먼저 띄우고, 사진 저장 때 빨리)
  const st = itemsOf(cur);
  const stampOn = activeItems(st).some((x) => x.k === "place");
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

  // ---------- (v2.38.37) 소재지 지도 ----------
  const needCfg = async () => {
    if (fmapCfg && fmapCfg.ready) return fmapCfg;
    const r = await tileCfg();
    if (!r.ok) {
      flash(`지도 설정을 받지 못했습니다(${r.error || "오류"}).`);
      return null;
    }
    if (!r.ready || !r.tile) {
      flash("지도는 준비 중입니다(지도 인증키 설정 전).");
      return null;
    }
    setFmapCfg(r);
    return r;
  };
  /** 점검 정보 — 지도에서 건물을 눌러 소재지 넣기 */
  const pickMap = async () => {
    if (fmap === "pick") return setFmap(null);
    setFmapBusy("pick");
    const c = await needCfg();
    setFmapBusy("");
    if (c) setFmap("pick");
  };
  // (v2.38.38) 대상물명 — 비어 있으면 건물명을 넣고, 이미 적혀 있으면 「바꾸기」로 제안만
  const pickAddr = async (a, at) => {
    const ad = a.road || a.jibun;
    setForm((f) => ({ ...f, addr: ad, pos: at || null, posAddr: ad }));
    setFmap(null);
    setNameSug("");
    let nm = nameOf(a, null);
    if (!nm) {
      const r = await loadBld(a);
      if (r.ok) nm = nameOf(a, r);
    }
    const f = formRef.current;
    if (!nm || !f) return;
    if (!f.name.trim()) setForm((x) => (x && !x.name.trim() ? { ...x, name: nm } : x));
    else if (f.name.trim() !== nm) setNameSug(nm);
  };
  /** 저장된 검사 — 소재지 부근 지도(지도에서 넣은 위치, 없으면 주소로 찾아 이 휴대폰에 저장) */
  const showMap = async (i) => {
    if (!i || !i.addr) return;
    setFmapBusy(i.id);
    const c = await needCfg();
    if (!c) return setFmapBusy("");
    let pos = i.posAddr === i.addr ? i.pos : null;
    let shape = null;
    if (!pos) {
      const r = await findAddr(i.addr);
      if (r.error) {
        setFmapBusy("");
        return flash(r.error);
      }
      pos = r.at;
      shape = r.shape;
      try {
        const fresh = await getInsp(i.id);
        if (fresh) {
          const nx = { ...fresh, pos, posAddr: i.addr };
          await saveInsp(nx);
          setCur((x) => (x && x.id === i.id ? nx : x));
        }
      } catch (e) {
        /* 저장 못 해도 지도는 보여 줌 */
      }
    }
    setFmapBusy("");
    setFmap({ insp: i, at: pos, shape });
  };

  // ---------- 점검 정보 ----------
  const startNew = () => {
    setNameSug("");
    setForm({ id: "", kind: "comp", name: "", addr: "", party: "", inspector: lsGet(INSPECTOR_KEY), at: toLocalInput(Date.now()), stampItems: loadDefault(lsGet) });
    setView("setup");
  };
  const editInfo = () => {
    setNameSug("");
    setForm({ ...cur, at: toLocalInput(cur.at), stampItems: itemsOf(cur) });
    setView("setup");
  };
  const saveForm = async () => {
    if (!form.name.trim()) return flash("대상물명을 입력하십시오.");
    lsSet(INSPECTOR_KEY, form.inspector.trim());
    const stampItems = form.stampItems.map((x) => (x.k === "text" ? { ...x, v: String(x.v || "").trim() } : x)).filter((x) => x.k !== "text" || x.v);
    lsSet(ITEMS_KEY, JSON.stringify(stampItems));
    const at = new Date(form.at).getTime() || Date.now();
    const base = form.id ? await getInsp(form.id) : { id: newId(), items: [] };
    const addr = form.addr.trim();
    // (v2.38.37) 지도 위치는 그 주소일 때만 남김(주소를 고쳐 적으면 다음에 주소로 다시 찾음)
    const keepPos = form.pos && form.posAddr === addr;
    const next = { ...base, kind: form.kind, name: form.name.trim(), addr, party: form.party.trim(), inspector: form.inspector.trim(), at, stampItems, pos: keepPos ? form.pos : null, posAddr: keepPos ? addr : "" };
    ["stamp", "stampTime", "stampName", "stampPlace"].forEach((k) => delete next[k]);
    await commit(next);
    setForm(null);
    setView("record");
    reload();
  };
  // (v2.75.4) 삭제는 「삭제하시겠습니까?」 확인 창에서 「삭제」를 눌러야 지워짐
  const confirmDel = () => {
    const a = askDel;
    setAskDel(null);
    if (a && a.insp) remove(a.insp);
    else if (a && a.item) delItem(a.item);
  };
  const remove = async (i) => {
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
    const so = itemsOf(cur);
    const sitems = linesOpt(so, cur);
    const stamp = sitems.length > 0;
    setBusy(stamp ? `${labelOf(so)} 넣는 중…` : "사진 저장 중…");
    const ids = [];
    try {
      for (const f of fs) {
        const id = newId();
        let lines = null;
        if (stamp) {
          try {
            lines = await stampLines(f, fromCamera, Date.now(), { items: sitems });
          } catch (err) {
            lines = sitems.map((x) => (x.k === "time" ? fmtStamp(Date.now()) : x.v)).filter(Boolean);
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
  const delItem = async (target) => {
    const it = cur.items.find((x) => x.id === target.id);
    if (!it) return;
    await delPhotos(it.photos || []);
    await commit({ ...cur, items: cur.items.filter((x) => x.id !== it.id) });
    setDraft({ id: "", photos: [], loc: "", text: "" });
  };

  // ---------- PDF ----------
  // (v2.38.23) PDF 저장 — 만든 뒤 앱 공통 내려받기 확인 창에서 「내려받기」를 눌러야 저장(전에 있던 이 화면만의 저장 확인 창은 공통 창으로 바꿈)
  const pdf = async (show) => {
    setBusy("PDF 만드는 중…");
    const name = fileName(cur, "지적사항", cur.at);
    let blob = null;
    try {
      const { makeFieldPdf } = await import("../lib/fieldPdf");
      if (show) {
        const r = await makeFieldPdf(cur, { pages: true });
        setPreview({ ...r, name });
      } else blob = await makeFieldPdf(cur);
    } catch (e) {
      flash("PDF를 만들지 못했습니다.");
    }
    setBusy("");
    if (blob) download(blob, name);
  };

  // (v2.75.1) 공유하기 — 누르면 바로 기기 공유창(카카오톡·문자·메일·드라이브 등)
  //  · PDF를 만드는 동안 시간이 걸려 공유창이 막히면(브라우저 규칙) 「눌러서 공유」 한 번 더
  //  · 공유창이 없는 브라우저(PC 등)는 PDF 저장으로
  const shareNow = async (blob, name) => {
    const r = await sharePdf(blob, name, `${kindOf(cur.kind).title} — ${cur.name}`);
    if (r === "blocked") return setReady({ blob, name });
    setReady(null);
    if (r === "none" || r === "fail") {
      flash(r === "none" ? "이 브라우저는 공유를 지원하지 않습니다. PDF로 저장할 수 있습니다." : "공유하지 못했습니다. PDF로 저장할 수 있습니다.");
      if (await download(blob, name)) flash("PDF로 저장했습니다.");
    }
  };
  const doShare = async (made) => {
    if (made) return shareNow(made.blob, made.name);
    setBusy("PDF 만드는 중…");
    let blob = null;
    try {
      const { makeFieldPdf } = await import("../lib/fieldPdf");
      blob = await makeFieldPdf(cur);
    } catch (e) {
      flash("PDF를 만들지 못했습니다.");
    }
    setBusy("");
    if (blob) shareNow(blob, fileName(cur, "지적사항", cur.at));
  };

  // ---------- 백업 ----------
  const doBackup = async () => {
    setBusy("백업 파일 만드는 중…");
    let blob = null;
    try {
      blob = await exportAll();
    } catch (e) {
      flash("백업하지 못했습니다.");
    }
    setBusy("");
    if (blob) download(blob, backupName());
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
      {MAP_ON && cur.addr && (
        <button type="button" className="linklike small fd-head-map" onClick={() => showMap(cur)} disabled={fmapBusy === cur.id} aria-label="소재지 지도">
          {fmapBusy === cur.id ? "…" : "📍 지도"}
        </button>
      )}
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
              <button type="button" className="btn on" onClick={() => download(preview.blob, preview.name)}>
                PDF 저장
              </button>
              <button type="button" className="btn on" onClick={() => doShare(preview)}>
                공유하기
              </button>
              <button type="button" className="btn" onClick={() => setPreview(null)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
      {askDel && (
        <div className="qs-bg fd-send-bg" onClick={() => setAskDel(null)}>
          <div className="qs fd-send" role="dialog" aria-modal="true" aria-label="삭제 확인" onClick={(e) => e.stopPropagation()}>
            <div className="fd-send-h">
              <b>삭제하시겠습니까?</b>
              <span>{askDel.insp ? askDel.insp.name : "이 지적사항"}</span>
            </div>
            <div className="fd-acts">
              <button type="button" className="btn fd-del-ok" onClick={confirmDel}>
                삭제
              </button>
              <button type="button" className="btn" onClick={() => setAskDel(null)} autoFocus>
                취소
              </button>
            </div>
          </div>
        </div>
      )}
      {ready && (
        <div className="qs-bg fd-send-bg" onClick={() => setReady(null)}>
          <div className="qs fd-send" role="dialog" aria-modal="true" aria-label="지적사항 PDF 공유" onClick={(e) => e.stopPropagation()}>
            <div className="fd-send-h">
              <b>PDF가 준비되었습니다</b>
              <span>{ready.name}</span>
            </div>
            <div className="fd-acts">
              <button type="button" className="btn on" onClick={() => shareNow(ready.blob, ready.name)} autoFocus>
                공유하기
              </button>
              <button type="button" className="btn" onClick={() => setReady(null)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
      {fmap && fmap !== "pick" && fmapCfg && (
        <div className="fd-pv-bg" onClick={(e) => e.target === e.currentTarget && setFmap(null)}>
          <div className="fd-pv fd-map-pv" role="dialog" aria-label="소재지 지도">
            <div className="fd-map-h">
              <b>{fmap.insp.name}</b>
              <span>{fmap.insp.addr}</span>
            </div>
            <Suspense fallback={<div className="br-wait">지도를 불러오는 중…</div>}>
              <BldMap tile={fmapCfg.tile} center={fmap.at} shape={fmap.shape} viewNote="빨간 점이 소재지(필지 가운데)입니다. 「📍 내 위치」로 지금 위치와 비교할 수 있습니다." onClose={() => setFmap(null)} />
            </Suspense>
          </div>
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onShot(e, true)} />
      <input ref={albumRef} type="file" accept="image/*" multiple hidden onChange={(e) => onShot(e, false)} />
      <input ref={backupRef} type="file" accept="application/json,.json" hidden onChange={doRestore} />

      {view === "home" && (
        <div className="card fd-home">
          <div className="fd-top">
            <button type="button" className="btn on fd-new" onClick={startNew}>
              + 새 검사
            </button>
            <button type="button" className={`btn fd-help-btn${help ? " on" : ""}`} aria-expanded={help} onClick={() => setHelp(!help)}>
              {help ? "사용 방법 닫기" : "사용 방법"}
            </button>
          </div>
          {help && <FieldHelp />}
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
                {MAP_ON && i.addr && (
                  <button type="button" className="fd-row-map" onClick={() => showMap(i)} disabled={fmapBusy === i.id} aria-label={`${i.name} 소재지 지도`} title={i.addr}>
                    {fmapBusy === i.id ? "…" : "📍"}
                  </button>
                )}
                <button type="button" className="fd-row-del" onClick={() => setAskDel({ insp: i })} aria-label={`${i.name} 삭제`}>
                  🗑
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
            <span>
              대상물명 <span className="fd-req">필수</span>
            </span>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-required="true" autoFocus />
          </label>
          {nameSug && nameSug !== form.name.trim() && (
            <div className="fd-name-sug">
              지도에서 고른 건물: <b>{nameSug}</b>
              <button type="button" className="linklike small" data-edit onClick={() => { setForm({ ...form, name: nameSug }); setNameSug(""); }}>
                대상물명으로 바꾸기
              </button>
            </div>
          )}
          <div className="fd-addr">
            <label>
              소재지
              <input value={form.addr} onChange={(e) => setForm({ ...form, addr: e.target.value })} />
            </label>
            {MAP_ON && (
              <button type="button" className="btn fd-addr-map" onClick={pickMap} disabled={fmapBusy === "pick"}>
                {fmapBusy === "pick" ? "준비 중…" : fmap === "pick" ? "지도 접기" : "🗺 지도"}
              </button>
            )}
          </div>
          {fmap === "pick" && fmapCfg && (
            <Suspense fallback={<div className="br-wait">지도를 불러오는 중…</div>}>
              <BldMap tile={fmapCfg.tile} onFind={findAt} askQ="이 주소를 소재지로 넣을까요?" goLabel="넣기" goWhat="그 주소를 소재지에 넣습니다" onChoose={pickAddr} onClose={() => setFmap(null)} />
            </Suspense>
          )}
          <label>
            관계자
            <input value={form.party} onChange={(e) => setForm({ ...form, party: e.target.value })} />
          </label>
          <label>
            점검자
            <input value={form.inspector} onChange={(e) => setForm({ ...form, inspector: e.target.value })} />
          </label>
          <label>
            일시
            <input type="datetime-local" value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })} onBlur={(e) => setForm({ ...form, at: e.target.value })} />
          </label>
          <div className="fd-chk-h">사진에 글자 넣기</div>
          <div className="fd-stk">
            {form.stampItems.map((x, i) => (
              <div className="fd-stk-r" key={i}>
                <input type="checkbox" checked={!!x.on} aria-label={x.k === "text" ? "문구 넣기" : LABEL[x.k]} onChange={(e) => setForm({ ...form, stampItems: setAt(form.stampItems, i, { on: e.target.checked }) })} />
                {x.k === "text" ? (
                  <input className="fd-stk-in" value={x.v || ""} maxLength={MAX_TEXT} placeholder="문구 입력" onChange={(e) => setForm({ ...form, stampItems: setAt(form.stampItems, i, { v: e.target.value }) })} />
                ) : (
                  <span className="fd-stk-l" onClick={() => setForm({ ...form, stampItems: setAt(form.stampItems, i, { on: !x.on }) })}>
                    {LABEL[x.k]}
                  </span>
                )}
                <button type="button" className="fd-stk-b" aria-label="위로" disabled={i === 0} onClick={() => setForm({ ...form, stampItems: move(form.stampItems, i, -1) })}>
                  ▲
                </button>
                <button type="button" className="fd-stk-b" aria-label="아래로" disabled={i === form.stampItems.length - 1} onClick={() => setForm({ ...form, stampItems: move(form.stampItems, i, 1) })}>
                  ▼
                </button>
                {x.k === "text" ? (
                  <button type="button" className="fd-stk-b del" aria-label="문구 삭제" onClick={() => setForm({ ...form, stampItems: removeAt(form.stampItems, i) })}>
                    ✕
                  </button>
                ) : (
                  <span className="fd-stk-b sp" />
                )}
              </div>
            ))}
            {form.stampItems.filter((x) => x.k === "text").length < MAX_ITEMS && (
              <button type="button" className="btn fd-stk-add" onClick={() => setForm({ ...form, stampItems: addText(form.stampItems) })}>
                + 문구 추가
              </button>
            )}
          </div>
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
              <button type="button" className="btn fd-del" onClick={() => setAskDel({ insp: cur })}>
                삭제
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
              {activeItems(st).length > 0 && <span className="muted small fd-stamp-on"> · 📍 사진에 {labelOf(st)} 넣음</span>}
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
                <button type="button" className="btn fd-del" onClick={() => setAskDel({ item: { id: draft.id } })}>
                  삭제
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
                <button type="button" className="btn on" onClick={() => pdf(false)}>
                  PDF 저장
                </button>
                <button type="button" className="btn on" onClick={() => doShare()}>
                  공유하기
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
