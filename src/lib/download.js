// (v2.38.23) 내려받기 확인 — 앱에서 파일을 받는 모든 곳은 이 파일의 함수만 씀
//  · 누르자마자 받아지지 않고, 같은 모양의 확인 창(파일 이름·종류·크기 → 「내려받기」/「취소」)을 거침
//  · 확인 창은 src/components/DownloadAsk.js(index.js에서 앱 전체에 한 번 붙임)
//  · 창이 붙어 있지 않은 환경(시험 등)은 브라우저 기본 확인 창으로 물음 — 어떤 경우에도 묻지 않고 받지 않음
//  · 새로 파일을 내려받는 곳을 만들 때: a.download·doc.save()를 직접 쓰지 말고 saveBlob·saveUrl을 쓸 것
//    (src/lib/download.test.js가 다른 곳에서 직접 받는 코드를 찾으면 실패)

const KINDS = [
  [/\.pdf$/i, "PDF 문서"],
  [/\.xlsx?$/i, "엑셀 파일"],
  [/\.csv$/i, "CSV 표(엑셀에서 열림)"],
  [/\.json$/i, "입력 내용·백업 파일(JSON)"],
  [/\.hwpx?$/i, "한글 문서"],
  [/\.html?$/i, "웹 문서(HTML, 내려받아 브라우저로 여는 계산기)"],
  [/\.(jpe?g|png|webp|gif)$/i, "그림 파일"],
  [/\.zip$/i, "압축 파일"],
];

/** 파일 이름 → 종류 글자 */
export function kindOf(name) {
  const n = String(name || "");
  for (const [re, label] of KINDS) if (re.test(n)) return label;
  return "파일";
}

/** 바이트 → 「12.3KB」 */
export function sizeText(bytes) {
  if (!(bytes > 0)) return "";
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

/** 파일 이름에 쓸 수 없는 글자 → _ */
export const safeName = (name) => String(name || "파일").replace(/[\\/:*?"<>|]+/g, "_");

// ---------- 확인 창 연결 ----------
let host = null; // DownloadAsk가 붙으면 (req) => void
let pending = null; // { resolve } — 창이 열려 있는 요청

/** DownloadAsk 컴포넌트가 자기를 등록(떼면 null) */
export function setDownloadHost(fn) {
  host = fn;
  if (!fn && pending) {
    pending.resolve(false);
    pending = null;
  }
}

/**
 * 내려받기 전에 묻기 → true(내려받기) / false(취소)
 *  info: { name, size?, note?, external?, kind?(종류 글자를 직접 줄 때) }
 *  act: 「내려받기」를 누른 그 순간(같은 클릭 안)에 실행할 일 — 휴대폰 사파리 등이 나중에 여는 창·받기를 막지 않게
 */
export function askDownload(info, act) {
  const req = { name: safeName(info && info.name), kind: (info && info.kind) || kindOf(info && info.name), size: sizeText(info && info.size), note: (info && info.note) || "", external: !!(info && info.external) };
  const run = () => {
    if (typeof act === "function") act();
  };
  if (!host) {
    let ok = false;
    try {
      ok = !!window.confirm(`이 파일을 내려받으시겠습니까?\n\n${req.name}\n${req.kind}${req.size ? " · " + req.size : ""}`);
    } catch (e) {
      ok = false;
    }
    if (ok) run();
    return Promise.resolve(ok);
  }
  if (pending) pending.resolve(false); // 앞의 창은 취소로 닫고 새 창
  return new Promise((resolve) => {
    pending = { resolve };
    host({
      ...req,
      answer: (ok) => {
        if (pending && pending.resolve === resolve) pending = null;
        if (ok) run();
        resolve(!!ok);
      },
    });
  });
}

function clickAnchor(href, name, newTab) {
  const a = document.createElement("a");
  a.href = href;
  if (newTab) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  } else a.download = name;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  return a;
}

/** 만든 파일(Blob) 내려받기 — 확인 창에서 「내려받기」를 눌러야 받음 → true/false */
export function saveBlob(blob, name, opts = {}) {
  const nm = safeName(name);
  return askDownload({ name: nm, size: blob && blob.size, note: opts.note }, () => {
    const a = clickAnchor(URL.createObjectURL(blob), nm, false);
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1500);
  });
}

/** 바이트 → Blob → saveBlob */
export function saveBytes(bytes, name, type = "application/octet-stream", opts) {
  return saveBlob(new Blob([bytes], { type }), name, opts);
}

/** 글자(JSON·CSV 등) → saveBlob */
export function saveText(text, name, type = "application/json", opts) {
  return saveBlob(new Blob([text], { type }), name, opts);
}

/**
 * 주소로 된 파일 내려받기(앱에 들어 있는 서식·자료 또는 법제처 원본 파일) → true/false
 *  · 같은 사이트 파일: 확인 후 그 이름으로 저장
 *  · 다른 사이트 파일(external): 확인 후 새 창으로 열기(그 사이트가 받기를 시작)
 */
export function saveUrl(url, name, opts = {}) {
  return askDownload({ name, note: opts.note, external: !!opts.external, kind: opts.kind }, () => {
    const a = clickAnchor(url, safeName(name), !!opts.external);
    setTimeout(() => a.remove(), 1500);
  });
}

/** <a href download> 대신 onClick에 — 기본 동작(바로 받기·바로 열기)을 막고 확인 후 받음 */
export const askLink = (url, name, opts = {}) => (e) => {
  if (e && e.preventDefault) e.preventDefault();
  return saveUrl(url, name, opts).then((ok) => {
    if (ok && typeof opts.onDone === "function") opts.onDone();
    return ok;
  });
};
