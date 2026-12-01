import { useMemo, Fragment } from "react";
import { USES, USE_GROUPS, getUse, USE_SHORT } from "../law/uses";
import { mixName, MIX_EXCLUDE } from "../law/mixed";
import { D, getLawSystem } from "../law/sources";
import { tableRef } from "../law/engine";

// ============================================================
// 입력 마법사 — ① (기존) 건축허가일 → ② 대상물 분류(별표2 대분류) → ③ 규모 → ④ 세부 사항
// ============================================================

export const EMPTY = {
  action: "new",
  name: "", // (v2.50.0) 대상명(선택) — 결과 화면·검토서 머리에 표시, 판정에는 쓰지 않음
  date: "",
  grp: "",
  use: "",
  area: "",
  gf: "",
  bf: "0",
  occ: "",
  useArea: "",
  floors: [],
  f: {},
  completed: "",
  extExceptions: {},
};

export function syncFloors(input) {
  const gf = Math.max(0, Math.min(200, parseInt(input.gf, 10) || 0));
  const bf = Math.max(0, Math.min(20, parseInt(input.bf, 10) || 0));
  const prev = new Map((input.floors || []).map((f) => [f.level, f]));
  const list = [];
  for (let i = bf; i >= 1; i--) list.push(prev.get(-i) || { level: -i, area: "", windowless: false });
  for (let i = 1; i <= gf; i++) list.push(prev.get(i) || { level: i, area: "", windowless: false });
  return list;
}

/** 기준일에 따른 대분류 명칭(연혁) */
export function groupLabel(no, label, date) {
  if (!date) return label;
  if (no === "29" && date < "2024-05-17") return "문화재";
  return label;
}

/** 대분류 안의 세부 용도 (짧은 이름) */
const SHORT = USE_SHORT; // (v2.55.0) uses.js로 옮김 — 복합건축물 층별 용도에서도 사용
/** 2012.2.5. 전(노유자 생활시설 구분 도입 전) 명칭 — 당시는 모두 '노유자시설'이지만 2012 부칙 소급 판정을 위해 구분 */
const SHORT_PRE12 = {
  noyu_res: "노인요양·주야간보호 등 (당시 노유자시설)",
  noyu_res2: "아동·장애인 거주시설 등 (당시 노유자시설)",
  noyu: "어린이집·경로당·복지관 등",
};
export const subName = (u, date) => (date && date < D.B12 && SHORT_PRE12[u.id]) || SHORT[u.id] || u.name;
const subUses = (no) => USES.filter((u) => u.no === no);

function Field({ label, hint, children, req }) {
  return (
    <label className="w-field">
      <span className="w-label">
        {label}
        {req && <em className="req">*</em>}
      </span>
      {children}
      {hint && <span className="w-hint">{hint}</span>}
    </label>
  );
}
/** (v2.55.0) 복합건축물 층별 용도 — 여러 개 선택, 둘 이상이면 용도별 면적 */
function MixRow({ mix, onChange }) {
  const list = mix.filter((m) => m && m.use);
  const multi = list.length > 1;
  const add = (id) => id && !list.some((m) => m.use === id) && onChange([...list, { use: id, area: "" }]);
  return (
    <div className="w-ft-mix">
      {list.map((m, j) => (
        <span key={m.use} className="w-mix-chip">
          {mixName(m.use)}
          {multi && (
            <input
              type="number"
              inputMode="decimal"
              value={m.area}
              placeholder="면적㎡"
              aria-label={`${mixName(m.use)} 면적`}
              onChange={(e) => onChange(list.map((x, k) => (k === j ? { ...x, area: e.target.value } : x)))}
            />
          )}
          <button type="button" aria-label={`${mixName(m.use)} 빼기`} onClick={() => onChange(list.filter((_, k) => k !== j))}>
            ×
          </button>
        </span>
      ))}
      <select value="" onChange={(e) => add(e.target.value)} aria-label="층 용도 추가">
        <option value="">{list.length ? "+ 용도 추가" : "용도 선택"}</option>
        {USE_GROUPS.map((gr) => {
          const opts = USES.filter((u) => u.no === gr.no && !MIX_EXCLUDE.has(u.id) && !list.some((m) => m.use === u.id));
          return opts.length ? (
            <optgroup key={gr.no} label={gr.label}>
              {opts.map((u) => (
                <option key={u.id} value={u.id}>
                  {mixName(u.id)}
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
      </select>
    </div>
  );
}

function Check({ checked, onChange, children }) {
  return (
    <label className="w-check">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
const Num = ({ value, onChange, placeholder }) => (
  <input type="number" inputMode="decimal" value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
);

export default function Wizard({ mode, input, setInput, onReset, onTool, errors }) {
  const set = (k, v) => setInput((p) => ({ ...p, [k]: v }));
  const setF = (k, v) => setInput((p) => ({ ...p, f: { ...p.f, [k]: v } }));
  const setLevels = (k, v) =>
    setInput((p) => {
      const next = { ...p, [k]: v };
      return { ...next, floors: syncFloors(next) };
    });
  const setFloor = (i, k, v) => setInput((p) => ({ ...p, floors: p.floors.map((f, j) => (j === i ? { ...f, [k]: v } : f)) }));
  const fillEven = () =>
    setInput((p) => {
      const n = p.floors.length || 1;
      const a = parseFloat(p.area);
      if (!a) return p;
      const each = Math.round((a / n) * 100) / 100;
      return { ...p, floors: p.floors.map((f) => ({ ...f, area: String(each) })) };
    });

  const isExisting = mode === "existing";
  const date = input.date;
  const dateReady = !isExisting || !!date;
  const u = getUse(input.use);
  const g = (...k) => !!u && k.some((kk) => u.g.includes(kk));
  const subs = useMemo(() => (input.grp ? subUses(input.grp) : []), [input.grp]);
  const sys = isExisting && date ? getLawSystem(date) : null;
  const noFloors = g("tunnel", "ugduct", "commonduct");
  const between = (a, b) => isExisting && date >= a && date < b;

  const chooseGroup = (no) => {
    const list = subUses(no);
    setInput((p) => ({ ...p, grp: no, use: list.length ? list[0].id : "", f: {}, occ: "", useArea: "" }));
  };

  // 해당 대상물에서 의미 있는 세부 입력만 표시
  const need = {
    occ:
      (g("culture", "religion", "sports", "retail", "transport", "logistics", "training_lodge", "ugmall") && !g("zoo")) ||
      (g("noyu") && between(D.P01, D.A)),
    stage: g("culture", "religion", "sports") && !g("zoo"),
    cinema: g("cinema"),
    clinic: g("clinic"),
    bars: g("noyu", "mental", "rehab", "nursing"),
    noyuHouse: g("noyu_res") && !g("noyu_elder") && !(isExisting && date && date < D.B12),
    factoryWare: g("factory", "warehouse"),
    rack: g("warehouse"),
    gasTank: g("gas"),
    gasUse: g("lodging", "noyu", "retail", "training", "medical", "culture", "sports", "religion", "transport", "logistics", "funeral", "factory"),
    tunnel: g("tunnel"),
    apt: g("apt"),
    households: g("apt", "row", "multi", "mixed_res"),
    aptMgmtOld: g("apt") && between(D.P92, D.P01),
    carStore: g("aircar") && !g("hangar", "parking") && between(D.P94, D.A),
    cooking: g("lodging") && between(D.B13, D.C),
    unmanned: g("office", "factory", "warehouse", "military", "power") && between(D.A, D.C),
    bigstore: g("bigstore"),
    lithium: g("factory"),
    radwaste: g("hazmat", "warehouse", "factory"),
    useArea: !!u && !g("house", "apt", "row", "multi", "tunnel", "ugduct", "heritage"),
    completed: isExisting && !g("house"),
  };

  return (
    <div className="wizard">
      {!isExisting && (
        <div className="w-name">
          <label>
            <span>
              대상명 <small>(선택)</small>
            </span>
            <input type="text" value={input.name || ""} maxLength={60} placeholder="예: ○○빌딩 신축공사" onChange={(e) => set("name", e.target.value)} />
          </label>
        </div>
      )}
      {isExisting && (
        <section className="w-step">
          <div className="w-step-h">
            <span className="w-no">1</span>건축허가일
          </div>
          <Field label="최초 건축허가(설계허가)일" req hint="건축물대장의 허가일 — 건축허가등 신청일 기준으로 당시 법령을 적용합니다.">
            <input type="date" value={date} onChange={(e) => set("date", e.target.value)} className={errors.date ? "err" : ""} />
          </Field>
          {errors.date && <div className="w-err">{errors.date}</div>}
          {date && (
            <div className="w-era">
              {date < D.P92 ? (
                <span>1992.7.28. 이전은 지원하지 않습니다(참고값만 표시).</span>
              ) : (
                <>
                  <b>{sys ? sys.label.replace(" (현행)", "") : ""}</b>
                  <span>{tableRef(date)}</span>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {dateReady && (
        <section className="w-step">
          <div className="w-step-h">
            <span className="w-no">{isExisting ? 2 : 1}</span>대상물 분류
          </div>
          <select className={`w-big ${errors.use ? "err" : ""}`} value={input.grp} onChange={(e) => chooseGroup(e.target.value)}>
            <option value="">— 별표2 용도 선택 —</option>
            {USE_GROUPS.filter((x) => x.no !== "-").map((x) => (
              <option key={x.no} value={x.no}>
                {x.no}. {groupLabel(x.no, x.label, isExisting ? date : "")}
              </option>
            ))}
            <option value="-">단독주택 (특정소방대상물 아님)</option>
          </select>
          {errors.use && <div className="w-err">{errors.use}</div>}
        </section>
      )}

      {dateReady && input.grp && (
        <section className="w-step">
          <div className="w-step-h">
            <span className="w-no">{isExisting ? 3 : 2}</span>규모
          </div>
          {g("tunnel") ? (
            <Field label="터널 길이(m)" req hint="연결송수관 500m 기준은 설계용역 입찰공고일을 기준일로 봅니다.">
              <Num value={input.f.tunnelLen} onChange={(v) => setF("tunnelLen", v)} />
            </Field>
          ) : noFloors ? (
            <div className="w-hint">지하구는 규모 입력 없이 판정합니다.</div>
          ) : (
            <>
              <div className="w-grid3">
                <Field label="지상 층수" req>
                  <input type="number" value={input.gf} onChange={(e) => setLevels("gf", e.target.value)} className={errors.gf ? "err" : ""} />
                </Field>
                <Field label="지하 층수">
                  <input type="number" value={input.bf} onChange={(e) => setLevels("bf", e.target.value)} />
                </Field>
                <Field label="연면적(㎡)" req>
                  <input type="number" value={input.area} onChange={(e) => set("area", e.target.value)} className={errors.area ? "err" : ""} />
                </Field>
              </div>
              {(errors.gf || errors.area) && <div className="w-err">{errors.gf || errors.area}</div>}
              {input.floors.length > 0 && (
                <div className="w-floors">
                  <div className="w-floors-h">
                    <span>층별 바닥면적</span>
                    <button type="button" className="w-link" onClick={fillEven}>
                      연면적 균등 분할
                    </button>
                  </div>
                  <div className={`w-ft${input.use === "mixed" ? " w-ft-mixed" : ""}`}>
                    <div className="w-ft-row w-ft-head">
                      <span>층</span>
                      <span>바닥면적(㎡)</span>
                      <span>무창층</span>
                    </div>
                    {input.floors.map((fl, i) => (
                      <Fragment key={fl.level}>
                        <div className="w-ft-row">
                          <span>{fl.level < 0 ? `지하 ${-fl.level}` : `${fl.level}층`}</span>
                          <input type="number" value={fl.area} onChange={(e) => setFloor(i, "area", e.target.value)} />
                          <input type="checkbox" checked={!!fl.windowless} disabled={fl.level < 0} onChange={(e) => setFloor(i, "windowless", e.target.checked)} />
                        </div>
                        {input.use === "mixed" && <MixRow mix={fl.mix || []} onChange={(m) => setFloor(i, "mix", m)} />}
                      </Fragment>
                    ))}
                  </div>
                  <div className="w-hint">비워 둔 층은 연면적 범위 안에서 판정합니다. 무창층: 건축법 시행령 기준 개구부 면적 1/30 이하인 지상층.</div>
                  {input.use === "mixed" && (
                    <div className="w-hint w-mix-hint">
                      복합건축물 층별 용도: 층마다 용도를 고르면(여러 개 가능) 복합건축물 전체 기준에 더해 용도별로 그 용도의 층·면적만으로 다시 산정하고, 설비마다 더 강한 기준을 적용합니다(소방시설법 시행령 별표4 비고1). 한 층에 용도가 둘 이상이면 용도별 면적을 넣으십시오 — 비우면 층 전체 면적으로 산정(안전측).
                    </div>
                  )}
                  {onTool && (
                    <button type="button" className="w-tool-link" onClick={() => onTool("windowless")}>
                      🧮 무창층 계산기로 판정하기 — 입력한 층·바닥면적을 그대로 가져가고, 판정 결과를 여기에 반영 →
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {dateReady && input.grp && (
        <section className="w-step">
          <div className="w-step-h">
            <span className="w-no">{isExisting ? 4 : 3}</span>세부 사항
          </div>

          {subs.length > 1 && (
            <div className="w-subs">
              {subs.map((s) => (
                <button key={s.id} type="button" className={input.use === s.id ? "on" : ""} onClick={() => setInput((p) => ({ ...p, use: s.id }))}>
                  {subName(s, isExisting ? date : "")}
                </button>
              ))}
            </div>
          )}
          {input.grp === "9" && isExisting && date && date < D.B12 && (
            <div className="w-note">2012.2.5. 전에는 생활시설·이용시설 구분 없이 모두 「노유자시설」입니다. 실제 시설 종류를 고르면 당시 기준과 2012년 부칙 소급을 함께 판정합니다.</div>
          )}
          {g("row", "multi") && isExisting && date < D.C24 &&<div className="w-note">2024.12.1. 전 허가 연립·다세대주택은 특정소방대상물이 아닙니다(주택용소방시설 대상).</div>}
          {g("house") && <div className="w-note">단독주택은 특정소방대상물이 아니며 주택용소방시설(소화기·단독경보형 감지기) 대상입니다.</div>}

          <div className="w-grid2">
            {need.occ && (
              <div className="w-field">
                <Field label="수용인원(명)" hint="시행령 별표7 산정 — 비우면 면적으로 상한 추정">
                  <Num value={input.occ} onChange={(v) => set("occ", v)} />
                </Field>
                {onTool && (
                  <button type="button" className="w-tool-link" onClick={() => onTool("occ")}>
                    🧮 수용인원 산정 계산기 →
                  </button>
                )}
              </div>
            )}
            {need.useArea && (
              <Field label="이 용도 바닥면적 합계(㎡)" hint="다른 용도와 함께 있는 건물만 입력">
                <Num value={input.useArea} onChange={(v) => set("useArea", v)} />
              </Field>
            )}
            {need.stage && (
              <Field label="무대부 바닥면적(㎡)" hint="없으면 0">
                <Num value={input.f.stageArea} onChange={(v) => setF("stageArea", v)} />
              </Field>
            )}
            {g("animal") && (
              <Field label="기둥·지붕만으로 된 개방 부분(㎡)" hint="외부와 기류가 통하는 부분 — 자동화재탐지설비 연면적 기준에서 제외(2012.2.5.~), 없으면 비움">
                <Num value={input.f.animalOpenArea} onChange={(v) => setF("animalOpenArea", v)} />
              </Field>
            )}
            {need.cinema && (
              <Field label="상영관 바닥면적(㎡)">
                <Num value={input.f.cinemaArea} onChange={(v) => setF("cinemaArea", v)} />
              </Field>
            )}
            {need.factoryWare && (
              <div className="w-span">
                <Field label="특수가연물(지정수량 배수)" hint="없으면 0">
                  <Num value={input.f.combustibleTimes} onChange={(v) => setF("combustibleTimes", v)} />
                </Field>
                {onTool && (
                  <button type="button" className="w-tool-link" onClick={() => onTool("cb")}>
                    🧮 특수가연물 배수 판정기 — 품명별로 계산해 최대 배수를 여기에 반영 →
                  </button>
                )}
              </div>
            )}
            {need.rack && (
              <Field label="랙식 창고 부분(㎡)" hint="천장 10m 초과 랙식, 없으면 0">
                <Num value={input.f.rackArea} onChange={(v) => setF("rackArea", v)} />
              </Field>
            )}
            {need.gasTank && (
              <Field label="지상 노출 탱크 용량(톤)">
                <Num value={input.f.gasTankTon} onChange={(v) => setF("gasTankTon", v)} />
              </Field>
            )}
            {need.households && (
              <Field label={g("mixed_res") ? "주택 세대수" : "세대수"} hint={g("apt") ? "전용구역 100세대 · 의무관리대상 150/300세대(단지 전체)" : "의무관리대상 공동주택 판정(단지 전체 세대수)"}>
                <Num value={input.f.households} onChange={(v) => setF("households", v)} />
              </Field>
            )}
            {need.aptMgmtOld && (
              <>
                <Field label="승강기 설치" hint="공동주택관리령 제7조 의무관리대상 판정(1992~2001 허가 아파트 — 자탐·차고 물분무등)">
                  <select value={input.f.aptElevator || ""} onChange={(e) => setF("aptElevator", e.target.value || undefined)}>
                    <option value="">— 확인 필요 —</option>
                    <option value="yes">있음</option>
                    <option value="no">없음</option>
                  </select>
                </Field>
                <Field label="중앙집중식 난방방식" hint="개별난방이면 '아님'">
                  <select value={input.f.aptCentralHeat || ""} onChange={(e) => setF("aptCentralHeat", e.target.value || undefined)}>
                    <option value="">— 확인 필요 —</option>
                    <option value="yes">중앙집중식</option>
                    <option value="no">아님</option>
                  </select>
                </Field>
              </>
            )}
            {need.carStore && (
              <Field label="자동차 상시 보관 장소 바닥면적(㎡)" hint="자동차검사장·자동차정비공장 — 200㎡ 이상이면 물분무등(1994.7.20.~2004.5.29.)">
                <Num value={input.f.carStoreArea} onChange={(v) => setF("carStoreArea", v)} />
              </Field>
            )}
            {need.completed && (
              <Field label="사용승인일(완공일)" hint="건축물대장 기준 — 부칙 소급·자체점검 시기 판정용">
                <input type="date" value={input.completed || ""} onChange={(e) => set("completed", e.target.value)} />
              </Field>
            )}
          </div>

          <div className="w-checks">
            {need.stage && <Check checked={input.f.stageUG} onChange={(v) => setF("stageUG", v)}>무대부가 지하층·무창층·4층 이상에 있음</Check>}
            {need.cinema && <Check checked={input.f.cinemaUG} onChange={(v) => setF("cinemaUG", v)}>상영관이 지하층·무창층에 있음</Check>}
            {need.clinic && <Check checked={input.f.inpatient} onChange={(v) => setF("inpatient", v)}>입원실 있음</Check>}
            {need.clinic && <Check checked={input.f.dialysis} onChange={(v) => setF("dialysis", v)}>인공신장실 있음</Check>}
            {need.bars && <Check checked={input.f.bars} onChange={(v) => setF("bars", v)}>탈출 방지용 창살 설치(자동 개방 구조 제외)</Check>}
            {need.noyuHouse && <Check checked={input.f.noyuInHouse} onChange={(v) => setF("noyuInHouse", v)}>단독주택·공동주택 안에 설치된 시설</Check>}
            {need.factoryWare && <Check checked={input.f.nonFireproof} onChange={(v) => setF("nonFireproof", v)}>
                지붕 또는 외벽이 불연재료가 아니거나 내화구조가 아님 <small className="muted">(둘 중 하나라도 해당하면 체크 — 법제처 해석 26-0479, 2026.7.14.)</small>
              </Check>}
            {g("factory") && <Check checked={input.f.workers50} onChange={(v) => setF("workers50", v)}>상시 근로자 50명 이상 옥내 작업장</Check>}
            {g("office") && !g("officetel") && (
              <Check checked={input.f.unmannedSub} onChange={(v) => setF("unmannedSub", v)}>
                무인변전소(방재실 등에서 스프링클러·물분무등소화설비 원격 조정) <small>— 옥내소화전설비 제외 판단(2011.7.7.~)</small>
              </Check>
            )}
            {g("religion") && (
              <Check checked={input.f.temple} onChange={(v) => setF("temple", v)}>
                사찰·제실·사당 <small>— 스프링클러설비 제외 판단(2014.10.7.까지)</small>
              </Check>
            )}
            {g("religion") && (
              <Check checked={input.f.woodStructure} onChange={(v) => setF("woodStructure", v)}>
                주요구조부가 목조 <small>— 스프링클러설비 제외 판단(2014.10.8.부터)</small>
              </Check>
            )}
            {g("sports") && (
              <Check checked={input.f.waterPlay} onChange={(v) => setF("waterPlay", v)}>
                물놀이형 시설 <small>— 스프링클러설비 제외 판단(2011.7.7.~)</small>
              </Check>
            )}
            {g("sports") && (
              <Check checked={input.f.noSeatNonComb} onChange={(v) => setF("noSeatNonComb", v)}>
                바닥이 불연재료이고 관람석이 없음 <small>— 스프링클러설비 제외 판단(2022.12.1.~)</small>
              </Check>
            )}
            {g("correction") && !g("military") && (
              <Check checked={input.f.immigLeased} onChange={(v) => setF("immigLeased", v)}>
                「출입국관리법」 보호시설로 임차건물에 있음 <small>— 스프링클러설비 대신 간이스프링클러설비</small>
              </Check>
            )}
            {g("ess") && (
              <Check checked={input.f.ups} onChange={(v) => setF("ups", v)}>
                무정전전원공급장치(UPS) 시설 <small>— 물분무등소화설비 제외 판단(2024.12.31.~)</small>
              </Check>
            )}
            {g("apt") && (
              <Check checked={input.f.aptRemodel} onChange={(v) => setF("aptRemodel", v)}>
                주택 관련 법령에 따른 리모델링(연면적·층높이 변경 없음) <small>— 스프링클러 층수 기준 제외, 사용검사 당시 기준 적용</small>
              </Check>
            )}
            {(parseInt(input.gf, 10) || 0) >= 6 && (
              <Check checked={input.f.useChangeNoSpk} onChange={(v) => setF("useChangeNoSpk", v)}>
                스프링클러설비가 없는 기존 건축물의 용도변경 <small>— 6층 이상 기준 제외(2018.10.8. 소방청 지침, 2020.9.15. 시행령 단서 — 용도별 기준은 그대로)</small>
              </Check>
            )}
            {g("factory", "warehouse") && (
              <Check checked={input.f.nonCombMaterial} onChange={(v) => setF("nonCombMaterial", v)}>
                모래·석재 등 불연재료 {g("factory") ? "공장" : "창고"} <small>— 비상경보설비 제외 판단(창고 2016.7.1.~, 공장 2022.12.1.~)</small>
              </Check>
            )}
            {g("animal") && (
              <Check checked={input.f.animalNoResid} onChange={(v) => setF("animalNoResid", v)}>
                사람이 거주하지 않음 <small>— 비상경보·비상방송설비·비상조명등 제외 판단</small>
              </Check>
            )}
            {g("animal") && (
              <Check checked={input.f.animalNoWall} onChange={(v) => setF("animalNoWall", v)}>
                벽이 없음(개방형 축사 등) <small>— 비상경보·비상방송설비·비상조명등 제외 판단</small>
              </Check>
            )}
            {need.lithium && <Check checked={input.f.lithium} onChange={(v) => setF("lithium", v)}>리튬 1차전지 제조 공장</Check>}
            {need.gasUse && <Check checked={input.f.gasUse} onChange={(v) => setF("gasUse", v)}>가스시설(도시가스·LPG) 사용</Check>}
            {need.apt && <Check checked={input.f.nationalHousingShelter} onChange={(v) => setF("nationalHousingShelter", v)}>국민주택규모 이하 — 지하층이 대피시설 전용</Check>}
            {need.apt && <Check checked={input.f.corridorApt} onChange={(v) => setF("corridorApt", v)}>갓복도형 아파트</Check>}
            {need.cooking && <Check checked={input.f.cooking} onChange={(v) => setF("cooking", v)}>취사 가능(생활숙박시설)</Check>}
            {need.unmanned && <Check checked={input.f.unmanned} onChange={(v) => setF("unmanned", v)}>야간 무인경비시스템으로 관리</Check>}
            {need.bigstore && <Check checked={input.f.bigstoreRestaurant} onChange={(v) => setF("bigstoreRestaurant", v)}>입점 일반음식점 있음(후드·덕트 주방)</Check>}
          </div>

          {!g("house") && (
            <>
              <div className="w-sub-h">안전관리 검토용 (소방안전관리대상물·방염·전용구역)</div>
              <div className="w-grid2">
                {!noFloors && (
                  <Field label="건축물 높이(m)" hint="지상으로부터 높이 — 특급·1급(120m·200m) 판정, 20층 이상이면 입력">
                    <Num value={input.f.height} onChange={(v) => setF("height", v)} />
                  </Field>
                )}
                {!g("house") && (
                  <Field label="가연성 가스 저장·취급량(톤)" hint="1급 1천톤 이상 / 2급 100톤 이상(용도 무관) — 없으면 비워 두기">
                    <Num value={input.f.gasTon} onChange={(v) => setF("gasTon", v)} />
                  </Field>
                )}
                {g("edu_dorm") && (
                  <Field label="합숙소·기숙사 구분" hint="학교 기숙사는 공동주택 기숙사(별표2 교육연구시설에는 합숙소만 있음)">
                    <select value={input.f.eduDormType || ""} onChange={(e) => setF("eduDormType", e.target.value || undefined)}>
                      <option value="">— 선택 —</option>
                      <option value="hapsuk">합숙소(교육연구시설)</option>
                      <option value="dorm">기숙사(학교 기숙사 = 공동주택)</option>
                    </select>
                  </Field>
                )}
                {g("clinic") && (
                  <Field label="의원 종류" hint="방염: 치과의원·한의원은 2024.12.31. 이후 설치·교체분부터">
                    <select value={input.f.clinicType || ""} onChange={(e) => setF("clinicType", e.target.value || undefined)}>
                      <option value="">— 선택 —</option>
                      <option value="clinic">의원</option>
                      <option value="dental">치과의원</option>
                      <option value="oriental">한의원</option>
                    </select>
                  </Field>
                )}
                {g("midwife") && (
                  <Field label="조산원·산후조리원 구분">
                    <select value={input.f.midwifeType || ""} onChange={(e) => setF("midwifeType", e.target.value || undefined)}>
                      <option value="">— 선택 —</option>
                      <option value="midwife">조산원</option>
                      <option value="postnatal">산후조리원</option>
                    </select>
                  </Field>
                )}
                {g("neigh") && !g("clinic", "midwife", "bath") && (
                  <Field label="방염 대상 근린생활시설" hint="해당 없으면 비워 둠">
                    <select value={input.f.neighFlame || ""} onChange={(e) => setF("neighFlame", e.target.value || undefined)}>
                      <option value="">해당 없음</option>
                      <option value="gym">체력단련장</option>
                      <option value="perf">공연장</option>
                      <option value="religion">종교집회장</option>
                    </select>
                  </Field>
                )}
              </div>
              <div className="w-checks">
                <Check checked={input.f.publicOrg} onChange={(v) => setF("publicOrg", v)}>공공기관(「공공기관의 소방안전관리에 관한 규정」 적용)</Check>
                {input.f.publicOrg && <Check checked={input.f.fireBrigade} onChange={(v) => setF("fireBrigade", v)}>소방대가 근무하는 공공기관(종합점검 제외)</Check>}
                <Check checked={input.f.multiUse} onChange={(v) => setF("multiUse", v)}>다중이용업소 영업장 있음</Check>
                {input.f.multiUse && (
                  <Check checked={input.f.multiUseHeavy} onChange={(v) => setF("multiUseHeavy", v)}>
                    단란·유흥주점, 영화상영관·비디오물감상실·복합영상물제공업, 노래연습장, 산후조리업, 고시원, 안마시술소 중 하나(종합점검 2,000㎡ 기준)
                  </Check>
                )}
                {!noFloors && <Check checked={input.f.waterReelOnly} onChange={(v) => setF("waterReelOnly", v)}>물분무등소화설비를 호스릴 방식만 설치</Check>}
                {g("culture", "religion", "sports") && (
                  <Check checked={input.f.outdoorFacility} onChange={(v) => setF("outdoorFacility", v)}>건축물 옥내에 있지 않은 시설(옥외 관람장 등)</Check>
                )}
                {input.use === "culture" && <Check checked={input.f.exhibition} onChange={(v) => setF("exhibition", v)}>전시장(박물관·미술관·전시장 등 — 유도등 제3호)</Check>}
                {g("sports") && <Check checked={input.f.poolOnly} onChange={(v) => setF("poolOnly", v)}>수영장</Check>}
                {g("broadcast") && !g("bstation") && <Check checked={input.f.studio} onChange={(v) => setF("studio", v)}>촬영소</Check>}
                {g("warehouse") && (
                  <Check checked={input.f.nonCombustibleStore} onChange={(v) => setF("nonCombustibleStore", v)}>철강 등 불연성 물품을 저장·취급하는 창고</Check>
                )}
                {!g("house") && (
                  <Check checked={input.f.cityGas} onChange={(v) => setF("cityGas", v)}>가스 제조설비를 갖추고 도시가스사업 허가를 받아야 하는 시설</Check>
                )}
                {g("apt", "row", "multi", "mixed_res") && (
                  <>
                    {!need.aptMgmtOld && (
                      <>
                        <Check checked={input.f.elevator} onChange={(v) => setF("elevator", v)}>승강기 설치(의무관리대상 150세대 기준)</Check>
                        <Check checked={input.f.centralHeat} onChange={(v) => setF("centralHeat", v)}>중앙집중식 난방(지역난방 포함)</Check>
                      </>
                    )}
                    <Check checked={input.f.mmConsent} onChange={(v) => setF("mmConsent", v)}>입주자등 동의로 의무관리대상 전환(공동주택관리법 제2조①2 마목)</Check>
                  </>
                )}
                {(g("apt", "dorm") || (g("edu_dorm") && input.f.eduDormType === "dorm")) && (
                  <Check checked={input.f.laneException} onChange={(v) => setF("laneException", v)}>
                    하나의 대지에 1개 동 + 정차·주차금지 편도 2차선 이상 도로에 직접 접해 도로에서 직접 소방활동 가능(전용구역 제외)
                  </Check>
                )}
              </div>
            </>
          )}

          {!g("house", "tunnel", "ugduct") && (
            <div className="w-more">
              <div className="w-more-h">주차장·전기실 등 해당 시 입력</div>
              <div className="w-more-body">
                <div className="w-grid2">
                  <Field label="건물 내부 차고·주차장 합계(㎡)" hint="지상+지하 합계 — 물분무등소화설비(200㎡ 이상) 판단">
                    <Num value={input.f.parkingInside} onChange={(v) => setF("parkingInside", v)} />
                  </Field>
                  <Field label="그중 지하 차고·주차장(㎡)" hint="2026.3.1. 이후 신청분의 지하 주차장 기준(자동화재탐지·비상경보·연결살수 등) 판단 — 합계에 포함된 면적">
                    <Num value={input.f.ugParking} onChange={(v) => setF("ugParking", v)} />
                  </Field>
                  <Field label="기계식 주차 대수">
                    <Num value={input.f.mechCars} onChange={(v) => setF("mechCars", v)} />
                  </Field>
                  <Field label="옥상 차고·주차장(㎡)">
                    <Num value={input.f.rooftopParking} onChange={(v) => setF("rooftopParking", v)} />
                  </Field>
                  <Field label="전기실·발전실·변전실·전산실(㎡)" hint="하나의 방화구획 안 합산 — 가연성 절연유·가연성 피복 없는 기기·전선만 있는 실, 양압·220V 이하·24시간 상주 주조정실은 빼고 입력">
                    <Num value={input.f.elecRoom} onChange={(v) => setF("elecRoom", v)} />
                  </Field>
                </div>
                <div className="w-checks">
                  <Check checked={input.f.specialStairs} onChange={(v) => setF("specialStairs", v)}>특별피난계단·비상용(피난용) 승강기 승강장 있음</Check>
                  <Check checked={input.f.co2} onChange={(v) => setF("co2", v)}>이산화탄소소화설비 설치(호스릴 제외)</Check>
                  <Check checked={input.f.groupCafeteria} onChange={(v) => setF("groupCafeteria", v)}>집단급식소 있음</Check>
                  <Check checked={input.f.lath} onChange={(v) => setF("lath", v)}>라스(철망) 비내화구조</Check>
                  <Check checked={input.f.leak100A} onChange={(v) => setF("leak100A", v)}>계약전류용량 100A 초과</Check>
                  <Check checked={input.f.roadDirect} onChange={(v) => setF("roadDirect", v)}>지하층이 피난층이고 주출입구가 도로에 접함</Check>
                  {(parseInt(input.f.mechCars, 10) || 0) > 0 && (parseInt(input.f.mechCars, 10) || 0) < 20 && (
                    <Check checked={input.f.mechOpen} onChange={(v) => setF("mechOpen", v)}>기계식 주차시설에 지붕 또는 외벽이 없음 <small>— 연결살수설비 제외 판단</small></Check>
                  )}
                  <Check checked={input.f.staffed24} onChange={(v) => setF("staffed24", v)}>수신기 설치 장소 24시간 근무자 있음</Check>
                  {need.radwaste && (
                    <label className="w-check">
                      <span>방사성폐기물 저장시설</span>
                      <select value={input.f.radwaste ?? ""} onChange={(e) => setF("radwaste", e.target.value || undefined)}>
                        <option value="">해당 없음</option>
                        <option value="withWater">소화수 처리설비 있음</option>
                        <option value="noWater">소화수 처리설비 없음</option>
                      </select>
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="w-actions">
            <span className="w-live">입력하는 즉시 결과에 반영됩니다</span>
            <button type="button" className="w-reset" onClick={onReset}>
              초기화
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
