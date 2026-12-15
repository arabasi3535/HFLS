// (v2.79.0) 초대 문자·QR
import { createRoot } from "react-dom/client";
import { act } from "react";
import GovInvite, { inviteText, inviteUrl, normPhone, smsHref } from "./GovInvite";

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
