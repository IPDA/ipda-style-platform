import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {generateTryOn} from './lib/vton.mjs';
import {importProduct,fetchProductImage} from './lib/product-import.mjs';
import {zaraProducts} from './src/data/zara-products.mjs';
const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4175);
const dist = path.join(root, 'dist');
const allowedOrigins = new Set([
  'http://127.0.0.1:' + port, 'http://localhost:' + port,
  'http://127.0.0.1:5175', 'http://localhost:5175',
]);
let activeRequest = null;
let activeImports = 0;
let activeImages = 0;
function snapshotProduct(raw) {
  try {
    const url=new URL(raw);
    if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443')||!['www.zara.com','zara.com'].includes(url.hostname))return null;
    if(!url.pathname.startsWith('/kr/ko/'))return null;
    for(const key of url.searchParams.keys())if(!/^(utm_.+|gclid|fbclid|_r)$/i.test(key))return null;
    const path=decodeURIComponent(url.pathname).normalize('NFC');
    const pid=path.match(/-p(\d{8})\.html$/)?.[1];
    return zaraProducts.find(p=>decodeURIComponent(new URL(p.sourceUrl).pathname).normalize('NFC')===path||pid&&p.id===`zara-${pid}`)||null;
  } catch {return null;}
}
function catalogPreview(product,explicit=false){
 return {product:structuredClone(product),method:explicit?'catalog-snapshot':'verified-catalog-snapshot',fields:['name','brand','image','color','price','currency',...(product.sizesVerified?['sizes']:[]),...(product.verifiedMeasurementFields||[])],warnings:[explicit?'시연용으로 저장된 공식 상품 자료를 불러왔어요. 실시간 조회가 아니며 현재 가격·재고는 원문에서 확인해 주세요.':'사이트가 자동 조회를 제한하여 이전에 공식 페이지에서 확인한 상품 정보를 불러왔어요. 확인 시각을 살펴보고 현재 가격·재고는 원문에서 다시 확인해 주세요.']};
}
async function readJson(req,max=16384) {
  const chunks=[];let length=0;
  for await(const chunk of req){length+=chunk.length;if(length>max)throw Object.assign(new Error('입력 링크가 너무 깁니다.'),{status:413,code:'INPUT_TOO_LARGE'});chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Object.assign(new Error('상품 링크를 확인해 주세요.'),{status:400,code:'INVALID_INPUT'});}
}
function requestSignal(req,res) {
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const close=()=>{if(!res.writableEnded)abort();};
  req.once('aborted',abort);res.once('close',close);
  return {signal:controller.signal,dispose:()=>{req.removeListener('aborted',abort);res.removeListener('close',close);}};
}
function json(res, code, data) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(code, {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'});
  res.end(JSON.stringify(data));
}
function decodeImage(value) {
  if (typeof value !== 'string') throw new Error('사진 입력이 필요합니다.');
  const match = value.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error('PNG, JPG, WEBP 이미지만 지원합니다.');
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 5 * 1024 * 1024) throw new Error('이미지는 5MB 이하여야 합니다.');
  return new Blob([bytes], {type: match[1]});
}
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf':'font/ttf', '.woff2':'font/woff2'};
const server = http.createServer(async (req, res) => {
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return json(res,403,{message:'로컬 앱 주소로 접속해 주세요.'});
  let url;
  try { url = new URL(req.url, 'http://127.0.0.1'); }
  catch { return json(res, 400, {message: '유효하지 않은 요청 주소입니다.'}); }
  if (req.method === 'GET' && url.pathname === '/api/status') {
    return json(res, 200, {app:'IPDA',version:'0.2.0-demo',connected: true, model: 'OOTDiffusion', mode: 'public-space', sizeConditioned: false,productImport:true,catalogSnapshot:true,hasServerToken: Boolean(process.env.HF_TOKEN)});
  }
  if(req.method==='POST' && url.pathname==='/api/products/import'){
    if(req.headers.origin&&!allowedOrigins.has(req.headers.origin)){req.resume();return json(res,403,{message:'허용되지 않은 요청입니다.'});}
    if(activeImports>=3){req.resume();return json(res,429,{message:'다른 상품을 읽고 있어요. 잠시 후 다시 시도해 주세요.'});}
    activeImports++;const task=requestSignal(req,res);
    try{
      const body=await readJson(req);
      const known=snapshotProduct(body.url);
      let preview;
      if(body.mode==='catalog'){
        if(!known)throw Object.assign(new Error('시연 자료에 없는 상품입니다. 공개 페이지에서 가져오거나 직접 등록해 주세요.'),{status:422,code:'CATALOG_PRODUCT_NOT_FOUND'});
        preview=catalogPreview(known,true);
      }else{
        try{preview=await importProduct(body.url,{signal:task.signal});}
        catch(e){
          if(!known||task.signal.aborted||!['SITE_BLOCKED','FETCH_TIMEOUT','FETCH_FAILED','HOST_UNAVAILABLE','PRODUCT_DATA_UNAVAILABLE'].includes(e.code))throw e;
          preview=catalogPreview(known);
        }
      }
      if(!preview.product.imageKind){preview.product.imageKind='unverified';preview.product.vtonImageReady=false;}
      return json(res,200,{...preview,checkedAt:new Date().toISOString()});
    }catch(e){if(task.signal.aborted)return;return json(res,e.status||502,{code:e.code||'IMPORT_FAILED',message:e.code?e.message:'상품 정보를 읽지 못했어요. 정보를 직접 입력할 수도 있습니다.'});}
    finally{task.dispose();activeImports--;}
  }
  if(req.method==='GET' && url.pathname==='/api/product-image'){
    if(activeImages>=8)return json(res,429,{message:'사진을 불러오는 중입니다. 잠시 후 다시 시도해 주세요.'});
    activeImages++;const task=requestSignal(req,res);
    try{const file=await fetchProductImage(url.searchParams.get('url'),{signal:task.signal});if(res.destroyed)return;res.writeHead(200,{'content-type':file.mime,'cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(file.bytes);}
    catch(e){if(task.signal.aborted)return;return json(res,e.status||502,{code:e.code||'IMAGE_FAILED',message:e.code?e.message:'상품 사진을 읽지 못했어요.'});}
    finally{task.dispose();activeImages--;}
  }
  if (req.method === 'POST' && url.pathname === '/api/vton') {
    if (req.headers.origin && !allowedOrigins.has(req.headers.origin)) {
      req.resume();
      return json(res, 403, {message: '허용되지 않은 요청입니다.'});
    }
    if (activeRequest) {
      req.resume();
      return json(res, 429, {message: '이미 생성 요청이 진행 중입니다. 완료 후 다시 시도해 주세요.'});
    }
    // Acquire before reading the body; a cancelled request can only release its own lock.
    const request = {controller: new AbortController()};
    activeRequest = request;
    const release = () => { if (activeRequest === request) activeRequest = null; };
    const abort = () => {
      if (!request.controller.signal.aborted) request.controller.abort(new DOMException('브라우저에서 요청을 취소했습니다.', 'AbortError'));
      release();
    };
    const onResponseClose = () => { if (!res.writableEnded) abort(); };
    req.once('aborted', abort);
    res.once('close', onResponseClose);
    try {
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        request.controller.signal.throwIfAborted();
        length += chunk.length;
        if (length > 15 * 1024 * 1024) throw new Error('입력 용량이 너무 큽니다.');
        chunks.push(chunk);
      }
      request.controller.signal.throwIfAborted();
      const data = JSON.parse(Buffer.concat(chunks, length).toString('utf8'));
      const person = decodeImage(data?.person);
      const garment = decodeImage(data?.garment);
      const result = await generateTryOn(person, garment, {signal: request.controller.signal});
      request.controller.signal.throwIfAborted();
      return json(res, 200, {image: 'data:' + result.mime + ';base64,' + result.bytes.toString('base64'), elapsedMs: result.elapsedMs, model: 'OOTDiffusion', sizeConditioned: false});
    } catch (error) {
      if (request.controller.signal.aborted || res.destroyed) return;
      const code = error.code === 'VTON_TIMEOUT' ? 504 : 502;
      return json(res, code, {message: String(error.message || error).replace(/hf_[A-Za-z0-9]+/g, '[redacted]').slice(0, 600)});
    } finally {
      req.removeListener('aborted', abort);
      res.removeListener('close', onResponseClose);
      release();
    }
  }
  if (url.pathname.startsWith('/api/')) return json(res, 404, {message: 'API를 찾을 수 없습니다.'});
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  try {
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    let file = path.resolve(dist, relative);
    if (file !== dist && !file.startsWith(dist + path.sep)) { res.writeHead(403); return res.end(); }
    let content;
    try { content = await fs.readFile(file); }
    catch {
      if (path.extname(relative)) { res.writeHead(404); return res.end('Not found'); }
      file = path.join(dist, 'index.html');
      content = await fs.readFile(file);
    }
    if (res.destroyed || res.writableEnded) return;
    res.writeHead(200, {'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff'});
    return res.end(req.method === 'HEAD' ? null : content);
  } catch {
    if (res.destroyed || res.writableEnded) return;
    res.writeHead(503, {'content-type': 'text/plain; charset=utf-8'});
    res.end('먼저 프로젝트에서 pnpm build를 실행해 주세요.');
  }
});
server.listen(port, '127.0.0.1', () => console.log('IPDA → http://127.0.0.1:' + port));
process.on('SIGTERM', () => { activeRequest?.controller.abort(new DOMException('서버가 종료됩니다.', 'AbortError')); server.close(); });
