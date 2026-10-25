# Backend · Spring Boot 구현 예정

최종 프로젝트의 프로필/상품/사이즈/옷장 REST API, MySQL 접근, 입력 검증, 사진 권한/보관 정책과 작업 상태를 담당합니다. 현재 Java/Spring Boot 실행 코드는 없습니다.

## 경계

- 프론트엔드가 직접 의존하는 공통 API를 제공합니다.
- 상품과 상품 사이즈옵션, 보유 의류를 구분해 저장합니다.
- 실측 분석 요청을 분석 모듈에 전달하고 사용 부위·기준·결과를 반환합니다.
- VTON 요청을 Python/외부 모델 어댑터로 전달하고 요청·취소·실패 상태를 관리합니다.
- 초기 규칙을 서버로 옮겨도 공통 P, 필수값 누락 시 보류, 별도 여유 방향, 0~1 Fit 계약을 유지합니다.

현재 프론트엔드의 `server.mjs`는 시연용 Node 프록시입니다. Spring Boot/MySQL이 연결되어 있다고 발표하지 않습니다. `docs/roles-and-architecture.md`, `docs/data-model-draft.md`의 설계를 구현 기준으로 삼습니다.
