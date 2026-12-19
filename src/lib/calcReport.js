// (v2.38.43) 보조 계산기 결과서 내용 — 계산기 화면과 같은 계산 함수의 결과를 결과서 모양(src/lib/calcPdf.js)으로 옮김
//  · 근거·기준 문구는 각 계산기 화면의 「판정 기준」에 이미 있는 것만 씀(새로 지어내지 않음)
//  · 결과가 아직 없으면 null — 「미리보기·PDF 저장·공유하기」 단추가 눌리지 않음
import { windowlessFloor, occupancy } from "../law/tools";
import { cbTotal, cbFmt, cbPile } from "../law/combustible";
import { HZ_CLASSES, hzTotal, hzFmt, hzSub } from "../law/hazmat";
import { judgeAll, academyOcc, AC_KINDS } from "../law/academy";

const fmt = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? "—" : Number(x).toLocaleString("ko-KR", { maximumFractionDigits: d }));
const lvName = (l) => (l < 0 ? `지하 ${-l}층` : `지상 ${l}층`);
const DISCLAIM = "이 결과서는 입력값으로 계산한 업무 참고 자료입니다. 현장 확인·설계도서·법령 원문과 대조한 뒤 사용하십시오.";

// ---------------- 무창층 판정 ----------------
export function windowlessReport(st) {
  const floors = st && st.floors && st.floors.length ? st.floors : [];
  const rs = floors.map((fl) => ({ fl, ...windowlessFloor(fl) })).filter((r) => r.fl.level > 0 && r.limit !== null);
  if (!rs.length) return null;
  const wl = rs.filter((r) => r.status === "무창층");
  const rows = rs.map((r) => [lvName(r.fl.level), `${fmt(r.area)}㎡`, `${fmt(r.sum)}㎡`, `${fmt(r.limit)}㎡`, `${fmt(r.ratio * 100, 2)}%`, r.noInput ? "개구부 미입력" : r.status]);
  const steps = rs.map(
    (r) =>
      `${lvName(r.fl.level)}: 유효 개구부 ${fmt(r.sum)}㎡ ${r.status === "무창층" ? "≤" : ">"} 바닥면적 ${fmt(r.area)}㎡ × 1/30 = ${fmt(r.limit)}㎡ → ${r.status}${r.status === "무창층" ? ` (유창층이 되려면 개구부 ${fmt(r.need)}㎡를 넘게 더 필요)` : ""}`
  );
  const ops = [];
  rs.forEach((r) => {
    const lv = lvName(r.fl.level);
    [...r.doors.map((x) => ["문", x]), ...r.windows.map((x) => ["창문", x])].forEach(([k, x]) => {
      if (x.empty) return;
      ops.push([lv, k, `${x.w || "—"} × ${x.h || "—"}m × ${x.cnt || 1}개`, `${fmt(x.area)}㎡`, x.counted ? "인정" : `제외 — ${x.reason}`]);
    });
    if (r.direct > 0) ops.push([lv, "면적 직접 입력", (r.fl.areas || []).filter((v) => v && v !== "0").join(" + "), `${fmt(r.direct)}㎡`, "인정"]);
  });
  return {
    kind: "무창층 판정",
    title: "무창층 판정 결과서",
    sub: "소방시설 설치 및 관리에 관한 법률 시행령 제2조제1호 — 개구부 면적 합계가 바닥면적의 1/30 이하인 지상층",
    result: { label: "판정 결과", value: wl.length ? `무창층 ${wl.length}개 층` : "무창층 없음", tone: wl.length ? "bad" : "ok", note: wl.length ? `${wl.map((r) => lvName(r.fl.level)).join(", ")} — 무창층` : `판정한 ${rs.length}개 층 모두 유창층` },
    kpis: [
      ["판정 층수", `${rs.length}개 층`],
      ["무창층", `${wl.length}개 층`],
      ["유창층", `${rs.length - wl.length}개 층`],
      ["판정 기준", "바닥면적 × 1/30"],
    ],
    blocks: [
      { h: "층별 판정", table: { head: ["층", "바닥면적", "유효 개구부", "기준(1/30)", "개구부 비율", "판정"], w: [1, 1.1, 1.1, 1.1, 1, 1.1], rows } },
      ops.length ? { h: "개구부 내역", table: { head: ["층", "구분", "치수·수량", "면적", "인정 여부"], w: [0.9, 0.9, 1.6, 0.8, 1.8], rows: ops } } : null,
      { h: "산정 내역", steps },
      {
        h: "개구부 인정 요건(시행령 제2조제1호 가~마목)",
        list: [
          "가. 지름 50cm 이상의 원이 내접할 수 있을 것(가로·세로 중 하나라도 0.5m 미만이면 제외)",
          "나. 바닥면에서 개구부 밑부분까지 1.2m 이내",
          "다. 도로 또는 차량이 진입할 수 있는 빈터를 향할 것",
          "라. 창살 그 밖의 장애물이 없을 것",
          "마. 내부 또는 외부에서 쉽게 파괴·개방할 수 있을 것(일반유리 6mm 이하, 강화유리 5mm 이하 등)",
        ],
      },
    ],
    basis: ["소방시설 설치 및 관리에 관한 법률 시행령 제2조제1호(무창층 정의)", "「무창층 기준해석에 대한 업무처리 지침」(앱 수록 자료)", "바닥면적: 건축법 시행령 제119조제1항제3호"],
    warn: DISCLAIM,
  };
}

// ---------------- 수용인원 산정 ----------------
const OCC_LABEL = { staff: "종사자 수", beds1: "1인용 침대", beds2: "2인용 침대", nobedArea: "온돌 객실 바닥면적", area: "해당 용도 바닥면적 합계", excl: "제외 면적(복도·계단·화장실)", seatArea: "관람석(의자 설치) 부분 면적", fixedSeats: "고정식 의자", benchWidth: "긴 의자 정면너비 합계" };
const OCC_UNIT = { staff: "명", beds1: "개", beds2: "개", nobedArea: "㎡", area: "㎡", excl: "㎡", seatArea: "㎡", fixedSeats: "석", benchWidth: "m" };
export function occReport(st) {
  const v = { type: "", ...(st || {}) };
  const r = occupancy(v);
  if (!r.ok) return null;
  const keys = r.t.id === "bed" ? ["staff", "beds1", "beds2", "nobedArea"] : r.t.id === "nobed" ? ["staff", "area", "excl"] : r.t.id === "hall" ? ["area", "excl", "seatArea", "fixedSeats", "benchWidth"] : ["area", "excl"];
  const kv = [["산정 구분", `${r.t.no} ${r.t.label}`], ...keys.filter((k) => v[k] !== undefined && v[k] !== "").map((k) => [OCC_LABEL[k], `${fmt(v[k])}${OCC_UNIT[k]}`])];
  return {
    kind: "수용인원 산정",
    title: "수용인원 산정 결과서",
    sub: `소방시설 설치 및 관리에 관한 법률 시행령 제17조 [별표7] ${r.t.no} — ${r.t.label}`,
    result: { label: "수용인원", value: r.result.toLocaleString("ko-KR"), unit: "명", tone: "", note: `계산값 ${fmt(r.raw)} → 소수점 이하 반올림(별표7 비고2)` },
    kpis: [
      ["산정 구분", r.t.no],
      r.net !== undefined ? ["산정 바닥면적", `${fmt(r.net)}㎡`] : null,
      r.t.div ? ["나누는 면적", `${r.t.div}㎡`] : null,
      ["계산값", fmt(r.raw)],
    ],
    blocks: [{ h: "입력 내용", kv }, { h: "산정 내역", steps: [...r.steps, `소수점 이하 반올림 → ${r.result.toLocaleString("ko-KR")}명`] }],
    basis: [
      "소방시설 설치 및 관리에 관한 법률 시행령 제17조 [별표7] 수용인원의 산정 방법",
      "비고1: 복도(준불연재료 이상으로 바닥에서 천장까지 벽으로 구획한 것)·계단·화장실 바닥면적 제외",
      "비고2: 계산 결과 소수점 이하는 반올림",
      ...(r.t.id === "hall" ? ["관람석 고정식 의자 부분은 의자 수, 긴 의자는 정면너비 ÷ 0.45m — 법제처 법령해석(별표7 제2호나목)"] : []),
    ],
    warn: DISCLAIM,
  };
}

// ---------------- 특수가연물 배수 판정 ----------------
const USE_NAME = { factory: "공장", warehouse: "창고시설", other: "그 밖의 용도" };
export function cbReport(st) {
  const s = st || {};
  if (!s.use) return null;
  const rows = s.rows || [];
  const t = cbTotal(rows, { use: s.use, roofNC: !!s.roofNC });
  if (t.level === "none") return null;
  const items = t.rows.map((r, i) => (r.ok ? [r.it.name, `${cbFmt(r.it.q)}${r.unitLabel} 이상`, r.detail ? `세부 계산 ${r.detail}` : `${cbFmt(r.base)}${r.unitLabel}`, `${cbFmt(r.times)}배`, r.times >= 1 ? "해당" : "미만"] : null)).filter(Boolean);
  const over = t.level === "over";
  const lvText = { over: "특수가연물 해당", under: "특수가연물 해당 없음", hold: "판정 보류" }[t.level];
  const coal = t.rows.some((r) => r.ok && r.it.id === "coal" && r.times >= 1);
  const other = t.rows.some((r) => r.ok && r.it.id !== "coal" && r.times >= 1);
  const pile = [];
  if (over) {
    if (other) pile.push(`높이 ${cbPile(false, !!s.spray).h}m 이하, 쌓는 부분 바닥면적 ${cbPile(false, !!s.spray).a}㎡ 이하${s.spray ? "(살수설비·대형수동식소화기 설치)" : ""}`);
    if (coal) pile.push(`석탄·목탄류: 높이 ${cbPile(true, !!s.spray).h}m 이하, 바닥면적 ${cbPile(true, !!s.spray).a}㎡ 이하(발전용 저장은 제외)`);
    pile.push("품명별로 구분해 쌓기 · 쌓는 부분 사이 간격: 실내 1.2m 또는 쌓는 높이의 1/2 중 큰 값 이상, 실외 3m 또는 쌓는 높이 중 큰 값 이상");
    pile.push("실외: 대지경계선·도로·인접 건축물과 6m 이상(쌓는 높이보다 0.9m 이상 높은 내화구조 벽체를 설치하면 제외)");
    pile.push("표지: 품명·최대저장수량(배수)·단위부피당 질량·관리책임자·연락처·화기엄금 — 0.3m × 0.6m 이상");
  }
  return {
    kind: "특수가연물 배수 판정",
    title: "특수가연물 배수 판정 결과서",
    sub: `화재의 예방 및 안전관리에 관한 법률 시행령 제19조 [별표2] · 용도: ${USE_NAME[s.use]}${s.roofNC ? " (지붕·외벽 불연재료 아님 또는 내화구조 아님)" : ""}`,
    result: { label: "품명별 최대 배수", value: cbFmt(t.max), unit: "배", tone: over ? "bad" : t.level === "under" ? "ok" : "warn", note: `${lvText}${t.top && t.max > 0 ? ` — 최대 품명: ${t.top.it.name}` : ""}` },
    kpis: [
      ["판정", lvText],
      ["입력 품명", `${items.length}개`],
      ["참고 — 배수 합계", `${cbFmt(t.sum)}배`],
      t.isFW ? ["다음 기준", t.near.length ? `${cbFmt(t.near[0].at)}배` : "—"] : null,
    ],
    blocks: [
      { h: "품명별 배수", table: { head: ["품명", "별표2 기준 수량", "저장·취급량", "배수", "판정"], w: [1.4, 1.1, 1.7, 0.8, 0.7], rows: items, foot: "별표2는 품명별 수량 기준이며 합산 규정이 없어 품명별 배수로 판정함(합계는 참고)" } },
      { h: "산정 내역", steps: t.rows.filter((r) => r.ok).map((r) => `${r.it.name}: ${r.text}`) },
      t.isFW
        ? { h: `${USE_NAME[s.use]} — 배수에 따른 소방시설 기준`, table: { head: ["기준 배수", "내용", "근거"], w: [0.7, 2, 1.6], rows: t.hits.length ? t.hits.map((h) => [`${cbFmt(h.at)}배 이상`, h.t, h.src]) : [["—", "500배 미만 — 배수에 따라 추가되는 소방시설 기준 없음", "소방시설법 시행령 별표4"]] } }
        : null,
      over ? { h: "쌓아 저장하는 기준(화재예방법 시행령 별표3 제1호)", list: pile } : null,
    ],
    basis: [
      "화재의 예방 및 안전관리에 관한 법률 시행령 제19조제1항 [별표2] 특수가연물",
      "화재의 예방 및 안전관리에 관한 법률 시행령 [별표3] 특수가연물의 저장 및 취급 기준",
      ...(t.isFW ? ["소방시설 설치 및 관리에 관한 법률 시행령 [별표4]·제7조제1항제9호(공장·창고시설 배수 기준)"] : []),
      "가연성 고체류·가연성 액체류·고무류·플라스틱류 등은 별표2 비고의 정의를 MSDS로 확인",
    ],
    warn: t.level === "hold" ? "품명을 고른 행 중 수량이 빠진 행이 있어 판정을 보류했습니다. " + DISCLAIM : DISCLAIM,
  };
}

// ---------------- 위험물 지정수량 배수 판정 ----------------
export function hzReport(st) {
  const rows = (st && st.rows) || [];
  const t = hzTotal(rows.map((r) => ({ ...r })));
  if (t.level === "none") return null;
  const name = (r, i) => (rows[i].sub ? hzSub(rows[i].sub).name : `${HZ_CLASSES[r.it.cls].split(" ")[0]} ${r.it.name}`);
  const items = t.rows.map((r, i) => (r.ok && !r.excluded ? [name(r, i), `${Number(r.q).toLocaleString("ko-KR")}${r.it.u}`, `${hzFmt(r.qty)}${r.it.u}`, `${hzFmt(r.ratio)}배`] : null)).filter(Boolean);
  const LV = {
    over: ["지정수량 이상", "bad", "제조소등(제조소·저장소·취급소)이 아닌 장소에서 저장·취급할 수 없으며 제조소등 설치허가 대상(위험물안전관리법 제5조제1항·제6조)"],
    small: ["지정수량 미만(1/5 이상)", "warn", "시·도 조례의 소량위험물 기준 적용 대상 — 관할 조례로 확인(법 제4조)"],
    under: ["지정수량 1/5 미만", "ok", "소량위험물 기준 적용 범위는 관할 시·도 조례로 확인(법 제4조)"],
    hold: ["판정 보류", "warn", "품명을 고른 행 중 수량(또는 종·비중)이 빠진 행이 있어 지정수량 미만 여부를 확정할 수 없음"],
  };
  const [lt, tone, note] = LV[t.level];
  return {
    kind: "위험물 지정수량 배수 판정",
    title: "위험물 지정수량 배수 판정 결과서",
    sub: "위험물안전관리법 시행령 제3조 [별표1] · 법 제5조제5항(배수 합산)",
    result: { label: "지정수량 배수 합계", value: hzFmt(t.sum), unit: "배", tone, note: `${lt} — ${note}` },
    kpis: [
      ["판정", lt],
      ["합산 품목", `${items.length}개`],
      ["소량위험물 하한", "지정수량 1/5(0.2배)"],
      t.pending ? ["합계에서 빠진 행", `${t.pending}개`] : null,
    ],
    blocks: [
      { h: "품목별 배수", table: { head: ["물질·품명", "지정수량", "저장·취급량", "배수"], w: [2.2, 0.9, 1, 0.8], rows: [...items, ["합계", "", "", `${hzFmt(t.sum)}배`]], strong: [items.length] } },
      {
        h: "산정 내역",
        steps: t.rows
          .map((r, i) => (r.ok && !r.excluded ? `${name(r, i)}: ${r.pal ? `[팔레트] ${r.pal.text}${r.conv ? ` → ${r.conv}` : ""} → ` : r.conv ? `${r.conv} → ` : ""}${hzFmt(r.qty)}${r.it.u} ÷ ${Number(r.q).toLocaleString("ko-KR")}${r.it.u} = ${hzFmt(r.ratio)}배` : null))
          .filter(Boolean)
          .concat([`합계 ${hzFmt(t.sum)}배 → ${lt}`]),
      },
    ],
    basis: [
      "위험물안전관리법 시행령 제3조 [별표1] 위험물 및 지정수량 — 제4류는 리터, 그 밖의 유별은 킬로그램",
      "위험물안전관리법 제5조제5항 — 둘 이상의 위험물은 각 수량 ÷ 지정수량의 합계가 1 이상이면 지정수량 이상",
      "위험물안전관리법 제4조 — 지정수량 미만 위험물은 시·도 조례로 정함",
      "혼합물·제품은 MSDS의 인화점·시험결과로 확인하고, 어려우면 시험기관 시험 결과(별표1 비고)를 따름",
    ],
    warn: DISCLAIM,
  };
}

// ---------------- 학원 다중이용업소 판단 ----------------
export function academyReport(st) {
  const floors = st && st.floors && st.floors.length ? st.floors : null;
  if (!floors) return null;
  const res = judgeAll(floors).filter((r) => r.ok);
  if (!res.length) return null;
  const hit = res.filter((r) => r.status === "대상");
  const kindName = (k) => (AC_KINDS.find((x) => x.id === k) || {}).label || k;
  const units = [];
  floors.forEach((f) =>
    f.units.forEach((u) => {
      const o = u.kind === "academy" ? academyOcc(u) : null;
      units.push([f.name || "—", kindName(u.kind), u.name || "—", u.area !== "" && u.area !== undefined ? `${fmt(u.area)}㎡` : "—", o && o.ok ? `${o.result}명` : "—", [f.fireFloor ? "층간" : "", u.sep ? "영업장" : ""].filter(Boolean).join("·") || "없음"]);
    })
  );
  const steps = [];
  res.forEach((r) => {
    steps.push(`${r.name}(${r.floor}): ${r.steps.join(" / ")} — ${r.text} → ${r.status === "대상" ? `다중이용업소(${r.basis})` : "해당 없음"}`);
  });
  return {
    kind: "학원 다중이용업소 판단",
    title: "학원 다중이용업소 판단 결과서",
    sub: "다중이용업소의 안전관리에 관한 특별법 시행령 제2조제3호",
    result: { label: "판단 결과", value: hit.length ? `다중이용업소 ${hit.length}곳` : "해당 없음", tone: hit.length ? "bad" : "ok", note: hit.length ? hit.map((r) => `${r.name}(${r.basis})`).join(", ") : `판단한 학원 ${res.length}곳 모두 다중이용업소 해당 없음` },
    kpis: [
      ["판단한 학원", `${res.length}곳`],
      ["다중이용업소", `${hit.length}곳`],
      ["수용인원 산정", "바닥면적 ÷ 1.9㎡"],
      ["층 수", `${floors.length}개 층`],
    ],
    blocks: [
      { h: "입력한 업소", table: { head: ["층", "구분", "명칭", "바닥면적", "수용인원", "방화구획"], w: [0.8, 1.3, 1.2, 0.9, 0.8, 0.9], rows: units } },
      { h: "학원별 판단", table: { head: ["학원", "층", "수용인원", "판단", "근거"], w: [1.4, 0.8, 0.8, 1.1, 1], rows: res.map((r) => [r.name, r.floor || "—", `${r.n}명`, r.status === "대상" ? "다중이용업소" : "해당 없음", r.basis || "—"]) } },
      { h: "판단 과정", steps },
      { h: "참고", list: [...new Set(res.flatMap((r) => r.notes))] },
    ],
    basis: [
      "다중이용업소의 안전관리에 관한 특별법 시행령 제2조제3호 가목(수용인원 300명 이상)·나목(100명 이상 300명 미만 + 기숙사·다른 학원 합산 300명 이상·다른 다중이용업)",
      "나목 단서: 학원 부분과 다른 용도 부분이 건축법 시행령 제46조 방화구획으로 나누어진 경우 제외(운영권자가 같은 학원은 합산)",
      "수용인원: 소방시설법 시행령 [별표7] 제2호가목(바닥면적 합계 ÷ 1.9㎡, 복도·계단·화장실 제외, 소수점 이하 반올림)",
      "「학원 소방시설 적합여부 관련 업무연찬」(앱 수록 자료)",
    ],
    warn: DISCLAIM,
  };
}

// ---------------- 소화펌프 용량 산정(스프링클러) ----------------
// v = PumpCalc 화면에서 이미 계산한 값(같은 숫자를 그대로 옮김)
export function pumpReport(v) {
  if (!v || !(parseFloat(v.dischargeHead) > 0) || !(v.maxHeadCount > 0) || v.blocked) return null;
  const f3 = (x) => Number(x).toFixed(3);
  const pipe = (t) => (t === "A" ? "일반강관(표 A)" : "압력배관(표 B)");
  const segs = v.segResults.map((r, i) => [
    `구간 ${i + 1}`,
    pipe(r.seg.pipeType),
    `${r.seg.headCount}개`,
    `φ${r.seg.diameter}`,
    `${f3(r.pipeLen)}m`,
    `${f3(r.fittingEqLen)}m`,
    r.tableVal != null ? `${r.tableVal}` : "—",
    r.frictionLoss != null ? `${f3(r.frictionLoss)}m` : "계산불가",
  ]);
  const fits = [];
  v.segResults.forEach((r, i) =>
    (r.seg.fittings || []).forEach((q, k) => {
      const n = parseFloat(q) || 0;
      if (n > 0) fits.push([`구간 ${i + 1} (φ${r.seg.diameter})`, v.fittingNames[k] || `부속 ${k + 1}`, `${n}개`, `${f3(v.eqLen(r.seg.diameter, k))}m`, `${f3(n * v.eqLen(r.seg.diameter, k))}m`]);
    })
  );
  const suction = v.suctionMode === "mmhg" ? `연성계 ${fmt(v.suctionMmhg, 1)}mmHg × 0.01360 = ${f3(v.suctionHead)}m` : `${f3(v.suctionHead)}m (직접 입력)`;
  const Q = v.flowRate / 1000;
  const steps = [
    `H₁ = 토출 실양정 ${f3(parseFloat(v.dischargeHead))}m + 흡입 실양정 ${f3(v.suctionHead)}m = ${f3(v.H1)}m`,
    ...v.segResults.map((r, i) => `구간 ${i + 1}: 등가길이 (배관 ${f3(r.pipeLen)} + 부속 ${f3(r.fittingEqLen)}) = ${f3(r.totalEqLen)}m → ${f3(r.totalEqLen)} ÷ 100 × ${r.tableVal} = ${f3(r.frictionLoss)}m`),
    `H₂ = Σ 구간별 마찰손실 = ${f3(v.H2)}m`,
    `H = H₁ + H₂ + 10 = ${f3(v.H1)} + ${f3(v.H2)} + 10.000 = ${v.H_total.toFixed(2)}m [식 1-3-3]`,
    `Q = 최대 헤드 개수 ${v.maxHeadCount}개 × 80Lpm = ${v.flowRate}Lpm (${Q.toFixed(4)}m³/min)`,
    v.powerOk ? `P = 0.163 × ${Q.toFixed(4)} × ${v.H_total.toFixed(2)} ÷ ${v.eta.toFixed(2)} × ${v.K.toFixed(2)} = ${v.motorPower.toFixed(2)}kW` : "전동기 출력: 펌프 효율 η(0 초과 1 이하)·전달계수 K를 확인하십시오",
    `수원 = ${v.flowRate}Lpm × ${v.runMin}min = ${v.waterVolL.toLocaleString("ko-KR")}L = ${v.waterVolM3.toFixed(2)}m³`,
    ...(v.useRoofTank ? [`옥상수조 = ${v.waterVolM3.toFixed(2)}m³ ÷ 3 = ${v.roofTankM3.toFixed(2)}m³ → 합계 ${(v.waterVolM3 + v.roofTankM3).toFixed(2)}m³`] : []),
  ];
  return {
    kind: "소화펌프 용량 산정",
    title: "스프링클러 소화펌프 용량 산정서",
    sub: "NFPC 103 · NFTC 103 스프링클러설비 — 표 1-3-8(A/B) 배관 마찰손실수두 · 표 1-3-9 관부속 등가길이",
    result: { label: "펌프 최소 양정 H", value: v.H_total.toFixed(2), unit: "m", tone: "", note: `토출량 ${v.flowRate}Lpm${v.powerOk ? ` · 전동기 출력 ${v.motorPower.toFixed(2)}kW` : ""} · 주수원 ${v.waterVolM3.toFixed(2)}m³` },
    kpis: [
      ["토출량 Q", `${v.flowRate}Lpm`],
      ["전동기 출력 P", v.powerOk ? `${v.motorPower.toFixed(2)}kW` : "—"],
      ["주수원", `${v.waterVolM3.toFixed(2)}m³`],
      ["옥상수조", v.useRoofTank ? `${v.roofTankM3.toFixed(2)}m³` : "미포함"],
    ],
    blocks: [
      {
        h: "입력 조건",
        kv: [
          ["토출 실양정", `${f3(parseFloat(v.dischargeHead))}m (펌프 중심 → 최상층 헤드 수직거리)`],
          ["흡입 실양정", suction],
          ["펌프 효율 η · 전달계수 K", `${v.etaOk ? v.eta.toFixed(2) : "—"} · ${v.K > 0 ? v.K.toFixed(2) : "—"}`],
          ["방사 시간", `${v.runMin}분 (고층건축물 NFTC 604 — 29층 이하 20분 · 30~49층 40분 · 50층 이상 60분)`],
          ["옥상수조", v.useRoofTank ? "포함 — 유효수량 외 1/3 이상" : "포함 안 함"],
        ],
      },
      { h: "배관 구간별 마찰손실(H₂)", table: { head: ["구간", "배관", "헤드", "관경(mm)", "배관 길이", "부속 등가길이", "100m당 손실(m)", "마찰손실"], w: [0.7, 1.5, 0.6, 0.8, 0.9, 1, 0.9, 0.9], rows: [...segs, ["합계 H₂", "", "", "", "", "", "", `${f3(v.H2)}m`]], strong: [segs.length] } },
      fits.length ? { h: "관부속 등가길이(표 1-3-9)", table: { head: ["구간", "관부속", "수량", "1개 등가길이", "합계"], w: [1.2, 1.2, 0.6, 0.9, 0.9], rows: fits } } : null,
      { h: "산정 내역", steps },
    ],
    basis: [
      "NFPC 103 · NFTC 103 스프링클러설비 — H = H₁ + H₂ + 10 [식 1-3-3]",
      "배관 100m당 마찰손실수두: NFTC 103 표 1-3-8(A) 일반강관(JIS G 3452) · (B) 압력배관(JIS G 3454 Sch.40)",
      "관부속 등가길이: NFTC 103 표 1-3-9",
      "펌프 토출량: 헤드 1개당 80Lpm × 가장 많은 헤드 개수 구간",
      "수원·옥상수조: NFPC 103 제4조(옥상수조 — 유효수량 외 유효수량의 1/3 이상), 방사 시간은 고층건축물 NFTC 604",
    ],
    warn: "소방설비기사 실기 대비·실무 참고용 계산입니다. " + DISCLAIM,
  };
}
