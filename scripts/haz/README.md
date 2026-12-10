# 위험물시설 기준(별표 4~16) 자료 만들기

기타 자료 › 위험물시설 기준은 `public/docs/haz/haz.json`과 표·그림 `public/docs/haz/b*-*.webp`를 씁니다.
위험물안전관리법 시행규칙 별표 4~16이 개정되면 아래 순서로 다시 만드십시오(파이썬 3, Pillow, poppler-utils 필요).

1. 국가법령정보센터에서 별표 4~16 PDF를 받아 `/tmp/hz/b4.pdf` … `/tmp/hz/b16.pdf`로 둡니다.
2. `python3 scripts/haz/extract.py /tmp/hzw/img` — 줄을 항목(Ⅰ·1.·가.·1)·가)…)으로 나누고, 표·그림·식은 원문 그림으로 잘라 냅니다(`/tmp/hzw/raw.json`).
3. `python3 scripts/haz/refs.py` — 「별표 4 Ⅲ제1호」·「같은 표」·「동호」·「나목 내지 라목」 같은 참조를 찾아 링크합니다(`/tmp/hzw/linked.json`). 끝에 찍히는 DROP은 대상을 찾지 못한 참조입니다.
4. `python3 scripts/haz/slim.py` 후 `cp /tmp/hzw/img/*.webp public/docs/haz/`.
5. `src/components/HazTab.js`의 `HAZ_ASOF`(기준일)를 바꾸고 `src/law/haz.test.js`를 돌립니다.
