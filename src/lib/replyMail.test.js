import { isEmail, emailFromText, replyAddress, replyMailto } from "./replyMail";

test("이메일 형식 검사", () => {
  expect(isEmail("hong@korea.kr")).toBe(true);
  expect(isEmail(" kim.fire@gmail.com ")).toBe(true);
  expect(isEmail("")).toBe(false);
  expect(isEmail("hong@korea")).toBe(false);
  expect(isEmail("hong korea.kr")).toBe(false);
  expect(isEmail("홍길동 010-1234-5678")).toBe(false);
  expect(isEmail("a@b.c")).toBe(false);
  expect(isEmail(`${"a".repeat(96)}@b.kr`)).toBe(false); // 100자 초과
});

test("예전 연락처에서 이메일만 찾기", () => {
  expect(emailFromText("안동소방서 홍길동 hong@korea.kr")).toBe("hong@korea.kr");
  expect(emailFromText("010-1234-5678")).toBe("");
  expect(emailFromText(undefined)).toBe("");
});

test("회신 주소: email 칸 먼저, 없으면 연락처 속 이메일", () => {
  expect(replyAddress({ email: "a@b.kr", contact: "c@d.kr" })).toBe("a@b.kr");
  expect(replyAddress({ email: "", contact: "예방과 c@d.kr" })).toBe("c@d.kr");
  expect(replyAddress({ contact: "예방과 홍길동" })).toBe("");
});

test("회신 메일 링크: 받는 사람·제목·원문 인용", () => {
  const url = replyMailto({ email: "hong@korea.kr", type: "판정 오류", at: "2026-12-16 19:00", version: "2.81.0", message: "속보설비가 빠졌습니다.\n근거: 별표4" });
  expect(url.startsWith("mailto:hong@korea.kr?subject=")).toBe(true);
  const body = decodeURIComponent(url.split("&body=")[1]);
  expect(body).toContain("> 속보설비가 빠졌습니다.\n> 근거: 별표4");
  expect(decodeURIComponent(url.split("subject=")[1].split("&")[0])).toContain("판정 오류");
  expect(replyMailto({ message: "x" })).toBe("");
});
