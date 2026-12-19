import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { makeShareUrl, readShareHash, copyText } from "./lib/share";
import Wizard, { EMPTY } from "./components/Wizard";
import Report from "./components/Report";
import FileBar from "./components/FileBar";
import { loadStats, adminAuth, adminTokenCheck } from "./lib/remote";
import { loadKeep, saveKeep, clearKeep } from "./lib/adminKeep";
import { later } from "./lib/later";
import KeyLawsTab from "./components/KeyLawsTab";
import LawWatchBar from "./components/LawWatch";
import PhoneInstall from "./components/PhoneInstall";
import { loadInspSub } from "./components/inspectSub";
import { review } from "./law/engine";
import { safetyReview } from "./law/safety";
import { getUse } from "./law/uses";
import { RULES_REV } from "./law/sources";
import BUILD from "./buildInfo.json";
import { IS_PUBLIC, ED_NAME, OPEN_PATH, PUBLIC_TABS, PUBLIC_MAKER } from "./lib/edition";
import PublicNotice from "./components/PublicNotice";
import { govInSession } from "./lib/gov";
import { diagEnv } from "./lib/diag";
import GovGate from "./components/GovGate";
import AdminLogin from "./components/AdminLogin";
import { lineTag } from "./lib/versionTags";
import { useBackHistory } from "./lib/backNav";
import { Pane, sendGo } from "./lib/panel";
import { useDbg as useDbgX, dbgLog as dbgLogX } from "./lib/dbg";
import { RESET_TABS, clearTab, clearAll, hasInput, loadDirty, saveDirty, isEdit } from "./lib/tabReset";
import { ResetAsk, HomeAsk } from "./components/ResetAsk";
import UpdateNotice, { openNotice } from "./components/UpdateNotice";
import NOTICE from "./notice.json";

// 첫 화면(신축 건축물)에 필요 없는 탭·창은 열 때 불러옴 — 첫 접속 속도(v2.33.5)
const InspectTab = lazy(() => import("./components/InspectTab"));
const Tools = lazy(() => import("./components/Tools"));
const GuideTab = lazy(() => import("./components/InfoTabs").then((m) => ({ default: m.GuideTab })));
const RulesTab = lazy(() => import("./components/InfoTabs").then((m) => ({ default: m.RulesTab })));
const ReportsTab = lazy(() => import("./components/Feedback").then((m) => ({ default: m.ReportsTab })));
const BugReportModal = lazy(() => import("./components/Feedback").then((m) => ({ default: m.BugReportModal })));
const ProfileModal = lazy(() => import("./components/Profile"));
const EtcTab = lazy(() => import("./components/EtcTab"));
const BldRegTab = lazy(() => import("./components/BldRegTab")); // (v2.56.0) 건축물대장 조회 → 기존 건축물 입력
const ExistingMapLoad = lazy(() => import("./components/ExistingMapLoad")); // (v2.38.38) 기존 건축물 — 지도에서 건축물대장 불러오기
const FireCityGame = lazy(() => import("./components/MiniGame/FireCityGame"));
const PermitDrop = lazy(() => import("./components/PermitDrop")); // (v2.63.0) 신축 › 허가서 PDF로 채우기 · (v2.65.0) 신축·기존 › 요약본 PDF 되살리기
const StatsAdminTab = lazy(() => import("./components/StatsAdminTab")); // (v2.64.0) 관리자 › 방문 통계(공무원용·일반용)
const SiteCheckTab = lazy(() => import("./components/SiteCheckTab")); // (v2.73.1) 현장 확인 — 지적사항 기록 · 소방용품 확인 (v2.74.2 일반용에도)
const GovAdminTab = lazy(() => import("./components/GovAdminTab")); // (v2.61.0) 공무원용 비밀번호·사용 신청

// 관리자 비밀번호
//  - 배포 사이트·앱: 서버 환경변수 ADMIN_PW로만 확인(화면 코드에 비밀번호가 들어가지 않음)
//  - (v2.38.21) 서버 확인이 안 되면(연결 안 됨·ADMIN_PW 미설정) 관리자 모드를 열지 않음
//  - (v2.38.21) 서버 확인에 성공하면 이 기기에 30일 로그인 유지 표를 보관(비밀번호는 저장 안 함, lib/adminKeep.js)
//    → 다음부터 「관리자」를 누르면 바로 열림(인터넷이 잠깐 끊겨도), 비밀번호를 바꾸면 모든 기기 표가 무효
//  - 개발 실행(npm start)에서만 .env.development.local 의 REACT_APP_ADMIN_PW로 확인 가능(배포 빌드에는 들어가지 않음)
const LOCAL_ADMIN_PW = process.env.NODE_ENV === "development" ? process.env.REACT_APP_ADMIN_PW || "" : "";
// 제작자 표시 (머리말 오른쪽·바닥글·인쇄물)
const AUTHOR = { org: "안동소방서 예방안전과", name: "이제현" };
const K = { new: "hfls_new_v3", existing: "hfls_exist_v3", ov: "hfls_overrides_v2", sel: "hfls_sel_v3" };
// (v2.38.21) 관리자 「규칙·검증」 탭 숨김(주인 요청 — 쓰지 않음). 숨긴 동안 저장된 설정(끈 기준·검증 등급)은 판정에 전혀 쓰지 않음
//  · 코드는 그대로 둠 → 되살리려면 RULES_TAB을 true로(그때도 설정은 관리자 모드에서만 적용)
//  · 기기에 저장된 설정(hfls_overrides_v2)은 지우지 않음
const RULES_TAB = false;
const NO_OV = {};

const load = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : d;
  } catch (e) {
    return d;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {
    /* 저장 불가 환경 무시 */
  }
};
const restore = (k) => {
  const v = load(k, null);
  return v ? { ...EMPTY, ...v, f: v.f || {}, floors: v.floors || [] } : EMPTY;
};

const ADMIN_TABS = ["laws", "rules", "reports", "govadm", "stats"]; // 관리자 전용 탭

/** 한국 시간 기준 오늘 'YYYY-MM-DD' */
function todayKST() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch (e) {
    return new Date().toISOString().slice(0, 10);
  }
}

function validate(input, mode) {
  const e = {};
  if (mode === "existing") {
    if (!input.date) e.date = "건축허가일";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date < "1958-01-01") e.date = "건축허가일(날짜 확인)";
    else if (input.date > todayKST()) e.date = "건축허가일(오늘 이후 날짜)";
  }
  const u = getUse(input.use);
  if (!u) e.use = "대상물 분류";
  else if (u.g.includes("tunnel")) {
    if (!(parseFloat(input.f.tunnelLen) > 0)) e.area = "터널 길이";
  } else if (!u.g.includes("ugduct")) {
    if (input.gf === "" || !(parseInt(input.gf, 10) >= 0)) e.gf = "지상 층수";
    if (!(parseFloat(input.area) > 0)) e.area = "연면적";
  }
  return e;
}

/** 입력 도중 값(2→24→240…)으로 판정이 흔들리지 않도록 잠시 멈췄을 때 반영 */
function useDebounced(v, ms) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

/** 결과가 잠정인 이유 */
function provisionalReasons(rv, input) {
  const out = [];
  const u = rv.use;
  const hasFloors = !u.g.includes("tunnel") && !u.g.includes("ugduct") && !u.g.includes("house") && (input.floors || []).length > 0;
  if (hasFloors && !(input.floors || []).every((f) => parseFloat(f.area) > 0)) out.push("층별 바닥면적 미입력(연면적 범위로 판정)");
  const nChk = rv.hist.rows.filter((r) => r.status === "확인 필요").length;
  if (nChk) out.push(`확인 필요 ${nChk}건`);
  return out;
}

/** (v2.38.25) 저장소 꺼내기 — 막힌 환경이면 null */
function safeStore(name) {
  try {
    return window[name] || null;
  } catch (e) {
    return null;
  }
}

export default function App() {
  const [inputs, setInputs] = useState(() => ({ new: restore(K.new), existing: restore(K.existing) }));
  const [bldSeed, setBldSeed] = useState(null); // (v2.38.38) 기존 건축물 지도에서 고른 지번 → 건축물대장 탭에서 동 고르기
  const [overrides, setOverrides] = useState(() => load(K.ov, {}));
  const [sels, setSels] = useState(() => load(K.sel, { new: {}, existing: {} }));
  const [tab, setTab] = useState("new");
  const [adminMode, setAdminMode] = useState(false);
  // (v2.74.0) 휴대폰 뒤로가기 — 탭을 옮길 때 goTab을 쓰면 뒤로가기로 직전 탭, 결국 첫 화면(신축 건축물)으로 돌아온 뒤 앱을 나감
  const goTab = useBackHistory(tab, setTab, "new", (k) => adminMode || !ADMIN_TABS.includes(k));
  const [adminPw, setAdminPw] = useState("");
  const [askPw, setAskPw] = useState(false); // (v2.72.3) 관리자 비밀번호 입력 창
  const [stats, setStats] = useState(null);
  const [bug, setBug] = useState(false);
  const [profile, setProfile] = useState(false);
  const [reportSeed, setReportSeed] = useState(null);
  const [inspSub, setInspSub] = useState(loadInspSub); // 점검 탭 하위 탭
  // (v2.38.25) 탭을 옮겨도 입력 유지 — 한 번 연 탭은 감춰 둘 뿐 지우지 않음(lib/tabReset.js KEEP_ALIVE), 탭별 초기화·전체 초기화
  const [seen, setSeen] = useState(() => ({ [tab]: true }));
  useEffect(() => setSeen((p) => (p[tab] ? p : { ...p, [tab]: true })), [tab]);
  useDbgX("App");
  const [rk, setRk] = useState({}); // 탭별 초기화 횟수 — 바뀌면 그 탭 화면을 새로 그림
  const [dirty, setDirty] = useState(() => loadDirty(safeStore("localStorage"), safeStore("sessionStorage")));
  useEffect(() => saveDirty(dirty, safeStore("localStorage"), safeStore("sessionStorage")), [dirty]);
  const [askReset, setAskReset] = useState(null); // 초기화 물을 탭
  const [askHome, setAskHome] = useState(false); // 제목 눌렀을 때 — 전체 초기화 / 새로고침
  // 입력 화면 → 보조 계산기(무창층·수용인원) 연결: 보낸 층 정보, 계산 결과는 onToolApply로 되돌려 반영
  const [toolLink, setToolLink] = useState(null);
  const today = useMemo(todayKST, []);
  // (v2.61.0) 공무원용은 첫 화면에서 로그인 — 같은 탭 새로고침은 그대로, 비밀번호가 바뀌면 다시 로그인 화면
  const [entered, setEntered] = useState(() => IS_PUBLIC || govInSession());
  useEffect(() => {
    document.title = `소방시설 적용·안전관리 검토 시스템(${ED_NAME})`;
    if (IS_PUBLIC) return undefined;
    const out = () => setEntered(false);
    window.addEventListener("hfls-gov-logout", out);
    return () => window.removeEventListener("hfls-gov-logout", out);
  }, []);

  // (v2.48.0) 버전 옆 업데이트 메모 칸 삭제 — 변경 내역은 「사용 안내 › 버전 정보」

  // 사용 횟수(접속 기준, 같은 탭은 1회) — 저장소 미설정이면 표시하지 않음
  // (v2.74.1) 첫 화면을 먼저 그린 뒤에 서버 호출(행정망에서 첫 화면이 늦어지지 않게)
  useEffect(() => {
    let alive = true;
    const cancel = later(() => loadStats().then((s) => alive && setStats(s)), 1500);
    return () => {
      alive = false;
      cancel();
    };
  }, []);

  useEffect(() => save(K.new, inputs.new), [inputs.new]);
  useEffect(() => save(K.existing, inputs.existing), [inputs.existing]);
  useEffect(() => save(K.ov, overrides), [overrides]);
  useEffect(() => save(K.sel, sels), [sels]);

  // 공유 링크(#share=…)로 열었을 때 입력값 불러오기 — 열 때와 주소가 바뀔 때
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;
  useEffect(() => {
    const apply = () => {
      const sh = readShareHash(window.location.hash);
      if (!sh) return;
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      const label = sh.mode === "existing" ? "기존 건축물" : "신축 건축물";
      const next = { ...EMPTY, ...sh.input, f: sh.input.f || {}, floors: sh.input.floors || [] };
      const cur = inputsRef.current[sh.mode];
      if (cur && cur.use && JSON.stringify(cur) !== JSON.stringify(next)) {
        if (!window.confirm(`공유받은 「${label}」 검토 조건을 불러올까요?\n지금 「${label}」에 입력한 내용은 공유받은 내용으로 바뀝니다.`)) return;
      }
      setInputs((p) => ({ ...p, [sh.mode]: next }));
      if (sh.sel) setSels((p) => ({ ...p, [sh.mode]: sh.sel })); // (v2.66.0) 요약본 QR — 설치 제외·대체·담당자 의견까지
      setTab(sh.mode);
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  // 검토 결과의 「관련 질의회신 찾기」(#qa=검색어) → 기타 자료 › 질의회신으로 이동해 바로 검색
  useEffect(() => {
    const go = () => {
      const m = /^#qa=(.*)$/.exec(window.location.hash);
      if (!m || IS_PUBLIC) return; // (v2.61.1) 일반용은 기타 자료 없음
      let q = "";
      try {
        q = decodeURIComponent(m[1]).slice(0, 40);
      } catch (e) {
        q = "";
      }
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      try {
        localStorage.setItem("hfls_etc_sub", "qa");
        if (q) localStorage.setItem("hfls_qa_q", q);
      } catch (e) {
        /* 저장 불가 환경 */
      }
      goTab("etc");
      // (v2.38.25) 기타 자료가 이미 열려(감춰져) 있으면 저장값을 다시 읽지 않으므로 직접 알림
      sendGo({ to: "etc", sub: "qa" });
      if (q) sendGo({ to: "qa", q });
      window.scrollTo(0, 0);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [goTab]);

  const mode = tab === "existing" ? "existing" : "new";
  const isInput = tab === "new" || tab === "existing";
  const setInput = (upd) => setInputs((p) => ({ ...p, [mode]: typeof upd === "function" ? upd(p[mode]) : upd }));
  const openTool = (kind) => {
    const inp = inputs[mode] || {};
    setToolLink({ kind, mode, at: Date.now(), use: inp.use, floors: (inp.floors || []).map((f) => ({ level: f.level, area: f.area })) });
    goTab("tools");
    window.scrollTo(0, 0);
  };
  /** 계산 결과 반영 — windowless: { [level]: true|false }, occ: 수용인원(명), cb: 특수가연물 최대 배수 */
  const onToolApply = (md, kind, value) => {
    setInputs((p) => {
      const cur = p[md];
      if (!cur) return p;
      if (kind === "occ") return { ...p, [md]: { ...cur, occ: String(value) } };
      if (kind === "cb") return { ...p, [md]: { ...cur, f: { ...(cur.f || {}), combustibleTimes: String(value) } } }; // (v2.55.0) 특수가연물 최대 배수
      if (kind === "windowless") return { ...p, [md]: { ...cur, floors: (cur.floors || []).map((f) => (f.level > 0 && value[f.level] !== undefined ? { ...f, windowless: value[f.level] } : f)) } };
      return p;
    });
    setToolLink(null);
    goTab(md);
    window.scrollTo(0, 0);
  };

  const activeOv = RULES_TAB && adminMode ? overrides : NO_OV;
  const ovCount = useMemo(() => {
    const vals = Object.values(activeOv);
    return { all: vals.length, off: vals.filter((v) => v && v.disabled).length };
  }, [activeOv]);
  const deb = useDebounced(inputs, 350);
  const live = deb[mode];
  const missing = useMemo(() => Object.values(validate(live, mode)), [live, mode]);
  const rv = useMemo(() => {
    if (missing.length) return null;
    const inp = { ...live, action: "new", date: mode === "new" ? today : live.date };
    try {
      return review(inp, today, activeOv);
    } catch (e) {
      return null;
    }
  }, [live, missing, mode, today, activeOv]);
  const sv = useMemo(() => {
    if (!rv) return null;
    try {
      return safetyReview(rv, mode);
    } catch (e) {
      return null;
    }
  }, [rv, mode]);
  const provisional = useMemo(() => (rv ? provisionalReasons(rv, live) : []), [rv, live]);
  const setSel = (upd) => setSels((p) => ({ ...p, [mode]: typeof upd === "function" ? upd(p[mode]) : upd }));
  // 날짜 형식 오류만 입력란에 표시(미입력은 결과 영역에서 안내)
  const dateErr = mode === "existing" && inputs.existing.date && missing.find((m) => m.startsWith("건축허가일("));

  // (v2.38.25) 탭별 초기화 — 그 탭 저장값을 지우고 화면을 새로 그림(다른 탭은 그대로)
  const tabDirty = (k) =>
    k === "new" || k === "existing" ? hasInput(inputs[k], EMPTY) || Object.values(sels[k] || {}).some((v) => v !== undefined && v !== null && v !== "" && v !== false) : !!dirty[k];
  const markDirty = (k) => setDirty((p) => (p[k] ? p : { ...p, [k]: true }));
  const watch = (k) => {
    // (v2.38.41) 「초기화」 표시는 입력 처리가 끝난 뒤에 — 처음 입력 때만 앱 전체가 같은 순간에 다시 그려지며
    //  휴대폰 날짜·선택 창의 첫 값이 반영되지 않던 문제(두 번째부터 됨) 대응(원인 추정, 실기기 확인 필요)
    const on = (e) => {
      if (isEdit(e)) {
        dbgLogX("cap:" + e.type);
        Promise.resolve().then(() => {
          dbgLogX("mark");
          markDirty(k);
        });
      }
    };
    return { onInputCapture: on, onChangeCapture: on, onClickCapture: on };
  };
  const resetTab = (k) => {
    if (k === "new" || k === "existing") {
      setInputs((p) => ({ ...p, [k]: EMPTY }));
      setSels((p) => ({ ...p, [k]: {} }));
      if (toolLink && toolLink.mode === k) setToolLink(null);
    } else {
      clearTab(k, safeStore("localStorage"), safeStore("sessionStorage"));
      if (k === "inspect") {
        setReportSeed(null);
        setInspSub(loadInspSub());
      }
      if (k === "tools") setToolLink(null);
      setDirty((p) => ({ ...p, [k]: false }));
      setRk((p) => ({ ...p, [k]: (p[k] || 0) + 1 }));
    }
    goTab(k);
    window.scrollTo(0, 0);
  };
  const RESET_NOTE = {
    field: "저장한 지적사항 기록은 지우지 않습니다(기록 목록에서 따로 삭제).",
    inspect: "자체점검 보고서·위험물 정기점검·다중이용업 세부점검에 작성 중인 내용이 모두 지워집니다.",
    etc: "질의회신에서 고른 자료 목록도 함께 지워집니다.",
  };
  // 제목 → 처음 화면으로(새로고침: 입력 유지 / 전체 초기화: 모든 탭 입력 지움)
  const goHome = (all) => {
    if (all) clearAll(safeStore("localStorage"), safeStore("sessionStorage"));
    window.location.href = window.location.pathname;
  };

  // (v2.38.26) 고정한 탭 줄 높이 → CSS 변수 --nav-h(목차·미리보기 등 다른 고정 요소가 그 아래에 붙음)
  const navRef = useRef(null);
  useEffect(() => {
    const el = navRef.current;
    if (!el || typeof document === "undefined") return undefined;
    const put = () => document.documentElement.style.setProperty("--nav-h", `${Math.round(el.getBoundingClientRect().height)}px`);
    put();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", put);
      return () => window.removeEventListener("resize", put);
    }
    const ro = new ResizeObserver(put);
    ro.observe(el);
    return () => ro.disconnect();
  }, [entered]);

  const tabRef = useRef(tab);
  tabRef.current = tab;
  const [kept, setKept] = useState(() => !!loadKeep());
  const leaveAdmin = () => {
    setAdminMode(false);
    setAdminPw("");
    if (ADMIN_TABS.includes(tabRef.current)) goTab("new");
  };
  const login = async () => {
    if (adminMode) {
      leaveAdmin(); // 로그인 유지 표는 남겨 둠 — 다음에 누르면 바로 열림
      return;
    }
    // (v2.38.21) 이 기기에 로그인 유지 표가 있으면 바로 열고, 인터넷이 되면 서버에 표를 다시 확인
    const k = loadKeep();
    if (k) {
      setAdminMode(true);
      setAdminPw(k.token);
      adminTokenCheck(k.token).then((r) => {
        if (r.unreachable || r.ok) return; // 연결 안 됨이면 그대로 유지(서버 기능만 안 됨)
        clearKeep();
        setKept(false);
        leaveAdmin();
        setAskPw(true); // 비밀번호가 바뀌었거나 표가 무효 → 비밀번호 다시 입력
      });
      return;
    }
    setKept(false);
    setAskPw(true); // (v2.72.3) window.prompt 대신 ●●●● 가림 입력 창
  };
  const forgetAdmin = () => {
    clearKeep();
    setKept(false);
    leaveAdmin();
  };
  // 관리자 비밀번호 확인 — 성공이면 null, 실패면 창에 띄울 문구(확인 순서·조건은 전과 같음)
  const checkAdmin = async (pw, remember = true) => {
    const r = await adminAuth(pw);
    if (r.error) return r.error;
    if (r.ok) {
      setAdminMode(true);
      setAdminPw(pw);
      setAskPw(false);
      if (remember && r.token) {
        saveKeep(r); // (v2.38.21) 서버가 준 30일 표만 보관 — 비밀번호는 저장하지 않음
        setKept(true);
      } else {
        clearKeep();
        setKept(false);
      }
      return null;
    }
    if (r.unset || r.unreachable) {
      // 개발 실행에서만 로컬 비밀번호 사용(신고함 제외) — 배포 빌드에서는 LOCAL_ADMIN_PW가 빈 값
      if (LOCAL_ADMIN_PW && pw === LOCAL_ADMIN_PW) {
        setAdminMode(true);
        setAdminPw("");
        setAskPw(false);
        return null;
      }
      return r.unreachable
        ? "서버에 연결되지 않아 관리자 비밀번호를 확인할 수 없습니다. 인터넷 연결을 확인한 뒤 다시 시도하세요."
        : "서버에 관리자 비밀번호가 설정되어 있지 않아 관리자 모드를 열 수 없습니다.";
    }
    return "비밀번호가 올바르지 않습니다.";
  };

  const tabs = [
    ["new", "신축 건축물"],
    ["existing", "기존 건축물"],
    ...(IS_PUBLIC ? [] : [["bldreg", "건축물대장"]]), // (v2.61.0) 일반용은 건축물대장 조회 제외(공공데이터 API 하루 한도)
    ["tools", "보조 계산기"],
    ["field", "현장 확인"], // (v2.73.1) 지적사항 기록 · 소방용품 확인 — (v2.74.2) 일반용에도 표시
    ["etc", "기타 자료"],
    ["game", "미니게임"],
    ["inspect", "점검"],
    ["guide", "사용 안내"],
  ].filter(([k]) => !IS_PUBLIC || PUBLIC_TABS.includes(k)); // (v2.61.1) 일반용은 신축·기존·보조 계산기·현장 확인(v2.74.2)·미니게임·점검·사용 안내만
  if (adminMode)
    tabs.push(
      ["laws", "주요법령"],
      ...(RULES_TAB ? [["rules", "규칙·검증"]] : []),
      ["reports", "오류 신고함"],
      ["govadm", "사용 신청"],
      ["stats", "방문 통계"]
    );

  if (!entered) return <GovGate version={BUILD.version} onEnter={() => setEntered(true)} />;

  return (
    <div className="app">
      <header className="top no-print">
        <div className="top-in">
          <div className="brand-col">
            <div className="brand-row">
              <span className="ver-badge" title={`빌드 ${BUILD.builtAt} KST · 커밋 ${BUILD.commit} · ${BUILD.env}\n판정규칙 ${RULES_REV.date}`}>
                v{BUILD.version}
              </span>
              {/* (v2.75.2) 배지 문구는 src/notice.json의 badge로 고정(사용자가 바꾸라고 할 때까지 그대로), 누르면 안내 팝업 */}
              {!IS_PUBLIC && (NOTICE.badge || lineTag(BUILD.version)) && (
                <button type="button" className="ver-tag" onClick={openNotice} title="업데이트 안내 다시 보기">
                  {NOTICE.badge || lineTag(BUILD.version)}
                </button>
              )}
              {stats && (
                <span className="usage" title={`접속 기준(같은 탭 새로고침은 1회) · ${stats.date} 한국시간`}>
                  오늘 {stats.today.toLocaleString("ko-KR")} · 누적 {stats.total.toLocaleString("ko-KR")}
                </span>
              )}
            </div>
            <div className="title-row">
              <h1>
                {/* 제목 클릭: (v2.38.25) 「새로고침」(입력 유지) 또는 「전체 초기화」(모든 탭 입력 지움) 고르는 창 */}
                <a
                  href={typeof window !== "undefined" ? window.location.pathname : "/"}
                  className="home-link"
                  title="처음 화면(신축 건축물)으로 — 새로고침(입력 유지) 또는 전체 초기화"
                  onClick={(e) => {
                    e.preventDefault();
                    setAskHome(true); // (v2.38.25) 전체 초기화 / 새로고침 중 고르기
                  }}
                >
                  소방시설 적용·안전관리 검토 시스템
                </a>
                <span className={`ed-chip${IS_PUBLIC ? " pub" : ""}`}>{ED_NAME}</span>
              </h1>
              <PhoneInstall />
            </div>
          </div>
          <div className="top-right">
            <button className={`admin-btn ${adminMode ? "on" : ""}`} onClick={login} title={adminMode ? "관리자 모드 해제" : "관리자"}>
              {adminMode ? "관리자 ON" : "관리자"}
            </button>
          </div>
        </div>
      </header>
      {/* (v2.38.26) 맨 위 탭 줄은 화면 위에 고정 — 내려도 탭·「초기화」가 보임(높이는 --nav-h로 다른 고정 요소에 알림) */}
      <div className="tabs-wrap no-print" ref={navRef}>
        <nav className="tabs">
          {tabs.map(([k, l]) => (
            <span key={k} className="tab-cell">
              <button className={`${tab === k ? "on" : ""} ${ADMIN_TABS.includes(k) ? "adm" : ""}`} onClick={() => goTab(k)}>
                {l}
              </button>
              {/* (v2.38.25) 입력한 탭만 이름 아래 작은 「초기화」 — 누르면 확인 창 */}
              {RESET_TABS.includes(k) && tabDirty(k) ? (
                <button type="button" className="tab-rst" onClick={() => setAskReset(k)} title={`「${l}」 탭에 입력한 내용 지우기`}>
                  초기화
                </button>
              ) : (
                <span className="tab-rst-gap" aria-hidden="true" />
              )}
            </span>
          ))}
        </nav>
      </div>

      <LawWatchBar />
      <UpdateNotice />

      <main className="main">
        {IS_PUBLIC && <PublicNotice />}
        {isInput && (
          <div className="layout">
            <aside className="no-print">
              <FileBar
                key={`fb-${mode}`}
                onShare={async () => {
                  const inp = inputs[mode];
                  if (!inp.use) return "대상물 분류를 먼저 입력하면 공유 링크를 만들 수 있습니다.";
                  const url = makeShareUrl(mode, inp);
                  if (await copyText(url)) return "공유 링크를 복사했습니다. 메신저·메일에 붙여 넣으면 받는 사람이 같은 입력 조건으로 검토 화면을 엽니다(입력값은 주소에만 담기고 서버에 저장되지 않음).";
                  window.prompt("아래 주소를 복사해 보내세요.", url);
                  return "";
                }}
                onSave={async () => {
                  const { buildingBook, purposeName } = await import("./lib/sheets/building");
                  const { downloadBytes } = await import("./lib/xlsx");
                  const inp = inputs[mode];
                  const u = getUse(inp.use);
                  if (!(await downloadBytes(buildingBook(mode, inp), `${mode === "existing" ? "기존건축물" : "신축건축물"}_입력내용_${u ? purposeName(u).replace(/^[\d.-]+\s*/, "").replace(/\s*—\s*/g, "_") : "미입력"}_${today}.xlsx`))) return "";
                  return "입력 내용을 엑셀 파일로 받았습니다. 컴퓨터에서 고친 뒤 「불러오기」로 다시 올릴 수 있습니다.";
                }}
                onBlank={async () => {
                  const { buildingBook } = await import("./lib/sheets/building");
                  const { downloadBytes } = await import("./lib/xlsx");
                  if (!(await downloadBytes(buildingBook(mode), `소방시설산정_입력서식_${mode === "existing" ? "기존건축물" : "신축건축물"}.xlsx`))) return "";
                  return "빈 서식을 받았습니다. 노란 칸을 채운 뒤 「불러오기」로 올리십시오.";
                }}
                onLoad={async (file) => {
                  if (!/\.xlsx$/i.test(file.name)) throw new Error("엑셀(.xlsx) 파일만 올릴 수 있습니다. 한셀·엑셀에서 「Excel 통합 문서(.xlsx)」로 저장해 주십시오.");
                  const { readBuildingBook } = await import("./lib/sheets/building");
                  const { fileBuffer } = await import("./lib/sheetForm");
                  const { input, warn } = readBuildingBook(await fileBuffer(file), mode);
                  if (inputs[mode].use && !window.confirm("지금 입력한 내용을 올린 파일 내용으로 바꿀까요?")) return "";
                  setInputs((p) => ({ ...p, [mode]: input }));
                  return `「${file.name}」을 불러왔습니다.` + (warn.length ? ` 확인할 점: ${warn.join(" / ")}` : "");
                }}
              />
              {mode === "existing" && !IS_PUBLIC && (
                <Suspense fallback={null}>
                  <ExistingMapLoad
                    hasExisting={!!inputs.existing.use}
                    onApply={(input) => {
                      setInputs((p) => ({ ...p, existing: { ...EMPTY, ...input, f: input.f || {}, floors: input.floors || [] } }));
                      setSels((p) => ({ ...p, existing: {} }));
                    }}
                    onPickDong={(pick) => {
                      setBldSeed({ pick, n: Date.now() });
                      markDirty("bldreg");
                      goTab("bldreg");
                      window.scrollTo(0, 0);
                    }}
                  />
                </Suspense>
              )}
              <Suspense fallback={null}>
                <PermitDrop
                  key={mode}
                  mode={mode}
                  hasInput={!!inputs[mode].use}
                  onApply={(input) =>
                    setInputs((p) => ({ ...p, [mode]: { ...EMPTY, ...input, date: mode === "existing" ? p.existing.date || "" : input.date, f: input.f || {}, floors: input.floors || [] } }))
                  }
                  onRestore={(r) => {
                    // (v2.65.0) 요약본 PDF — 만든 탭(신축·기존)으로 되살림
                    if (inputs[r.mode].use && !window.confirm(`${r.mode === "existing" ? "기존" : "신축"} 건축물에 지금 입력한 내용을 요약본 내용으로 바꿀까요?`)) return false;
                    setInputs((p) => ({ ...p, [r.mode]: { ...EMPTY, ...r.input, f: r.input.f || {}, floors: r.input.floors || [], extExceptions: r.input.extExceptions || {} } }));
                    setSels((p) => ({ ...p, [r.mode]: r.sel || {} }));
                    if (r.mode !== mode) goTab(r.mode);
                    return true;
                  }}
                />
              </Suspense>
              <Wizard key={mode} mode={mode} input={inputs[mode]} setInput={setInput} onTool={openTool} errors={dateErr ? { date: dateErr.replace(/^건축허가일\(|\)$/g, "") } : {}} />
            </aside>
            <section id="result-top" className="results">
              {rv && ovCount.all > 0 && (
                <div className="adm-ov-note" role="note">
                  관리자 「규칙·검증」 설정 {ovCount.all}건 적용 중{ovCount.off ? ` (끈 기준 ${ovCount.off}건은 결과에서 빠짐)` : ""} — 관리자 모드를 나가면 기본 판정으로 돌아갑니다.
                </div>
              )}
              {rv ? (
                <Report
                  key={mode}
                  rv={rv}
                  sv={sv}
                  onMakeReport={(s) => {
                    setReportSeed(s);
                    setInspSub("self");
                    goTab("inspect");
                    window.scrollTo(0, 0);
                  }}
                  mode={mode} adminMode={adminMode} sel={sels[mode]} setSel={setSel} provisional={provisional} onReport={() => setBug(true)}
                  onDecide={(key, v) =>
                    setInput((p) => {
                      const dec = { ...(p.dec || {}) };
                      if (v === null) delete dec[key];
                      else dec[key] = v;
                      return { ...p, dec };
                    })
                  } />
              ) : (
                <div className="empty">
                  <div className="empty-t">{mode === "new" ? "오늘 허가 신청하는 건축물" : "이미 허가받은 건축물"}</div>
                  <div className="empty-d">
                    {mode === "new"
                      ? "대상물 분류부터 차례로 입력하면 현행 시행령 별표4에 따라 설치할 소방시설이 바로 표시됩니다."
                      : "건축물대장의 건축허가일을 입력하면 당시 시행령 별표4로 산정하고, 부칙 소급 시설을 구분해 표시합니다."}
                  </div>
                  {missing.length > 0 && (
                    <div className="empty-need">
                      남은 필수 입력: <b>{missing.join(" · ")}</b>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
        {!IS_PUBLIC && (seen.bldreg || tab === "bldreg") && (
          <Pane key={`bldreg-${rk.bldreg || 0}`} show={tab === "bldreg"} {...watch("bldreg")} data-k="bldreg">
          <Suspense fallback={<div className="empty">불러오는 중…</div>}>
            <BldRegTab
              seed={bldSeed}
              onSeedUsed={() => setBldSeed(null)}
              hasExisting={!!inputs.existing.use}
              onApply={(input) => {
                setInputs((p) => ({ ...p, existing: { ...EMPTY, ...input, f: input.f || {}, floors: input.floors || [] } }));
                setSels((p) => ({ ...p, existing: {} }));
                goTab("existing");
                window.scrollTo(0, 0);
              }}
            />
          </Suspense>
          </Pane>
        )}
        {(seen.tools || tab === "tools") && (
          <Pane key={`tools-${rk.tools || 0}`} show={tab === "tools"} {...watch("tools")} data-k="tools">
          <Suspense fallback={<div className="empty">불러오는 중…</div>}>
            <Tools link={toolLink} onApply={onToolApply} adminMode={adminMode} />
          </Suspense>
          </Pane>
        )}
        {tab === "inspect" && (
          <Pane key={`inspect-${rk.inspect || 0}`} show {...watch("inspect")} data-k="inspect">
          <Suspense fallback={<div className="empty">불러오는 중…</div>}>
            <InspectTab
              sub={inspSub}
              onSub={setInspSub}
              seed={reportSeed}
              onGoExisting={() => {
                goTab("existing");
                window.scrollTo(0, 0);
              }}
            />
          </Suspense>
          </Pane>
        )}
        {!IS_PUBLIC && (seen.etc || tab === "etc") && (
          <Pane key={`etc-${rk.etc || 0}`} show={tab === "etc"} {...watch("etc")} data-k="etc">
          <Suspense fallback={<div className="empty">불러오는 중…</div>}>
            <EtcTab
              onGo={(t, sub) => {
                if (t === "tools" && sub) {
                  try {
                    const k = "hfls_tools_v1";
                    const v = JSON.parse(localStorage.getItem(k) || "null") || {};
                    localStorage.setItem(k, JSON.stringify({ ...v, sub }));
                  } catch (e) {
                    /* 저장 불가 환경 */
                  }
                }
                goTab(t);
                if (t === "tools" && sub) sendGo({ to: "tools", sub }); // (v2.38.25) 이미 열린 보조 계산기에도 전달
                window.scrollTo(0, 0);
              }}
            />
          </Suspense>
          </Pane>
        )}
        {(seen.field || tab === "field") && (
          <Pane key={`field-${rk.field || 0}`} show={tab === "field"} {...watch("field")} data-k="field">
            <Suspense fallback={<div className="empty">불러오는 중…</div>}>
              <SiteCheckTab />
            </Suspense>
          </Pane>
        )}
        {tab === "game" && (
          <Suspense fallback={<div className="empty">불러오는 중…</div>}>
            <FireCityGame adminPw={adminMode ? adminPw : ""} />
          </Suspense>
        )}
        <Suspense fallback={<div className="empty">불러오는 중…</div>}>
          {tab === "guide" && <GuideTab adminMode={adminMode} />}
          {adminMode && tab === "laws" && <KeyLawsTab />}
          {RULES_TAB && adminMode && tab === "rules" && <RulesTab adminMode={adminMode} overrides={overrides} setOverrides={setOverrides} />}
          {adminMode && tab === "govadm" && <GovAdminTab adminPw={adminPw} />}
          {adminMode && tab === "stats" && <StatsAdminTab adminPw={adminPw} />}
          {adminMode && tab === "reports" && (
            <ReportsTab
              adminPw={adminPw}
              onLoadInput={(m, input) => {
                const md = m === "existing" ? "existing" : "new";
                setInputs((p) => ({ ...p, [md]: { ...EMPTY, ...input, f: input.f || {}, floors: input.floors || [] } }));
                goTab(md);
              }}
            />
          )}
        </Suspense>
      </main>

      <footer className="foot no-print">
        {IS_PUBLIC ? (
          // (v2.61.1) 일반용은 채널 이름과 메일만
          <span className="foot-author pub">
            제작 · {PUBLIC_MAKER.name} · <a href={`mailto:${PUBLIC_MAKER.email}`}>{PUBLIC_MAKER.email}</a>
          </span>
        ) : (
          <button type="button" className="foot-author" title="제작자 정보 보기" onClick={() => setProfile(true)}>
            제작 · {AUTHOR.org} {AUTHOR.name}
          </button>
        )}
        <span className="ver-line">
          v{BUILD.version} · 빌드 {BUILD.builtAt} KST{adminMode ? ` · ${BUILD.commit} · 판정규칙 ${RULES_REV.date}` : ""}
        </span>
        {adminMode && kept && (
          <button type="button" className="adm-forget" onClick={forgetAdmin} title="이 기기의 관리자 로그인 유지를 지우고 관리자 모드를 나갑니다">
            이 기기 관리자 로그인 유지 해제
          </button>
        )}
        <span>현행 기준: 소방시설법 시행령 별표4(2025.11.25. 개정)·제30조, 화재예방법 시행령 별표4, 소방기본법 시행령 제7조의12 · 판정일 {today}</span>
        <span>업무 참고용(법적 효력 없음)</span>
        <button type="button" className="fb-btn" onClick={() => setBug(true)}>
          오류 신고 · 의견 보내기
        </button>
        <a className="ed-link" href={IS_PUBLIC ? "/" : OPEN_PATH}>
          {IS_PUBLIC ? "공무원용(건축물대장 조회) →" : "일반용 →"}
        </a>
      </footer>
      <Suspense fallback={null}>
        {profile && !IS_PUBLIC && <ProfileModal onClose={() => setProfile(false)} />}
        {askPw && <AdminLogin onSubmit={checkAdmin} onClose={() => setAskPw(false)} />}
        {askReset && (
          <ResetAsk name={(tabs.find((t) => t[0] === askReset) || [])[1] || askReset} note={RESET_NOTE[askReset]} onYes={() => resetTab(askReset)} onClose={() => setAskReset(null)} />
        )}
        {askHome && <HomeAsk onRefresh={() => goHome(false)} onAll={() => goHome(true)} onClose={() => setAskHome(false)} />}
        {bug && (
          <BugReportModal
            version={BUILD.version}
            env={diagEnv({ tab: (tabs.find((t) => t[0] === tab) || [])[1] || tab, admin: adminMode || undefined })}
            onClose={() => setBug(false)}
            context={
              isInput && rv
                ? {
                    mode,
                    input: live,
                    result: [
                      ...rv.hist.rows.filter((r) => r.status !== "해당없음").map((r) => `${r.fac.name}:${r.status}`),
                      ...(sv ? [`소방안전관리:${sv.grade.grade || sv.grade.status}`, `방염:${sv.flame.status}`, `전용구역:${sv.lane.status}`] : []),
                    ],
                  }
                : isInput
                ? { mode, input: live }
                : null
            }
          />
        )}
      </Suspense>
    </div>
  );
}
