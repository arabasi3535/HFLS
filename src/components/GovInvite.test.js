// (v2.79.0) 초대 문자·QR
import { createRoot } from "react-dom/client";
import { act } from "react";
import GovInvite, { inviteText, inviteUrl, normPhone, smsHref, parsePhones, addPeople, smsMultiHref, pickContacts } from "./GovInvite";

global.IS_REACT_ACT_ENVIRONMENT = true;

test("주소 — 일반용 /open, 공무원용 기본 주소", () => {
  expect(inviteUrl("public")).toBe("https://hfls.vercel.app/open");
  expect(inviteUrl("gov")).toBe("https://hfls.vercel.app");
});

test("문자 본문 — 공무원용만 비밀번호 포함", () => {
  const p = inviteText("public", "abcd");
  expect(p).toContain("https://hfls.vercel.app/open");
  expect(p).not.toContain("abcd");
  expect(p).not.toContain("비밀번호");
  const g = inviteText("gov", "abcd");
  expect(g).toContain("https://hfls.vercel.app\n");
  expect(g).toContain("비밀번호: abcd");
});

test("휴대폰 번호 정리", () => {
  expect(normPhone("010-1234-5678")).toBe("01012345678");
  expect(normPhone(" 010 1234 5678 ")).toBe("01012345678");
  expect(normPhone("+82 10-1234-5678")).toBe("01012345678");
  expect(normPhone("02-123-4567")).toBe("");
  expect(normPhone("")).toBe("");
});

test("문자 링크 — 번호·본문", () => {
  expect(smsHref("01012345678", "가 나")).toBe("sms:01012345678?body=%EA%B0%80%20%EB%82%98");
});

test("QR 버튼 → 큰 창, 비밀번호 없으면 공무원용 문자 막음", async () => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  act(() => root.render(<GovInvite pw="" />));
  expect(div.textContent).toContain("hfls.vercel.app/open");
  const gov = div.querySelector('input[value="gov"]');
  act(() => gov.click());
  expect(div.textContent).toContain("공무원용 초대 문자를 만들 수 없습니다");
  const qrBtn = [...div.querySelectorAll("button")].find((b) => b.textContent === "QR");
  act(() => qrBtn.click());
  expect(document.querySelector(".qrb")).not.toBeNull();
  expect(document.querySelector(".qrb-url").textContent).toBe("hfls.vercel.app");
  act(() => root.unmount());
});

// (v2.80.0) 여러 명·연락처

test("여러 번호 입력 — 쉼표·띄어쓰기, 잘못된 것은 따로", () => {
  expect(parsePhones("010-1111-2222, 01033334444; 02-123-4567")).toEqual({ ok: ["01011112222", "01033334444"], bad: ["02-123-4567"] });
  expect(parsePhones("010-1111-2222 010-3333-4444").ok).toEqual(["01011112222", "01033334444"]);
  expect(parsePhones("010 1111 2222").ok).toEqual(["01011112222"]);
});

test("같은 번호는 한 번만", () => {
  const l = addPeople([{ name: "", phone: "01011112222" }], [{ name: "가", phone: "01011112222" }, { name: "나", phone: "01033334444" }]);
  expect(l.map((x) => x.phone)).toEqual(["01011112222", "01033334444"]);
});

test("한 번에 — 안드로이드 쉼표, 아이폰 addresses", () => {
  expect(smsMultiHref(["01011112222", "01033334444"], "가", false)).toBe("sms:01011112222,01033334444?body=%EA%B0%80");
  expect(smsMultiHref(["01011112222", "01033334444"], "가", true)).toBe("sms:/open?addresses=01011112222,01033334444&body=%EA%B0%80");
  expect(smsMultiHref(["01011112222"], "가", true)).toBe("sms:01011112222?body=%EA%B0%80");
});

test("연락처에서 — 휴대폰 번호 있는 사람만, 첫 휴대폰 번호", async () => {
  global.navigator.contacts = {
    select: async () => [
      { name: ["홍길동"], tel: ["02-123-4567", "010-1111-2222"] },
      { name: ["집"], tel: ["02-555-6666"] },
      { name: [], tel: ["+82 10-3333-4444"] },
    ],
  };
  expect(await pickContacts()).toEqual([
    { name: "홍길동", phone: "01011112222" },
    { name: "", phone: "01033334444" },
  ]);
  delete global.navigator.contacts;
});

test("받는 사람 추가·한 명씩 버튼", () => {
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  act(() => root.render(<GovInvite pw="abcd" />));
  expect([...div.querySelectorAll("button")].some((b) => b.textContent === "연락처")).toBe(false); // 지원 안 하는 기기에선 숨김
  const input = div.querySelector('input[type="tel"]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  act(() => {
    setter.call(input, "010-1111-2222, 010-3333-4444");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => [...div.querySelectorAll("button")].find((b) => b.textContent === "추가").click());
  expect(div.querySelectorAll(".inv-chip").length).toBe(2);
  expect([...div.querySelectorAll("button")].some((b) => b.textContent === "초대 — 한 번에 2명")).toBe(true);
  expect([...div.querySelectorAll("button")].some((b) => b.textContent === "한 명씩")).toBe(true);
  act(() => root.unmount());
});
