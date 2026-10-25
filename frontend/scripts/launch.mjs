import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const port=Number(process.env.PORT||4175);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('PORT는 1024~65535 사이의 정수여야 합니다.');
const address=`http://127.0.0.1:${port}`;
function status(){return new Promise(resolve=>{const req=http.get(address+'/api/status',{timeout:1200},res=>{let data='';res.setEncoding('utf8');res.on('data',chunk=>{data+=chunk;if(data.length>16384)req.destroy();});res.on('end',()=>{try{resolve({listening:true,data:JSON.parse(data)});}catch{resolve({listening:true,data:null});}});req.on('timeout',()=>req.destroy());req.on('error',e=>resolve({listening:e.code!=='ECONNREFUSED',data:null}));});}
function open(){console.log(`\nIPDA 주소: ${address}/#home\n시연 순서: 상품 목록 → 실측 비교 → 내 옷장\n가상 피팅 품질 개선은 다음 단계입니다.\n`);if(process.platform==='win32')execFile('rundll32.exe',['url.dll,FileProtocolHandler',address+'/#home'],{windowsHide:true},()=>{});}
try{
 await fs.access(path.join(root,'dist','index.html'));
 const current=await status();
 if(current.listening){
  if(current.data?.app==='IPDA'){console.log('이미 실행 중인 IPDA를 엽니다.');open();}
  else{console.error(`${port}번 포트에 다른 프로그램 또는 이전 버전 서버가 실행 중입니다. 기존 실행 창에서 Ctrl+C로 종료한 뒤 다시 실행해 주세요.`);process.exitCode=1;}
 }else{
  await import('../server.mjs');
  let ready=false;
  for(let i=0;i<20;i++){const found=await status();if(found.data?.app==='IPDA'){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,150));}
  if(ready){open();console.log('이 창을 유지하세요. 종료하려면 Ctrl+C를 누르세요.');}
  else{console.error('서버 시작을 확인하지 못했습니다. 위 오류를 확인해 주세요.');process.exitCode=1;}
 }
}catch(e){console.error(e.code==='ENOENT'?'실행 파일이 없습니다. frontend에서 pnpm install 후 pnpm build를 실행해 주세요.':e.message);process.exitCode=1;}
