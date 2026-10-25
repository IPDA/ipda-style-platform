# IPDA frontend

React/CSS 화면, 브라우저 실측 계산, Node 로컬 API 프록시입니다. 실행은 상위 폴더 `실행.cmd` 또는 `pnpm build` → `pnpm start`를 사용합니다. 개발은 `pnpm dev`입니다.

- `src/data/zara-products.mjs`: ZARA 8개 공개 상품의 확인 정보. 3개 상품, 14개 사이즈의 공식 실측과 단독 사진 포함.
- `src/pages/ProductImportPage.jsx`: 상품 링크 입력·가져오기·출처 확인·편집/피팅 연결.
- `lib/product-import.mjs`: 공개 상품 메타데이터·이미지 가져오기. 동적 페이지와 자동 조회 제한 시 제약이 있습니다.
- `server.mjs`: 상품 URL/이미지 API와 OOTDiffusion 프록시. 등록된 ZARA 동일 상품은 조회 제한 시 명시적으로 기존 확인 정보를 반환합니다.
- `src/figma-theme.css`: Figma의 Noto Sans KR·Brown 스타일과 모바일 5개 탭.
- `src/lib/fit.mjs`: 검증 전 초기 규칙. Fit은 실착 정확도가 아닙니다.
- `src/lib/storage.mjs`: 의류 IndexedDB, 신체정보 localStorage. 인물 사진·새 생성 결과는 메모리만 사용합니다.

이전 `products.mjs`, `generated-example.json`, `docs/vton-probe.json`은 초기 OOTDiffusion 예시 자료입니다. 현재 기본 카탈로그에는 연결하지 않으며 ZARA 생성·성능 결과로 해석하지 않습니다. 상세는 상위 [README](../README.md), [구현·출처·제약](../docs/figma-zara-import.md)를 참고하세요.

## 중간발표 시연 추가

`CatalogPage.jsx`의 상품 검색·분류·실측 필터와 상세→실측→옷장 경로를 제공합니다. `ProductImportPage`의 시연 자료 버튼은 `mode: catalog`로 로컬 확인 자료만 읽습니다. 실시간 가져오기는 `mode: live`입니다. `src/lib/export.mjs`는 비교표 CSV 저장, `scripts/launch.mjs`는 기존 서버 확인과 실행 안내를 담당합니다. 현재 시연 기준 문서는 `../docs/demo-stage.md`입니다. VTON 모델 코드는 이번 단계에서 변경하지 않았습니다.
