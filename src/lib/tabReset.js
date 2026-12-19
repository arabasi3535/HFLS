// (v2.38.25) 탭별 초기화 · 전체 초기화 — 어느 탭이 어떤 저장값을 쓰는지 한곳에 모음
//  · 탭 이름 아래 「초기화」: 그 탭 저장값만 지우고 그 탭 화면을 새로 그림
//  · 제목 → 「전체 초기화」: 아래 모든 입력 저장값을 지우고 새로고침
//  · 지우지 않는 것: 관리자·공무원 로그인, 안내 팝업 본 표시, 현장 확인에 저장한 지적사항 기록(기기 DB)·점검자 이름·도장 설정,
//    미니게임 기록, 법령·용어 목록 보관본(자료 캐시), 「규칙·검증」 설정
//  · 새 탭·새 입력 저장값을 만들면 여기에도 넣을 것
export const RESET_TABS = ["new", "existing", "bldreg", "tools", "field", "etc", "inspect"];
export const KEEP_ALIVE = ["bldreg", "tools", "field", "etc"]; // 한 번 열면 감춰 둘 뿐 지우지 않는 탭(점검은 입력이 기기에 저장돼 다시 열어도 그대로)

export const TAB_KEYS = {
  new: { local: ["hfls_new_v3"] },
  existing: { local: ["hfls_exist_v3"] },
  bldreg: { local: ["hfls_bld_v1"] },
  tools: { local: ["hfls_tools_v1"] },
  etc: { local: ["hfls_etc_sub", "hfls_qa_q", "hfls_qa_src", "hfls_qa_pick"], session: ["hfls_haz_no"] },
  field: { local: ["hfls_site_sub"] },
  // 자체점검 보고서 4종(src/law/report.js VARIANTS의 store) · 위험물 정기점검 · 다중이용업 세부점검 · 하위 탭
  inspect: { local: ["hfls_insp_sub", "hfls_selfinsp_sub", "hfls_report_v1", "hfls_report_mgmt_v1", "hfls_report_compf_v1", "hfls_report_comp_v1", "hfls_wm_v1", "hfls_mu_v1"] },
};
const SEL_KEY = "hfls_sel_v3"; // 신축·기존 결과 화면 선택(설치 제외·대체 등) — 두 탭이 한 저장값을 씀

export const DIRTY_KEY = "hfls_dirty_v1";
// 입력한 흔적 기억 — 기기에 남는 입력(건축물대장·보조 계산기·점검)은 localStorage, 이번에 연 동안만 남는 입력(기타 자료·현장 확인)은 sessionStorage
const DIRTY_LOCAL = ["bldreg", "tools", "inspect"];
const DIRTY_SESSION = ["etc", "field"];

const del = (st, keys) => {
  (keys || []).forEach((k) => {
    try {
      st && st.removeItem(k);
    } catch (e) {
      /* 저장 불가 환경 */
    }
  });
};

/** 한 탭의 저장값 지우기(신축·기존 결과 선택은 App이 상태로 지움) */
export function clearTab(k, ls, ss) {
  const t = TAB_KEYS[k];
  if (!t) return;
  del(ls, t.local);
  del(ss, t.session);
}

/** 모든 탭 입력 저장값 지우기 */
export function clearAll(ls, ss) {
  Object.keys(TAB_KEYS).forEach((k) => clearTab(k, ls, ss));
  del(ls, [SEL_KEY, DIRTY_KEY]);
  del(ss, [DIRTY_KEY]);
}

const blank = (v) => v === undefined || v === null || v === "" || v === false || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0);

/** 신축·기존 입력이 빈 서식(empty)과 다른지 */
export function hasInput(inp, empty) {
  if (!inp) return false;
  const keys = new Set([...Object.keys(inp), ...Object.keys(empty || {})]);
  for (const k of keys) {
    const v = inp[k];
    const e = (empty || {})[k];
    if (v === e || (blank(v) && blank(e))) continue;
    if (JSON.stringify(v) !== JSON.stringify(e)) return true;
  }
  return false;
}

const read = (st, k) => {
  try {
    return JSON.parse((st && st.getItem(k)) || "null");
  } catch (e) {
    return null;
  }
};

/** 이 판 전에 저장된 입력도 「입력함」으로 봄(초기화 버튼이 보이게) */
function storedInput(k, ls) {
  try {
    if (k === "bldreg") {
      const v = read(ls, "hfls_bld_v1");
      return !!v && Object.values(v).some((x) => !blank(x));
    }
    if (k === "tools") {
      const v = read(ls, "hfls_tools_v1");
      return !!v && Object.keys(v).some((x) => x !== "sub" && !blank(v[x]));
    }
    if (k === "inspect") return TAB_KEYS.inspect.local.slice(2).some((x) => ls && ls.getItem(x));
    if (k === "etc") {
      const pick = read(ls, "hfls_qa_pick");
      return !!(ls && ls.getItem("hfls_qa_q")) || (Array.isArray(pick) && pick.length > 0);
    }
  } catch (e) {
    return false;
  }
  return false;
}

export function loadDirty(ls, ss) {
  const a = read(ls, DIRTY_KEY) || {};
  const b = read(ss, DIRTY_KEY) || {};
  // (v2.38.27) 기기에 「입력함」 기록이 이미 있으면 그 기록만 믿음 — 탭 초기화 뒤 화면이 빈 서식을 다시 저장해도
  // (점검 보고서 기본값 등) 앱을 다시 열 때 「초기화」가 되살아나지 않게. 저장된 자료로 판단하는 것은 기록이 없을 때(예전 판에서 넘어올 때)만
  const hasRec = !!(ls && ls.getItem(DIRTY_KEY));
  const out = {};
  DIRTY_LOCAL.forEach((k) => (out[k] = !!a[k] || (!hasRec && storedInput(k, ls))));
  DIRTY_SESSION.forEach((k) => (out[k] = !!b[k] || storedInput(k, ls)));
  return out;
}

export function saveDirty(d, ls, ss) {
  const pick = (list) => Object.fromEntries(list.filter((k) => d[k]).map((k) => [k, true]));
  try {
    ls && ls.setItem(DIRTY_KEY, JSON.stringify(pick(DIRTY_LOCAL)));
    ss && ss.setItem(DIRTY_KEY, JSON.stringify(pick(DIRTY_SESSION)));
  } catch (e) {
    /* 저장 불가 환경 */
  }
}

/** 입력으로 볼 사용자 동작인지 — 글자·선택 칸 바꾸기, 켜고 끄는 단추(aria-pressed)·용어 분류 단추 누르기
 *  (하위 탭 옮기기·펼치기·내려받기는 입력이 아님) */
export function isEdit(e) {
  const t = e && e.target;
  if (!t || typeof t.closest !== "function") return false;
  // (v2.38.36) data-edit — 입력란이 아닌데 입력을 바꾸는 단추(건축물대장 지도에서 고른 주소 「조회」 등)
  if (e.type === "click") return !!t.closest("[aria-pressed], .df-groups button, [data-edit]");
  return !!t.closest("input, select, textarea");
}
