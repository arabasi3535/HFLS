// (v2.67.0) 소방용품 승인번호 확인 — 가짜 기술원 응답으로 색인·판정
// (v2.68.0) 누리집 「승인번호조회」 먼저, 연결 안 되면 공공데이터 색인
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

const noSite = () => Promise.reject(new Error("연결 안 됨"));
const row = (c, g, no, ymd, fom) => `
  <tr>
    <td><span class="desktop" style="width:20%;">${c}</span>
      <div class="bInfo mt0">
        <dl class="part"><dt>업체명</dt><dd>${c}</dd></dl>
        <dl class="part"><dt>종별</dt><dd>${g}</dd></dl>
        <dl class="ml0"><dt>승인(인정)번호</dt><dd>${no}</dd></dl>
        <dl><dt>승인(인정)일자</dt><dd>${ymd}</dd></dl>
        <dl class="part"><dt>형식</dt><dd>${fom}</dd></dl>
      </div>
    </td>
    <td class="desktop"><span>${g}</span></td>
    <td class="desktop"><span>${no}</span></td>
    <td class="desktop"><span>${ymd}</span></td>
    <td class="desktop tl"><span>${fom}</span></td>
  </tr>`;
const page = (rows, total) => `<html><body><p>전체글 : <strong>${total}</strong></p><table><thead><tr><th>업체명</th><th>종별</th><th>승인(인정)번호</th><th>승인(인정)일자</th><th>형식</th></tr></thead><tbody>${rows.join("")}</tbody></table></body></html>`;
const SITE_ROWS = [
  row("씨더블유소방산업(주)", "소화기", "수소18-18-4", "2022.09.14", "분말(ABC) 3.3 ㎏ (N₂ 축압식, 철제, 자동차겸용)"),
  row("씨더블유소방산업(주)", "소화기", "수소18-18-1", "2019.01.28", "분말(ABC) 3.3 ㎏(N₂ 축압식, 철제, A급-4, B급-6, C급)"),
  row("씨더블유소방산업(주)", "소화기", "수소18-18", "2018.06.14", "분말(ABC) 3.3kg (N₂축압식,철제, A급-3, B급-5, C급)"),
];
const site = (url) => {
  const u = new URL(url);
  const q = u.searchParams.get("ctfcnNo");
  const pi = +u.searchParams.get("pageIndex");
  if (q === "수소18-18") return Promise.resolve({ status: 200, text: page(SITE_ROWS, 3) });
  if (q === "약11-1") return Promise.resolve({ status: 200, text: page([row("(주)옛소방", "소화약제", "약11-1", "2011.03.02", "할로겐화합물")], 1) });
  if (q === "감26-1") return Promise.resolve({ status: 200, text: page(pi === 1 ? [row("가", "감지기", "감26-10", "2026.01.02", "x")] : [row("나", "감지기", "감26-1", "2026.01.01", "y")], 2) });
  return Promise.resolve({ status: 200, text: page([], 0) });
};

beforeAll(() => {
  delete process.env.KV_REST_API_URL;
  delete process.env.UPSTASH_REDIS_REST_URL;
});

test("승인 유효 — 표기(공백·전각 줄표)가 달라도 찾음", async () => {
  const r = await kfi.check(fake, "K", "소공20-18", true, noSite);
  expect(r.status).toBe("ok");
  expect(r.aprv[0]).toMatchObject({ kind: "형식승인", gds: "소화기", cmpy: "(주)가상소방", ymd: "2020-12-01" });
  expect(r.stat["승인·형식승인"].n).toBe(2);
  expect(Object.keys(r.stat["승인·KFI인정"].err)[0]).toMatch(/NO_OPENAPI_SERVICE_ERROR/);
});
test("승인 취소 · XML 응답 · 없음(비슷한 번호)", async () => {
  expect((await kfi.check(fake, "K", "약 11-1", false, noSite)).status).toBe("cancel");
  const x = await kfi.check(fake, "K", "성축19-3", false, noSite);
  expect(x).toMatchObject({ status: "ok", aprv: [{ kind: "성능인증", gds: "축광표지" }] });
  const n = await kfi.check(fake, "K", "소공20-17호", false, noSite);
  expect(n.status).toBe("unknown"); // (v2.69.0) 누리집 연결 실패면 「없음」 대신 「확인 못 함」
  const n2 = await kfi.check(fake, "K", "소공2017", false, noSite);
  expect(n2.near).toContain("소공20-17");
});
test("번호 표기 맞추기", () => {
  expect(kfi.normNo(" 소공 20 – 17 ")).toBe("소공20-17");
  expect(kfi.prefixOf("소공20-17")).toBe("소공20");
  expect(kfi.prefixOf("수소18-18-4")).toBe("수소18");
});

test("누리집 승인번호조회 — 공공데이터에 없는 번호(수소18-18)도 찾고, 변경 승인(-1·-4)을 함께", async () => {
  const r = await kfi.check(fake, "K", "수소18-18", false, site);
  expect(r).toMatchObject({ status: "ok", src: "site", aprv: [{ cmpy: "씨더블유소방산업(주)", gds: "소화기", no: "수소18-18", ymd: "2018-06-14" }] });
  expect(r.related.map((x) => x.no)).toEqual(["수소18-18-4", "수소18-18-1"]);
  expect(r.aprv[0].fom).toMatch(/^분말\(ABC\) 3\.3kg/);
});
test("누리집 — 취소는 공공데이터 취소 정보로, 포함 검색은 다음 쪽까지", async () => {
  expect((await kfi.check(fake, "K", "약11-1", false, site)).status).toBe("cancel");
  const r = await kfi.check(fake, "K", "감26-1", false, site);
  expect(r.status).toBe("ok");
  expect(r.aprv[0].cmpy).toBe("나");
  expect((await kfi.check(fake, "K", "없는1-1", false, site)).status).toBe("none");
});
test("누리집 화면 해석", () => {
  const p = kfi.parseSite(page(SITE_ROWS, 5));
  expect(p.total).toBe(5);
  expect(p.items[0]).toMatchObject({ cmpy: "씨더블유소방산업(주)", gds: "소화기", no: "수소18-18-4", ymd: "2022-09-14" });
});

// (v2.69.0) 합격표시조회 — 실제 화면(2026. 12. 11.)과 같은 구조
const LIST_HIT = `<h5>합격표시결과 목록</h5><div class="matrix purpose-tbl"><table><caption>합격표시조회 결과 목록</caption><thead><tr><th scope="col">종별</th><th scope="col">제조업체</th><th scope="col">형식 및 소재</th></tr></thead>
<tbody>
  <tr>
    <td class="tc"><a href="javascript:openDataView('01020101','2422004','1','','','')">소화기</a></td>
    <td class="tc"><a href="javascript:openDataView('01020101','2422004','1','','','')">씨더블유소방산업(주)</a></td>
    <td class="tc"><a href="javascript:openDataView('01020101','2422004','1','','','')">분말(ABC) 3.3 ㎏ (N₂축압식, 철제)</a></td>
  </tr>
</tbody></table></div>`;
const LIST_NONE = `<h5>합격표시결과 목록</h5><table><tbody><tr><td colspan="3" style="text-align:center">검색결과가 존재하지 않습니다.</td></tr></tbody></table>`;
const DETAIL = `<table> <caption>합격표시번호 조회</caption> <tbody> <tr> <th scope="row" rowspan="4">제품정보</th> <th scope="row" class="th-2">종별</th> <td>소화기</td> </tr> <tr> <th scope="row" class="th-2">제조업체</th> <td>씨더블유소방산업(주)</td> </tr> <tr> <th scope="row" class="th-2">승인번호 및 승인일자</th> <td> 수소18-18&nbsp;&nbsp;/&nbsp;&nbsp;2018-06-14 </td> </tr> <tr> <th scope="row" class="th-2">형식명</th> <td>분말(ABC) 3.3 ㎏ (N₂축압식, 철제)</td> </tr> <tr> <th scope="row" rowspan="7">검사정보</th> <th class="th-2" scope="row">검사종류</th> <td>생산제품검사(형식)</td> </tr> <tr> <th scope="row" class="th-2">접수번호 및 접수일자</th> <td>2422004&nbsp;&nbsp;/&nbsp;&nbsp;2024.09.11</td> </tr> <tr> <th scope="row" class="th-2">검사자 및 검사일자</th> <td> 홍길동&nbsp;&nbsp;/&nbsp;&nbsp;2024.09.24 </td> </tr> <tr> <th scope="row" class="th-2">로트번호 또는 제조번호</th> <td>방염성능검사에한해 제조번호/로트번호가 출력됩니다.</td> </tr> <tr> <th scope="row" class="th-2">수량</th> <td>방염성능검사에한해 수량이 출력됩니다.</td> </tr> <tr> <th scope="row" class="th-2">종합판정</th> <td>합격</td> </tr> <tr> <th scope="row" class="th-2">합격번호</th> <td>방염성능검사에한해 합격번호가 출력됩니다.</td> </tr> </tbody> </table>`;
test("합격표시조회 — 목록·상세(승인번호·검사), 검사자 이름은 빼고, 조회목적 전달", async () => {
  const seen = [];
  const get = (url) => {
    const u = new URL(url);
    seen.push(u);
    if (u.pathname.endsWith("opnPsmrkDtl.do")) return Promise.resolve({ status: 200, text: DETAIL });
    return Promise.resolve({ status: 200, text: u.searchParams.get("prfc") === "BEVH" && u.searchParams.get("psmrkNo") === "05047" ? LIST_HIT : LIST_NONE });
  };
  const r = await kfi.mark("be-vh", "05047", "009001", get);
  expect(r).toMatchObject({ status: "ok", pf: "BE-VH", purpose: "감리" });
  expect(r.items[0]).toMatchObject({ gds: "소화기", cmpy: "씨더블유소방산업(주)", aprvNo: "수소18-18", aprvYmd: "2018-06-14", inspKind: "생산제품검사(형식)", inspYmd: "2024-09-24", verdict: "합격", lot: "", passNo: "" });
  expect(JSON.stringify(r)).not.toMatch(/홍길동/);
  expect(seen[0].searchParams.get("checkPurpose")).toBe("009001");
  expect(seen.find((u) => u.pathname.endsWith("opnPsmrkDtl.do")).searchParams.get("inspRcptNo")).toBe("2422004");
  expect((await kfi.mark("ZZ", "1", "x", get)).status).toBe("none");
});
test("승인번호 — 누리집 연결 실패 + 공공데이터에 없음 = 확인 못 함", async () => {
  const r = await kfi.check(fake, "K", "수소18-18", false, noSite);
  expect(r).toMatchObject({ status: "unknown", src: "api", siteErr: "연결 안 됨" });
});
test("공공데이터 — 요청변수 오류면 다른 조합(ServiceKey·검색 시작일 20020101·형식 지정 없음)으로 다시", async () => {
  kfi._t.resetApi();
  const ERR = "<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>INVALID_REQUEST_PARAMETER_ERROR</returnAuthMsg><returnReasonCode>10</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>";
  const strict = (url) => {
    const u = new URL(url);
    if (!u.searchParams.get("ServiceKey") || u.searchParams.has("type") || u.searchParams.get("fromAprv") < "20020101") return Promise.resolve({ status: 200, text: ERR });
    return fake(url);
  };
  const r = await kfi.check(strict, "K", "약 11-1", true, noSite);
  expect(r.status).toBe("cancel");
  expect(r.apiVariant).toBe(2);
});
