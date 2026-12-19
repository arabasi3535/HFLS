// (v2.38.33) 현장 확인 — 「새 검사」 옆 「사용 방법」 창, 적힌 단추·기능 이름이 화면에 실제로 있는지
import fs from "fs";
import path from "path";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { FieldHelp } from "./FieldTab";

global.IS_REACT_ACT_ENVIRONMENT = true;
const SRC = fs.readFileSync(path.join(__dirname, "FieldTab.js"), "utf8");

test("사용 방법 — 사진 기록·사진 표시·날짜 넣기·휴대폰 저장·PDF 공유", () => {
  const div = document.createElement("div");
  const root = createRoot(div);
  act(() => root.render(<FieldHelp />));
  const t = div.textContent;
  ["지적사항", "사진", "일시", "이 휴대폰에만 저장", "PDF", "공유하기"].forEach((w) => expect(t).toContain(w));
  expect(div.querySelectorAll("li").length).toBe(6);
  act(() => root.unmount());
});

test("「새 검사」 바로 옆에 「사용 방법」 단추, 안내에 적은 단추 이름은 화면에 있는 이름", () => {
  const home = SRC.slice(SRC.indexOf('<div className="fd-top">'), SRC.indexOf("{help && <FieldHelp />}"));
  expect(home).toContain("+ 새 검사");
  expect(home).toContain("사용 방법");
  const help = SRC.slice(SRC.indexOf("export function FieldHelp"), SRC.indexOf("function Thumb("));
  const names = [...help.matchAll(/「([^」]+)」/g)].map((m) => m[1]);
  expect(names.length).toBeGreaterThan(5);
  const rest = SRC.replace(help, "");
  names.forEach((n) => expect(rest).toContain(n));
});
