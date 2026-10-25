# IPDA 데이터 모델 초안

이 문서는 이번 시연의 브라우저 저장 계약과 향후 서버 스키마의 논리 모델이다. 실제 Spring Boot·MySQL 테이블이 이미 구현되었다는 뜻은 아니다. 속성명은 API 확정 시 코드와 맞추되 단위, 대응 부위, 상품/옵션/보유 관계를 유지한다.

## 1. 기본 원칙

- 신체 가슴둘레와 의류 가슴단면은 서로 다른 항목이다. 이름에서 둘레·단면·폭을 구분한다.
- 치수는 cm, 체중은 kg를 사용한다. 키·체중만으로 가슴둘레나 어깨너비를 추정하지 않는다.
- **Product(공통 상품) / SizeOption(옵션별 실측) / WardrobeItem(내가 등록한 의류)**을 구분한다. 구매 후보는 옷장 소유자 없이도 존재할 수 있다.
- 미입력은 null이다. 0으로 대체하지 않으며 없는 치수를 자동으로 만들어 점수에 넣지 않는다.
- 사진 기반 가상 착용은 실측이 없어도 지원 모델의 이미지 조건을 만족하면 요청할 수 있다. 필수 치수가 없으면 Fit 점수만 보류한다.
- 등록 분류는 TOP / BOTTOM / OUTER / OTHER이며, 현재 분석·VTON은 TOP만 지원한다.

## 2. 신체 프로필 `BodyProfile`

| 항목 | 타입/단위 | 용도 |
| --- | --- | --- |
| id | string | 게스트 로컬 식별자; 실제 인증 계정 ID와 구분 |
| heightCm | number/null, cm | 체형 참고 |
| weightKg | number/null, kg | 체형 참고 |
| chestCircumferenceCm | number/null, cm | 상의 가슴 분석에 필수 |
| shoulderWidthCm | number/null, cm | 대응 어깨 폭 분석에 선택 사용 |
| waistCircumferenceCm | number/null, cm | 저장 가능, 현 상의 계산에는 사용하지 않음 |
| hipCircumferenceCm | number/null, cm | 엉덩이둘레. ‘골반둘레’와 혼용하지 않음 |
| preferredFit | TIGHT / REGULAR / LOOSE | 분석 기준 선택 |
| exampleFields | string[] | 가상 예시가 남아 있는 신체 항목. 직접 수정한 항목만 배열에서 제외 |
| isExample | boolean | exampleFields에 남은 항목이 있으면 true. 일부 수정만으로 전체를 직접 실측으로 바꾸지 않음 |
| updatedAt | ISO datetime | 수정 시각 |

인물 사진은 프로필 영구 저장 필드에 넣지 않는다. 현재 업로드는 브라우저 메모리에만 존재하며 모델 요청 시 별도 동의를 확인한다. 이름·연락처·학번 등 피팅에 필요하지 않은 식별정보는 수집하지 않는다.

## 3. 공통 상품 `Product`

| 항목 | 타입 | 설명 |
| --- | --- | --- |
| id | string | 상품 공통 식별자 |
| name | string | 표시 이름 |
| category | TOP / BOTTOM / OUTER / OTHER | 등록 분류 |
| subcategory | string/null | 티셔츠, 셔츠 등 |
| brand | string/null | 선택 입력 |
| frontImage | asset reference | 정면 사진 |
| backImage / thumbnail | asset reference/null | 선택 이미지 |
| color | string/null | 대표 색상 |
| styleTags | string[] | 스타일 태그 |
| season | string[] | 선택 계절 |
| material | string/null | 소재 |
| stretchLevel | string/null | 신축성 메모; 현재 점수에 자동 반영하지 않음 |
| source | object | 상품 출처/직접 등록/연구 예시 여부 |
| createdAt / updatedAt | ISO datetime | 생성·수정 시각 |

## 4. 사이즈 옵션 `SizeOption`

상품에 옵션 배열을 두거나 관계형 테이블로 분리한다. 사이즈 표시 문자열 자체는 서로 다른 상품에서 유일하지 않다.

| 항목 | 타입/단위 | 설명 |
| --- | --- | --- |
| id | string | 옵션 식별자 |
| productId | string | 같은 상품의 공통 ID |
| sizeLabel | string | S / M / L / FREE 등 |
| chestFlatCm | number/null, cm | 가슴단면 |
| shoulderWidthCm | number/null, cm | 의류 어깨너비 |
| sleeveLengthCm | number/null, cm | 소매길이, 현재 참고 실측 |
| garmentLengthCm | number/null, cm | 총장, 현재 참고 실측 |
| waistFlatCm | number/null, cm | 하의 등에서 저장 가능, 현재 미분석 |
| thighFlatCm / riseCm / hemFlatCm | number/null, cm | 하의 실측 저장, 현재 미분석 |
| measurementMeta | object | 측정 위치/단위/방법/출처/확인일 |

`measurementMeta`는 unit='cm', 측정 방법(flat_width / linear_width / linear_length 등), sourceKind(SYNTHETIC_DEMO / SELLER_SIZE_CHART / USER_MEASURED), sourceRef, recordedAt을 기록한다. 모든 기본 시연 옵션은 SYNTHETIC_DEMO다. 사진 속 실제 제품을 측정한 자료로 취급하지 않는다.

상의는 가슴단면/어깨너비가 분석 후보이다. 총장/소매는 직접 대응하는 신체값과 측정 기준이 없으므로 현재 점수나 부위 판정에 사용하지 않는다. 하의의 허벅지단면과 신체 엉덩이둘레를 비교하지 않는다. `hem_widt` 같은 초안 오기는 `hemFlatCm`/`hem_width` 등 완전한 이름으로 수정한다.

## 5. 옷장 `WardrobeItem`

| 항목 | 설명 |
| --- | --- |
| id | 옷장 항목 식별자 |
| profileId | 로컬 프로필 또는 향후 계정 |
| productId | 등록한 공통 상품 |
| selectedSizeOptionId | 보유/선택한 사이즈 |
| productSnapshot | 직접 등록한 의류 정보. 서버 모델에서는 참조 또는 스냅샷 정책 확정 |
| createdAt / updatedAt | 생성·수정 시각 |

현재 의류 사진 Blob과 정보는 이 브라우저의 IndexedDB에 함께 저장한다. 상품 삭제는 해당 의류 사진과 참조 메타데이터 삭제를 포함한다. 의류는 등록·조회·삭제를 지원하고 등록 후 수정은 후속 구현이다. 브라우저 설정에서 사이트 데이터를 지우면 의류도 삭제된다. 앱 내 일괄 초기화 기능 및 서버 공유·계정 동기화는 미구현이다. 의류 정보 저장과 사용자 신체 사진/생성 결과 저장을 같은 범위로 설명하지 않는다.

## 6. Fit 입력과 결과

### 계산 계약

입력: profile, product category, sizeOptions, preferredFit, ruleVersion. 같은 상품의 비교는 공통 실측 부위 집합 P를 먼저 만든 뒤 모든 사이즈에 동일하게 적용한다.

- 가슴: `e = 2 * chestFlatCm - chestCircumferenceCm`.
- 어깨: `e = shoulderWidthCm - body.shoulderWidthCm`.
- 측정 위치·방법이 대응하는 부위만 P에 포함한다.
- 가슴 입력이 필수다. 사용자 또는 비교 옵션에서 필수 치수가 없으면 수치 입력을 요청하고 종합 점수/최적 사이즈를 보류한다.
- 어깨가 사용자 또는 옵션 중 하나에서 빠졌다면 모든 비교 사이즈에서 어깨를 제외한다. 사용 항목과 제외 이유를 표시한다.

부위별 점수와 종합 점수:

```text
s_p = max(0, 1 - abs(e_p - mu_p) / tau_p)
Fit = sum(w_p * s_p for p in P) / sum(w_p for p in P)
tau_p > 0; w_p >= 0; sum(w_p) > 0
```

Fit은 0–1이다. 화면은 Fit*100을 반올림해 ‘참고 점수 /100’으로 표시할 수 있다. 정확도, 확률 또는 실제 착용 성공률이 아니다. 적정 범주의 하한/상한은 tau(점수 감소 폭)와 별도로 둔다. 부위 판정은 여유 부족 / 적정 / 여유 과다로 제공하며 선호 핏과 구분한다.

### 응답 예시 필드

```text
status: READY | INSUFFICIENT_INPUT | UNSUPPORTED_CATEGORY
ruleVersion
preferredFit
usedParts: [CHEST, SHOULDER]
excludedParts: [{part, reason}]
missingRequiredInputs: []
sizeResults: [{sizeOptionId, fit01, parts:[{part, bodyCm,
  garmentCm, easeCm, referenceRangeCm, label, partScore01}]}]
recommendedSizeOptionId: optional
```

입력 스냅샷과 규칙 버전을 함께 보존해야 변경 전 결과의 근거를 다시 확인할 수 있다. 초기 목표 여유분·범위·가중치는 실착 평가 전 가정이다. 카테고리·선호 핏마다 보정이 필요하다.

기본 가상 예시: 신체 가슴95/어깨42cm, M 가슴단면54/어깨44cm → 여유분13/2cm. 레귤러 초기 기준(mu=12/2, tau=8/2, w=0.75/0.25)에서는 Fit=0.90625, 화면91/100이다. 이 값은 예시 인물의 실제 치수나 검증 성능이 아니다.

## 7. 가상 피팅 작업 `TryOnJob`

| 항목 | 설명 |
| --- | --- |
| id | 작업 식별자 |
| personInputId / garmentInputId | 현재 입력의 식별값. 변경 시 이전 결과 무효화 |
| productId / category | 선택 상품과 상의 지원 범위 |
| modelId / modelVersion | 모델과 실행 구성 |
| acceptsMeasurementCondition | 사이즈/실측 조건 반영 지원 여부 |
| requestedSizeOptionId | 지원 모델에서만 생성 조건으로 전달 |
| status | IDLE / PENDING / RUNNING / SUCCEEDED / FAILED / CANCELLED |
| resultImage | 현재 브라우저 메모리 참조 |
| resultSource | LIVE_GENERATION / SAVED_PUBLIC_EXAMPLE |
| errorCode | 실패 사유 코드 |
| requestedAt / completedAt | 시각 |

현재 OOTDiffusion 경로는 `acceptsMeasurementCondition=false`다. 사이즈/신체 치수는 생성 입력에 포함되지 않는다. 사이즈 선택은 별도 Fit 결과만 갱신한다. 인물이나 상품 사진 변경 시 이전 결과를 무효화한다. 기본 저장 공개 예제는 해당 인물·상품 조합에만 표시한다.

## 8. 향후 서버 이전

Spring Boot는 검증·인증·저장·작업 상태 API를 제공하고, MySQL은 메타데이터와 관계를 보관한다. 이미지 바이너리는 별도 파일 저장소 참조로 관리한다. Python 분석 모듈은 Fit 규칙과 모델 어댑터를 담당하는 계획이다. 현재 Node 프록시/IndexedDB를 이미 완성된 서버 DB로 설명하지 않는다.

## 원문 근거

- 최신 계획서 5–7쪽: 신체·의류 구조화, 여유분, 부위별 가중치, 초기 규칙, Python 분석·웹 구조.
- 최종 논문 1–2쪽: 상품 사이즈별 비교, 공통 P, 필수 입력 보류, Fit 정규화와 별도 부위 판정, 모델 입력 조건에 따른 이미지 해석.
- 정은 PDF 1–4쪽: 입력 항목, 상의/하의 실측, CLOTHING/CLOTHING_MEASUREMENT 초안. 브랜드·사이즈옵션·단위·출처·수정일을 보완했다.
