// ============================================================
// (v2.59.0) 기타 자료 › FJ 프로젝트 — 업무 효율 도구(단일 HTML 파일) 목록
//  · dl: 내려받기 파일(public/docs/apps) · file: 저장될 이름 · img: 첫 화면 미리보기(public/docs/apps/preview)
//  · key: 내려받기 횟수 집계 키(/api/stats?dl=) — 판(버전)이 바뀌어도 횟수가 이어지게 판 번호를 넣지 않음
//  · 새 판을 올리면 dl·file·ver만 바꾸면 됨
// ============================================================
export const FJ_INTRO = {
  title: "FJ 프로젝트",
  lead: "키보드의 F와 J에는 작은 돌기가 있습니다. 타자기 시절부터 이어진 「보지 않고 치는」 타법에서 두 검지가 돌아올 자리, 곧 홈 포지션을 손끝으로 일러 주는 표식입니다.",
  body: "작은 돌기 하나가 숱한 손놀림의 헤맴을 덜어 주었듯, FJ 프로젝트는 손으로 옮겨 적고 일일이 셈하던 반복 업무를 덜어 내고자 합니다. 정확함은 지키되 일은 한결 가볍게 — 그런 실무 도구를 만들어 나눕니다.",
};

export const FJ_APPS = [
  {
    key: "app-meal",
    t: "초과근무 급식비 변환기",
    ver: "v2612",
    dl: "/docs/apps/meal-allowance-v2612.html",
    file: "초과근무 급식비 변환기(v2612).html",
    img: "/docs/apps/preview/meal.webp",
    what: "e-사람 「부서원 초과근무현황」 엑셀을 넣으면 급식비를 자동으로 산정하고, 식당을 지정해 식당별 급량비까지 나누어 엑셀로 내려받습니다.",
  },
  {
    key: "app-travel",
    t: "출장여비 엑셀 변환기",
    ver: "v2611",
    dl: "/docs/apps/travel-expense-v2611.html",
    file: "출장여비 엑셀 변환기(v2611).html",
    img: "/docs/apps/preview/travel.webp",
    what: "e-사람 관내출장 신청 내역(PDF)을 넣으면 출장여비를 자동으로 계산해 엑셀 자료로 만들어 줍니다.",
  },
  {
    key: "app-overtime",
    t: "초과근무계산기",
    ver: "v2611",
    dl: "/docs/apps/overtime-calc-v2611.html",
    file: "초과근무계산기(v2611).html",
    img: "/docs/apps/preview/overtime.webp",
    what: "e-사람 초과근무 세부내역을 넣으면 달력 위에 날짜별 초과근무시간을 정리하고 월 누계를 계산합니다.",
  },
  {
    key: "app-leave",
    t: "근무상황 계산기",
    ver: "v2612",
    dl: "/docs/apps/leave-status-v2612.html",
    file: "근무상황 계산기(v2612).html",
    img: "/docs/apps/preview/leave.webp",
    sample: true, // 미리보기는 가상의 예시 자료를 넣은 화면
    what: "e-사람 근무상황내역 엑셀을 넣으면 연가·병가·가족돌봄휴가·장기재직휴가 등의 사용 일수와 남은 일수를 막대로 한눈에 보여 줍니다.",
  },
];
