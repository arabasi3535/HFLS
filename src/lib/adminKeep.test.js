// (v2.38.21) 관리자 로그인 유지 표 — 기기 보관(lib/adminKeep)과 서버 서명 확인(api/_redis)
import { KEEP_KEY, loadKeep, saveKeep, clearKeep } from "./adminKeep";

const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};

test("기기 보관: 저장·불러오기·지우기, 만료되면 없음", () => {
  const st = mem();
  const now = 1_800_000_000_000;
  expect(loadKeep(st, now)).toBeNull();
  saveKeep({ token: "at1.1800000100000.abcdefghijklmnopqrstuv", exp: 1_800_000_100_000 }, st);
  expect(loadKeep(st, now)).toEqual({ token: "at1.1800000100000.abcdefghijklmnopqrstuv", exp: 1_800_000_100_000 });
  expect(loadKeep(st, 1_800_000_100_001)).toBeNull(); // 만료
  clearKeep(st);
  expect(st.getItem(KEEP_KEY)).toBeNull();
});

test("기기 보관: 표 모양이 아니면 무시(비밀번호 같은 값은 쓰지 않음)", () => {
  const st = mem();
  st.setItem(KEEP_KEY, JSON.stringify({ token: "plain-password", exp: 9e15 }));
  expect(loadKeep(st, 0)).toBeNull();
  st.setItem(KEEP_KEY, "{망가진");
  expect(loadKeep(st, 0)).toBeNull();
});

describe("서버 표", () => {
  const OLD = process.env.ADMIN_PW;
  afterEach(() => {
    process.env.ADMIN_PW = OLD;
    jest.resetModules();
  });
  const load = () => {
    jest.resetModules();
    return require("../../api/_redis");
  };

  test("서명 맞는 표는 관리자 헤더로 인정, 비밀번호를 바꾸면 무효", () => {
    process.env.ADMIN_PW = "pw-a";
    const r = load();
    const now = Date.now();
    const { token, exp } = r.adminToken(now);
    expect(exp - now).toBe(r.ADMIN_TOKEN_DAYS * 86400000);
    expect(r.adminTokenOk(token, now)).toBe(true);
    expect(r.adminOk({ headers: { "x-admin-pw": token } })).toBe(true);
    expect(r.adminOk({ headers: { "x-admin-pw": "pw-a" } })).toBe(true);
    expect(r.adminOk({ headers: { "x-admin-pw": token + "x" } })).toBe(false);
    expect(r.adminTokenOk(token, exp + 1)).toBe(false); // 만료
    process.env.ADMIN_PW = "pw-b";
    expect(r.adminTokenOk(token, now)).toBe(false);
    expect(r.adminOk({ headers: { "x-admin-pw": token } })).toBe(false);
  });

  test("만료를 멀리 고쳐 쓴 표·ADMIN_PW 미설정은 거부", () => {
    process.env.ADMIN_PW = "pw-a";
    const r = load();
    const now = Date.now();
    const { token } = r.adminToken(now + 400 * 86400000);
    expect(r.adminTokenOk(token, now)).toBe(false);
    delete process.env.ADMIN_PW;
    expect(r.adminTokenOk(r.adminToken(now).token, now)).toBe(false);
  });
});
