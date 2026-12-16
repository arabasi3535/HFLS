// (v2.81.0) 오류 신고·의견 — 회신용 이메일 칸, 관리자 「회신 메일 쓰기」
import { createRoot } from "react-dom/client";
import { act } from "react";
import { BugReportModal, ReportsTab } from "./Feedback";

jest.mock("../lib/remote", () => ({ sendReport: jest.fn(), listReports: jest.fn(), deleteReport: jest.fn() }));
const remote = require("../lib/remote");
const ITEMS = [
  { id: "a", type: "개선 제안", at: "2026-12-16 19:00", version: "2.81.0", message: "의견입니다", email: "hong@korea.kr" },
  { id: "b", type: "기타", at: "2026-12-01 09:00", version: "2.80.0", message: "옛 의견", contact: "안동 홍길동" },
];

global.IS_REACT_ACT_ENVIRONMENT = true;
const flush = () => new Promise((r) => setTimeout(r, 0));
const setVal = (el, v) => {
  const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const btn = (box, t) => [...box.querySelectorAll("button")].find((b) => b.textContent === t);

let box, root;
beforeEach(() => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
  // CRA 시험 설정(resetMocks)이 시험마다 구현을 지우므로 여기서 다시 넣음
  remote.sendReport.mockImplementation(async () => ({ ok: true }));
  remote.listReports.mockImplementation(async () => ({ ok: true, total: ITEMS.length, items: ITEMS }));
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

test("이메일 칸: 형식이 틀리면 막고, 맞으면 email로 보냄", async () => {
  const { sendReport } = remote;
  await act(async () => root.render(<BugReportModal onClose={() => {}} version="2.81.0" />));
  const mail = box.querySelector('input[type="email"]');
  expect(mail).toBeTruthy();
  expect(box.textContent).toContain("회신받을 이메일 (선택)");
  await act(async () => {
    setVal(box.querySelector("textarea"), "다섯 글자 이상 의견");
    setVal(mail, "hong@korea");
  });
  await act(async () => btn(box, "보내기").click());
  expect(box.textContent).toContain("이메일 형식을 확인");
  expect(sendReport).not.toHaveBeenCalled();
  await act(async () => setVal(mail, "hong@korea.kr"));
  await act(async () => {
    btn(box, "보내기").click();
    await flush();
  });
  expect(sendReport.mock.calls[0][0].email).toBe("hong@korea.kr");
  expect(box.textContent).toContain("hong@korea.kr)로 회신드립니다");
});

test("이메일 없이도 보낼 수 있음", async () => {
  const { sendReport } = remote;
  await act(async () => root.render(<BugReportModal onClose={() => {}} version="2.81.0" />));
  await act(async () => setVal(box.querySelector("textarea"), "이메일 없는 의견"));
  await act(async () => {
    btn(box, "보내기").click();
    await flush();
  });
  expect(sendReport.mock.calls[0][0].email).toBe("");
  expect(box.textContent).toContain("검토 후 다음 버전에 반영합니다.");
});

test("관리자 신고함: 이메일 있는 건만 「회신 메일 쓰기」, 예전 연락처는 글자로", async () => {
  await act(async () => {
    root.render(<ReportsTab adminPw="x" onLoadInput={() => {}} />);
    await flush();
  });
  const links = [...box.querySelectorAll("a")].filter((a) => a.textContent === "회신 메일 쓰기");
  expect(links.length).toBe(1);
  expect(links[0].getAttribute("href")).toMatch(/^mailto:hong@korea\.kr\?subject=/);
  expect(box.textContent).toContain("연락처: 안동 홍길동");
});
