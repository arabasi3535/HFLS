// (v2.38.35) 브이월드(국토교통부 공간정보 오픈플랫폼) — 건축물대장 탭 「지도에서 건물 찾기」
//  · 키: 서버 환경변수 VWORLD_KEY (브이월드 오픈API 인증키, 서비스 URL에 hfls.vercel.app 등록)
//  · 배경지도(WMTS 그림): 브라우저가 api.vworld.kr에서 바로 받음 → 키가 화면에 전달됨.
//    브이월드는 키를 등록한 서비스 URL(도메인)에서만 쓰게 제한하므로 이 방식이 브이월드 사용 방식.
//  · 필지 조회(데이터 API 연속지적도 LP_PA_CBND_BUBUN): 서버에서 부름(domain 값으로 등록 도메인을 알림)
//  · 위치(경도·위도)는 필지를 찾는 데만 쓰고 저장하지 않음(이 조회는 캐시도 하지 않음)
const VW = "https://api.vworld.kr/req/data";
const DOMAIN = () => (process.env.VWORLD_DOMAIN || "hfls.vercel.app").trim();
const key = () => (process.env.VWORLD_KEY || "").trim();

/** 화면에 주는 설정 — 키가 없으면 ready:false(지도 단추는 「준비 중」 안내만) */
function config() {
  const k = key();
  if (!k) return { ok: true, ready: false };
  return { ok: true, ready: true, tile: `https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(k)}/{layer}/{z}/{y}/{x}.{ext}` };
}

/** 대한민국 대략 범위 안의 경도·위도인지 */
const inKorea = (x, y) => Number.isFinite(x) && Number.isFinite(y) && x > 124 && x < 132 && y > 33 && y < 39.5;

/** PNU(19자리) → 건축물대장 조회값. 11번째 자리 1=일반(대지), 2=산 */
function fromPnu(pnu) {
  const p = String(pnu || "").replace(/\D/g, "");
  if (p.length !== 19) return null;
  const mt = p[10] === "2";
  return { sigunguCd: p.slice(0, 5), bjdongCd: p.slice(5, 10), platGbCd: mt ? "1" : "0", bun: p.slice(11, 15), ji: p.slice(15, 19) };
}

/** 지번 글자 — 「산 12-3」 */
const lotLabel = (loc) => `${loc.platGbCd === "1" ? "산" : ""}${parseInt(loc.bun, 10) || 0}${parseInt(loc.ji, 10) ? `-${parseInt(loc.ji, 10)}` : ""}`;

/** 다각형 좌표를 소수 6자리로 줄이고 바깥 고리만(지도에 테두리 표시용, 최대 400점) */
function outline(geom) {
  if (!geom || !Array.isArray(geom.coordinates)) return null;
  const polys = geom.type === "MultiPolygon" ? geom.coordinates : geom.type === "Polygon" ? [geom.coordinates] : [];
  let left = 400;
  const out = [];
  for (const poly of polys) {
    const ring = Array.isArray(poly) && Array.isArray(poly[0]) ? poly[0] : null;
    if (!ring || left <= 0) continue;
    const step = Math.max(1, Math.ceil(ring.length / left));
    const pts = ring.filter((_, i) => i % step === 0).map((c) => [Math.round(c[1] * 1e6) / 1e6, Math.round(c[0] * 1e6) / 1e6]);
    left -= pts.length;
    out.push(pts);
  }
  return out.length ? out : null;
}

/** 브이월드 데이터 API 응답 → { features } (오류면 throw) */
function parseVw(text) {
  let j;
  try {
    j = JSON.parse(String(text || ""));
  } catch (e) {
    throw new Error(`응답 해석 실패: ${String(text || "").slice(0, 80)}`);
  }
  const r = j.response || {};
  const st = String(r.status || "").toUpperCase();
  if (st === "NOT_FOUND") return { features: [] };
  if (st !== "OK") {
    const er = r.error || {};
    throw new Error(`${er.text || er.code || st || "브이월드 오류"}`);
  }
  const fc = (r.result && r.result.featureCollection) || {};
  return { features: Array.isArray(fc.features) ? fc.features : [] };
}

/**
 * 지도에서 누른 위치(경도 x, 위도 y) → 그 필지의 건축물대장 조회값
 *  · findAddr(주소검색 함수)가 있으면 지번 주소로 도로명주소도 찾아 붙임(업소 조회 등에 필요) — 없거나 못 찾으면 지번만
 */
async function pnuAt(getText, xs, ys, findAddr, debug) {
  const x = parseFloat(xs);
  const y = parseFloat(ys);
  if (!inKorea(x, y)) return { ok: false, code: 400, error: "지도 위치가 올바르지 않습니다." };
  const p = new URLSearchParams({
    service: "data",
    version: "2.0",
    request: "GetFeature",
    format: "json",
    errorformat: "json",
    data: "LP_PA_CBND_BUBUN",
    geomFilter: `POINT(${x.toFixed(7)} ${y.toFixed(7)})`,
    geometry: "true",
    attribute: "true",
    crs: "EPSG:4326",
    size: "1",
    page: "1",
    key: key(),
    domain: DOMAIN(),
  });
  const { status, text } = await getText(`${VW}?${p.toString()}`);
  if (status === 401 || status === 403) throw new Error(`인증키·서비스 URL 확인 필요(${status})`);
  if (status >= 500) throw new Error(`브이월드 응답 ${status}`);
  let features;
  try {
    ({ features } = parseVw(text));
  } catch (e) {
    console.log(`[vworld] 필지 조회 오류 ${status} ${scrub(e.message)}`);
    throw e;
  }
  const f = features[0];
  if (!f) return { ok: false, code: 404, error: "누른 곳에서 필지를 찾지 못했습니다. 건물 한가운데를 다시 눌러 보십시오." };
  const pr = f.properties || {};
  const loc = fromPnu(pr.pnu);
  if (!loc) return { ok: false, code: 502, error: "필지 번호(PNU)를 읽지 못했습니다." };
  const addrTxt = String(pr.addr || "").trim();
  const jibun = addrTxt || lotLabel(loc);
  let pick = { road: "", jibun, bdNm: "", ...loc };
  let roadErr = "";
  if (findAddr && addrTxt) {
    try {
      const r = await findAddr(addrTxt);
      const hit = r && r.ok ? r.list.find((a) => a.sigunguCd === loc.sigunguCd && a.bjdongCd === loc.bjdongCd && a.platGbCd === loc.platGbCd && a.bun === loc.bun && a.ji === loc.ji) : null;
      if (hit) pick = { ...hit, ...loc };
      else roadErr = "도로명주소 없음";
    } catch (e) {
      roadErr = "도로명주소 확인 실패";
    }
  }
  const out = { ok: true, pick, lot: lotLabel(loc), shape: outline(f.geometry) };
  if (debug) out.debug = { keys: Object.keys(pr).sort(), roadErr };
  return out;
}

/** 건축물대장 조회값 → PNU(19자리) */
const toPnu = (a) => `${a.sigunguCd}${a.bjdongCd}${a.platGbCd === "1" ? "2" : "1"}${a.bun}${a.ji}`;

/** 바깥 고리 평균점(필지 가운데 근사) — [위도, 경도] */
function middle(shape) {
  const pts = (shape || []).flat();
  if (!pts.length) return null;
  const lat = pts.reduce((t, p) => t + p[0], 0) / pts.length;
  const lng = pts.reduce((t, p) => t + p[1], 0) / pts.length;
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

/**
 * (v2.38.37) 적어 둔 주소 → 그 필지 가운데 위치(현장 확인 소재지 지도 보기)
 *  · 주소검색(juso)으로 법정동코드·지번 → PNU → 브이월드 연속지적도에서 그 필지 모양 → 가운데
 *  · 브이월드 지오코더 권한 없이 쓰던 두 API(주소검색·2D 데이터)만 씀
 */
async function geoAddr(getText, q, findAddr) {
  if (!findAddr) return { ok: false, code: 503, error: "주소검색 키가 없어 위치를 찾을 수 없습니다." };
  const r = await findAddr(q);
  if (!r || !r.ok) return { ok: false, code: (r && r.code) || 400, error: (r && r.error) || "주소를 찾지 못했습니다." };
  const a = r.list[0];
  if (!a) return { ok: false, code: 404, error: "주소를 찾지 못했습니다. 소재지를 도로명이나 지번으로 고쳐 보십시오." };
  const p = new URLSearchParams({ service: "data", version: "2.0", request: "GetFeature", format: "json", errorformat: "json", data: "LP_PA_CBND_BUBUN", attrFilter: `pnu:=:${toPnu(a)}`, geometry: "true", attribute: "true", crs: "EPSG:4326", size: "1", page: "1", key: key(), domain: DOMAIN() });
  const { status, text } = await getText(`${VW}?${p.toString()}`);
  if (status === 401 || status === 403) throw new Error(`인증키·서비스 URL 확인 필요(${status})`);
  if (status >= 500) throw new Error(`브이월드 응답 ${status}`);
  let features;
  try {
    ({ features } = parseVw(text));
  } catch (e) {
    console.log(`[vworld] 주소 위치 오류 ${status} ${scrub(e.message)}`);
    throw e;
  }
  const shape = features[0] ? outline(features[0].geometry) : null;
  const at = middle(shape);
  if (!at) return { ok: false, code: 404, error: "이 주소의 필지 위치를 찾지 못했습니다." };
  return { ok: true, at, shape, pick: a };
}

/** 키·응답을 화면에 내지 않도록 키 글자는 지움 */
const scrub = (t) => String(t || "").split(key() || "\u0000").join("(키)").slice(0, 160);

/**
 * (v2.38.36) 지도 설정 점검 — 안동시청 부근 고정 위치로 필지 조회·배경지도 그림 한 장씩 받아 결과만 알림(키 값은 내지 않음)
 *  · data: 데이터 API(연속지적도) — 필드 이름, 오류면 브이월드 오류 문구
 *  · Base·Satellite·Hybrid: WMTS 그림 응답 코드와 종류(image/…이면 정상)
 */
async function ping(getText, fetchHead, findAddr) {
  const out = { ok: true, ready: !!key() };
  if (!key()) return out;
  try {
    const p = new URLSearchParams({ service: "data", version: "2.0", request: "GetFeature", format: "json", errorformat: "json", data: "LP_PA_CBND_BUBUN", geomFilter: "POINT(128.7294 36.5684)", geometry: "false", attribute: "true", crs: "EPSG:4326", size: "1", page: "1", key: key(), domain: DOMAIN() });
    const { status, text } = await getText(`${VW}?${p.toString()}`);
    try {
      const { features } = parseVw(text);
      const pr = (features[0] && features[0].properties) || {};
      out.data = { status, ok: true, found: features.length, fields: Object.keys(pr).sort(), pnuOk: !!fromPnu(pr.pnu), addr: pr.addr ? "있음" : "없음" };
    } catch (e) {
      out.data = { status, ok: false, msg: scrub(e.message) };
    }
  } catch (e) {
    out.data = { ok: false, msg: scrub(e && e.message) };
  }
  // (v2.38.37) 주소 → 필지 위치(안동시청 도로명주소로)
  if (findAddr) {
    try {
      const g = await geoAddr(getText, "경상북도 안동시 퇴계로 115", findAddr);
      out.geo = g.ok ? { ok: true, near: Math.abs(g.at.lat - 36.568) < 0.01 && Math.abs(g.at.lng - 128.729) < 0.01 } : { ok: false, msg: scrub(g.error) };
    } catch (e) {
      out.geo = { ok: false, msg: scrub(e && e.message) };
    }
  }
  // 안동시청 부근 z16 그림 번호
  const z = 16;
  const x = Math.floor(((128.7294 + 180) / 360) * 2 ** z);
  const lat = (36.5684 * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * 2 ** z);
  for (const [layer, ext] of [["Base", "png"], ["Satellite", "jpeg"], ["Hybrid", "png"]]) {
    try {
      const r = await fetchHead(`https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(key())}/${layer}/${z}/${y}/${x}.${ext}`);
      out[layer] = { status: r.status, type: r.type, ok: r.status === 200 && /^image\//.test(r.type), msg: /^image\//.test(r.type) ? undefined : scrub(r.text) };
    } catch (e) {
      out[layer] = { ok: false, msg: scrub(e && e.message) };
    }
  }
  return out;
}

module.exports = { key, config, pnuAt, ping, geoAddr, _t: { toPnu, middle, fromPnu, outline, parseVw, inKorea, lotLabel } };
