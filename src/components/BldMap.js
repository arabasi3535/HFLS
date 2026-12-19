// (v2.38.35) 건축물대장 탭 「지도에서 건물 찾기」 — 브이월드 배경지도(Leaflet)
//  · 처음 열 때 휴대폰 위치로 지도 가운데를 잡음(위치는 지도 가운데에만 쓰고 저장하지 않음)
//  · 지도를 누르면 onFind(경도, 위도) → 필지(지번·도로명)를 찾아 「이 주소로 건축물대장을 조회할까요?」 확인 창
//    → 「조회」면 onChoose(주소)로 부모가 바로 조회, 「취소」면 지도에 그대로 머묾
//  · (v2.38.36) 기본은 위성 지도(지명·도로 겹침)
//  · 지도 위치·확대 정도는 앱을 연 동안만 기억(다시 열면 그 자리) — 기기에 저장하지 않음
//  · 배경지도를 못 받으면(행정망 등에서 막힘) 위 주소 검색으로 안내
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const HOME = { lat: 36.5684, lng: 128.7294, zoom: 16 }; // 위치를 모를 때 — 안동시청 부근
let lastView = null; // 앱을 연 동안만 기억
let lastShape = null; // 마지막으로 고른 필지 테두리

const tileUrl = (tpl, layer, ext) => tpl.replace("{layer}", layer).replace("{ext}", ext);

/**
 * (v2.38.37) 다른 화면에서도 씀(현장 확인 소재지)
 *  · askQ·goLabel: 확인 창 문구·단추(기본 「이 주소로 건축물대장을 조회할까요?」·「조회」)
 *  · goWhat: 안내 줄의 「단추를 누르면 …」 뒷부분
 *  · center {lat,lng}·shape: 처음 보여 줄 곳(내 위치를 찾지 않음) — 보기 전용(onFind 없음)이면 그곳에 표시만
 *  · onChoose(주소, 누른 지점 {lat,lng})
 */
export default function BldMap({ tile, onFind, onChoose, onClose, askQ = "이 주소로 건축물대장을 조회할까요?", goLabel = "조회", center = null, shape = null, viewNote = "", goWhat = "건축물대장을 조회합니다" }) {
  const pickable = typeof onFind === "function";
  const box = useRef(null);
  const mapRef = useRef(null);
  const layers = useRef({});
  const dot = useRef(null); // 누른 곳
  const me = useRef(null); // 내 위치
  const shapeRef = useRef(null);
  const [sat, setSat] = useState(true);
  const [ask, setAsk] = useState(null); // 찾은 주소 — 조회 확인 창
  const [msg, setMsg] = useState(lastView || center ? "" : "내 위치를 찾는 중…");
  const [busy, setBusy] = useState(false);
  const [tileBad, setTileBad] = useState(false);
  const busyRef = useRef(false);

  const drawShape = (shape) => {
    const map = mapRef.current;
    if (!map) return;
    if (shapeRef.current) shapeRef.current.remove();
    shapeRef.current = shape && shape.length ? L.polygon(shape, { color: "#e0452b", weight: 3, fillOpacity: 0.12 }).addTo(map) : null;
  };

  const locate = (first) => {
    const map = mapRef.current;
    if (!map) return;
    if (!navigator.geolocation) {
      setMsg("이 기기에서는 위치를 알 수 없어 기본 위치로 열었습니다. 지도를 옮겨 건물을 누르거나, 위 주소 검색을 이용하십시오.");
      return;
    }
    setMsg("내 위치를 찾는 중…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (!mapRef.current) return;
        const ll = [p.coords.latitude, p.coords.longitude];
        if (me.current) me.current.remove();
        me.current = L.circleMarker(ll, { radius: 7, color: "#fff", weight: 2, fillColor: "#1d6ff2", fillOpacity: 1 }).addTo(map);
        map.setView(ll, Math.max(map.getZoom(), 18));
        setMsg("");
      },
      (e) => {
        if (!mapRef.current) return;
        setMsg(
          e && e.code === 1
            ? `위치 권한이 없어 ${first ? "기본 위치(안동시청 부근)로 열었습니다" : "내 위치로 옮기지 못했습니다"}. 지도를 옮겨 건물을 누르거나, 위 주소 검색을 이용하십시오.`
            : "내 위치를 찾지 못했습니다. 지도를 옮겨 건물을 누르거나, 위 주소 검색을 이용하십시오."
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  };

  useEffect(() => {
    const v = center ? { ...center, zoom: 18 } : lastView || HOME;
    const map = L.map(box.current, { center: [v.lat, v.lng], zoom: v.zoom, minZoom: 7, maxZoom: 19, zoomControl: true, attributionControl: true });
    mapRef.current = map;
    map.attributionControl.setPrefix(false);
    let ok = 0;
    let bad = 0;
    const watch = (lyr) => {
      lyr.on("tileload", () => {
        ok += 1;
        setTileBad(false);
      });
      lyr.on("tileerror", () => {
        bad += 1;
        if (bad >= 4 && ok === 0) setTileBad(true);
      });
      return lyr;
    };
    const opt = { maxZoom: 19, maxNativeZoom: 19, attribution: "© 브이월드(국토교통부)" };
    layers.current = {
      base: watch(L.tileLayer(tileUrl(tile, "Base", "png"), opt)),
      sat: watch(L.tileLayer(tileUrl(tile, "Satellite", "jpeg"), opt)),
      hyb: L.tileLayer(tileUrl(tile, "Hybrid", "png"), opt),
    };
    if (!center)
      map.on("moveend", () => {
        const c = map.getCenter();
        lastView = { lat: c.lat, lng: c.lng, zoom: map.getZoom() };
      });
    if (center) dot.current = L.circleMarker([center.lat, center.lng], { radius: 7, color: "#fff", weight: 2, fillColor: "#e0452b", fillOpacity: 1 }).addTo(map);
    map.on("click", async (e) => {
      if (!pickable || busyRef.current) return;
      setAsk(null);
      const { lat, lng } = e.latlng;
      if (dot.current) dot.current.remove();
      dot.current = L.circleMarker([lat, lng], { radius: 6, color: "#e0452b", weight: 2, fillColor: "#e0452b", fillOpacity: 0.9 }).addTo(map);
      busyRef.current = true;
      setBusy(true);
      setMsg("누른 곳의 지번을 찾는 중…");
      const r = await onFind(lng, lat);
      busyRef.current = false;
      if (!mapRef.current) return;
      setBusy(false);
      if (!r || r.error) return setMsg((r && r.error) || "누른 곳의 지번을 찾지 못했습니다.");
      setMsg("");
      lastShape = r.shape || null;
      drawShape(lastShape);
      setAsk({ ...r, at: { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } });
    });
    if (center) drawShape(shape);
    else if (lastShape) drawShape(lastShape);
    if (!lastView && !center) locate(true);
    // 상자 크기가 정해진 뒤 다시 맞춤(펼친 직후 회색 칸 방지)
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      me.current = null;
      dot.current = null;
      shapeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tile]);

  useEffect(() => {
    const map = mapRef.current;
    const { base, sat: s, hyb } = layers.current;
    if (!map || !base) return;
    if (sat) {
      base.remove();
      s.addTo(map);
      hyb.addTo(map);
    } else {
      s.remove();
      hyb.remove();
      base.addTo(map);
    }
  }, [sat]);

  return (
    <div className="br-map">
      <div className="br-map-bar">
        <button type="button" onClick={() => locate(false)} disabled={busy}>
          📍 내 위치
        </button>
        <button type="button" onClick={() => setSat((v) => !v)}>
          {sat ? "일반 지도" : "위성 지도"}
        </button>
        <button type="button" className="br-map-x" onClick={onClose}>
          지도 닫기
        </button>
      </div>
      <div className="br-map-wrap">
        <div className="br-map-box" ref={box} />
        {ask && (
          <div className="br-map-ask" role="dialog" aria-label="건축물대장 조회 확인">
            <div className="br-map-ask-q">{askQ}</div>
            <div className="br-map-ask-a">
              <b>{ask.pick.road || ask.pick.jibun}</b>
              {ask.pick.road && <small>{ask.pick.jibun}</small>}
            </div>
            <div className="br-map-ask-btns">
              <button type="button" onClick={() => setAsk(null)}>
                취소
              </button>
              <button type="button" className="go" data-edit onClick={() => onChoose(ask.pick, ask.at)}>
                {goLabel}
              </button>
            </div>
          </div>
        )}
      </div>
      {tileBad ? (
        <div className="br-err">지도를 불러오지 못했습니다(행정망 등에서 브이월드가 막혔을 수 있습니다). 위 주소 검색을 이용하십시오.</div>
      ) : msg ? (
        <div className={busy ? "br-wait" : "br-map-msg"}>{msg}</div>
      ) : (
        <div className="br-map-msg">{pickable ? `궁금한 건물을 누르면 주소를 보여 드리고, 「${goLabel}」를 누르면 ${goWhat}. 두 손가락으로 넓히면 크게 볼 수 있습니다.` : viewNote}</div>
      )}
    </div>
  );
}
