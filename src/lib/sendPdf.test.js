import { summaryText, mailtoUrl, smsUrl, sharePdf } from "./sendPdf";

const insp = {
  kind: "comp",
  name: "○○근린생활시설",
  addr: "안동시 경동로 12",
  inspector: "안동소방서",
  at: new Date(2026, 11, 15, 14, 5).getTime(),
  items: [
    { loc: "3층 주방", text: "감지기 정온식으로 변경", photos: [] },
    { loc: "", text: "", photos: ["p1"] },
  ],
};

describe("지적사항 PDF 보내기(v2.75.0)", () => {
  test("글자 요약", () => {
    expect(summaryText(insp)).toBe(
      "[소방시설 완공검사 지적사항] ○○근린생활시설\n일시: 2026. 12. 15.(화) 14:05\n소재지: 안동시 경동로 12\n점검자: 안동소방서\n지적 2건\n1. (3층 주방) 감지기 정온식으로 변경\n2. 사진 참고"
    );
  });
  test("메일·문자 주소", () => {
    expect(mailtoUrl("제목 a", "본문\n줄")).toBe("mailto:?subject=%EC%A0%9C%EB%AA%A9%20a&body=%EB%B3%B8%EB%AC%B8%0A%EC%A4%84");
    expect(smsUrl("가", false)).toBe("sms:?body=%EA%B0%80");
    expect(smsUrl("가", true)).toBe("sms:&body=%EA%B0%80");
  });
  test("공유창이 있으면 파일로 공유, 취소는 cancel", async () => {
    const share = jest.fn(async () => {});
    Object.assign(navigator, { share, canShare: () => true });
    const blob = new Blob(["%PDF"], { type: "application/pdf" });
    expect(await sharePdf(blob, "a.pdf", "t", "x")).toBe("shared");
    expect(share.mock.calls[0][0].files[0].name).toBe("a.pdf");
    navigator.share = jest.fn(async () => {
      const e = new Error("x");
      e.name = "AbortError";
      throw e;
    });
    expect(await sharePdf(blob, "a.pdf", "t", "x")).toBe("cancel");
    delete navigator.share;
    delete navigator.canShare;
  });
  test("공유창이 없으면 none(저장·메일로)", async () => {
    expect(await sharePdf(new Blob(["x"]), "a.pdf", "t", "x")).toBe("none");
  });
  test("안드로이드 앱에 공유 플러그인이 있으면 그것으로", async () => {
    const shareFn = jest.fn(async () => {});
    window.Capacitor = { isNativePlatform: () => true, Plugins: { Filesystem: { writeFile: jest.fn(async () => ({ uri: "file:///c/a.pdf" })) }, Share: { share: shareFn } } };
    expect(await sharePdf(new Blob(["x"]), "a.pdf", "t", "x")).toBe("shared");
    expect(shareFn.mock.calls[0][0].files).toEqual(["file:///c/a.pdf"]);
    delete window.Capacitor;
  });
});
