// (v2.67.0) 소방용품 승인번호 확인 — 가짜 기술원 응답으로 색인·판정
const kfi = require("../../api/_kfi.js");

const J = (items) => JSON.stringify({ response: { header: { resultCode: "00", resultMsg: "NORMAL_CODE" }, body: { items: { item: items }, totalCount: items.length } } });
const A1 = [
  { cmpyNm: "(주)가상소방", gdsNm: "소화기", ctfcnNo: "소공20-17", ctfcnYmd: "2020-11-02", ctfcnFomNm: "축압식 분말 3.3kg" },
  { cmpyNm: "(주)가상소방", gdsNm: "소화기", ctfcnNo: "소공 20－18", ctfcnYmd: "2020-12-01", ctfcnFomNm: "축압식 분말 3.3kg" },
];
const R1 = [{ cmpyNm: "(주)옛소방", gdsNm: "소화약제", ctfcnNo: "약11-1", rtrcnYmd: "2017-07-25", ctfcnFomNm: "할로겐화합물", dspsCn: "자진취하" }];

const fake = (url) => {
  const u = new URL(url);
  const op = u.pathname.split("/").pop();
  const cls = u.searchParams.get("gdsClCd");
  let text = J([]);
  if (op === "opnFsuplAprv01" && cls === "01") text = J(A1);
  else if (op === "opnFsuplRtrcn01" && cls === "01") text = J(R1);
  else if (op === "opnFsuplAprv03") text = "<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>NO_OPENAPI_SERVICE_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>";
  else if (op === "opnFsuplAprv02" && cls === "02")
    text = `<response><header><resultCode>00</resultCode></header><body><items><item><cmpyNm>(주)성능</cmpyNm><gdsNm>축광표지</gdsNm><ctfcnNo>성축19-3</ctfcnNo><ctfcnYmd>2019-03-01</ctfcnYmd></item></items><totalCount>1</totalCount></body></response>`;
  return Promise.resolve({ status: 200, text });
};

beforeAll(() => {
  delete process.env.KV_REST_API_URL;
  delete process.env.UPSTASH_REDIS_REST_URL;
});

test("승인 유효 — 표기(공백·전각 줄표)가 달라도 찾음", async () => {
  const r = await kfi.check(fake, "K", "소공20-18", true);
  expect(r.status).toBe("ok");
  expect(r.aprv[0]).toMatchObject({ kind: "형식승인", gds: "소화기", cmpy: "(주)가상소방", ymd: "2020-12-01" });
  expect(r.stat["승인·형식승인"].n).toBe(2);
  expect(Object.keys(r.stat["승인·KFI인정"].err)[0]).toMatch(/NO_OPENAPI_SERVICE_ERROR/);
});
test("승인 취소 · XML 응답 · 없음(비슷한 번호)", async () => {
  expect((await kfi.check(fake, "K", "약 11-1", false)).status).toBe("cancel");
  const x = await kfi.check(fake, "K", "성축19-3", false);
  expect(x).toMatchObject({ status: "ok", aprv: [{ kind: "성능인증", gds: "축광표지" }] });
  const n = await kfi.check(fake, "K", "소공20-17호", false);
  expect(n.status).toBe("none");
  const n2 = await kfi.check(fake, "K", "소공2017", false);
  expect(n2.near).toContain("소공20-17");
});
test("번호 표기 맞추기", () => {
  expect(kfi.normNo(" 소공 20 – 17 ")).toBe("소공20-17");
  expect(kfi.prefixOf("소공20-17")).toBe("소공");
});
