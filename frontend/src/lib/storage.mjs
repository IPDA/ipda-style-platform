// Only garment data/images are persisted in IndexedDB. Person photos and VTON outputs stay in memory.
const DB='ipda-wardrobe-v1';
let connection;
async function database(){
  if(connection)return connection;
  connection=new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB)return reject(new Error('이 브라우저에서는 옷장 저장을 사용할 수 없습니다.'));
    const request=indexedDB.open(DB,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('garments',{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(new Error('브라우저 저장소를 열지 못했습니다.'));
  }).catch(error=>{connection=null;throw error;});
  return connection;
}
export function validGarment(p){
  return p && typeof p.id==='string' && typeof p.name==='string' && typeof p.image==='string' && (p.image.startsWith('/assets/') || /^data:image\/(png|jpeg|webp);base64,/.test(p.image)) && ['TOP','BOTTOM','OUTER','OTHER'].includes(p.category) && Array.isArray(p.sizes) && p.sizes.length>0 && p.sizes.every(s=>s && typeof s.name==='string');
}
export async function loadGarments(){const db=await database();return new Promise((resolve,reject)=>{const r=db.transaction('garments').objectStore('garments').getAll();r.onsuccess=()=>resolve(r.result.filter(validGarment));r.onerror=()=>reject(new Error('옷장 데이터를 읽지 못했습니다.'));});}
export async function storeGarment(product){if(!validGarment(product))throw new Error('의류 정보가 올바르지 않습니다.');const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('garments','readwrite');tx.objectStore('garments').put({...product,owned:true});tx.oncomplete=()=>resolve();tx.onerror=()=>reject(new Error('옷장을 저장하지 못했습니다. 브라우저 저장 공간과 권한을 확인해 주세요.'));tx.onabort=()=>reject(new Error('옷장 저장이 중단되었습니다.'));});}
export async function storeGarments(products){if(!Array.isArray(products)||!products.every(validGarment))throw new Error('저장할 의류 정보를 확인해 주세요.');const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('garments','readwrite');for(const p of products)tx.objectStore('garments').put({...p,owned:true});tx.oncomplete=()=>resolve();tx.onerror=()=>reject(new Error('예시 의류를 저장하지 못했습니다. 저장 공간을 확인해 주세요.'));tx.onabort=()=>reject(new Error('예시 의류 저장이 중단되었습니다.'));});}
export async function removeGarment(id){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('garments','readwrite');tx.objectStore('garments').delete(id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(new Error('의류를 삭제하지 못했습니다.'));});}

export const EMPTY_BODY={height:'',weight:'',shoulder:'',chest:'',waist:'',hip:''};
export const DEMO_BODY={height:168,weight:55,shoulder:42,chest:95,waist:70,hip:92};
export const BODY_FIELDS=[{key:'height',label:'키',unit:'cm',max:250},{key:'weight',label:'체중',unit:'kg',max:300},{key:'shoulder',label:'어깨너비',unit:'cm',max:100},{key:'chest',label:'가슴둘레',unit:'cm',max:250},{key:'waist',label:'허리둘레',unit:'cm',max:250},{key:'hip',label:'골반둘레',unit:'cm',max:250}];
// Representative fictional demo values, not population averages or measurements of the example photo.
const guestDefaultsVersion=1;
function defaultGuestProfile(){return {body:{...DEMO_BODY},preference:'regular',saved:false,isExample:true,exampleFields:BODY_FIELDS.map(f=>f.key),guestDefaultsVersion};}
export function readProfile(){
  try{const x=JSON.parse(localStorage.getItem('ipda.profile.v1'));if(!x||typeof x!=='object'||Array.isArray(x))return defaultGuestProfile();
    const body={...EMPTY_BODY};for(const f of BODY_FIELDS){const value=x.body?.[f.key];if((typeof value==='number'||typeof value==='string') && value!=='' && Number.isFinite(Number(value)) && Number(value)>0 && Number(value)<=f.max)body[f.key]=Number(value);}
    const preference=['slim','regular','loose'].includes(x.preference)?x.preference:'regular';
    // Fill legacy empty guest profiles once. An explicitly cleared profile saved by this version stays empty.
    if(!Object.values(body).some(value=>value!=='')&&x.guestDefaultsVersion!==guestDefaultsVersion)return {...defaultGuestProfile(),preference,saved:x.saved===true};
    const allowedKeys=BODY_FIELDS.map(f=>f.key);
    const exampleFields=(Array.isArray(x.exampleFields)?x.exampleFields:x.isExample===true?allowedKeys:[]).filter(key=>allowedKeys.includes(key)&&body[key]!=='');
    return {body,preference,saved:x.saved===true,isExample:exampleFields.length>0,exampleFields,guestDefaultsVersion};
  }catch{return defaultGuestProfile();}
}
export function writeProfile(profile){try{localStorage.setItem('ipda.profile.v1',JSON.stringify({...profile,guestDefaultsVersion}));return true;}catch{return false;}}
export function fileAsImage(file){return new Promise((resolve,reject)=>{
  if(!file)return resolve(null);
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))return reject(new Error('JPG, PNG, WEBP 사진을 선택해 주세요.'));
  if(file.size>5*1024*1024)return reject(new Error('사진은 5MB 이하로 선택해 주세요.'));
  const reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>resolve(reader.result);img.onerror=()=>reject(new Error('읽을 수 있는 이미지 파일을 선택해 주세요.'));img.src=reader.result;};reader.onerror=()=>reject(new Error('사진을 읽지 못했습니다.'));reader.readAsDataURL(file);
});}
export function productImageSrc(src){return /^https:\/\//i.test(src||'')?'/api/product-image?url='+encodeURIComponent(src):src;}
export async function imageData(src,signal){if(src.startsWith('data:'))return src;const response=await fetch(productImageSrc(src),{signal});if(!response.ok)throw new Error('상품 사진을 불러오지 못했습니다. 직접 사진을 등록해 주세요.');const blob=await response.blob();if(!['image/png','image/jpeg','image/webp'].includes(blob.type)||blob.size>5*1024*1024)throw new Error('JPG, PNG, WEBP 형식의 5MB 이하 사진이 필요합니다.');return await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('이미지 변환에 실패했습니다.'));r.readAsDataURL(blob);});}
