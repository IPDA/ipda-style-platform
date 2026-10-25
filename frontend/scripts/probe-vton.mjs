import fs from 'node:fs/promises';
import path from 'node:path';
import {generateTryOn} from '../lib/vton.mjs';

const root = path.resolve(import.meta.dirname, '..');
const assetRoot = path.join(root, 'public/assets');
const startedAt = new Date().toISOString();
await fs.mkdir(path.join(root, 'docs'), {recursive:true});
let report;
try {
  const person = new Blob([await fs.readFile(path.join(assetRoot,'person-ootd.png'))],{type:'image/png'});
  const garment = new Blob([await fs.readFile(path.join(assetRoot,'garment-1.jpg'))],{type:'image/jpeg'});
  const r = await generateTryOn(person,garment,{timeoutMs:160000});
  const file = `tryon-generated.${r.mime === 'image/png' ? 'png' : r.mime === 'image/webp' ? 'webp' : 'jpg'}`;
  await fs.writeFile(path.join(assetRoot,file),r.bytes);
  report = {status:'success',startedAt,elapsedMs:r.elapsedMs,space:r.space,endpoint:r.endpoint,sizeConditioned:false,personId:'sample-ootd',productId:'demo-1',images:[`/assets/${file}`],note:'공개 모델에서 실제 생성한 외관 참고 이미지. 사이즈 조건은 전달하지 않음. 예시 사진의 실측 정보는 알려져 있지 않음.'};
  await fs.writeFile(path.join(assetRoot,'generated-example.json'),JSON.stringify(report,null,2));
} catch(e) {
  report = {status:'failed',startedAt,finishedAt:new Date().toISOString(),space:'levihsu/OOTDiffusion',message:e.message || String(e),note:'생성 성공을 확인하지 못했습니다. 앱의 수치 분석 기능과 공개 VTON 연동을 구분해 발표해야 합니다.'};
}
await fs.writeFile(path.join(root,'docs/vton-probe.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
