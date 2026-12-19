/* (v2.38.39) 좁은 화면(폴드 펼침·휴대폰)에서 입력판이 결과 위에 겹쳐 그려지던 문제 재발 막기
 *  원인: v2.38.26의 맨 바깥 규칙 `.layout aside { max-height: … }`가 960px 이하 규칙(max-height: none; overflow: visible)보다 뒤에 있어
 *  좁은 화면에서도 높이가 잘리고, 잘린 내용이 아래 단추·QR 위로 넘쳐 보임
 *  검사: 좁은 화면(max-width) 블록이 max-height를 풀어 준 선택자에, 그 블록보다 뒤의 맨 바깥 규칙이 max-height를 다시 주지 않음 */
import fs from "fs";
import path from "path";

const CSS = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** 맨 바깥 블록 차례대로: { at, sel, body } (at = @media 머리말이면 그 문자열) */
function blocks(css) {
  const out = [];
  let depth = 0;
  let head = "";
  let body = "";
  for (const ch of css) {
    if (ch === "{") {
      if (depth === 0) {
        out.push({ head: head.trim(), start: true });
        head = "";
        body = "";
      } else body += ch;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) out[out.length - 1].body = body;
      else body += ch;
    } else if (depth === 0) head += ch;
    else body += ch;
  }
  return out.map((b) => ({ head: b.head, body: b.body || "" }));
}
/** 블록 안 규칙들: [선택자 목록, 선언 문자열] */
const rules = (body) => [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].split(",").map((x) => x.trim()), m[2]]);

test("좁은 화면에서 높이 제한을 푼 고정 칸에, 뒤에서 높이 제한을 다시 주는 맨 바깥 규칙이 없음", () => {
  const bs = blocks(CSS);
  const bad = [];
  bs.forEach((b, i) => {
    if (!/^@media[^{]*max-width/.test(b.head)) return;
    rules(b.body)
      .filter(([, d]) => /max-height:\s*none/.test(d))
      .forEach(([sels]) =>
        sels.forEach((sel) => {
          bs.slice(i + 1).forEach((later) => {
            if (later.head.startsWith("@")) return;
            const ls = later.head.split(",").map((x) => x.trim());
            if (ls.includes(sel) && /max-height\s*:/.test(later.body)) bad.push(`${sel} (${b.head})`);
          });
        })
      );
  });
  expect(bad).toEqual([]);
});

test("입력판(.layout aside) 높이 제한은 넓은 화면(961px 이상)에서만", () => {
  const bs = blocks(CSS);
  const wide = bs.filter((b) => /min-width:\s*961px/.test(b.head) && /\.layout aside[^{]*\{[^}]*max-height/.test(b.body));
  expect(wide.length).toBe(1);
  const narrow = bs.find((b) => /max-width:\s*960px/.test(b.head) && /\.layout aside/.test(b.body));
  expect(narrow.body).toMatch(/max-height:\s*none/);
});
