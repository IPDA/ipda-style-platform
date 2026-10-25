import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createGunzip, createInflate, createBrotliDecompress } from 'node:zlib';

const HTML_LIMIT = 4 * 1024 * 1024;
const IMAGE_LIMIT = 5 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 4;
const SIZE_KEYS = ['chest', 'shoulder', 'length', 'sleeve', 'waist', 'thigh', 'rise', 'hem'];

export class ProductImportError extends Error {
  constructor(code, message, status = 422) {
    super(message);
    this.name = 'ProductImportError';
    this.code = code;
    this.status = status;
  }
}

const error = (code, message, status) => new ProductImportError(code, message, status);

function publicIPv4(address) {
  const p = address.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b, c] = p;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

function publicAddress(address) {
  if (isIP(address) === 4) return publicIPv4(address);
  if (isIP(address) !== 6) return false;
  // Global unicast only. This also rejects loopback, mapped IPv4, NAT64,
  // unique-local, link-local, multicast and cloud metadata address ranges.
  const normalized = address.toLowerCase();
  if (normalized.includes('.')) return false;
  const first = parseInt(normalized.split(':')[0], 16);
  if (!Number.isInteger(first) || first < 0x2000 || first > 0x3fff) return false;
  if (first === 0x2002) return false; // 6to4 embeds an IPv4 destination.
  const second = parseInt(normalized.split(':')[1] || '0', 16);
  if (first === 0x2001 && (second === 0 || second === 0xdb8 || (second >= 0x10 && second <= 0x2f))) return false;
  return true;
}

function normalizedUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length > 4096) {
    throw error('INVALID_URL', '상품 상세 페이지의 HTTPS 링크를 입력해 주세요.', 400);
  }
  let url;
  try { url = new URL(rawUrl.trim()); }
  catch { throw error('INVALID_URL', '올바른 상품 링크를 입력해 주세요.', 400); }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) {
    throw error('UNSAFE_URL', '로그인 정보나 별도 포트가 없는 HTTPS 상품 링크만 사용할 수 있어요.', 400);
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!hostname || hostname.includes('%') || /(?:^|\.)(?:localhost|local|internal|home|lan|onion)$/i.test(hostname)) {
    throw error('UNSAFE_URL', '공개 쇼핑몰의 상품 링크만 사용할 수 있어요.', 400);
  }
  if (isIP(hostname) && !publicAddress(hostname)) {
    throw error('UNSAFE_URL', '내부 네트워크 주소에는 연결할 수 없어요.', 400);
  }
  url.hash = '';
  return url;
}

function context(signal) {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort(signal?.reason);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, TIMEOUT_MS);
  timer.unref?.();
  return {
    signal: controller.signal,
    dns: new Map(),
    dispose() { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); },
    normalizeError(cause) {
      if (cause instanceof ProductImportError) return cause;
      if (timedOut) return error('FETCH_TIMEOUT', '상품 사이트의 응답이 늦어 가져오기를 중단했어요. 잠시 후 다시 시도해 주세요.', 504);
      if (controller.signal.aborted) return error('FETCH_CANCELLED', '상품 정보 가져오기가 취소되었어요.', 499);
      return error('FETCH_FAILED', '상품 사이트에 연결하지 못했어요. 링크를 확인하거나 정보를 직접 입력해 주세요.', 502);
    },
  };
}

function aborted(signal) {
  if (signal.aborted) throw error('FETCH_CANCELLED', '상품 정보 가져오기가 취소되었어요.', 499);
}

function withAbort(promise, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { Promise.resolve(promise).catch(() => {}); reject(signal.reason ?? new Error('Aborted')); return; }
    const onAbort = () => { cleanup(); reject(signal.reason ?? new Error('Aborted')); };
    const cleanup = () => signal.removeEventListener('abort', onAbort);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(value => { cleanup(); resolve(value); }, cause => { cleanup(); reject(cause); });
  });
}

async function checkedTarget(rawUrl, ctx) {
  aborted(ctx.signal);
  const url = normalizedUrl(rawUrl instanceof URL ? rawUrl.href : rawUrl);
  const hostname = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  let addresses;
  if (isIP(hostname)) addresses = [{ address: hostname, family: isIP(hostname) }];
  else {
    if (!ctx.dns.has(hostname)) ctx.dns.set(hostname, lookup(hostname, { all: true, verbatim: true }));
    try { addresses = await withAbort(ctx.dns.get(hostname), ctx.signal); }
    catch (cause) { aborted(ctx.signal); throw error('HOST_UNAVAILABLE', '상품 사이트의 주소를 확인하지 못했어요.', 502); }
  }
  if (!addresses.length || addresses.some(({ address }) => !publicAddress(address))) {
    throw error('UNSAFE_URL', '공개 인터넷 주소에서만 상품 정보를 가져올 수 있어요.', 400);
  }
  // The socket uses this exact checked address. DNS is never repeated by https.request.
  return { url, address: addresses.find(item => item.family === 4) ?? addresses[0] };
}

async function requestOnce(target, ctx, limit, accept) {
  return new Promise((resolve, reject) => {
    const { url, address } = target;
    const req = https.request(url, {
      method: 'GET',
      signal: ctx.signal,
      agent: false,
      headers: {
        'User-Agent': 'IPDA-ProductPreview/1.0',
        Accept: accept,
        'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.7',
        'Accept-Encoding': 'identity',
      },
      lookup(_hostname, options, callback) {
        if (options?.all) callback(null, [address]);
        else callback(null, address.address, address.family);
      },
    }, response => {
      const status = response.statusCode ?? 0;
      const headers = response.headers;
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        resolve({ status, headers, bytes: Buffer.alloc(0) });
        return;
      }
      if (Number(headers['content-length']) > limit) {
        response.destroy();
        reject(error('CONTENT_TOO_LARGE', '상품 사이트의 파일이 너무 커서 가져올 수 없어요.', 413));
        return;
      }
      let stream = response;
      const encoding = String(headers['content-encoding'] ?? '').toLowerCase().trim();
      if (encoding === 'gzip') stream = response.pipe(createGunzip());
      else if (encoding === 'deflate') stream = response.pipe(createInflate());
      else if (encoding === 'br') stream = response.pipe(createBrotliDecompress());
      else if (encoding && encoding !== 'identity') {
        response.destroy();
        reject(error('UNSUPPORTED_RESPONSE', '이 사이트의 응답 형식은 아직 지원하지 않아요.', 422));
        return;
      }
      let length = 0;
      const chunks = [];
      const fail = cause => { stream.destroy(); response.destroy(); reject(cause); };
      response.on('error', fail);
      stream.on('error', cause => reject(cause));
      stream.on('data', chunk => {
        length += chunk.length;
        if (length > limit) fail(error('CONTENT_TOO_LARGE', '상품 사이트의 파일이 너무 커서 가져올 수 없어요.', 413));
        else chunks.push(chunk);
      });
      stream.on('end', () => resolve({ status, headers, bytes: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

async function publicFetch(rawUrl, ctx, { limit, accept }) {
  let target = await checkedTarget(rawUrl, ctx);
  for (let count = 0; count <= MAX_REDIRECTS; count += 1) {
    const result = await requestOnce(target, ctx, limit, accept);
    if ([301, 302, 303, 307, 308].includes(result.status)) {
      if (!result.headers.location || count === MAX_REDIRECTS) throw error('REDIRECT_LIMIT', '상품 링크의 이동이 너무 많아요. 최종 상품 주소를 입력해 주세요.', 422);
      let next;
      try { next = new URL(result.headers.location, target.url).href; }
      catch { throw error('INVALID_REDIRECT', '상품 사이트가 올바르지 않은 이동 주소를 보냈어요.', 502); }
      target = await checkedTarget(next, ctx);
      continue;
    }
    if ([401, 403, 407, 429, 503].includes(result.status)) {
      throw error('SITE_BLOCKED', '사이트에서 자동 정보 읽기를 제한하고 있어요. 상품 사진과 정보를 직접 등록해 주세요.', 422);
    }
    if (result.status === 404 || result.status === 410) throw error('PRODUCT_NOT_FOUND', '상품 페이지를 찾지 못했어요. 판매 중인 상품의 상세 링크인지 확인해 주세요.', 404);
    if (result.status < 200 || result.status >= 300) throw error('SITE_RESPONSE_ERROR', '상품 사이트에서 정상적인 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.', 502);
    return { ...result, url: target.url };
  }
  throw error('REDIRECT_LIMIT', '최종 상품 주소를 입력해 주세요.', 422);
}

const NAMED_ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
function entities(value) {
  return String(value ?? '').replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, key) => {
    if (key[0] !== '#') return NAMED_ENTITIES[key.toLowerCase()] ?? match;
    const code = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : '';
  });
}

function text(value, max = 500) {
  if (value == null) return '';
  if (typeof value === 'object') return text(value.name ?? value.value ?? value.label ?? value.text, max);
  return entities(value).replace(/<[^>]{0,2000}>/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function attrs(source) {
  const result = Object.create(null);
  const regex = /([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let match;
  while ((match = regex.exec(source))) result[match[1].toLowerCase()] = entities(match[2] ?? match[3] ?? match[4]);
  return result;
}

function readMeta(html) {
  const meta = new Map();
  for (const match of html.matchAll(/<meta\b([^>]{0,8192})>/gi)) {
    const a = attrs(match[1]);
    const key = (a.property ?? a.name ?? a.itemprop ?? '').toLowerCase();
    if (key && a.content && !meta.has(key)) meta.set(key, a.content);
  }
  return meta;
}

function parseJson(value) {
  try { return JSON.parse(value.trim().replace(/^<!--\s*/, '').replace(/\s*-->$/, '')); }
  catch { return null; }
}

function readDocuments(html) {
  const documents = [];
  for (const match of html.matchAll(/<script\b([^>]{0,8192})>([\s\S]*?)<\/script\s*>/gi)) {
    const a = attrs(match[1]);
    if (/application\/(?:ld\+json|json)/i.test(a.type ?? '') || /__(?:NEXT_DATA|NUXT_DATA)__/.test(a.id ?? '')) {
      const value = parseJson(match[2]);
      if (value && typeof value === 'object') documents.push({ value, kind: /ld\+json/i.test(a.type ?? '') ? 'json-ld' : 'embedded-json' });
    }
    // Read data assignments only; never evaluate JavaScript or request a hidden API.
    const assignment = /(?:window\.)?(?:__INITIAL_STATE__|__PRELOADED_STATE__|__PRODUCT_DATA__|__NEXT_DATA__|zara\.(?:appConfig|product))\s*=\s*/g;
    let found;
    while ((found = assignment.exec(match[2]))) {
      const source = match[2];
      const start = source.slice(found.index + found[0].length).search(/[\[{]/);
      if (start < 0 || start > 2) continue;
      const offset = found.index + found[0].length + start;
      const json = balancedJson(source, offset);
      const value = json && parseJson(json);
      if (value && typeof value === 'object') documents.push({ value, kind: 'embedded-json' });
    }
    if (documents.length >= 50) break;
  }
  return documents;
}

function balancedJson(source, start) {
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = start; index < Math.min(source.length, start + HTML_LIMIT); index += 1) {
    const ch = source[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === '{' || ch === '[') depth += 1;
    else if ((ch === '}' || ch === ']') && --depth === 0) return source.slice(start, index + 1);
  }
  return null;
}

function schemaType(node, name) {
  return [node?.['@type']].flat().some(value => typeof value === 'string' && value.split(/[\/#]/).at(-1) === name);
}

function walk(root, visit) {
  const queue = [{ value: root, path: '', depth: 0 }];
  let count = 0;
  while (queue.length && count++ < 20_000) {
    const entry = queue.shift();
    if (!entry.value || typeof entry.value !== 'object') continue;
    visit(entry.value, entry.path);
    if (entry.depth >= 12) continue;
    for (const [key, value] of Object.entries(entry.value).slice(0, 500)) {
      if (value && typeof value === 'object') queue.push({ value, path: `${entry.path}.${key}`, depth: entry.depth + 1 });
    }
  }
}

function productPath(url) {
  return /(?:-p\d+\.html|\/(?:products?|items?|goods)\/[^/]+|\/p\/[^/]+|\/pd\/[^/]+)/i.test(url.pathname);
}

function samePage(candidate, url) {
  try {
    const other = new URL(typeof candidate === 'object' ? candidate['@id'] : candidate, url);
    return other.hostname === url.hostname && other.pathname.replace(/\/$/, '') === url.pathname.replace(/\/$/, '');
  } catch { return false; }
}

function findProduct(documents, url) {
  const candidates = [];
  for (const document of documents) walk(document.value, (node, path) => {
    if (Array.isArray(node)) return;
    const schema = schemaType(node, 'Product') || schemaType(node, 'ProductGroup');
    const explicit = /\.(?:product|productDetail|productDetails|productData|productInfo|mainProduct|currentProduct)$/i.test(path);
    const shape = (node.name || node.productName) && (node.image || node.images || node.detail?.colors || node.offers || node.price);
    if (!schema && !(explicit && shape)) return;
    let score = schema ? 10 : 4;
    if (schemaType(node, 'ProductGroup')) score += 2;
    const explicitUrl = node.url ?? node['@id'];
    if (samePage(explicitUrl, url)) score += 20;
    else if (explicitUrl && !String(explicitUrl).startsWith('#')) score -= 12;
    if (/recommend|related|suggest|carousel|itemList/i.test(path)) score -= 20;
    if (/hasVariant|variants/i.test(path)) score -= 2;
    if (node.name || node.productName) score += 2;
    candidates.push({ node, score, kind: document.kind });
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.score > 0 ? candidates[0] : null;
}

function array(value) { return value == null ? [] : Array.isArray(value) ? value : [value]; }
function unique(values) { return [...new Set(values.filter(Boolean))]; }

function imageValues(value) {
  return array(value).flatMap(item => {
    if (typeof item === 'string') return [item];
    if (item && typeof item === 'object') return imageValues(item.url ?? item.contentUrl ?? item.src ?? item.image ?? item.imageUrl);
    return [];
  });
}

function sizeValues(value) {
  return array(value).flatMap(item => {
    const label = text(item, 40);
    return label ? [label] : [];
  });
}

function properties(node, names) {
  return array(node?.additionalProperty).filter(item => names.test(text(item?.name))).map(item => item.value);
}

function numberPrice(value) {
  if (value && typeof value === 'object') return numberPrice(value.value ?? value.price);
  if (value == null || value === '') return null;
  let normalized = typeof value === 'string' ? value.replace(/[\s₩$€£]/g, '') : value;
  if (typeof normalized === 'string' && normalized.includes(',')) {
    if (/^\d{1,3}(?:\.\d{3})*,\d{1,2}$/.test(normalized)) normalized = normalized.replace(/\./g, '').replace(',', '.');
    else if (/^\d+,\d{1,2}$/.test(normalized)) normalized = normalized.replace(',', '.');
    else normalized = normalized.replace(/,/g, '');
  }
  const number = Number(normalized);
  return Number.isFinite(number) && number >= 0 && number <= 1e10 ? number : null;
}

function categoryFor(value) {
  const label = text(value, 300).toLowerCase();
  if (/재킷|자켓|코트|가디건|점퍼|아우터|블레이저|jacket|coat|blazer|cardigan|outerwear|parka|bomber/.test(label)) return 'OUTER';
  if (/팬츠|바지|스커트|데님|청바지|쇼츠|조거|trouser|pants|skirt|jeans|shorts|legging/.test(label)) return 'BOTTOM';
  if (/티셔츠|셔츠|블라우스|상의|니트|스웨터|탑|맨투맨|후드|t-shirt|tshirt|shirt|blouse|sweater|sweatshirt|hoodie|knit|\btop\b/.test(label)) return 'TOP';
  return 'OTHER';
}

function blockedDocument(html, meta, hasProduct) {
  const title = text(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1], 300);
  const pageName = `${title} ${meta.get('og:title') ?? ''}`;
  if (/access denied|just a moment|robot check|verify (?:you are|you're) human|보안 확인|접근이 거부|잠시만 기다/i.test(pageName)) return true;
  const metaRefresh = /<meta\b[^>]*http-equiv\s*=\s*["']?refresh(?:["'\s>])/i.test(html);
  return !hasProduct && (metaRefresh || /(?:cf-chl-|_Incapsula_Resource|id=["']challenge-form|captcha-delivery\.com|automated access.*(?:denied|blocked)|verify you are (?:a )?human|pardon our interruption|perimeterx|px-captcha|akamai.*(?:challenge|bot)|bm-verify)/i.test(html));
}

function extract(html, url) {
  const meta = readMeta(html);
  const documents = readDocuments(html);
  const found = findProduct(documents, url);
  if (blockedDocument(html, meta, Boolean(found))) throw error('SITE_BLOCKED', '사이트에서 보안 확인 또는 자동 접근 제한을 요청했어요. 우회하지 않고 가져오기를 중단했어요. 상품 정보를 직접 입력해 주세요.', 422);
  if (/^\/(?:[a-z]{2}(?:[-_][a-z]{2})?)?\/?$/i.test(url.pathname)) throw error('PRODUCT_PAGE_REQUIRED', '쇼핑몰 첫 화면이 아닌 개별 상품의 상세 링크를 입력해 주세요.', 400);
  const node = found?.node ?? {};
  const variants = array(node.hasVariant ?? node.variants).filter(item => item && typeof item === 'object');
  const colors = array(node.detail?.colors ?? node.colors).filter(item => item && typeof item === 'object');
  const firstColor = colors[0] ?? {};
  const offers = array(node.offers).flatMap(item => array(item?.offers ?? item));
  const offer = offers.find(item => item?.price != null || item?.priceSpecification) ?? offers[0] ?? {};
  const priceSpec = array(offer.priceSpecification)[0] ?? {};
  const name = text(node.name ?? node.productName ?? meta.get('og:title') ?? meta.get('twitter:title') ?? meta.get('title'), 160);
  const description = text(node.description ?? node.detail?.description ?? meta.get('og:description') ?? meta.get('description'), 2000);
  const rawImages = unique([
    ...imageValues(node.image), ...imageValues(node.images), ...imageValues(node.imageUrl),
    ...imageValues(firstColor.image), ...imageValues(firstColor.images),
    ...imageValues(meta.get('og:image:secure_url')), ...imageValues(meta.get('og:image')), ...imageValues(meta.get('twitter:image')),
    ...variants.flatMap(item => imageValues(item.image)),
  ]).slice(0, 12);
  const productEvidence = found || /product/i.test(meta.get('og:type') ?? '') ||
    (meta.has('product:price:amount') && rawImages.length) || (productPath(url) && name && rawImages.length);
  if (!productEvidence || !name || !rawImages.length) throw error('PRODUCT_DATA_UNAVAILABLE', '공개 페이지에서 상품명과 상품 사진을 함께 확인하지 못했어요. JavaScript로만 제공되는 정보는 직접 입력해 주세요.', 422);
  const rawSizes = unique([
    ...sizeValues(node.size ?? node.sizes),
    ...variants.flatMap(item => sizeValues(item.size ?? item.sizes)),
    ...offers.flatMap(item => sizeValues(item.size)),
    ...properties(node, /^(?:size|사이즈|크기)$/i).flatMap(sizeValues),
    ...array(firstColor.sizes).flatMap(item => sizeValues(item?.name ?? item?.label)),
  ]).slice(0, 30);
  const color = text(node.color ?? firstColor.name ?? firstColor.colorName ?? variants[0]?.color ?? properties(node, /^(?:colou?r|색상)$/i)[0], 120);
  const materialValue = node.material ?? node.composition ?? node.detail?.composition ?? properties(node, /material|composition|소재|혼용률/i)[0];
  const material = Array.isArray(materialValue) ? unique(materialValue.map(item => text(item, 100))).join(', ').slice(0, 300) : text(materialValue, 300);
  const brand = text(node.brand ?? node.manufacturer ?? meta.get('product:brand') ?? (/(?:^|\.)zara\.com$/i.test(url.hostname) ? 'ZARA' : ''), 80);
  const price = numberPrice(offer.price ?? priceSpec.price ?? node.price ?? meta.get('product:price:amount') ?? meta.get('og:price:amount'));
  const rawCurrency = text(offer.priceCurrency ?? priceSpec.priceCurrency ?? node.priceCurrency ?? node.currency ?? meta.get('product:price:currency') ?? meta.get('og:price:currency'), 10).toUpperCase();
  const currency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : '';
  const category = categoryFor(`${text(node.category)} ${name}`);
  return { name, description, rawImages, rawSizes, color, material, brand, price, currency, category, method: found?.kind ?? 'open-graph' };
}

/** Public-page metadata import. Size labels never become fabricated measurements. */
export async function importProduct(rawUrl, { signal } = {}) {
  const ctx = context(signal);
  try {
    const response = await publicFetch(rawUrl, ctx, { limit: HTML_LIMIT, accept: 'text/html,application/xhtml+xml;q=0.9' });
    if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(response.headers['content-type'] ?? '')) {
      throw error('NOT_HTML', '상품 사진 파일이 아닌 상품 상세 페이지의 링크를 입력해 주세요.', 422);
    }
    const charset = String(response.headers['content-type']).match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] ?? 'utf-8';
    let html;
    try { html = new TextDecoder(charset).decode(response.bytes); }
    catch { html = response.bytes.toString('utf8'); }
    const values = extract(html, response.url);
    const images = [];
    for (const raw of values.rawImages) {
      let candidate;
      try {
        candidate = new URL(entities(raw), response.url).href;
        const checked = await checkedTarget(candidate, ctx);
        if (!images.includes(checked.url.href)) images.push(checked.url.href);
      } catch (cause) {
        aborted(ctx.signal);
        // Missing/unsafe image URLs are not returned to the browser or proxy.
      }
      if (images.length >= 8) break;
    }
    if (!images.length) throw error('PRODUCT_IMAGE_UNAVAILABLE', '안전하게 불러올 수 있는 상품 사진을 찾지 못했어요. 사진을 직접 등록해 주세요.', 422);
    const sizes = (values.rawSizes.length ? values.rawSizes : ['사이즈 확인 필요']).map(name => ({ name, ...Object.fromEntries(SIZE_KEYS.map(key => [key, null])) }));
    const product = {
      name: values.name, brand: values.brand,
      category: values.category,
      type: ({ TOP: '상의', BOTTOM: '하의', OUTER: '아우터', OTHER: '기타' })[values.category],
      image: images[0], images,
      sourceUrl: response.url.href, sourceHost: response.url.hostname,
      sourceFetchedAt: new Date().toISOString(), dataSource: 'imported',
      sizes, color: values.color, material: values.material,
      description: values.description, price: values.price, currency: values.currency,
      styleTags: [], owned: false,
    };
    const fields = ['name', 'image'];
    for (const key of ['brand', 'color', 'material', 'description', 'currency']) if (product[key]) fields.push(key);
    if (product.category !== 'OTHER') fields.push('category');
    if (product.price != null) fields.push('price');
    if (values.rawSizes.length) fields.push('sizes');
    const warnings = [
      '자동으로 가져온 상품 정보와 사진이 맞는지 확인한 뒤 등록해 주세요. 가격·판매 여부는 원본 상품 페이지를 기준으로 확인하세요.',
      '표기 사이즈는 실제 의류 치수가 아닙니다. 가슴·어깨 등 실측값은 자동 추정하지 않았으며, 입력 전에는 실측 핏 점수를 계산할 수 없어요.',
    ];
    if (!values.rawSizes.length) warnings.push('공개 페이지에서 사이즈 옵션을 확인하지 못했어요. 판매 페이지를 확인해 직접 입력해 주세요.');
    if (values.category === 'OTHER') warnings.push('의류 분류를 자동으로 확인하지 못했어요. 등록 전에 카테고리를 선택해 주세요.');
    if (!values.material) warnings.push('소재 정보는 확인되지 않았어요. 필요한 경우 상품 페이지에서 직접 확인해 주세요.');
    return { product, fields, warnings, method: values.method };
  } catch (cause) {
    if (ctx.signal.aborted && !(cause instanceof ProductImportError && cause.code === 'UNSAFE_URL')) throw ctx.normalizeError(new Error('Aborted'));
    throw ctx.normalizeError(cause);
  } finally { ctx.dispose(); }
}

function imageKind(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Optional image proxy: same DNS/redirect protection, and no SVG/HTML payloads. */
export async function fetchProductImage(rawUrl, { signal } = {}) {
  const ctx = context(signal);
  try {
    const response = await publicFetch(rawUrl, ctx, { limit: IMAGE_LIMIT, accept: 'image/jpeg,image/png,image/webp' });
    const headerMime = String(response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase().replace(/^image\/jpg$/, 'image/jpeg');
    const mime = imageKind(response.bytes);
    if (!mime || headerMime !== mime) throw error('UNSUPPORTED_IMAGE', 'PNG·JPEG·WebP 형식의 실제 상품 사진만 불러올 수 있어요.', 415);
    return { bytes: response.bytes, mime };
  } catch (cause) {
    if (ctx.signal.aborted) throw ctx.normalizeError(new Error('Aborted'));
    throw ctx.normalizeError(cause);
  } finally { ctx.dispose(); }
}
