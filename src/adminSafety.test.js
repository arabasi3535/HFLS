// (v2.38.21) 관리자 보안 — 화면 코드에 대체 비밀번호 없음, 「규칙·검증」 탭 숨김·저장된 설정은 판정에 쓰지 않음, 로그인 유지 표
import fs from "fs";
import path from "path";
import { evaluateAt, STATUS } from "./law/engine";

const app = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");

test("관리자 대체 비밀번호: 배포 빌드에서는 빈 값(개발 실행에서만 환경변수로)", () => {
  const line = app.split("\n").find((l) => l.startsWith("const LOCAL_ADMIN_PW"));
  expect(line).toBeTruthy();
  expect(line).toContain('process.env.NODE_ENV === "development"');
  // 따옴표 안 숫자·글자 기본값이 없어야 함(빈 문자열만 허용)
  const literals = (line.match(/"([^"]*)"/g) || []).filter((s) => s !== '"development"');
  expect(literals).toEqual(['""', '""']);
});

test("서버 확인이 안 되면 관리자 모드를 열지 않고 이유를 알림", () => {
  expect(app).toContain("if (LOCAL_ADMIN_PW && pw === LOCAL_ADMIN_PW)");
  expect(app).toContain("서버에 연결되지 않아 관리자 비밀번호를 확인할 수 없습니다");
});

test("「규칙·검증」 탭은 숨김, 숨긴 동안 저장된 설정은 판정에 들어가지 않음(코드는 남겨 둠)", () => {
  expect(app).toContain("const RULES_TAB = false;");
  expect(app).toContain("const activeOv = RULES_TAB && adminMode ? overrides : NO_OV;");
  expect(app).toContain("review(inp, today, activeOv)");
  expect(app).not.toMatch(/review\(inp, today, overrides\)/);
  expect(app).toContain('...(RULES_TAB ? [["rules", "규칙·검증"]] : [])');
  expect(app).not.toMatch(/^\s*\["rules", "규칙·검증"\],/m);
  expect(app).toContain("{RULES_TAB && adminMode && tab === \"rules\" && <RulesTab");
});

test("로그인 유지: 서버 확인 성공 때만 표 보관, 비밀번호는 저장하지 않음", () => {
  expect(app).toContain("saveKeep(r);");
  expect(app).not.toMatch(/saveKeep\(\s*\{?\s*pw/);
  expect(app).not.toMatch(/localStorage\.setItem\([^)]*adminPw/);
  expect(app).toContain("adminTokenCheck(k.token)");
});

test("끈 기준은 설정을 넘겼을 때만 결과에서 빠짐(설정 없으면 기본 판정)", () => {
  const fl = [];
  for (let i = 1; i <= 7; i++) fl.push({ level: i, area: 571, windowless: false });
  const inp = { action: "new", f: {}, use: "office", area: 4000, gf: 7, bf: 0, floors: fl };
  const base = evaluateAt(inp, "2026-12-17", {});
  expect(base.byKey.spk.status).toBe(STATUS.REQ);
  const ids = base.byKey.spk.hits.map((h) => h.id);
  expect(ids.length).toBeGreaterThan(0);
  const ov = {};
  ids.forEach((id) => (ov[id] = { disabled: true }));
  const off = evaluateAt(inp, "2026-12-17", ov);
  expect(off.byKey.spk.hits.map((h) => h.id)).toEqual([]);
  // App은 관리자 모드가 아니면 빈 설정(NO_OV)을 넘기므로 기본 판정 그대로
  expect(evaluateAt(inp, "2026-12-17", {}).byKey.spk.status).toBe(STATUS.REQ);
});
