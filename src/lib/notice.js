// (v2.75.0) 큰 업데이트 안내 팝업 — 문구·번호는 src/notice.json 한 곳
//  · id가 바뀌면 각 기기에서 다시 뜸, 빈 id면 안 뜸
//  · 「확인」: 이번만 닫기 — 앱을 다시 열면 또 뜨되 같은 안내는 최대 3번까지
//  · 「다시 보지 않기」: 이 안내(id)는 이 기기에서 다시 안 뜸
export const NOTICE_KEY = "hfls:notice";
export const MAX_SHOWS = 3;

export function readRec(storage) {
  try {
    const r = JSON.parse((storage || localStorage).getItem(NOTICE_KEY) || "null");
    return r && typeof r === "object" ? r : {};
  } catch (e) {
    return {};
  }
}
export function writeRec(rec, storage) {
  try {
    (storage || localStorage).setItem(NOTICE_KEY, JSON.stringify(rec));
  } catch (e) {
    /* 저장 불가 — 이번만 닫힘 */
  }
}

/** 이 안내를 띄울지 */
export function shouldShow(cfg, rec) {
  if (!cfg || !cfg.id || !cfg.title) return false;
  if (!rec || rec.id !== cfg.id) return true;
  return !rec.off && (rec.shown || 0) < MAX_SHOWS;
}
/** 띄웠을 때 기록(같은 id면 횟수 +1, 새 id면 1부터) */
export const markShown = (cfg, rec) => (rec && rec.id === cfg.id ? { ...rec, shown: (rec.shown || 0) + 1 } : { id: cfg.id, shown: 1 });
/** 「다시 보지 않기」 */
export const markOff = (cfg, rec) => ({ id: cfg.id, shown: rec && rec.id === cfg.id ? rec.shown || 1 : 1, off: true });
