import React from 'react';
import {ArrowLeft,Info} from 'lucide-react';
import {RULES} from '../lib/fit.mjs';
export const categoryName={TOP:'상의',BOTTOM:'하의',OUTER:'아우터',OTHER:'기타'};
export const roundFit=value=>value===null?'—':Math.round(value*100);
export function FitTabs({preference,onChange}){return <div className="fit-tabs" aria-label="선호 핏">{Object.entries(RULES).map(([key,r])=><button type="button" key={key} className={key===preference?'selected':''} aria-pressed={key===preference} onClick={()=>onChange(key)}>{r.label}</button>)}</div>;}
export function PageHeading({label,title,description,action,onBack}){return <header className="page-heading"><div>{onBack&&<button className="back-button" onClick={onBack}><ArrowLeft size={17}/> 뒤로</button>}{label&&<p className="eyebrow">{label}</p>}<h1>{title}</h1>{description&&<p className="page-description">{description}</p>}</div>{action}</header>;}
export function SizeTabs({product,selected,onSize}){return <div className="size-tabs" aria-label="실측 비교 사이즈">{product.sizes.map(s=><button className={s.name===selected.name?'selected':''} aria-pressed={s.name===selected.name} key={s.name} onClick={()=>onSize(s.name)}>{s.name}</button>)}</div>;}
export function DataNote({product,isExample}){const has=product.sizes.some(s=>Number(s.chest)>0||Number(s.shoulder)>0);const note=product.editedMeasurementSource==='user'?'사용자가 입력·수정한 실측입니다. 측정 위치와 단위를 확인해 주세요.':product.dataSource==='synthetic'?'의류 실측은 가상 예시로, 사진 속 의류의 실제 치수가 아닙니다.':product.measurementsVerified?'공식 제품 사이즈에서 확인한 실측을 사용합니다. 비교 기준이 다른 어깨 항목은 제외했어요.':has?'입력된 실측을 사용합니다. 측정 위치와 단위를 확인해 주세요.':'확인된 가슴·어깨 실측이 없어 핏 점수를 보류합니다. 실측을 직접 보완할 수 있어요.';return <div className="notice subtle"><Info size={15}/><span>{note}{isExample&&' 신체 치수에도 가상의 예시값이 포함되어 있습니다.'}</span></div>;}
