// (v2.38.40) 공통 클래스 이름 겹침 방지 — 소화펌프 계산기 H₁ 값이 .lg(범례 네모 10×10px)를 받아 잘렸던 문제
// 크기를 고정하는 공통 클래스(.lg)는 정해진 곳(검토서 범례 lg-*)에서만 쓰여야 함
const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "components");
const files = fs.readdirSync(dir).filter((f) => /\.js$/.test(f) && !/\.test\.js$/.test(f));

test("styles.css의 .lg는 범례 네모(고정 크기)", () => {
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  expect(css).toMatch(/\n\.lg \{[^}]*width: 10px[^}]*height: 10px/);
});

test("lg 클래스는 범례(lg-base·lg-retro·lg-strong·lg-hist)와 함께만 쓴다", () => {
  const bad = [];
  files.forEach((f) => {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    for (const m of src.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
      const toks = (m[1] || m[2] || "").split(/\s+/);
      if (toks.includes("lg") && !toks.some((t) => /^lg-(base|retro|strong|hist)$/.test(t))) bad.push(`${f}: ${m[0]}`);
    }
  });
  expect(bad).toEqual([]);
});
