/* (v2.38.22) 스타일 이름 정리 — 이름만 바꾸고 모양은 그대로인지, 지운 스타일이 정말 안 쓰이는지 */
import fs from "fs";
import path from "path";

const read = (p) => fs.readFileSync(path.join(__dirname, p), "utf8");
const CSS = read("styles.css").replace(/\/\*[\s\S]*?\*\//g, "");

// 맨 바깥(@media 밖) 규칙만 순서대로: [선택자 목록, 선언 맵]
function topRules(css) {
  const out = [];
  let depth = 0;
  let buf = "";
  let sel = "";
  for (const ch of css) {
    if (ch === "{") {
      if (depth === 0) sel = buf.trim();
      buf = depth === 0 ? "" : buf + ch;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        if (!sel.startsWith("@")) out.push([sel.split(",").map((s) => s.trim()), decls(buf)]);
        buf = "";
      } else buf += ch;
    } else buf += ch;
  }
  return out;
}
function decls(body) {
  const m = {};
  body.split(";").forEach((d) => {
    const i = d.indexOf(":");
    if (i > 0) m[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  });
  return m;
}
const RULES = topRules(CSS);
// 그 선택자에 맨 바깥 규칙이 차례로 주는 선언을 합침(나중 것이 이김)
const merged = (sel) => RULES.filter(([s]) => s.includes(sel)).reduce((a, [, d]) => ({ ...a, ...d }), {});

test("위험물 계산기: 「위험물 기준」 탭과 같은 이름(hz-hits·hz-sub·hz-miss)을 쓰지 않음", () => {
  const calc = read("components/HazmatCalc.js");
  ["hz-hits", "hz-sub", "hz-miss"].forEach((n) => expect(calc).not.toMatch(new RegExp(`"${n}"`)));
  ["hzc-hits", "hzc-sub", "hzc-miss"].forEach((n) => expect(calc).toContain(`"${n}"`));
  const tab = read("components/HazTab.js");
  expect(tab).toContain('className="hz-hits"');
  expect(tab).toContain('className="hz-sub"');
});

test("위험물 계산기: 새 이름의 모양이 예전 이름에 겹쳐 적용되던 모양과 같음", () => {
  expect(merged(".hzc-hits")).toEqual(merged(".hz-hits"));
  ["button", "button:first-child", "button:hover", "span", "em"].forEach((x) => expect(merged(`.hzc-hits ${x}`)).toEqual(merged(`.hz-hits ${x}`)));
  expect(merged(".hzc-miss")).toEqual(merged(".hz-miss"));
  expect(merged(".hzc-sub")).toEqual(merged(".hz-sub"));
  expect(merged(".hzc-sub span")).toEqual(merged(".hz-sub span"));
  expect(merged(".hzc-sub em")).toEqual(merged(".hz-sub em"));
  // 좁은 화면 규칙도 같이 있음
  expect(CSS).toMatch(/\.hzc-hits button \{ grid-template-columns: 1fr 1fr; \}/);
  expect(CSS).toMatch(/\.hzc-hits button em \{ grid-column: 1 \/ -1; \}/);
});

test("위험물 기준 「비고」 줄: 공통 안내 상자(.note) 대신 hz-note — 모양은 같음", () => {
  const tab = read("components/HazTab.js");
  expect(tab).toContain('" hz-note"');
  expect(tab).not.toContain('" note"');
  expect(merged(".hz-note")).toEqual(merged(".note"));
  expect(CSS).toContain(".hz-n.hz-note > .hz-l");
  expect(CSS).not.toContain(".hz-n.note");
});

test("지운 스타일 이름은 화면 코드 어디에도 없음", () => {
  const gone = ["sys-h", "subbox", "floor-table", "rel-edit", "sf-go", "input-panel", "grid2", "grid3", "author-name", "ft-head", "ft-row", "hz-grp", "hz-chip", "hz-goto", "hz-pan-wrap", "kc-res", "cx-sum"];
  const src = [];
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.js$/.test(e.name) && !/\.test\.js$/.test(e.name)) src.push(fs.readFileSync(p, "utf8"));
    });
  walk(__dirname);
  const all = src.join("\n");
  gone.forEach((n) => {
    expect(CSS).not.toMatch(new RegExp(`\\.${n}(?![\\w-])`));
    expect(all).not.toMatch(new RegExp(`(?<![\\w-])${n}(?![\\w-])`));
  });
});

test("겹쳐 있던 정의 하나로: .layout 420px, .rep-actions 줄바꿈 없음", () => {
  expect(RULES.filter(([s]) => s.includes(".layout")).length).toBe(1);
  expect(merged(".layout")["grid-template-columns"]).toBe("420px minmax(0, 1fr)");
  expect(RULES.filter(([s]) => s.includes(".rep-actions")).length).toBe(1);
  expect(merged(".rep-actions")).toEqual({ display: "flex", gap: "8px", "flex-wrap": "nowrap" });
});
