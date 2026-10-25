# 상품 URL 가져오기 계약

`lib/product-import.mjs`는 Node 24 기본 모듈만 사용한다. 상품 사이트의 공개 HTML에 이미 포함된 JSON-LD, Open Graph/meta 및 일부 공개 JSON 데이터에서 상품 정보를 읽는다. 로그인, JavaScript 보안 확인, CAPTCHA, 자동 접근 제한을 우회하지 않는다. 사이트에 따라 일부 정보가 없거나 가져오기가 실패할 수 있다.

## 서버 연결

```js
import { importProduct, fetchProductImage, ProductImportError } from './lib/product-import.mjs';

const preview = await importProduct(requestBody.url, { signal: requestAbortSignal });
// preview를 프런트에 반환하고, 사용자가 확인·수정한 후 등록하도록 한다.

const image = await fetchProductImage(imageUrl, { signal: requestAbortSignal });
// image.bytes는 Buffer, image.mime은 image/jpeg | image/png | image/webp.
```

서버는 JSON 응답과 이미지 응답 모두 `Cache-Control: no-store`를 적용하는 것을 권장한다. 에러 객체는 `code`, `message`, `status`를 제공한다. 내부 예외 내용, DNS 결과, 토큰 등을 클라이언트에 노출하지 않는다. 가져오기와 저장은 분리하며, 이 함수는 상품·사진을 디스크에 저장하지 않는다.

## 반환 형태

```text
{
  product: {
    name, brand, category: TOP | BOTTOM | OUTER | OTHER,
    type, image, images: [HTTPS URL, ...],
    sourceUrl, sourceHost, sourceFetchedAt: ISO timestamp,
    dataSource: imported,
    sizes: [{
      name: 원본 표기 사이즈 또는 사이즈 확인 필요,
      chest: null, shoulder: null, length: null, sleeve: null,
      waist: null, thigh: null, rise: null, hem: null
    }, ...],
    color, material, description,
    price: number | null, currency: ISO 통화 코드 또는 빈 문자열,
    styleTags: [], owned: false
  },
  fields: [공개 페이지에서 확인한 필드 이름, ...],
  warnings: [사용자에게 표시할 안내, ...],
  method: json-ld | embedded-json | open-graph
}
```

- `id`, 등록 일시와 소유 여부 변경은 저장 단계에서 부여한다.
- 상품명·사진을 함께 확인할 수 있어야 미리보기를 반환한다.
- `image`는 첫 번째 공개 HTTPS 이미지이며 `images`는 최대 8개 후보다. 각 후보의 URL과 DNS는 검사하지만 실제 사진 파일 검증은 `fetchProductImage` 호출 때 수행한다.
- `fields`의 `sizes`는 원본의 표기 사이즈를 읽었다는 뜻이다. 실측값을 읽었다는 뜻이 아니다.
- 상품 치수를 생성·추정하지 않는다. 모든 치수는 항상 `null`이며, 실제 의류의 대응 부위와 단위를 확인해 사용자가 입력한 뒤 실측 핏을 계산한다.
- 의류 이름에 기반한 `category` 분류도 사용자가 최종 확인한다. 스타일·계절·신축성은 추정하지 않는다.
- 사이즈나 실측 조건을 받지 않는 VTON에는 상품 사진만 전달하고, 사이즈별로 이미지가 달라진다고 표시하지 않는다.
- 사이트의 가격 단위·판매 여부가 달라질 수 있으므로 원본 페이지 링크와 가져온 시각을 함께 표시한다. 정수 금액의 단위를 임의로 100으로 나누지 않는다.
- HTML의 `size`, `hasVariant`, `offers`, 일부 공개 `detail.colors[].sizes`에서 표기 사이즈를 읽는다. 재고나 구매 가능 여부를 검증했다는 의미는 아니다.

## 범위 및 실패 처리

1. HTTPS만 허용하고 URL의 사용자 정보와 443 이외의 포트는 거부한다.
2. DNS의 모든 응답 주소를 검사하고 공개 주소 하나로 소켓 연결을 고정한다. 리디렉션은 최대 4회이며 매번 같은 검사를 수행한다.
3. 사설·루프백·링크 로컬·메타데이터·IPv4-mapped IPv6·주요 예약 주소를 차단한다. 별도의 프록시 환경 변수를 읽지 않는다.
4. 전체 처리 시간은 요청 1회 기준 20초다. HTML은 압축 해제 후 최대 4 MiB, 사진은 최대 5 MiB다.
5. 상품 사이트가 401/403/429 또는 보안 확인 페이지를 반환하면 `SITE_BLOCKED`로 실패한다. 해당 화면을 통과하거나 숨은 API를 호출하지 않는다.
6. 사진은 응답 MIME과 PNG/JPEG/WebP 매직 바이트가 일치해야 한다. SVG·HTML은 거부한다.
7. 쇼핑몰 홈 링크는 거부한다. 공개 HTML에서 확인할 수 없는 필드는 빈 문자열/null로 두거나 상품명·사진이 모두 없으면 실패한다.
8. 서버 측 URL 검증을 프런트 검증으로 대체하지 않는다. 외부 상품 정보를 `innerHTML`로 렌더링하지 않는다.

대표 에러: `INVALID_URL`, `UNSAFE_URL`, `PRODUCT_PAGE_REQUIRED`, `SITE_BLOCKED`, `PRODUCT_NOT_FOUND`, `PRODUCT_DATA_UNAVAILABLE`, `PRODUCT_IMAGE_UNAVAILABLE`, `FETCH_TIMEOUT`, `FETCH_CANCELLED`, `CONTENT_TOO_LARGE`, `UNSUPPORTED_IMAGE`.

이 모듈을 작성한 단계에서는 자동 테스트와 외부 요청 실행을 수행하지 않았다. 실제 사이트별 제공 필드는 공개 HTML과 접근 정책에 따라 달라진다.

## 시연용 카탈로그 요청

`POST /api/products/import` 본문에 `{url, mode: "catalog"}`를 전달하면 등록된 동일 ZARA KR 상품의 확인 자료만 반환합니다. 외부 사이트에는 요청하지 않습니다. 응답 method는 `catalog-snapshot`이며 원래 sourceFetchedAt과 현재 checkedAt을 구분합니다. 등록 자료가 없으면 CATALOG_PRODUCT_NOT_FOUND입니다. `{url, mode: "live"}` 또는 mode 생략은 기존 공개 페이지 조회와 제한 시 확인 자료 대체 경로입니다.
