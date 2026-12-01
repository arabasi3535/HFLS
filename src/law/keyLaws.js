// 주요법령(관리자) — 자주 찾는 조문·별표 바로가기. 누를 때마다 /api/lawat 로 오늘 시행 중인 판을 받아 옴(법제처 OPEN API)
//  p: /api/lawat 매개변수(fam·kind·jo|byl / std·ty / adm·jo)
export const KEY_LAWS = [
  {
    law: "화재의 예방 및 안전관리에 관한 법률",
    items: [
      { t: "시행령 제29조 건설현장 소방안전관리대상물", p: { fam: "prevent", kind: "dec", jo: "29" } },
      { t: "시행령 별표4 소방안전관리자 선임 대상", p: { fam: "prevent", kind: "dec", byl: "4" } },
      { t: "시행령 별표2 특수가연물", p: { fam: "prevent", kind: "dec", byl: "2" } },
    ],
  },
  {
    law: "예방소방업무처리규정",
    items: [{ t: "제29조 소방시설의 착공신고 등", p: { adm: "prevwork", jo: "29" } }],
  },
  {
    law: "소방시설 설치 및 관리에 관한 법률",
    items: [
      { t: "시행령 제7조 건축허가등의 동의대상물의 범위", p: { fam: "fire", kind: "dec", jo: "7" } },
      { t: "시행규칙 제3조 건축허가등의 동의 요구(서류)", p: { fam: "fire", kind: "rule", jo: "3" } },
      { t: "시행령 제15조 증축 또는 용도변경 시의 특례", p: { fam: "fire", kind: "dec", jo: "15" } },
      { t: "시행령 제30조 방염 대상물", p: { fam: "fire", kind: "dec", jo: "30" } },
      { t: "시행령 별표1 소방시설", p: { fam: "fire", kind: "dec", byl: "1" } },
      { t: "시행령 별표2 특정소방대상물", p: { fam: "fire", kind: "dec", byl: "2" } },
      { t: "시행령 별표4 설치해야 하는 소방시설의 종류", p: { fam: "fire", kind: "dec", byl: "4" } },
      { t: "시행령 별표5 소방시설 설치의 면제 기준", p: { fam: "fire", kind: "dec", byl: "5" } },
      { t: "시행령 별표7 수용인원의 산정 방법", p: { fam: "fire", kind: "dec", byl: "7" } },
      { t: "시행령 별표8 임시소방시설", p: { fam: "fire", kind: "dec", byl: "8" } },
      { t: "시행규칙 제17조 연소 우려가 있는 건축물의 구조", p: { fam: "fire", kind: "rule", jo: "17" } },
    ],
  },
  {
    law: "다중이용업소의 안전관리에 관한 특별법",
    items: [
      { t: "시행령 제2조 다중이용업", p: { fam: "multi", kind: "dec", jo: "2" } },
      { t: "시행규칙 제2조 다중이용업", p: { fam: "multi", kind: "rule", jo: "2" } },
      { t: "시행규칙 별표2 안전시설등의 설치·유지 기준", p: { fam: "multi", kind: "rule", byl: "2" } },
    ],
  },
  {
    law: "소방시설공사업법",
    items: [
      { t: "시행령 제4조 착공신고 대상", p: { fam: "work", kind: "dec", jo: "4" } },
      { t: "시행규칙 제12조 착공(변경)신고", p: { fam: "work", kind: "rule", jo: "12" } },
      { t: "시행령 제10조 감리자 지정 대상", p: { fam: "work", kind: "dec", jo: "10" } },
      { t: "시행규칙 제15조 공사감리자 지정·변경신고", p: { fam: "work", kind: "rule", jo: "15" } },
      { t: "시행규칙 제17조 감리원 배치(변경)통보", p: { fam: "work", kind: "rule", jo: "17" } },
      { t: "시행령 제5조 완공검사 현장확인 대상", p: { fam: "work", kind: "dec", jo: "5" } },
      { t: "시행령 별표1 소방시설업 영업범위", p: { fam: "work", kind: "dec", byl: "1" } },
      { t: "시행령 별표2 소방기술자 배치기준", p: { fam: "work", kind: "dec", byl: "2" } },
      { t: "시행령 별표4 소방공사 감리원 배치기준", p: { fam: "work", kind: "dec", byl: "4" } },
      { t: "시행규칙 제19조 감리결과 통보", p: { fam: "work", kind: "rule", jo: "19" } },
    ],
  },
  {
    law: "건축법",
    items: [{ t: "시행령 별표1 용도별 건축물의 종류", p: { fam: "build", kind: "dec", byl: "1" } }],
  },
  {
    law: "건축물의 피난·방화구조 등의 기준에 관한 규칙",
    items: [
      { t: "제14조 방화구획의 설치기준", p: { fam: "evac", kind: "law", jo: "14" } },
      { t: "제18조의2 소방관 진입창의 기준", p: { fam: "evac", kind: "law", jo: "18-2" } },
    ],
  },
  {
    law: "화재안전기술기준(NFTC) — 목차에서 절을 고름",
    items: [
      { t: "소화기구 및 자동소화장치(NFTC 101)", p: { std: "101", ty: "t" } },
      { t: "자동화재탐지설비 및 시각경보장치(NFTC 203)", p: { std: "203", ty: "t" } },
      { t: "스프링클러설비(NFTC 103)", p: { std: "103", ty: "t" } },
      { t: "옥내소화전설비(NFTC 102)", p: { std: "102", ty: "t" } },
      { t: "유도등 및 유도표지(NFTC 303)", p: { std: "303", ty: "t" } },
      { t: "피난기구(NFTC 301)", p: { std: "301", ty: "t" } },
    ],
  },
];
