import { fmtAddr, fmtCoord, fmtStamp, photoMeta, drawStamp, stampLines } from "./photoStamp";

// 촬영 시각·GPS가 든 작은 JPEG(EXIF, 빅엔디언) 만들기
function jpegWithExif({ dt = "2026:12:15 14:05:30", lat = [36, 34, 6.24], lon = [128, 43, 45.84] } = {}) {
  const t = []; // TIFF 바이트
  const u8 = (n) => t.push(n & 255);
  const u16 = (n) => t.push((n >> 8) & 255, n & 255);
  const u32 = (n) => t.push((n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255);
  // 머리: MM, 42, IFD0 위치 8
  t.push(0x4d, 0x4d); u16(42); u32(8);
  // IFD0(8): 2항목 → 8+2+24+4 = 38
  const exifAt = 38;
  const exifLen = 2 + 12 + 4; // 1항목
  const dtAt = exifAt + exifLen; // 56
  const gpsAt = dtAt + 20; // 76
  const gpsLen = 2 + 4 * 12 + 4; // 54
  const latAt = gpsAt + gpsLen; // 130
  const lonAt = latAt + 24;
  u16(2);
  u16(0x8769); u16(4); u32(1); u32(exifAt);
  u16(0x8825); u16(4); u32(1); u32(gpsAt);
  u32(0);
  // Exif IFD
  u16(1);
  u16(0x9003); u16(2); u32(20); u32(dtAt);
  u32(0);
  for (const ch of dt) u8(ch.charCodeAt(0));
  u8(0);
  // GPS IFD
  u16(4);
  u16(1); u16(2); u32(2); t.push(0x4e, 0, 0, 0);
  u16(2); u16(5); u32(3); u32(latAt);
  u16(3); u16(2); u32(2); t.push(0x45, 0, 0, 0);
  u16(4); u16(5); u32(3); u32(lonAt);
  u32(0);
  for (const v of [...lat, ...lon]) {
    u32(Math.round(v * 100));
    u32(100);
  }
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...t];
  const len = app1.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, (len >> 8) & 255, len & 255, ...app1, 0xff, 0xd9]);
}
const fileOf = (u8, lastModified) => ({ slice: () => ({ arrayBuffer: async () => u8.buffer }), lastModified });

describe("사진 날짜·장소 글자(v2.75.0)", () => {
  test("주소 묶음 → 큰 곳부터, 나라·우편번호 빼고", () => {
    expect(fmtAddr({ road: "경동로", house_number: "12", quarter: "옥동", city: "안동시", province: "경상북도", postcode: "36700", country: "대한민국" })).toBe("경상북도 안동시 경동로 12");
    expect(fmtAddr({ village: "호명읍", county: "예천군", province: "경상북도" })).toBe("경상북도 예천군 호명읍");
    expect(fmtAddr(null)).toBe("");
  });
  test("위도·경도 글자", () => {
    expect(fmtCoord(36.5684, 128.7294)).toBe("위도 36.56840, 경도 128.72940");
  });
  test("시각 글자는 PDF·목록과 같은 모양", () => {
    expect(fmtStamp(new Date(2026, 11, 15, 9, 5).getTime())).toBe("2026. 12. 15.(화) 09:05");
  });
  test("EXIF에서 촬영 시각·GPS 읽기", async () => {
    const m = await photoMeta(fileOf(jpegWithExif()));
    expect(m.time).toBe(new Date(2026, 11, 15, 14, 5, 30).getTime());
    expect(m.gps.lat).toBeCloseTo(36.5684, 4);
    expect(m.gps.lon).toBeCloseTo(128.7294, 4);
  });
  test("EXIF 없는 파일·깨진 파일은 빈 값(저장을 막지 않음)", async () => {
    expect(await photoMeta(fileOf(new Uint8Array([1, 2, 3])))).toEqual({});
    expect(await photoMeta({ slice: () => { throw new Error("x"); } })).toEqual({});
  });
  test("위치를 못 얻으면 날짜·시간 한 줄만", async () => {
    const now = new Date(2026, 11, 15, 10, 0).getTime();
    const geo = navigator.geolocation;
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition: (ok, no) => no({ code: 1 }) }, configurable: true });
    const lines = await stampLines(fileOf(new Uint8Array([1, 2]), now - 5000), true, now);
    expect(lines).toEqual([fmtStamp(now - 5000)]);
    Object.defineProperty(navigator, "geolocation", { value: geo, configurable: true });
  });
  test("사진 속 GPS가 있으면 주소(주소 못 찾으면 위도·경도)", async () => {
    const f = global.fetch;
    global.fetch = jest.fn(async () => ({ ok: false }));
    const lines = await stampLines(fileOf(jpegWithExif()), false, Date.now());
    expect(lines[0]).toBe("2026. 12. 15.(화) 14:05");
    expect(lines[1]).toMatch(/^위도 36\.568\d\d, 경도 128\.729\d\d$/);
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ address: { road: "경동로", house_number: "1", city: "안동시", province: "경상북도" } }) }));
    const l2 = await stampLines(fileOf(jpegWithExif({ lat: [37, 0, 0] })), false, Date.now());
    expect(l2[1]).toBe("경상북도 안동시 경동로 1");
    global.fetch = f;
  });
  test("(v2.75.1) 날짜·시간만 / 장소만 / 둘 다 끔", async () => {
    const f = global.fetch;
    global.fetch = jest.fn(async () => ({ ok: false }));
    const t = await stampLines(fileOf(jpegWithExif()), false, Date.now(), { time: true, place: false });
    expect(t).toEqual(["2026. 12. 15.(화) 14:05"]);
    const p = await stampLines(fileOf(jpegWithExif()), false, Date.now(), { time: false, place: true });
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/^위도 36\.568\d\d, 경도 128\.729\d\d$/);
    expect(await stampLines(fileOf(jpegWithExif()), false, Date.now(), { time: false, place: false })).toEqual([]);
    // (v2.75.3) 항목 순서·직접 입력 문구
    const ord = await stampLines(fileOf(jpegWithExif()), false, Date.now(), { items: [{ k: "text", v: "1차" }, { k: "place" }, { k: "time" }] });
    expect(ord[0]).toBe("1차");
    expect(ord[1]).toMatch(/^위도/);
    expect(ord[2]).toBe("2026. 12. 15.(화) 14:05");
    expect(await stampLines(fileOf(jpegWithExif()), false, Date.now(), { items: [{ k: "text", v: "보완" }] })).toEqual(["보완"]);
    // (v2.75.2) 대상물명 — 일시 · 대상물명 · 장소 순
    const all = await stampLines(fileOf(jpegWithExif()), false, Date.now(), { time: true, place: true, name: "○○근린생활시설" });
    expect(all[0]).toBe("2026. 12. 15.(화) 14:05");
    expect(all[1]).toBe("○○근린생활시설");
    expect(all[2]).toMatch(/^위도/);
    expect(await stampLines(fileOf(jpegWithExif()), false, Date.now(), { time: false, place: false, name: "가" })).toEqual(["가"]);
    global.fetch = f;
  });
  test("글자는 오른쪽 아래 반투명 바탕 위에", () => {
    const calls = [];
    const ctx = { save() {}, restore() {}, measureText: (s) => ({ width: s.length * 10 }), fillRect: (...a) => calls.push(["rect", ...a]), fillText: (...a) => calls.push(["text", ...a]) };
    drawStamp(ctx, 1600, 1200, ["2026. 12. 15.(화) 14:05", "경상북도 안동시"]);
    const r = calls.find((c) => c[0] === "rect");
    expect(r[1] + r[3]).toBeLessThan(1600);
    expect(r[1] + r[3]).toBeGreaterThan(1500);
    expect(r[2] + r[4]).toBeGreaterThan(1100);
    expect(calls.filter((c) => c[0] === "text").map((c) => c[1])).toEqual(["2026. 12. 15.(화) 14:05", "경상북도 안동시"]);
  });
});
