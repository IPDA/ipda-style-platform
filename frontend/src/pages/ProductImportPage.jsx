import React,{useEffect,useRef,useState} from 'react';
import {ArrowRight,ExternalLink,Info,Link2,LoaderCircle,Pencil,X} from 'lucide-react';
import {PageHeading,categoryName} from '../components/UI.jsx';
import {productImageSrc} from '../lib/storage.mjs';
import './product-import.css';

function time(value){const d=new Date(value);return value&&!Number.isNaN(d.getTime())?d.toLocaleString('ko-KR'):'확인 시각 미기록';}
function price(p){if(p.price==null)return '가격 미확인';if(!p.currency)return `${Number(p.price).toLocaleString('ko-KR')} · 통화 미확인`;try{return new Intl.NumberFormat('ko-KR',{style:'currency',currency:p.currency||'KRW'}).format(p.price);}catch{return String(p.price);}}

export function ProductImportPage({catalog=[],onUse,onEdit,onCancel}){
 const [url,setUrl]=useState(''),[preview,setPreview]=useState(null),[image,setImage]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const task=useRef(null),version=useRef(0);
 useEffect(()=>()=>{version.current++;task.current?.abort();},[]);
 function cancel(){version.current++;task.current?.abort();task.current=null;setBusy(false);}
 async function read(event,{sourceUrl,useCatalog=false}={}){event?.preventDefault();cancel();setError('');setPreview(null);let target;
  try{target=new URL((sourceUrl||url).trim());if(target.protocol!=='https:'||target.username||target.password)throw new Error();}catch{setError('개별 상품의 HTTPS 상세 링크를 입력해 주세요.');return;}
  setUrl(target.href);
  const controller=new AbortController(),id=++version.current;task.current=controller;setBusy(true);
  try{const response=await fetch('/api/products/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:target.href,mode:useCatalog?'catalog':'live'}),signal:controller.signal});const data=await response.json();if(!response.ok)throw new Error(data.message||'상품 정보를 읽지 못했어요.');if(id!==version.current)return;setPreview(data);setImage(data.product.image);}
  catch(e){if(id===version.current&&e.name!=='AbortError')setError(e.message||'상품 정보를 읽지 못했어요. 직접 등록할 수도 있습니다.');}
  finally{if(id===version.current){setBusy(false);task.current=null;}}
 }
 const product=preview?.product;
 const selected=product?{...product,image}:null;
 const images=product?[...new Set([product.image,...(product.images||[])])].filter(Boolean).slice(0,8):[];
 return <section className="import-page"><PageHeading label="FROM LINK TO FITTING" title="마음에 든 옷, 링크로 가져오세요." description="공개 상품 페이지에서 확인할 수 있는 정보를 불러옵니다." onBack={onCancel}/>
  <form className="import-form" onSubmit={read}><label htmlFor="product-url">상품 상세 링크</label><div className="import-url-row"><Link2 size={19}/><input id="product-url" type="url" required placeholder="https://www.zara.com/kr/ko/…" value={url} onChange={e=>{if(busy)cancel();setUrl(e.target.value);setPreview(null);setError('');}} autoComplete="off"/><button type="submit" className="primary" disabled={busy}>{busy?<><LoaderCircle className="spin" size={17}/> 읽는 중</>:<>정보 가져오기 <ArrowRight size={16}/></>}</button></div>{busy&&<button type="button" className="text-button" onClick={cancel}><X size={14}/> 가져오기 취소</button>}<p className="muted small">상품명·사진·가격·색상·사이즈를 확인합니다. 실측값이 없으면 비워 두며, 직접 보완할 수 있어요.</p></form>
  {error&&<div className="notice" role="alert"><Info size={17}/><span>{error} <button className="text-button" onClick={()=>onEdit(null)}>직접 등록하기</button></span></div>}
  {product&&<article className="import-preview"><div className="import-photos"><img className="import-main-photo" src={productImageSrc(image)} alt={product.name}/>{images.length>1&&<div className="import-thumbnails" aria-label="대표 사진 선택">{images.map((src,i)=><button className={src===image?'selected':''} key={src} onClick={()=>setImage(src)} aria-label={`대표 사진 ${i+1}`} aria-pressed={src===image}><img src={productImageSrc(src)} alt=""/></button>)}</div>}</div><div className="import-copy"><p className="eyebrow">{preview.method==='catalog-snapshot'?'시연용 저장 자료':preview.method==='verified-catalog-snapshot'?'이전에 확인한 공식 상품 정보':'공개 페이지에서 가져온 정보'}</p><h2>{product.name}</h2><p>{product.brand||'브랜드 미확인'} · {categoryName[product.category]||'분류 확인 필요'}</p><strong className="import-price">{price(product)}</strong><dl><div><dt>색상</dt><dd>{product.color||'미확인'}</dd></div><div><dt>소재</dt><dd>{product.material||'미확인'}</dd></div><div><dt>사이즈</dt><dd>{product.sizes.map(s=>s.name).join(' / ')}</dd></div><div><dt>실측</dt><dd>{product.measurementsVerified?'공식 제품 사이즈의 확인된 항목만 반영':'확인되지 않음 · 직접 입력 가능'}</dd></div></dl><p className="muted small">상품 정보 확인: {time(product.sourceFetchedAt)}<br/>불러온 시각: {time(preview.checkedAt)}</p><a className="text-button" href={product.sourceUrl} target="_blank" rel="noreferrer">상품 원문 확인 <ExternalLink size={14}/></a>
   {(preview.warnings||[]).map(w=><div className="notice subtle" key={w}><Info size={15}/><span>{w}</span></div>)}
   <p className="muted small">{product.vtonImageReady?'피팅용 의류 단독 이미지가 준비되어 있어요.':'상품 대표 사진만으로는 피팅 입력이 충분하지 않을 수 있어요. 정보 수정에서 의류 정면 단독 사진을 추가해 주세요.'} 자동으로 분류한 정보는 원문과 비교해 확인해 주세요.</p>
   <div className="import-actions"><button className="primary" onClick={()=>onUse(selected)}>상품 정보 확인하기 <ArrowRight size={16}/></button><button className="secondary" onClick={()=>onEdit(selected)}><Pencil size={16}/> 정보 보완·옷장에 저장</button></div></div></article>}
  {!preview&&!busy&&<section className="import-examples"><p className="eyebrow">ZARA CATALOG</p><h2>발표에서는 저장된 상품 자료로 시작하세요.</h2><p>아래 상품은 네트워크 조회 없이 확인된 정보를 불러옵니다. 실시간 상품 조회와 구분해 표시해요.</p><div>{catalog.filter(p=>p.vtonImageReady).slice(0,3).map(p=><button key={p.id} onClick={()=>read(null,{sourceUrl:p.sourceUrl,useCatalog:true})}><img src={p.image} alt=""/><span>{p.name}<small className="demo-example-label">시연 자료 불러오기 <ArrowRight size={13}/></small></span></button>)}</div></section>}
  <p className="import-footnote">로그인·보안 확인이 필요한 페이지는 자동으로 읽지 못할 수 있어요. ZARA의 일부 상품은 이전에 확인한 정보를 제공하며, 최신 가격·재고는 원문을 확인해 주세요.</p>
 </section>;
}
