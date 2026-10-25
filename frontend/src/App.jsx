import React,{useEffect,useMemo,useRef,useState} from 'react';
import {CheckCircle2,ExternalLink,Home,Layers3,Shirt,Sparkles,UserRound} from 'lucide-react';
import {zaraProducts as demoProducts} from './data/zara-products.mjs';
import {analyzeSizes,RULES} from './lib/fit.mjs';
import {fileAsImage,imageData,loadGarments,productImageSrc,readProfile,removeGarment,storeGarment,storeGarments,writeProfile} from './lib/storage.mjs';
import {WardrobePage,AddGarmentPage,GarmentDetailPage} from './components/Wardrobe.jsx';
import {WelcomePage,HomePage} from './pages/HomePages.jsx';
import {BodySetupPage,MyPage} from './pages/AccountPages.jsx';
import {TryOnPage,ResultPage,AnalysisPage,InfoDialog,OutfitsPage} from './pages/FittingPages.jsx';
import {ProductImportPage} from './pages/ProductImportPage.jsx';
import {CatalogPage,canCompare} from './pages/CatalogPage.jsx';
import {downloadComparison} from './lib/export.mjs';

const PAGES=['welcome','setup','home','catalog','closet','add','import','detail','tryon','result','analysis','my','outfits'];
const NAV=[['home','홈',Home],['closet','내 옷장',Shirt],['tryon','가상 피팅',Sparkles],['outfits','추천 코디',Layers3],['my','마이',UserRound]];
function currentPage(fallback){const route=window.location.hash.slice(1);return PAGES.includes(route)?route:fallback;}
function mergeProducts(saved){const map=new Map(demoProducts.map(p=>[p.id,p]));for(const item of saved)map.set(item.id,item);return [...map.values()];}
function readSelection(){try{const x=JSON.parse(sessionStorage.getItem('ipda.selection.v1'));return x&&typeof x==='object'?x:{};}catch{return {};}}

export default function App(){
 const [profile,setProfile]=useState(readProfile);
 const [route,setRoute]=useState(()=>currentPage(readProfile().saved?'home':'welcome'));
 const [products,setProducts]=useState(demoProducts);
 const [storageReady,setStorageReady]=useState(false);
 const [productId,setProductId]=useState(()=>readSelection().productId||demoProducts[0].id);
 const [detailOrigin,setDetailOrigin]=useState(()=>readSelection().origin==='closet'?'closet':'catalog');
 const [savePending,setSavePending]=useState(false);
 const [seeding,setSeeding]=useState(false);
 const saveLock=useRef(false);
 const [editingProduct,setEditingProduct]=useState(null);
 const [setupReturn,setSetupReturn]=useState('home');
 const product=products.find(p=>p.id===productId)||products[0];
 const [sizeName,setSizeName]=useState(()=>readSelection().sizeName||demoProducts[0].sizes[0].name);
 const [person,setPerson]=useState({id:'sample-ootd',image:'/assets/person-ootd.png',sample:true});
 const [result,setResult]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [consent,setConsent]=useState(false);
 const [toast,setToast]=useState('');
 const [modal,setModal]=useState(null);
 const requestId=useRef(0),photoUploadVersion=useRef(0),controller=useRef(null),photoInput=useRef(null),resultInput=useRef(null),mainRef=useRef(null);
 const routeRef=useRef(route);routeRef.current=route;
 const signature=`${person.id}|${product.id}|${product.imageVersion||1}`;
 const signatureRef=useRef(signature);signatureRef.current=signature;
 const analysis=useMemo(()=>product.category==='TOP'?analyzeSizes(product.sizes,profile.body,profile.preference):{sizes:product.sizes.map(s=>({...s,parts:[],fit:null,negativeChest:false})),fields:[],best:null,complete:false},[product,profile]);
 const selected=analysis.sizes.find(s=>s.name===sizeName)||analysis.sizes[0];
 const activeResult=result?.signature===signature?result:null;
 const owned=products.filter(p=>p.owned);
 const cachedAvailable=false;

 useEffect(()=>{let mounted=true;loadGarments().then(saved=>{if(mounted)setProducts(mergeProducts(saved));}).catch(e=>{if(mounted)setToast(e.message+' 현재 화면은 계속 사용할 수 있습니다.');}).finally(()=>{if(mounted)setStorageReady(true);});return()=>{mounted=false;controller.current?.abort();};},[]);
 useEffect(()=>{const listener=()=>setRoute(currentPage('home'));window.addEventListener('hashchange',listener);return()=>window.removeEventListener('hashchange',listener);},[]);
 useEffect(()=>{mainRef.current?.focus({preventScroll:true});window.scrollTo(0,0);},[route]);
 useEffect(()=>{if(storageReady){try{sessionStorage.setItem('ipda.selection.v1',JSON.stringify({productId:product.id,sizeName:selected.name,origin:detailOrigin}));}catch{}}},[storageReady,product.id,selected.name,detailOrigin]);
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),4500);return()=>clearTimeout(timer);},[toast]);

 function navigate(page){if(!PAGES.includes(page))return;setRoute(page);window.location.hash=page;setError('');}
 function addNew(){setEditingProduct(null);navigate('add');}
 function openSetup(){setSetupReturn(['analysis','tryon','detail','my'].includes(route)?route:'home');navigate('setup');}
 function normalizeProduct(p){return {...p,id:p.id||crypto.randomUUID(),owned:p.owned===true,dataSource:p.dataSource||'imported',image:productImageSrc(p.image),images:(p.images||[]).map(productImageSrc),garmentInputImage:p.garmentInputImage?productImageSrc(p.garmentInputImage):null,sizes:p.sizes?.length?p.sizes:[{name:'사이즈 확인 필요',chest:null,shoulder:null}],imageVersion:Date.now()};}
 function editProduct(p){setEditingProduct(p?normalizeProduct(p):null);navigate('add');}
 function useImported(p){const existing=products.find(x=>x.id===p.id&&x.owned);if(existing){selectProduct(existing,'detail');setToast('이미 옷장에 있는 상품입니다. 저장된 의류 정보로 열었어요.');return;}const item=normalizeProduct(p);setProducts(prev=>prev.some(x=>x.id===item.id)?prev.map(x=>x.id===item.id?item:x):[...prev,item]);setDetailOrigin('catalog');selectProduct(item,'detail');}
 function invalidate(){requestId.current++;photoUploadVersion.current++;controller.current?.abort();controller.current=null;setBusy(false);setResult(null);setError('');}
 function selectProduct(p,next){invalidate();setProductId(p.id);setSizeName(p.savedSize&&p.sizes.some(s=>s.name===p.savedSize)?p.savedSize:p.sizes[0].name);if(next==='detail')setDetailOrigin(route==='closet'?'closet':'catalog');if(next)navigate(next);}
 function startAnalysis(){const target=canCompare(product)?product:products.find(canCompare)||product;selectProduct(target,'analysis');}
 async function seedWardrobe(){if(seeding||!storageReady)return;setSeeding(true);try{const items=demoProducts.filter(canCompare).filter(p=>!products.some(x=>x.id===p.id&&x.owned)).map(p=>({...p,owned:true,savedSize:p.sizes[0].name,demoSeed:true,savedAt:new Date().toISOString()}));if(!items.length){setToast('시연용 예시 의류가 이미 옷장에 있어요.');return;}await storeGarments(items);setProducts(prev=>{const map=new Map(prev.map(p=>[p.id,p]));for(const p of items)map.set(p.id,p);return [...map.values()];});setToast(`공식 실측이 있는 예시 의류 ${items.length}벌을 추가했어요.`);}catch(e){setToast(e.message);}finally{setSeeding(false);}}
 function updatePreference(preference){if(!RULES[preference])return;const next={...profile,preference};setProfile(next);if(!writeProfile(next))setToast('브라우저 저장이 제한되어 이번 화면에서만 적용합니다.');}
 async function saveProfile(next){setProfile(next);if(!writeProfile(next))setToast('브라우저 저장이 제한되어 신체정보는 이번 화면에서만 적용합니다.');else setToast('신체정보를 저장했어요.');navigate(setupReturn);}
 async function uploadPerson(e){const file=e.target.files[0];e.target.value='';if(!file)return;invalidate();const version=photoUploadVersion.current;try{const image=await fileAsImage(file);if(version!==photoUploadVersion.current)return;setPerson({id:crypto.randomUUID(),image,sample:false});setConsent(false);}catch(err){if(version===photoUploadVersion.current)setError(err.message);}}
 function cancelGeneration(){invalidate();setToast('생성 요청을 취소했어요. 외부 처리 중단은 제공처 상태에 따라 지연될 수 있습니다.');}
 async function generate(){
   if(product.category!=='TOP'){setError('현재 가상 피팅은 상의만 지원합니다.');return;}
   if(product.vtonImageReady===false){setError('의류 정면 단독 사진을 먼저 추가해 주세요. 상품 대표 사진과 피팅용 입력을 구분합니다.');return;}
   if(!consent){setError('사진 외부 전송 안내를 확인하고 동의해 주세요.');return;}
   controller.current?.abort();const id=++requestId.current;const abort=new AbortController();controller.current=abort;const key=signature;setBusy(true);setError('');
   try{const [personImage,garmentImage]=await Promise.all([imageData(person.image,abort.signal),imageData(product.garmentInputImage||product.image,abort.signal)]);if(id!==requestId.current)return;const response=await fetch('/api/vton',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({person:personImage,garment:garmentImage}),signal:abort.signal});const data=await response.json();if(!response.ok)throw new Error(data.message||'이미지를 생성하지 못했습니다.');if(id!==requestId.current||key!==signatureRef.current)return;setResult({signature:key,image:data.image,source:`새로 생성한 결과 · OOTDiffusion · ${(data.elapsedMs/1000).toFixed(1)}초`,kind:'generated'});if(routeRef.current==='tryon')navigate('result');else setToast('가상 착용 이미지가 완성됐어요. 가상 피팅의 현재 결과 보기에서 확인해 주세요.');}
   catch(err){if(id===requestId.current&&err.name!=='AbortError')setError(err.message||'공개 모델 연결이 일시적으로 제한되어 있어요.');}
   finally{if(id===requestId.current){setBusy(false);controller.current=null;}}
 }
 function showCached(){}
 async function importResult(e){const file=e.target.files[0];e.target.value='';if(!file)return;const key=signature;invalidate();const id=requestId.current;try{const image=await fileAsImage(file);if(id!==requestId.current||key!==signatureRef.current)return;setResult({signature:key,image,source:'외부 결과 가져오기 · 생성 출처와 입력 일치 여부 미검증',kind:'imported'});navigate('result');}catch(err){if(id===requestId.current)setError(err.message);}}
 async function saveToCloset(p=product){
  if(!storageReady)throw new Error('옷장을 불러오는 중입니다. 잠시 후 다시 시도해 주세요.');
  if(saveLock.current)throw new Error('의류를 저장하고 있어요. 잠시 기다려 주세요.');
  saveLock.current=true;setSavePending(true);
  try{const persistImage=src=>src&&!src.startsWith('/assets/')&&!src.startsWith('data:')?imageData(src):Promise.resolve(src);const [image,garmentInputImage]=await Promise.all([persistImage(p.image),persistImage(p.garmentInputImage)]);const savedSize=p.id===product.id&&p.sizes.some(s=>s.name===selected.name)?selected.name:p.sizes[0].name;const item={...p,image,garmentInputImage,owned:true,savedSize,savedAt:new Date().toISOString()};await storeGarment(item);setProducts(prev=>prev.some(x=>x.id===item.id)?prev.map(x=>x.id===item.id?item:x):[...prev,item]);setToast('내 옷장에 저장했어요.');}
  finally{saveLock.current=false;setSavePending(false);}
 }
 async function addProduct(item){await saveToCloset({...item,imageVersion:Date.now()});setProductId(item.id);setSizeName(item.sizes[0].name);setDetailOrigin('closet');invalidate();navigate('detail');}
 async function deleteProduct(id){await removeGarment(id);setProducts(prev=>prev.flatMap(p=>p.id!==id?[p]:demoProducts.some(d=>d.id===id)?[demoProducts.find(d=>d.id===id)]:[]));if(productId===id){invalidate();setProductId(demoProducts[0].id);setSizeName(demoProducts[0].sizes[0].name);}navigate('closet');setToast('옷장에서 의류를 삭제했어요.');}
 function exportComparison(){downloadComparison({product,profile,analysis});}
 const fitProps={products,product,person,profile,analysis,selected,busy,error,consent,savePending,result:activeResult,cachedAvailable,onSelect:selectProduct,onSize:setSizeName,onPreference:updatePreference,onSetup:openSetup,onPhoto:()=>photoInput.current.click(),onDefaultPhoto:()=>{invalidate();setPerson({id:'sample-ootd',image:'/assets/person-ootd.png',sample:true});setConsent(false);},onConsent:setConsent,onGenerate:generate,onCancel:cancelGeneration,onCached:showCached,onImport:()=>resultInput.current.click(),onRules:()=>setModal('rules'),onPhotos:()=>setModal('photos'),onExport:exportComparison,onNavigate:navigate,onSave:()=>saveToCloset().catch(e=>setToast(e.message))};
 fitProps.onEdit=()=>editProduct(product);fitProps.onImportProduct=()=>navigate('import');fitProps.onProductBack=()=>navigate('detail');
 const navActive=route==='catalog'?'home':['detail','add','import'].includes(route)?(detailOrigin==='closet'?'closet':'home'):['tryon','result','analysis'].includes(route)?'tryon':route;
 const onboarding=['welcome','setup'].includes(route);
 return <div className={`ipda-app page-${route}`}>
  {!onboarding&&<><header className="site-header"><button className="wordmark" onClick={()=>navigate('home')}>IPDA<span>입기 전에, 나에게 맞게.</span></button><nav className="desktop-nav" aria-label="주 메뉴">{NAV.map(([key,label])=><button className={navActive===key?'active':''} key={key} onClick={()=>navigate(key)}>{label}</button>)}</nav><button className="guest-indicator" onClick={()=>navigate('my')}><UserRound size={15}/><span>게스트 · 이 기기에서 사용</span></button></header><nav className="mobile-nav" aria-label="하단 주 메뉴">{NAV.map(([key,label,Icon])=><button className={navActive===key?'active':''} key={key} onClick={()=>navigate(key)} aria-current={navActive===key?'page':undefined}><Icon size={20}/><span>{label}</span></button>)}</nav></>}
  <main ref={mainRef} tabIndex={-1} className={onboarding?'onboarding-main':'page-shell'}>
   {route==='welcome'&&<WelcomePage products={products} onStart={()=>navigate('setup')} onBrowse={()=>navigate('home')}/>}
   {route==='setup'&&<BodySetupPage profile={profile} onSave={saveProfile} onCancel={()=>navigate(setupReturn)}/>}
   {route==='home'&&<HomePage products={products} profile={profile} onTryOn={p=>selectProduct(p,'tryon')} onSelect={p=>selectProduct(p,'detail')} onCatalog={()=>navigate('catalog')} onAnalyze={startAnalysis} onAdd={addNew} onImport={()=>navigate('import')} onCloset={()=>navigate('closet')} onSetup={openSetup} onOutfits={()=>navigate('outfits')}/>}
   {route==='catalog'&&<CatalogPage products={products} onSelect={p=>selectProduct(p,'detail')} onImport={()=>navigate('import')} onBack={()=>navigate('home')}/>}
   {route==='closet'&&<WardrobePage products={owned} onSeed={seedWardrobe} seeding={seeding} seedDisabled={!storageReady} onSelect={p=>selectProduct(p,'detail')} onAdd={addNew} onImport={()=>navigate('import')}/>}
   {route==='import'&&<ProductImportPage catalog={demoProducts} onUse={useImported} onEdit={editProduct} onCancel={()=>navigate('home')}/>}
   {route==='add'&&<AddGarmentPage key={editingProduct?.id||'new'} initialProduct={editingProduct} onImport={()=>navigate('import')} onSave={addProduct} onCancel={()=>navigate(editingProduct&&products.some(p=>p.id===editingProduct.id)?'detail':'closet')}/>}
   {route==='detail'&&<GarmentDetailPage product={product} backLabel={detailOrigin==='closet'?'내 옷장':'상품 목록'} onSave={()=>saveToCloset()} onBack={()=>navigate(detailOrigin)} onFit={p=>selectProduct(p,'analysis')} onTryOn={p=>selectProduct(p,'tryon')} onEdit={editProduct} onDelete={product.owned?deleteProduct:undefined}/>}
   {route==='tryon'&&<TryOnPage {...fitProps}/>}{route==='result'&&<ResultPage {...fitProps}/>}{route==='analysis'&&<AnalysisPage {...fitProps}/>}
   {route==='my'&&<MyPage profile={profile} onEdit={openSetup} onPreference={updatePreference} onAbout={()=>setModal('about')} onPhotos={()=>setModal('photos')} onRules={()=>setModal('rules')}/>}
   {route==='outfits'&&<OutfitsPage onNavigate={navigate}/>}
  </main>
  {!onboarding&&<footer className="site-footer"><span className="wordmark">IPDA</span><p>입기 전에, 나에게 맞게. <span>터틀즈떡볶이 · 기능 프로토타입</span></p><button className="text-button" onClick={()=>setModal('about')}>구현 범위·데이터 출처 <ExternalLink size={12}/></button></footer>}
  <input ref={photoInput} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadPerson}/><input ref={resultInput} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={importResult}/>
  {toast&&<div className="toast" role="status"><CheckCircle2 size={17}/>{toast}</div>}
  {modal&&<InfoDialog type={modal} onClose={()=>setModal(null)} preference={profile.preference}/>}
 </div>;
}
