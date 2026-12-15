// (v2.61.0) 판 구분 — 같은 배포에서 주소로 나눔
//  · https://hfls.vercel.app/      공무원용(비밀번호) — 건축물대장·업소 조회(공공데이터 API, 하루 호출 한도) 포함
//  · https://hfls.vercel.app/open  일반용(누구나) — 건축물대장 조회·FJ 프로젝트(공무원 업무 도구) 제외
const path = typeof window !== "undefined" && window.location ? window.location.pathname : "/";
export const OPEN_PATH = "/open";
export const EDITION = path === OPEN_PATH || path.startsWith(`${OPEN_PATH}/`) ? "public" : "gov";
export const IS_PUBLIC = EDITION === "public";
export const ED_NAME = IS_PUBLIC ? "일반용" : "공무원용";

// (v2.61.1) 일반용 — 쓸 수 있는 탭과 빠지는 기능(공무원용 첫 화면·일반용 안내에 같이 씀)
export const PUBLIC_TABS = ["new", "existing", "tools", "field", "game", "inspect", "guide"]; // (v2.74.2) 현장 확인 추가
export const PUBLIC_OUT = [
  "실시간 건축물대장 조회·업소(업종) 열람",
  "FJ 프로젝트(업무 편의 도구)",
  "업무 자료 — 실무 자료·해설서·매뉴얼·질의회신·관련 사이트·영상·논문",
  "실시간 법령 자료 — 법령 원문·개정 알림·법령 연혁·용어 정의",
];
// 일반용 안내 — 공무원용에만 있는 실무 기능
export const GOV_PLUS = [
  ["실시간 건축물대장 조회", "주소만 넣으면 층별 용도·면적·허가일을 불러와 기존 건축물 산정에 바로 입력"],
  ["건물 안 업소 열람", "다중이용업소·의료·숙박·위험물 업소를 행정안전부 인허가 자료로 확인"],
  ["실시간 연혁법 조회", "허가일 당시 법령·화재안전기준 원문과 개정 연혁"],
  ["질의회신·법령해석 검색", "검토 결과에서 관련 질의회신을 바로 찾기"],
  ["용어 정의", "법령·화재안전기준의 정의 조문 검색"],
  ["해설서·매뉴얼·실무 자료 내려받기", "소방청 해설서, 한눈에 보기 자료, 소방 영상"],
  ["실무 프로그램(FJ 프로젝트)", "초과근무·출장여비·근무상황 등 업무 편의 도구"],
];
// 일반용 제작자 표시 — 채널 이름과 메일만
export const PUBLIC_MAKER = { name: "재후준", email: "arabasi3535@gmail.com" };
