import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, Check, ChevronRight, ExternalLink, ImagePlus, Link2, LoaderCircle, Pencil, Plus, Ruler, Search, Shirt, Sparkles, Trash2, X} from 'lucide-react';
import './wardrobe.css';

const CATEGORIES = [{id:'ALL', label:'전체'}, {id:'TOP', label:'상의'}, {id:'BOTTOM', label:'하의'}, {id:'OUTER', label:'아우터'}, {id:'OTHER', label:'기타'}];
const CATEGORY_NAMES = Object.fromEntries(CATEGORIES.map(c=>[c.id,c.label]));
const FIELDS = {
  TOP:[['chest','가슴단면'], ['shoulder','어깨너비'], ['length','총장'], ['sleeve','소매길이'], ['hem','밑단단면']],
  OUTER:[['chest','가슴단면'], ['shoulder','어깨너비'], ['length','총장'], ['sleeve','소매길이'], ['hem','밑단단면']],
  BOTTOM:[['waist','허리단면'], ['thigh','허벅지단면'], ['rise','밑위'], ['length','총장'], ['hem','밑단단면']],
  OTHER:[['length','총장']],
};
const STYLE_TAGS = ['데일리','미니멀','캐주얼','오피스','스트리트','클래식','스포티'];
const EMPTY_SIZE = {name:'M', chest:'', shoulder:'', length:'', sleeve:'', waist:'', thigh:'', rise:'', hem:''};
const MEASUREMENT_KEYS = Object.keys(EMPTY_SIZE).filter(key=>key!=='name');
const MAX_SIZES = 12;
const categoryOf = product => product.category || (product.type?.includes('하의') ? 'BOTTOM' : 'TOP');
const showValue = value => value!==null && value!==undefined && value!=='' && Number.isFinite(Number(value)) ? `${Number(value)} cm` : '미입력';
const safeSourceUrl = value => {try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}};
const hasMeasurements = product => (product?.sizes||[]).some(size=>MEASUREMENT_KEYS.some(key=>size[key]!==''&&size[key]!=null&&Number.isFinite(Number(size[key]))&&Number(size[key])>0));
const sourceTime = value => {const date=new Date(value);return value&&!Number.isNaN(date.getTime())?date.toLocaleString('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'확인 시각 미기록';};
function priceLabel(product){if(product.price==null||product.price==='')return '가격 미확인';const price=Number(product.price);if(!Number.isFinite(price))return '가격 미확인';if(/^[A-Z]{3}$/.test(product.currency||'')){try{return new Intl.NumberFormat('ko-KR',{style:'currency',currency:product.currency,maximumFractionDigits:2}).format(price);}catch{}}return `${price.toLocaleString('ko-KR')} · 통화 미확인`;}
function measurementSource(product){if(!hasMeasurements(product))return '미입력 · 표기 사이즈로 실측을 추정하지 않음';if(product.editedMeasurementSource==='user')return '사용자가 입력·수정한 실측';if(product.measurementsVerified)return '공식 상품 페이지의 제품 사이즈 · 확인된 항목만 반영';if(product.dataSource==='synthetic')return '시연용 가상 데이터';if(product.dataSource==='user')return '사용자 입력';return product.measurementSource || '입력 정보 · 측정 기준 확인 필요';}

function MissingImage({small=false}) {
  return <span className={`w-image-empty ${small?'w-image-empty-small':''}`}><Shirt size={small?22:40}/><span>사진 없음</span></span>;
}
function GarmentPhoto({product, className=''}) {
  const [failed, setFailed] = useState(false);
  return <div className={`w-garment-photo ${className}`}>{product?.image && !failed ? <img src={product.image} alt={product.name || '의류'} onError={()=>setFailed(true)}/> : <MissingImage/>}</div>;
}

export function WardrobePage({products=[],onSelect,onAdd,onImport,onSeed,seeding=false,seedDisabled=false}) {
  const [query,setQuery] = useState('');
  const [category,setCategory] = useState('ALL');
  const filtered = useMemo(()=>products.filter(product=>{
    if(category!=='ALL' && categoryOf(product)!==category) return false;
    const q=query.trim().toLocaleLowerCase();
    return !q || [product.name,product.brand,product.color,...(product.styleTags || [])].filter(Boolean).join(' ').toLocaleLowerCase().includes(q);
  }),[products,query,category]);
  return <section className="w-page">
    <header className="w-page-header"><div><p className="eyebrow">MY CLOSET</p><h1 className="w-title">나의 옷을, 한눈에.</h1><p className="w-page-intro">등록한 옷을 고르고 가상 피팅과 실측 비교를 이어가세요.</p></div><div className="w-header-actions">{onImport&&<button type="button" className="secondary w-header-action" onClick={onImport}><Link2 size={17}/> 상품 링크 가져오기</button>}<button type="button" className="primary w-header-action" onClick={onAdd}><Plus size={17}/> 옷 등록</button></div></header>
    <div className="w-closet-tools"><label className="w-search"><Search size={18}/><input aria-label="내 옷장 검색" placeholder="옷 이름, 브랜드, 스타일 검색" value={query} onChange={event=>setQuery(event.target.value)}/>{query&&<button type="button" aria-label="검색어 지우기" onClick={()=>setQuery('')}><X size={16}/></button>}</label><span className="w-count">저장 의류 <strong>{products.length}</strong>벌</span></div>
    {onSeed&&<div className="catalog-shortcut"><button type="button" className="text-button" disabled={seeding||seedDisabled} onClick={onSeed}>{seeding?<LoaderCircle className="w-spinning" size={14}/>:<Plus size={14}/>} 실측이 있는 ZARA 예시 3벌 추가</button><p className="w-field-help">시연에 사용할 공식 상품 자료를 옷장에 추가합니다.</p></div>}
    <nav className="w-filters" aria-label="의류 카테고리">{CATEGORIES.map(item=><button key={item.id} type="button" aria-pressed={category===item.id} className={category===item.id?'is-active':''} onClick={()=>setCategory(item.id)}>{item.label}</button>)}</nav>
    {filtered.length ? <div className="w-closet-grid">{filtered.map(product=><button type="button" className="w-clothes-card" key={product.id} onClick={()=>onSelect?.(product)}><GarmentPhoto product={product}/><span className="w-card-copy"><span className="w-card-kind">{CATEGORY_NAMES[categoryOf(product)] || '기타'}{product.brand?` · ${product.brand}`:''}</span><strong>{product.name}</strong><span className="w-card-meta">{product.color || '색상 미입력'}<span>·</span>{(product.sizes || []).map(size=>size.name).join(' / ') || '사이즈 미입력'}</span>{product.dataSource==='synthetic'&&<span className="w-sample-label">시연용 가상 실측</span>}</span><ChevronRight size={17} className="w-card-chevron"/></button>)}</div> : <section className="w-empty-state"><span className="w-empty-icon">{products.length?<Search size={32}/>:<Shirt size={36}/>}</span><h2>{products.length?'조건에 맞는 옷이 없어요':'내 옷장을 채워 볼까요?'}</h2><p>{products.length?'다른 검색어나 카테고리로 찾아보세요.':'사진과 의류 정보를 등록하면 피팅에 사용할 수 있어요.'}</p>{products.length?<button type="button" className="secondary" onClick={()=>{setQuery('');setCategory('ALL');}}>전체 의류 보기</button>:<button type="button" className="primary" onClick={onAdd}><Plus size={17}/> 첫 의류 등록</button>}</section>}
  </section>;
}

async function readImage(file) {
  if(!file) return null;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)) throw new Error('PNG, JPG, WEBP 사진을 선택해 주세요.');
  if(file.size>5*1024*1024) throw new Error('사진은 5MB 이하로 선택해 주세요.');
  if(!file.size) throw new Error('비어 있는 파일은 사용할 수 없어요.');
  const result = await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('사진을 읽지 못했어요. 다른 사진으로 다시 시도해 주세요.'));
    reader.onabort=()=>resolve(null);
    reader.readAsDataURL(file);
  });
  if(!result) return null;
  await new Promise((resolve,reject)=>{
    const image = new Image();
    image.onload=()=>resolve();
    image.onerror=()=>reject(new Error('이미지 형식을 확인해 주세요. 손상된 사진은 사용할 수 없어요.'));
    image.src=result;
  });
  return result;
}

function formFromProduct(product){return {name:product?.name||'',category:FIELDS[product?.category]?product.category:'TOP',brand:product?.brand||'',color:product?.color||'',styleTags:Array.isArray(product?.styleTags)?[...product.styleTags]:[],season:product?.season||'미입력',material:product?.material||'',stretch:product?.stretch||'미입력'};}
function sizesFromProduct(product){return product?.sizes?.length?product.sizes.slice(0,MAX_SIZES).map(size=>({...EMPTY_SIZE,...size,name:String(size.name||''),...Object.fromEntries(MEASUREMENT_KEYS.map(key=>[key,size[key]==null?'':size[key]]))})):[{...EMPTY_SIZE}];}
function sizeSnapshot(sizes){return JSON.stringify((sizes||[]).map(size=>({name:String(size.name||'').trim(),...Object.fromEntries(MEASUREMENT_KEYS.map(key=>[key,size[key]===''||size[key]==null?null:Number(size[key])]))})));}

export function AddGarmentPage({onSave,onCancel,initialProduct,onImport}) {
  const [form,setForm]=useState(()=>formFromProduct(initialProduct));
  const [sizes,setSizes]=useState(()=>sizesFromProduct(initialProduct));
  const [image,setImage]=useState(initialProduct?.image||'');
  const [imageName,setImageName]=useState('');
  const [garmentImage,setGarmentImage]=useState(initialProduct?.garmentInputImage||'');
  const [garmentImageName,setGarmentImageName]=useState('');
  const [garmentImageBusy,setGarmentImageBusy]=useState(false);
  const [representativeChanged,setRepresentativeChanged]=useState(false);
  const [garmentChanged,setGarmentChanged]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [imageBusy,setImageBusy]=useState(false);
  const inputRef=useRef();
  const garmentInputRef=useRef();
  const errorRef=useRef();
  const uploadVersion=useRef(0);
  const garmentUploadVersion=useRef(0);
  useEffect(()=>{
    uploadVersion.current+=1;garmentUploadVersion.current+=1;
    setForm(formFromProduct(initialProduct));setSizes(sizesFromProduct(initialProduct));
    setImage(initialProduct?.image||'');setImageName('');setGarmentImage(initialProduct?.garmentInputImage||'');setGarmentImageName('');
    setRepresentativeChanged(false);setGarmentChanged(false);setError('');setImageBusy(false);setGarmentImageBusy(false);
  },[initialProduct]);
  const fields=FIELDS[form.category];
  const patch=(key,value)=>setForm(previous=>({...previous,[key]:value}));
  function reportError(message){setError(message);setTimeout(()=>errorRef.current?.focus(),0);}
  async function chooseImage(event){
    const file=event.target.files?.[0];event.target.value='';
    if(!file) return;
    const version=++uploadVersion.current;setImageBusy(true);setError('');
    try {const data=await readImage(file);if(data && version===uploadVersion.current){setImage(data);setImageName(file.name);setRepresentativeChanged(true);}}
    catch(problem){if(version===uploadVersion.current)reportError(problem.message);}
    finally{if(version===uploadVersion.current)setImageBusy(false);}
  }
  async function chooseGarmentImage(event){
    const file=event.target.files?.[0];event.target.value='';if(!file)return;
    const version=++garmentUploadVersion.current;setGarmentImageBusy(true);setError('');
    try{const data=await readImage(file);if(data&&version===garmentUploadVersion.current){setGarmentImage(data);setGarmentImageName(file.name);setGarmentChanged(true);}}
    catch(problem){if(version===garmentUploadVersion.current)reportError(problem.message);}
    finally{if(version===garmentUploadVersion.current)setGarmentImageBusy(false);}
  }
  function changeSize(index,key,value){setSizes(previous=>previous.map((size,i)=>i===index?{...size,[key]:value}:size));}
  function addSize(){if(sizes.length>=MAX_SIZES)return;const used=new Set(sizes.map(size=>size.name.trim().toUpperCase()));const name=['XS','S','M','L','XL','XXL','FREE'].find(value=>!used.has(value)) || '';setSizes([...sizes,{...EMPTY_SIZE,name}]);}
  async function submit(event){
    event.preventDefault();if(busy || imageBusy || garmentImageBusy)return;
    setError('');
    if(!form.name.trim())return reportError('의류 이름을 입력해 주세요.');
    if(!image)return reportError('의류 정면 사진을 등록해 주세요.');
    if(!FIELDS[form.category])return reportError('의류 카테고리를 선택해 주세요.');
    const names=sizes.map(size=>size.name.trim());
    if(!sizes.length||sizes.length>MAX_SIZES)return reportError('사이즈는 1개 이상, 최대 12개까지 등록해 주세요.');
    if(names.some(name=>!name))return reportError('각 사이즈의 표기를 입력해 주세요. 예: S, M, L');
    if(new Set(names.map(name=>name.toUpperCase())).size!==names.length)return reportError('사이즈 표기가 중복되었어요. 서로 다른 이름을 입력해 주세요.');
    for(let index=0;index<sizes.length;index++){
      for(const [key,label] of fields){
        const value=sizes[index][key];
        if(value!=='' && value!=null && (!Number.isFinite(Number(value)) || Number(value)<=0 || Number(value)>300))return reportError(`${names[index]}의 ${label}은 0보다 크고 300cm 이하로 입력해 주세요.`);
      }
    }
    const measuredSizes=sizes.map((size,index)=>{
      const result={...size,name:names[index],...Object.fromEntries(MEASUREMENT_KEYS.map(key=>[key,null]))};
      for(const [key]of fields)result[key]=size[key]===''||size[key]==null?null:Number(size[key]);
      return result;
    });
    const external=Boolean(initialProduct?.sourceUrl||initialProduct?.dataSource==='imported');
    const ready=Boolean(garmentImage)||(!external)||(initialProduct?.vtonImageReady===true&&!initialProduct?.garmentInputImage);
    const measurementEdited=sizeSnapshot(measuredSizes)!==sizeSnapshot(initialProduct?.sizes)&&
      (hasMeasurements({sizes:measuredSizes})||hasMeasurements(initialProduct));
    const product={...initialProduct,id:initialProduct?.id||crypto.randomUUID(),name:form.name.trim(),type:CATEGORY_NAMES[form.category],category:form.category,image,brand:form.brand.trim(),color:form.color.trim(),styleTags:[...form.styleTags],season:form.season,material:form.material.trim(),stretch:form.stretch,sizes:measuredSizes,owned:true,dataSource:initialProduct?.dataSource||'user',imageSource:representativeChanged?'사용자 등록 사진':initialProduct?.imageSource||(external?`${form.brand.trim()||'상품 사이트'} 공개 상품 페이지`:'사용자 등록 사진'),createdAt:initialProduct?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),garmentInputImage:garmentImage||null,vtonImageReady:ready,imageKind:garmentChanged&&garmentImage?'user-provided-garment':initialProduct?.imageKind||(external?'unverified-product-image':'user-provided-garment'),...(measurementEdited?{editedMeasurementSource:'user'}:{})};
    setBusy(true);
    try{await onSave?.(product);}
    catch(problem){reportError(problem?.message || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.');}
    finally{setBusy(false);}
  }
  return <section className="w-page w-form-page"><button type="button" className="text-button w-back" onClick={onCancel} disabled={busy}><ArrowLeft size={17}/> 내 옷장</button><header className="w-page-header"><div><p className="eyebrow">{initialProduct?'EDIT CLOTHES':'ADD CLOTHES'}</p><h1 className="w-title">{initialProduct?'상품 정보를 확인하고, 내 옷장으로.':'옷 한 벌을 더하다.'}</h1><p className="w-page-intro">{initialProduct?'가져온 정보와 사진을 확인하고 실측을 보완하세요.':'사진과 정보를 등록하고 나에게 맞는 핏을 살펴보세요.'}</p></div>{onImport&&<button type="button" className="secondary w-header-action" onClick={onImport} disabled={busy}><Link2 size={16}/> 상품 링크 가져오기</button>}</header>
    {initialProduct?.sourceUrl&&<div className="w-source-preview"><Link2 size={17}/><div><strong>{initialProduct.brand||initialProduct.sourceHost||'외부 상품'}에서 가져온 정보</strong><p>확인 시각: {sourceTime(initialProduct.sourceFetchedAt)} · 가격과 판매 여부는 원본에서 확인해 주세요.</p>{safeSourceUrl(initialProduct.sourceUrl)&&<a href={safeSourceUrl(initialProduct.sourceUrl)} target="_blank" rel="noopener noreferrer">원본 상품 보기 <ExternalLink size={12}/></a>}</div></div>}
    <form className="w-garment-form" onSubmit={submit} noValidate>
      <div className="w-form-main"><section className="w-form-section"><div className="w-section-heading"><span>01</span><h2>상품 대표 사진 <em>필수</em></h2></div><input type="file" ref={inputRef} accept="image/png,image/jpeg,image/webp" hidden onChange={chooseImage}/><button type="button" disabled={busy || imageBusy} className={`w-upload-area ${image?'has-image':''}`} onClick={()=>inputRef.current?.click()}>{image?<img src={image} alt="등록할 상품 대표 사진"/>:<><ImagePlus size={32}/><strong>의류 사진 선택</strong><span>PNG, JPG, WEBP · 최대 5MB</span></>}{imageBusy&&<span className="w-upload-progress"><LoaderCircle size={22} className="w-spinning"/> 사진 확인 중</span>}{image&&<span className="w-change-photo"><ImagePlus size={15}/> 대표 사진 변경</span>}</button>{imageName&&<p className="w-file-name">{imageName}</p>}<p className="w-field-help">직접 등록할 때는 한 벌의 의류를 단독으로 펼쳐 찍은 사진을 사용해 주세요. 모델 착용 사진을 가져온 경우 아래에서 피팅용 의류 단독 사진을 별도로 등록하세요.</p>
        <div className="w-garment-input"><div className="w-garment-input-heading"><h3>피팅용 의류 단독 사진</h3><span className="w-optional">대표 사진과 별도</span></div><p className="w-field-help">사람이 없는 의류 한 벌의 정면 사진을 선택하세요. 상품 대표 사진은 그대로 유지됩니다. 사진을 등록해도 생성 품질이나 실제 착용감을 보증하지 않습니다.</p><input type="file" ref={garmentInputRef} accept="image/png,image/jpeg,image/webp" hidden onChange={chooseGarmentImage}/>{garmentImage&&<img className="w-garment-input-preview" src={garmentImage} alt="피팅에 사용할 의류 단독 사진"/>}<div className="w-garment-input-actions"><button type="button" className="secondary" disabled={busy||garmentImageBusy} onClick={()=>garmentInputRef.current?.click()}>{garmentImageBusy?<LoaderCircle size={16} className="w-spinning"/>:<ImagePlus size={16}/>} {garmentImage?'피팅용 사진 변경':'피팅용 사진 등록'}</button>{garmentImage&&<button type="button" className="text-button" disabled={busy||garmentImageBusy} onClick={()=>{setGarmentImage('');setGarmentImageName('');setGarmentChanged(true);}}><X size={14}/> 제거</button>}</div>{garmentImageName&&<p className="w-file-name">{garmentImageName}</p>}{initialProduct?.vtonImageReady===false&&!garmentImage&&<p className="w-input-warning">이 상품의 대표 사진은 피팅용 의류 단독 사진으로 확인되지 않았어요. 별도 사진을 등록하기 전에는 가상 피팅 생성을 진행하지 않습니다.</p>}</div></section>
      <section className="w-form-section"><div className="w-section-heading"><span>02</span><h2>기본 정보</h2></div><div className="w-fields-grid">
        <label className="field w-full">의류 이름 <em>필수</em><input value={form.name} maxLength={160} placeholder="예: 데일리 코튼 셔츠" onChange={event=>patch('name',event.target.value)} disabled={busy}/></label>
        <label className="field">카테고리 <em>필수</em><select value={form.category} onChange={event=>patch('category',event.target.value)} disabled={busy}>{CATEGORIES.filter(c=>c.id!=='ALL').map(c=><option value={c.id} key={c.id}>{c.label}</option>)}</select></label>
        <label className="field">브랜드 <span className="w-optional">선택</span><input value={form.brand} maxLength={80} onChange={event=>patch('brand',event.target.value)} placeholder="브랜드 이름" disabled={busy}/></label>
        <label className="field">대표 색상 <span className="w-optional">선택</span><input value={form.color} maxLength={120} onChange={event=>patch('color',event.target.value)} placeholder="예: 아이보리, 네이비" disabled={busy}/></label>
        <label className="field">계절 <span className="w-optional">선택</span><select value={form.season} onChange={event=>patch('season',event.target.value)} disabled={busy}>{['미입력','사계절','봄·가을','여름','겨울'].map(value=><option key={value}>{value}</option>)}</select></label>
        <label className="field">소재 <span className="w-optional">선택</span><input value={form.material} maxLength={300} onChange={event=>patch('material',event.target.value)} placeholder="예: 면 100%" disabled={busy}/></label>
        <label className="field">신축성 <span className="w-optional">선택</span><select value={form.stretch} onChange={event=>patch('stretch',event.target.value)} disabled={busy}>{['미입력','없음','약간 있음','보통','높음'].map(value=><option key={value}>{value}</option>)}</select></label>
      </div><fieldset className="w-style-fieldset" disabled={busy}><legend>스타일 태그 <span className="w-optional">선택</span></legend><div className="w-style-tags">{[...new Set([...STYLE_TAGS,...form.styleTags])].map(tag=><label className={form.styleTags.includes(tag)?'is-active':''} key={tag}><input type="checkbox" checked={form.styleTags.includes(tag)} onChange={event=>patch('styleTags',event.target.checked?[...form.styleTags,tag]:form.styleTags.filter(value=>value!==tag))}/>{form.styleTags.includes(tag)&&<Check size={13}/>} {tag}</label>)}</div></fieldset><p className="w-field-help">확인하지 못한 색상·스타일·소재는 비워 둘 수 있어요. 가져온 상품 정보를 임의로 추정하지 않습니다.</p></section>
      <section className="w-form-section"><div className="w-section-heading"><span>03</span><h2>사이즈 표기와 실측</h2></div><p className="w-field-help">표기 사이즈는 1개 이상, 최대 12개까지 등록해 주세요. 실제 의류를 평평하게 놓고 측정한 값을 cm로 입력하며, 확인되지 않은 실측은 비워 두세요.</p>{(initialProduct?.sizes?.length||0)>MAX_SIZES&&<p className="w-input-warning">가져온 옵션이 12개를 초과하여 첫 12개를 표시합니다. 저장 전에 사용할 옵션을 확인해 주세요.</p>}{initialProduct?.measurementNote&&<p className="w-field-help">원본 측정 안내: {initialProduct.measurementNote}</p>}
        <div className="w-size-editors">{sizes.map((size,index)=><fieldset className="w-size-editor" key={index} disabled={busy}><legend>사이즈 {index+1}</legend><div className="w-size-title"><label className="field">사이즈 표기 <em>필수</em><input value={size.name} maxLength={40} onChange={event=>changeSize(index,'name',event.target.value)} placeholder="예: M, 95, FREE"/></label>{sizes.length>1&&<button type="button" className="w-remove-size" aria-label={`${size.name || index+1} 사이즈 삭제`} onClick={()=>setSizes(sizes.filter((_,i)=>i!==index))}><Trash2 size={16}/> 삭제</button>}</div><div className="w-measure-grid">{fields.map(([key,label])=><label className="field" key={key}>{label}<span className="w-unit-input"><input type="number" min="0.1" max="300" step="0.1" inputMode="decimal" value={size[key]??''} onChange={event=>changeSize(index,key,event.target.value)} placeholder="미입력"/><span>cm</span></span></label>)}</div></fieldset>)}</div>
        {sizes.length<MAX_SIZES&&<button type="button" className="secondary w-add-size" disabled={busy} onClick={addSize}><Plus size={16}/> 사이즈 추가 <span>({sizes.length}/12)</span></button>}<div className="notice w-measure-notice"><Ruler size={18}/><p>{form.category==='TOP'||form.category==='OUTER'?'상의(TOP)는 가슴단면이 없으면 핏 점수를 보류하고, 어깨는 공통 입력 부위로 비교합니다. 아우터는 현재 등록·조회만 지원합니다.':form.category==='BOTTOM'?'하의의 실측은 저장할 수 있어요. 현재 가상 피팅과 핏 분석은 상의(TOP)만 지원합니다.':'이 분류는 의류 정보 등록·조회를 지원해요. 현재 가상 피팅과 핏 분석은 상의(TOP)만 지원합니다.'}</p></div></section></div>
      <aside className="w-form-summary"><p className="eyebrow">{initialProduct?'CHECK YOUR ITEM':'YOUR NEW ITEM'}</p><h2>{form.name.trim() || '새로운 의류'}</h2><p>{CATEGORY_NAMES[form.category]} · {form.color || '색상 미입력'}</p><div className="w-summary-tags">{form.styleTags.map(tag=><span key={tag}>{tag}</span>)}</div><div className="w-summary-line"><span>등록할 사이즈</span><strong>{sizes.map(size=>size.name || '미입력').join(' / ')}</strong></div><p className="w-field-help">확인한 실측만 입력해 주세요. 수정한 실측은 사용자 입력으로 표시하며, 실제 착용감의 검증 결과를 뜻하지 않습니다.</p>{error&&<div className="w-error" role="alert" tabIndex={-1} ref={errorRef}>{error}</div>}<button className="primary w-save-button" type="submit" disabled={busy || imageBusy || garmentImageBusy}>{busy?<><LoaderCircle size={17} className="w-spinning"/> 저장 중</>:<>{initialProduct?.owned?'수정 내용 저장':'내 옷장에 추가'} <ArrowRight size={17}/></>}</button><button type="button" className="text-button w-cancel-button" disabled={busy} onClick={onCancel}>취소</button></aside>
    </form>
  </section>;
}

export function GarmentDetailPage({product,onBack,onFit,onTryOn,onDelete,onEdit,onSave,backLabel='내 옷장'}) {
  const [confirmDelete,setConfirmDelete]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  if(!product)return <section className="w-page"><section className="w-empty-state"><h1>의류를 찾을 수 없어요</h1><button type="button" className="secondary" onClick={onBack}>내 옷장으로</button></section></section>;
  const category=categoryOf(product);
  const fields=FIELDS[category] || FIELDS.OTHER;
  const sizes=product.sizes || [];
  const sourceUrl=safeSourceUrl(product.sourceUrl);
  const blockedVton=product.vtonImageReady===false;
  const measurementsAvailable=hasMeasurements(product);
  async function save(){setBusy(true);setError('');try{await onSave?.(product);}catch(e){setError(e?.message||'저장하지 못했어요.');}finally{setBusy(false);}}
  async function remove(){setBusy(true);setError('');try{await onDelete?.(product.id);}catch(problem){setError(problem?.message || '삭제하지 못했어요. 다시 시도해 주세요.');}finally{setBusy(false);}}
  return <section className="w-page"><button type="button" className="text-button w-back" onClick={onBack}><ArrowLeft size={17}/> {backLabel}</button><div className="w-detail-grid"><GarmentPhoto product={product} key={`${product.id}-${product.image}`} className="w-detail-photo"/><section className="w-detail-copy">
      <p className="eyebrow">CLOTHING DETAIL</p><p className="w-detail-category">{CATEGORY_NAMES[category]}{product.brand?` · ${product.brand}`:''}</p><h1 className="w-title">{product.name}</h1>
      {(product.price!=null||sourceUrl)&&<div className="w-price-block"><strong>{priceLabel(product)}</strong>{sourceUrl&&<a href={sourceUrl} target="_blank" rel="noopener noreferrer">원본 상품 보기 <ExternalLink size={13}/></a>}<p>정보 확인: {sourceTime(product.sourceFetchedAt)} · 현재 가격·재고는 원본에서 확인하세요.</p></div>}
      <div className="w-detail-tags">{(product.styleTags || []).map(tag=><span key={tag}>{tag}</span>)}</div><dl className="w-detail-properties"><div><dt>색상</dt><dd>{product.color || '미입력'}</dd></div><div><dt>계절</dt><dd>{product.season || '미입력'}</dd></div><div><dt>소재</dt><dd>{product.material || '미입력'}</dd></div><div><dt>신축성</dt><dd>{product.stretch || '미입력'}</dd></div></dl>
      <div className="w-detail-actions"><button type="button" className="primary" onClick={()=>onFit?.(product)}><Ruler size={18}/> 사이즈별 실측 비교 <ArrowRight size={17}/></button>{!product.owned&&onSave&&<button type="button" className="secondary" disabled={busy} onClick={save}>{busy?<LoaderCircle className="w-spinning" size={16}/>:<Plus size={16}/>} {busy?'저장 중':'내 옷장에 저장'}</button>}<button type="button" className="secondary" disabled={blockedVton||category!=='TOP'} onClick={()=>onTryOn?.(product)}><Sparkles size={18}/> 가상 피팅 화면</button>{onEdit&&<button type="button" className="secondary w-edit-button" onClick={()=>onEdit(product)}><Pencil size={16}/> {measurementsAvailable&&!blockedVton?'의류 정보·실측 수정':'실측·피팅 사진 보완'}</button>}</div>
      <p className="w-field-help">{category === 'TOP' ? '가상 피팅은 착용 외관을 보여 줍니다. 사이즈 판단을 위한 실측 결과는 별도로 확인하세요.' : '현재 이 분류는 등록·조회만 지원합니다. 가상 피팅과 실측 분석은 상의(TOP)에서 먼저 제공해요.'}</p>
      {blockedVton&&<div className="w-input-warning"><strong>피팅용 의류 단독 사진이 필요해요.</strong><p>가져온 상품 대표 사진은 피팅 입력으로 확인되지 않았습니다. 사람이 없는 의류 단독 사진을 보완한 뒤 생성할 수 있어요.</p></div>}
      {(product.imageKind==='model-worn'||product.imageNote)&&<p className="w-field-help">{product.imageNote||'대표 사진은 모델 착용 사진입니다. 가상 피팅에는 별도로 등록된 의류 단독 사진을 사용합니다.'}</p>}
      {product.dataSource==='synthetic'&&product.editedMeasurementSource!=='user'&&<div className="notice w-detail-notice"><p><strong>시연용 가상 실측 데이터</strong><br/>이 사진 속 의류의 실제 치수가 아닙니다. 참고 점수는 규칙 계산을 보여 주기 위한 값입니다.</p></div>}
    </section></div>
    <section className="w-detail-measurements"><div className="w-section-heading"><Ruler size={21}/><h2>사이즈별 실측</h2><span className="w-table-unit">단위: cm</span></div>{!measurementsAvailable&&<p className="w-no-measure">확인된 실측이 아직 없어요. 표기 사이즈만으로 치수를 추정하지 않으며, 실측을 입력하기 전에는 핏 점수를 보류합니다.</p>}{sizes.length>0&&<div className="w-table-scroll"><table className="w-measure-table"><thead><tr><th scope="col">사이즈</th>{fields.map(([key,label])=><th scope="col" key={key}>{label}</th>)}</tr></thead><tbody>{sizes.map((size,index)=><tr key={`${size.name}-${index}`}><th scope="row">{size.name}</th>{fields.map(([key])=><td key={key}>{showValue(size[key])}</td>)}</tr>)}</tbody></table></div>}
      <p className="w-field-help">단면값과 둘레값은 구분해 비교합니다. 소재·신축성·패턴에 따른 착용감은 실측만으로 판단하기 어려워요.</p>{product.measurementNote&&<p className="w-field-help">원본 측정 안내: {product.measurementNote}</p>}{onEdit&&<button type="button" className="secondary w-measure-edit" onClick={()=>onEdit(product)}><Pencil size={15}/> 실측 정보 {measurementsAvailable?'수정':'입력'}</button>}
    </section>
    <footer className="w-detail-footer"><div><p className="w-image-source">사진: {product.imageSource || (product.dataSource==='user'?'사용자 등록 사진':sourceUrl?`${product.brand||product.sourceHost||'상품 사이트'} 공개 상품 페이지`:'출처 정보 없음')}</p><p className="w-field-help">실측 출처: {measurementSource(product)}</p>{product.measurementsFetchedAt&&<p className="w-field-help">원본 실측 확인: {sourceTime(product.measurementsFetchedAt)}</p>}{sourceUrl&&<a className="w-source-link" href={sourceUrl} target="_blank" rel="noopener noreferrer">상품 출처 확인 <ExternalLink size={12}/></a>}</div>{onDelete&&(confirmDelete?<div className="w-delete-confirm"><p>내 옷장에서 이 의류를 삭제할까요?</p><div><button type="button" className="secondary" disabled={busy} onClick={()=>setConfirmDelete(false)}>취소</button><button type="button" className="w-danger-button" disabled={busy} onClick={remove}>{busy?<LoaderCircle size={16} className="w-spinning"/>:<Trash2 size={16}/>} 삭제</button></div></div>:<button type="button" className="w-delete-trigger" onClick={()=>setConfirmDelete(true)}><Trash2 size={15}/> 옷장에서 삭제</button>)}</footer>{error&&<p role="alert" className="w-error">{error}</p>}
  </section>;
}


