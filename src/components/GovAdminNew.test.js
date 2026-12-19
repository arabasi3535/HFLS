// (v2.38.28) 관리자 › 사용 신청 「새 신청 N건」 — 마지막으로 본 뒤 들어온 신청
import { createRoot } from "react-dom/client";
import { act } from "react";
import GovAdminTab from "./GovAdminTab";
import { canDelete, sentLabel, newIds, seenLoad, seenSave, SEEN_KEY } from "../lib/gov";

global.IS_REACT_ACT_ENVIRONMENT = true;

test("새 신청 계산 — 기록 없으면 모두 새 신청, 본 것은 빠짐", () => {
  const items = [{ id: "c" }, { id: "b" }, { id: "a" }];
  expect(newIds(items, null)).toEqual(["c", "b", "a"]);
  expect(newIds(items, ["a", "b"])).toEqual(["c"]);
  expect(newIds([], ["a"])).toEqual([]);
  localStorage.clear();
  expect(seenLoad(localStorage)).toBeNull();
  seenSave(localStorage, items);
  expect(seenLoad(localStorage)).toEqual(["c", "b", "a"]);
  localStorage.setItem(SEEN_KEY, "깨진값");
  expect(seenLoad(localStorage)).toEqual([]);
});

test("목록을 열면 배지 → 다시 열면 그 사이 들어온 것만", async () => {
  localStorage.clear();
  let list = [{ id: "a", name: "가 소방서 갑", phone: "010-1111-2222", at: "2026-12-19 10:00", msg: "" }];
  global.fetch = jest.fn(async (url) => ({ ok: true, status: 200, json: async () => (String(url).includes("op=gov") ? { pw: "pw12", items: list, usage: [] } : {}) }));
  const show = async () => {
    const div = document.createElement("div");
    document.body.appendChild(div);
    const root = createRoot(div);
    await act(async () => root.render(<GovAdminTab adminPw="admin!" />));
    await act(async () => {});
    const text = div.textContent;
    act(() => root.unmount());
    div.remove();
    return text;
  };
  expect(await show()).toContain("새 신청 1건");
  expect(await show()).not.toMatch(/새 신청 \d+건/);
  list = [{ id: "c", name: "다 소방서 병", phone: "010-3333-4444", at: "2026-12-19 11:00", msg: "" }, { id: "b", name: "나 소방서 을", phone: "010-5555-6666", at: "2026-12-19 10:30", msg: "" }, ...list];
  const t = await show();
  expect(t).toContain("새 신청 2건");
  expect(t).toContain("텔레그램 알림");
});

// (v2.38.29) 비밀번호 문자를 보낸 신청에만 「삭제(회신 완료)」
test("보냄 기록 — 새 신청은 보낸 뒤에만 삭제, 예전 신청은 그대로 삭제 가능", () => {
  expect(canDelete({ track: 1, sentAt: "" })).toBe(false);
  expect(canDelete({ track: 1, sentAt: "2026-12-19 13:05" })).toBe(true);
  expect(canDelete({ sentAt: "" })).toBe(true); // 예전 신청
  expect(sentLabel("2026-12-09 08:05")).toBe("12월 9일 08:05");
});

test("「비밀번호 문자」를 누르면 보냄 표시와 삭제 버튼, 「보냄 취소」면 사라짐", async () => {
  localStorage.clear();
  const list = [
    { id: "n1", name: "가 소방서 갑", phone: "010-1111-2222", at: "2026-12-19 10:00", msg: "", track: 1, sentAt: "" },
    { id: "o1", name: "나 소방서 을", phone: "010-3333-4444", at: "2026-12-01 10:00", msg: "", sentAt: "" },
  ];
  const posts = [];
  global.fetch = jest.fn(async (url, init = {}) => {
    if (init.method === "POST") {
      const b = JSON.parse(init.body);
      posts.push({ ...b, keepalive: init.keepalive });
      return { ok: true, status: 200, json: async () => ({ ok: true, sentAt: b.on === false ? "" : "2026-12-19 13:05" }) };
    }
    return { ok: true, status: 200, json: async () => (String(url).includes("op=gov") ? { pw: "pw12", items: list, usage: [] } : {}) };
  });
  const ok = window.confirm;
  window.confirm = () => true;
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  await act(async () => root.render(<GovAdminTab adminPw="admin!" />));
  await act(async () => {});
  const rows = () => [...div.querySelectorAll(".rp")];
  const btns = (row) => [...row.querySelectorAll("button")].map((b) => b.textContent);
  // 새 신청: 안 보냄 → 삭제 없음 / 예전 신청: 삭제 있음
  expect(rows()[0].textContent).toContain("안 보냄");
  expect(btns(rows()[0])).not.toContain("삭제(회신 완료)");
  expect(rows()[1].textContent).toContain("예전 신청");
  expect(btns(rows()[1])).toContain("삭제(회신 완료)");
  // 비밀번호 문자 누름(문자 창으로 가는 것은 막고 기록만 확인)
  const a = [...rows()[0].querySelectorAll("a")].find((x) => x.textContent === "비밀번호 문자");
  a.addEventListener("click", (e) => e.preventDefault());
  await act(async () => a.click());
  await act(async () => {});
  expect(posts[0]).toEqual({ sent: "n1", on: true, keepalive: true });
  expect(rows()[0].textContent).toContain("보냄 12월 19일 13:05");
  expect(btns(rows()[0])).toContain("삭제(회신 완료)");
  // 보냄 취소
  const un = [...rows()[0].querySelectorAll("button")].find((b) => b.textContent === "보냄 취소");
  await act(async () => un.click());
  await act(async () => {});
  expect(posts[1]).toMatchObject({ sent: "n1", on: false });
  expect(rows()[0].textContent).toContain("안 보냄");
  expect(btns(rows()[0])).not.toContain("삭제(회신 완료)");
  window.confirm = ok;
  act(() => root.unmount());
  div.remove();
});
