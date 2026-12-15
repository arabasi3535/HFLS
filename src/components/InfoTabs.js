import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { SOURCES } from "../law/sources";
import { CRITERIA } from "../law/criteria";
import { FACILITIES, getFacility } from "../law/facilities";
import { IS_PUBLIC } from "../lib/edition";
import { PublicInfo } from "./PublicNotice";
import { useBackHistory } from "../lib/backNav";

const fd = (d) => (d && d !== "9999-12-31" ? d.replace(/-/g, ".") + "." : "현재");
const win = (c) => {
  const a = c.from ? fd(c.from) : `${fd(c.fromU[0])}~${fd(c.fromU[1])} 사이`;
  const b = c.to ? fd(c.to) : `${fd(c.toU[0])}~${fd(c.toU[1])} 사이`;
  return `${a} → ${b}`;
};

export function RulesTab({ adminMode, overrides, setOverrides }) {
  const [fac, setFac] = useState("");
  const [q, setQ] = useState("");
  const list = useMemo(
    () =>
      CRITERIA.filter((c) => (!fac || c.fac === fac) && (!q || (c.text + c.id).includes(q))),
    [fac, q]
  );
  const counts = useMemo(() => {
    const m = { V: 0, M: 0, I: 0, U: 0 };
    CRITERIA.forEach((c) => (m[(overrides[c.id] && overrides[c.id].cert) || c.cert] += 1));
    return m;
  }, [overrides]);

  const setOv = (id, patch) => {
    setOverrides((o) => {
      const next = { ...o, [id]: { ...(o[id] || {}), ...patch } };
      const v = next[id];
      if (!v.cert && !v.note && !v.disabled) delete next[id];
      return next;
    });
  };
  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(overrides, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "hfls_overrides.json";
    a.click();
  };
  const importJSON = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    file.text().then((t) => {
      try {
        const obj = JSON.parse(t);
        if (obj && typeof obj === "object") setOverrides(obj);
      } catch (err) {
        alert("JSON 형식 오류");
      }
    });
  };

  return (
    <div className="info">
      <div className="card">
        <div className="card-t">판정 규칙 데이터 ({CRITERIA.length}건) · 검증현황</div>
        <div className="small">
          <span className="cert cert-v">원문확인 {counts.V}</span> <span className="cert cert-m">연혁자료확인 {counts.M}</span>{" "}
          <span className="cert cert-i">시점추정 {counts.I}</span>{" "}
          <span className="cert cert-u">미검증 {counts.U}</span>
          <span className="muted"> — 추정·미검증 규칙은 소방청 「소방시설 설치기준 개정연혁 법령집」 및 국가법령정보센터 연혁본으로 대조해 갱신하십시오.</span>
        </div>
        <div className="filters">
          <select value={fac} onChange={(e) => setFac(e.target.value)}>
            <option value="">전체 시설</option>
            {FACILITIES.map((f) => (
              <option key={f.key} value={f.key}>
                {f.name}
              </option>
            ))}
          </select>
          <input placeholder="검색(기준 문구·ID)" value={q} onChange={(e) => setQ(e.target.value)} />
          {adminMode && (
            <>
              <button className="btn small" onClick={exportJSON}>
                검증메모 내보내기
              </button>
              <label className="btn small">
                가져오기
                <input type="file" accept="application/json" onChange={importJSON} hidden />
              </label>
            </>
          )}
        </div>
        <div className="table-wrap">
          <table className="review">
            <thead>
              <tr>
                <th>시설</th>
                <th>기준</th>
                <th>효력 구간(기준일)</th>
                <th>검증</th>
                {adminMode && <th>관리</th>}
              </tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const ov = overrides[c.id] || {};
                const cert = ov.cert || c.cert;
                return (
                  <tr key={c.id} className={ov.disabled ? "disabled" : ""}>
                    <td className="nowrap small">{getFacility(c.fac).name}</td>
                    <td className="small">
                      {c.text}
                      <div className="muted">
                        <code className="cid">{c.id}</code> {c.cur && `현행 ${getFacility(c.fac).cur} ${c.cur}`}
                      </div>
                      {ov.note && <div className="crit-note">메모: {ov.note}</div>}
                    </td>
                    <td className="small nowrap">{win(c)}</td>
                    <td>
                      <span className={`cert ${cert === "V" ? "cert-v" : cert === "M" ? "cert-m" : cert === "I" ? "cert-i" : "cert-u"}`}>
                        {cert === "V" ? "원문확인" : cert === "M" ? "연혁자료확인" : cert === "I" ? "시점추정" : "미검증"}
                      </span>
                    </td>
                    {adminMode && (
                      <td className="admin-cell">
                        <select value={ov.cert || ""} onChange={(e) => setOv(c.id, { cert: e.target.value || undefined })}>
                          <option value="">기본</option>
                          <option value="V">원문확인</option>
                          <option value="M">연혁자료확인</option>
                          <option value="I">시점추정</option>
                          <option value="U">미검증</option>
                        </select>
                        <label className="check small">
                          <input type="checkbox" checked={!!ov.disabled} onChange={(e) => setOv(c.id, { disabled: e.target.checked || undefined })} />
                          <span>비활성</span>
                        </label>
                        <input placeholder="검증 메모" defaultValue={ov.note || ""} onBlur={(e) => setOv(c.id, { note: e.target.value || undefined })} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <div className="card-t">원문 출처</div>
        <ul className="plain">
          {Object.entries(SOURCES).map(([k, s]) => (
            <li key={k}>
              <code className="cid">[{k}]</code>{" "}
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const GUIDE = [
  { tab: "신축 건축물", what: "현행 별표4로 설치할 소방시설 판정", out: ["PDF로 채우기(세움터 건축허가·주택사업계획 승인 신청서 — 동별 개요, 여러 동 합산, 공동주택은 단지 전체 / 이 시스템 요약본 PDF — 입력·검토 선택 되살리기, PDF는 브라우저 안에서만 읽음)", "요약본 QR(휴대폰 카메라로 찍으면 검토 화면이 열림 · 「QR 찍기」 — 카메라·웹캠·사진)", "검토서 PDF(요약본·상세본, 대상명·층별 면적·입력 요약 포함)", "도면 검토 포인트(화재안전기술기준 핵심·근거)", "담당자 의견(요약본에 인쇄)", "설치 제외와 사유(요약본에 「설비명(제외)」·사유 인쇄)", "확인 필요 설비 적용·미적용 선택", "안전관리 등급·자체점검·방염·전용구역", "복합건축물 층별 용도(용도별 산정 + 더 강한 기준)", "착공·감리", "임시소방시설", "건설현장 소방안전관리", "입력 내용·공유 링크"] },
  { tab: "기존 건축물", what: "허가일 당시 기준으로 판정, 소급·강화기준 구분", out: ["PDF로 채우기(이 시스템 요약본 PDF로 입력·검토 선택 되살리기, 허가서는 층·면적만 — 허가일은 직접)", "검토서 PDF(요약본·상세본)", "설치 제외와 사유(요약본에 인쇄)", "확인 필요 설비 적용·미적용 선택", "자체점검 보고서로 연결", "입력 내용·공유 링크"] },
  { tab: "건축물대장", gov: true, what: "(공무원용) 주소로 건축물대장(건축HUB, 매월 갱신)을 조회해 기존 건축물 산정에 바로 입력", out: ["개요(주용도·연면적·층수·허가일·사용승인일)", "층별 개요(대장 용도 → 소방 용도)", "증축·용도변경 등 인허가 이력", "허가 당시 층별개요로 산정(신축·증축 허가별)", "부속지번(이 지번이 다른 대장의 부속지번이면 그 대장으로)", "주택건설사업계획승인일(공동주택)", "업소 조회(행정안전부 인허가 — 다중이용업소(업종만으로 해당 9종) · 일반음식점(따로 조회) · 다중이용업소 판단 참고 10종 · 용도 판정 참고 13종(업종별 면적 합계) · 위험물·가스 4종)", "위험물저장및처리시설 용도 안내", "기존 건축물 산정에 넣기(복합건축물 층별 용도·내부 주차장·세대수 포함)"] },
  { tab: "보조 계산기", what: "검토에 필요한 계산", out: ["무창층(개구부 면적*개수 입력)", "수용인원(침대·온돌 혼합 숙박)", "특수가연물 배수(품명별 배수·세부 계산·공장·창고 소방시설 기준·쌓는 기준, 입력 화면에 반영)", "위험물 지정수량 배수(알코올류 체크·미입력 행 판정 보류)", "학원 다중이용업(운영권자 같으면 합산)", "소화펌프 용량(방사시간 20·40·60분)"] },
  { tab: "기타 자료", gov: true, what: "업무 참고 자료 모음", out: ["소방 영상(소방관서·안전원·재후준)", "법령 원문·개정 알림", "법령 연혁(연혁법 찾기 — 허가일 기준 법령·화재안전기준 원문, 법령 체계, 개정 연혁)", "용어 정의(법령·화재안전성능기준 정의 조문과 별표 비고 정의 검색, 용어를 누르면 정의·출처)", "질의회신·법령해석 PDF", "해설서·매뉴얼(소방청 법령자료실 등)", "위험물시설 기준(시행규칙 별표 4~16 — 위험물시설을 고르면 기준, 「별표 4 Ⅲ제1호의 기준을 준용」 같은 다른 별표 문구를 누르면 그 아래에 원문이 펼쳐짐, 전체 검색, 현재 기준 법령 2026. 12. 3.)", "논문(무료 학술지)", "관련 사이트(소민터·위험물·화재통계 등)", "실무 자료(한눈에 보기 PDF — 참고용, 내려받기 횟수)", "(공무원용) FJ 프로젝트(초과근무 급식비 변환기·출장여비 엑셀 변환기·초과근무계산기·근무상황 계산기 — 첫 화면 미리보기, 내려받기 횟수)"] },
  { tab: "미니게임", what: "「소방 인허가 시티」 — 초급(허가 동의)·중급(착공·준공 후 안전관리)·고급(기존 건축물 연혁) 검토 게임, HFLS 판정으로 채점", out: ["난이도별 도시·계급·랭킹", "소방관 캐릭터 출동", "항목별 근거 공개"] },
  { tab: "점검 › 자체점검 보고서", what: "작동·종합점검 실시결과 보고서", out: ["별지 9호·10호 서식 PDF", "점검인력·점검일수", "입력 내용 저장·빈 서식"] },
  { tab: "점검 › 위험물 정기점검", what: "제조소등 일반점검표·위험물안전카드", out: ["별지 9~24호 서식 PDF", "지정수량 배수 자동", "입력 내용 저장·빈 서식"] },
  { tab: "점검 › 다중이용업 세부점검", what: "분기별 안전시설등 세부점검표", out: ["별지 10호 서식 PDF", "다음 분기 재사용"] },
  { tab: "현장 확인", gov: true, what: "(공무원용) 완공검사·화재안전조사 현장에서 쓰는 도구", out: ["지적사항 기록(사진·말하기 — 위치 자동 구분 · 사진에 동그라미·네모 표시·끌어서 옮기기)", "설명(관계자에게 한 건씩 보여 주기)", "지적사항 PDF(미리보기 · 대상물명으로 저장)", "기록은 이 휴대폰에만 저장 · 목록의 🗑을 두 번 눌러 삭제 · 백업·불러오기", "소방용품 확인(승인번호·합격표시를 넣으면 한국소방산업기술원 승인번호조회·합격표시조회 결과를 이 화면 안에 띄움, 칸마다 초기화, 합격표시는 카메라 네모 안만 찍거나 고른 사진에서 네모로 합격표시만 골라 영문·숫자 자동 입력, 기술원 예시 그림)"] },
  { tab: "사용 안내 › 버전 정보", what: "버전별 변경 기록(README 변경사항)", out: ["하나씩·전체 펼치기"] },
  { tab: "공무원용·일반용", gov: true, what: "건축물대장·업소 조회(공공데이터 API 하루 한도)는 공무원용(비밀번호)에서만 — 일반용은 hfls.vercel.app/open(신축·기존·보조 계산기·미니게임·점검·사용 안내)", out: ["공무원용 첫 화면 로그인(이 기기에 저장, 다음부터 한 번 누르면 로그인)", "사용 신청(소속·이름·휴대폰 → 비밀번호 문자 회신)", "오류 신고에 화면 정보 자동 첨부(버전·브라우저·화면 크기·최근 오류)"] },
];

// 사용 안내 하위 탭 — 메뉴별 기능(기존 안내) · 버전 정보(README 변경사항, 따로 불러옴)
const VersionTab = lazy(() => import("./VersionTab"));
const GUIDE_KEY = "hfls_guide_sub";
const GUIDE_SUBS = [
  ["menu", "메뉴별 기능"],
  ["version", "버전 정보"],
].filter(([k]) => !(IS_PUBLIC && k === "version")); // (v2.61.1) 일반용은 버전 정보(개발 기록) 숨김

export function GuideTab({ adminMode }) {
  const [sub, setSub] = useState(() => {
    try {
      const v = localStorage.getItem(GUIDE_KEY);
      return GUIDE_SUBS.some((s) => s[0] === v) ? v : "menu";
    } catch (e) {
      return "menu";
    }
  });
  const goSub = useBackHistory(sub, setSub); // (v2.74.0) 휴대폰 뒤로가기 → 직전 하위 탭
  useEffect(() => {
    try {
      localStorage.setItem(GUIDE_KEY, sub);
    } catch (e) {
      /* 저장 불가 환경 */
    }
  }, [sub]);
  return (
    <div className="info guide">
      <nav className="grp-tabs gd-tabs" role="tablist">
        {GUIDE_SUBS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={sub === k} className={sub === k ? "on" : ""} onClick={() => goSub(k)}>
            {l}
          </button>
        ))}
      </nav>
      {sub === "version" ? (
        <Suspense fallback={<div className="card">불러오는 중…</div>}>
          <VersionTab />
        </Suspense>
      ) : (
        <GuideMenu adminMode={adminMode} />
      )}
    </div>
  );
}

function GuideMenu({ adminMode }) {
  return (
    <>
      {IS_PUBLIC && (
        <div className="card prose">
          <div className="card-t">일반용과 공무원용</div>
          <PublicInfo />
        </div>
      )}
      <div className="card prose gd">
        <div className="card-t">메뉴별 기능</div>
        <div className="gd-grid">
          {GUIDE.filter((g) => !(IS_PUBLIC && g.gov)).map((g) => (
            <div key={g.tab} className="gd-item">
              <b>{g.tab}</b>
              <span>{g.what}</span>
              <div className="gd-chips">
                {g.out.map((o) => (
                  <em key={o}>{o}</em>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="card-t">사용 순서</div>
        <ol className="gd-steps">
          <li>
            <b>신축</b> 또는 <b>기존 건축물</b>(허가일 입력)을 고르고 용도 → 규모 → 세부 사항을 입력
          </li>
          <li>결과에서 시설을 눌러 근거 확인 → 「PDF 저장」으로 검토서 받기</li>
          <li>결과 화면에서 착공·감리 판정까지 바로 표시, 자체점검 보고서로 이어서 작성(입력값 자동 반영)</li>
        </ol>

        <div className="card-t">표시</div>
        <ul className="gd-list">
          <li>
            <span className="tag t-retro">소급</span> 기존 대상물에도 설치 의무 · <span className="tag t-strong">강화기준</span> 현행 기준 선택 적용(재량)
          </li>
          <li>
            <b>연혁 확인</b> 시행 시점을 원문으로 재확인 · <b>확인 필요</b> 입력 부족으로 판정 보류
          </li>
        </ul>

        <div className="card-t">유의</div>
        <ul className="gd-list">
          <li>설비 수량 산정, 다중이용업소·초고층 등 개별 법령 기준은 포함하지 않음</li>
          <li>입력 내용은 이 브라우저에만 저장(서버 전송 없음)</li>
          <li>업무 참고용(법적 효력 없음) — 최종 판단은 법령 원문·부칙·질의회신으로 확인</li>
        </ul>
      </div>

      {adminMode && (
        <div className="card prose">
          <div className="card-t">판정 원칙 (관리자)</div>
          <ol>
            <li>
              <b>기준일</b>: 건축허가등(신축·증축·개축·재축·이전·용도변경·대수선)의 <b>허가·협의 신청일 또는 신고일</b>. 현행 시행령 부칙(대통령령 제33004호 부칙 제2조 등)은 "허가·협의를 신청하거나 신고하는 경우부터 적용"으로 규정합니다. 터널 연결송수관 500m 기준은 <b>설계용역 입찰공고일</b>.
            </li>
            <li>
              <b>부칙 소급 시설</b>: 부칙은 「개정규정에 따라」 설치하도록 하므로 부칙 시행일 기준으로 판정해 실제 시설을 정합니다(예: 요양병원 600㎡ 이상 스프링클러, 미만 간이스프링클러). 사용승인일이 부칙 시행일 이후면 소급 대상이 아닙니다.
            </li>
            <li>
              <b>강화기준(재량)</b>: 법 제13조제1항 단서·시행령 제13조 — 소화기구·비상경보·자탐·속보·피난구조설비, 공동구·전력통신 지하구, 노유자시설(간이SPK·자탐·단독경보형), 의료시설(SPK·간이SPK·자탐·속보).
            </li>
            <li>
              <b>자진 설치 설비</b>: 결과 맨 아래 「자진 설치 설비 추가」에서 법정 설치 대상이 아닌 설비를 고르면 설치 목록·출력에 「옥내소화전설비(자진)」처럼 표시됩니다. 착공신고·소방기술자 배치에는 포함, 공사감리는 면제(비대상)로 산정합니다. 자체점검(종합점검 대상 판단)과 소방안전관리대상물 등급에는 반영하지 않습니다(예: 스프링클러설비(자진)만으로는 종합점검 대상 아님 — 별표5 대체로 설치하는 스프링클러는 반영).
            </li>
            <li>
              <b>설치 제외</b>: 설치 목록 바로 아래 「설치 제외」에서 산정된 설비를 고르고 사유를 적으면 설치 목록과 요약본·상세본에 「스프링클러설비(제외)」처럼 표시되고 그 아래에 제외 사유가 인쇄됩니다. 제외한 설비는 설치 종수·착공·도면 검토 포인트·자체점검 판단에서 빠지고, 소방안전관리대상물 등급은 법정 설치 대상 기준이라 그대로입니다.
            </li>
            <li>
              <b>확인 필요·출력</b>: 입력 정보가 부족해 「확인 필요」로 나온 설비는 실제 해당 여부를 확인한 뒤 「적용」·「미적용」을 누르면 설치 목록·안전관리·착공 판정에 반영됩니다(다시 누르면 취소). 「요약본 PDF·인쇄」는 화면에 보이는 결과만 설명 없이, 「상세본」은 근거·범위·설치기준까지 출력합니다.
            </li>
            <li>
              <b>무창층·수용인원</b>: 입력 화면의 「🧮 무창층 계산기로 판정하기」「🧮 수용인원 산정 계산기」로 계산기를 열면 층·바닥면적을 가져가고(열 때마다 무창층 개구부·수용인원 입력은 비움), 계산 뒤 「반영」을 누르면 무창층 체크·수용인원이 입력 화면에 들어갑니다(지하층은 무창층 판정 대상 아님). 계산기 「초기화」는 가져온 층·바닥면적까지 모두 지웁니다(입력 화면 연결은 유지).
            </li>
            <li>
              <b>면제(별표5)</b>: 현행 별표5로 대체 후보를 제시합니다. 대체 설비가 실제 설치 대상일 때만 후보로 나오고(단, 차고·주차장 물분무등은 스프링클러설비 설치 대상이 아니어도 「스프링클러설비(차고·주차장 부분 대체 설치)」로 기본 대체 — 대체 설치한 스프링클러는 착공·감리·자체점검에 반영), 대체 설비가 다른 대체로 빠지면 「적용 안 됨」으로 표시합니다. 기본 선택: 간이SPK←SPK, 주차장 물분무등←SPK, 비상경보·단독경보형←자탐, 연결살수←SPK, 연소방지←SPK(물분무등만 있으면 물분무·미분무 여부 확인이 필요해 기본 해제). 기존 건축물은 당시 별표(면제 규정) 문구를 함께 확인.
            </li>
            <li>증축·용도변경 판정 로직은 엔진(review)에 남아 있으나 화면에서는 제외했습니다.</li>
          </ol>
          <div className="card-t">검증 등급</div>
          <ul>
            <li>
              <span className="cert cert-v">원문확인</span> 별표 원문(2004 초기본·2020.12.10.·2025.11.25.), 부칙, 법제처 제·개정이유로 확인
            </li>
            <li>
              <span className="cert cert-m">연혁자료확인</span> 소방특별조사 운영매뉴얼 「소방시설의 연도별 적용기준」, 소방시설 법령집(2024) 연혁·질의회신으로 확인
            </li>
            <li>
              <span className="cert cert-i">시점추정</span> 도입·폐지 시점 추정 → 결과 '설치(연혁 확인)'
            </li>
            <li>
              <span className="cert cert-u">미검증</span> 연혁본 확인 전 → 결과 '설치(연혁 확인)'
            </li>
          </ul>
          <div className="card-t">한계</div>
          <ul>
            <li>1992.7.28.~2004.5.29.(소방법 시기)은 운영매뉴얼 연도별 적용기준으로 판정(당시 용도분류는 근사 대응). 1992.7.28. 이전은 참고값.</li>
            <li>복합건축물은 구성 용도별로 각각 조회 후 별표4 비고 적용.</li>
            <li>별표6 설치 제외, 설비 수량 산정은 하지 않습니다.</li>
          </ul>
        </div>
      )}
    </>
  );
}
