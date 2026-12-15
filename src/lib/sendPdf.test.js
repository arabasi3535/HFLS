import { sharePdf } from "./sendPdf";

describe("지적사항 PDF 공유하기(v2.75.1)", () => {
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
  test("누른 지 오래돼 막히면 blocked(한 번 더 누르면 됨)", async () => {
    navigator.canShare = () => true;
    navigator.share = jest.fn(async () => {
      const e = new Error("x");
      e.name = "NotAllowedError";
      throw e;
    });
    expect(await sharePdf(new Blob(["x"]), "a.pdf", "t")).toBe("blocked");
    delete navigator.share;
    delete navigator.canShare;
  });
  test("공유창이 없으면 none(PDF 저장으로)", async () => {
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
