import {RULES} from './fit.mjs';

function cell(value){let text=String(value??'');if(typeof value==='string'&&/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
export function downloadComparison({product,profile,analysis}){
 const headings=['상품','브랜드','사이즈','선호 핏','가슴 여유분(cm)','가슴 판정','어깨 여유분(cm)','어깨 판정','실측 참고 점수(0~100)','사용 부위','신체 예시값 포함','계산 기준','상품 출처','상품 정보 확인 시각'];
 const rows=analysis.sizes.map(size=>{const chest=size.parts.find(p=>p.key==='chest'),shoulder=size.parts.find(p=>p.key==='shoulder');return [product.name,product.brand,size.name,RULES[profile.preference].label,chest?Math.round(chest.ease*10)/10:'',chest?.state||'비교 제외',shoulder?Math.round(shoulder.ease*10)/10:'',shoulder?.state||'비교 제외',size.fit===null?'계산 보류':Math.round(size.fit*100),analysis.fields.map(p=>p==='chest'?'가슴':'어깨').join('·'),profile.isExample?'예':'아니오','초기 규칙 v1 · 실착 검증 전',product.sourceUrl||'사용자 입력',product.sourceFetchedAt||''];});
 const content='\ufeff'+[headings,...rows].map(row=>row.map(cell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='IPDA_사이즈별_실측비교.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
