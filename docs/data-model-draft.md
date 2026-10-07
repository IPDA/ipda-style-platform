# 데이터 항목 초안

이 문서는 초기 설계 메모이며, 실제 테이블과 필드는 테스트 과정에서 조정한다. MVP에서는 먼저 상의 등록과 Fit·가상 피팅 흐름을 완성하고, 하의 등은 측정 항목을 확장해 지원한다.

## 사용자 프로필 (UserProfile)

| 항목 | 형식 예시 | 설명 |
| --- | --- | --- |
| id | UUID 또는 BIGINT | 내부 식별자 |
| height_cm | 정수/소수 | 키(cm), 필요한 추천 흐름에서만 사용 |
| shoulder_width_cm | 소수 | 어깨너비(cm) |
| chest_circumference_cm | 소수 | 가슴둘레(cm) |
| waist_circumference_cm | 소수 | 허리둘레(cm), 선택 입력 |
| hip_circumference_cm | 소수 | 엉덩이둘레(cm), 선택 입력 |
| preferred_fit | enum | 선호 핏: TIGHT, REGULAR, LOOSE |
| created_at / updated_at | datetime | 생성·수정 시각 |

이름, 연락처 등 추천에 꼭 필요하지 않은 식별정보는 초기 MVP에서 수집하지 않는다. 치수는 cm로 통일하고 사용자 입력값은 선택적으로 둘 수 있다.

## 의류 (Garment)

| 항목 | 형식 예시 | 설명 |
| --- | --- | --- |
| id | UUID 또는 BIGINT | 의류 식별자 |
| owner_profile_id | UUID 또는 BIGINT | 등록한 사용자 프로필 |
| name | 문자열 | 사용자가 알아볼 의류명 |
| category | enum | 초기에는 TOP 중심, 이후 BOTTOM 등 확장 |
| size_label | 문자열 | 표기 사이즈 (예: M) |
| color | 문자열 | 대표 색상 |
| style_tags | 문자열 배열/관계 테이블 | 캐주얼, 미니멀 등 스타일 태그 |
| image_ref | 문자열 | 저장된 의류 이미지 경로 또는 URL |
| created_at / updated_at | datetime | 생성·수정 시각 |

### 치수 기준 (모두 cm)

상의는 가슴단면, 어깨너비, 소매길이, 총장을 우선 사용한다. 가슴둘레와 가슴단면을 비교할 때는 단위와 측정 방식을 맞춘다. 상품 상세 페이지에서 가져온 치수인지 직접 측정한 값인지 출처도 구분한다. 카테고리별로 해당하지 않는 치수는 비워둘 수 있다.

## 가상 피팅 작업 (TryOnJob)

| 항목 | 형식 예시 | 설명 |
| --- | --- | --- |
| id | UUID 또는 BIGINT | 작업 식별자 |
| profile_id | UUID 또는 BIGINT | 요청한 프로필 |
| garment_id | UUID 또는 BIGINT | 착용할 의류 |
| status | enum | PENDING, RUNNING, SUCCEEDED, FAILED |
| person_image_ref | 문자열 | 입력 인물 이미지 참조 |
| result_image_ref | 문자열 | 생성 결과 이미지 참조 |
| error_code | 문자열 | 실패 시 내부 오류 코드 |
| requested_at / completed_at | datetime | 요청·완료 시각 |

이미지 원본을 데이터베이스에 직접 저장하기보다 파일 저장소 참조를 사용한다. 실제 사용자 이미지는 동의와 접근 통제를 전제로 하고, MVP 테스트는 공개 허용 또는 팀 제작 샘플 이미지로 진행하며 보관 기간과 삭제 기준을 정한다.

## 코디 추천 응답 (초기에는 저장 생략)

추천 결과는 우선 API 응답으로 계산한다. 각 후보에 garment_id, rank, score, fit_label, 추천 사유를 포함할 수 있다. 점수 규칙과 가중치는 별도 실험 후 확정하고, 초기에 모델 기반 성능을 주장하지 않는다.

## 구현 전 결정할 사항

- UUID와 자동 증가 숫자 키 중 선택
- 이미지 저장 위치, 허용 파일 형식·크기, 보관 및 삭제 정책
- 상의별 측정 위치와 단면/둘레 표준화
- 필수 입력과 선택 입력, 치수 누락 시 처리 규칙
- 추천 점수 계산과 Fit 구간 경계값
