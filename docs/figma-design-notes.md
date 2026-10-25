# IPDA Figma 반영 근거

## 확인한 화면

- 파일: `By8IziCQIHjQ4Ial8RRrIS` / `IPDA_Project`
- `6:591` Components / Brown: 버튼, 입력, Frosted pebble 내비게이션
- `6:628` Splash: 브랜드 소개, CTA, 이미지 위 어두운 틴트
- `6:695` Home: 27px Bold 두 줄 제목, 342×252 이미지, 3개 빠른 기능
- `6:752` My Closet: 모바일 2열·12px 간격, 16px 사진 모서리
- `6:863` Virtual Try-On: 인물·의류 입력, 52px 주요 버튼

각 노드의 고해상도 `get_design_context` 코드와 동반 스크린샷을 기준으로 기존 React/CSS 구조에 맞춰 구현했다. 추가 CSS 프레임워크는 도입하지 않았다. 기존 입력·옷장·핏 분석 컴포넌트와 상호작용을 재사용했다.

## 디자인 토큰

| 항목 | Figma 값 |
|---|---|
| 폰트 | Noto Sans KR / Regular 400, Bold 700 |
| 배경 | `#f3efea` |
| 표면 | `#faf8f5` |
| 본문 | `#2b2825` |
| 보조 문구 | `#85746a` |
| 주요색 | `#6f6258` |
| 테두리 | `#ddd6cf` |
| 공통 모서리 | 16px |
| 주요 버튼 | 높이 52px, Bold 15px |
| 보조 버튼·입력 | 높이 48px |
| 모바일 가로 여백 | 24px |
| 모바일 내비게이션 | 342×60px, radius 30px, 유리 질감 |
| 내비게이션 활성 항목 | 64×52px, radius 26px |

`src/figma-theme.css`를 최종 스타일시트로 가져와 기존 화면 토큰을 일치시킨다. 모바일은 Figma 390px 화면을 기준으로 만들고, 데스크톱은 같은 토큰을 유지한 반응형 2열·3열 레이아웃으로 확장했다. 웹에 OS 상태바의 가상 시각 `9:41`는 그리지 않았다.

## 실제 폰트

Google Fonts 공식 저장소의 `ofl/notosanskr/NotoSansKR[wght].ttf`를 `public/assets/fonts/NotoSansKR-Variable.ttf`로 저장해 자체 제공한다. 100–900 가변 폰트이며 Figma의 400·700을 그대로 사용한다. `OFL.txt`를 함께 보관했다.

- 원본: https://github.com/google/fonts/tree/main/ofl/notosanskr
- 라이선스: SIL Open Font License 1.1
- 외부 폰트 서버 접속에 의존하지 않는다.

## 이미지와 데이터

사용자가 ZARA 의류로 채우도록 명시했으므로 Figma 샘플 사진 대신 동적인 ZARA 카탈로그 사진을 연결했다. 스플래시와 홈의 큰 사진은 ZARA 상품 사진이며 가상 피팅 결과라고 표시하지 않는다. 상품명·브랜드·가격·원문 링크는 실제 카탈로그 필드에서 읽는다. 실측은 데이터가 있을 때만 비교 가능하다고 표시하고 임의 수치나 Figma 예시 점수 92를 재사용하지 않는다.

내비게이션 아이콘은 Figma 컴포넌트가 제공한 SVG 5개를 `public/assets/figma`에 저장했다. 원래 SVG 루트 width/height는 변경하지 않고 21px 슬롯에서 `background-size: contain`으로 표시한다.

## 기능과 논문 방향

홈 진입점은 가상 피팅, 실측 핏 분석, 의류 등록이다. 상품 링크 가져오기 버튼은 `onImport`에 연결한다. 생성 외관과 실측 비교의 역할을 구분하고, 코디 추천은 후속 계획으로 표시한다. 상품 사진이 있다고 가상 피팅용 단독 의류 이미지가 확보되었다고 간주하지 않는다.

최종 브라우저 시각 확인은 root에서 390px 모바일 및 데스크톱에 대해 수행한다. 이 문서는 구현·출처 근거이며 자동 테스트 결과를 주장하지 않는다.
