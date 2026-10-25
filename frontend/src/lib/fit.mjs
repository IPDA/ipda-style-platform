// Initial rules for a classroom demonstration. Not a clinically/experimentally validated fit model.
export const RULES = {
  slim: {label:'슬림', chest:{mu:6,tau:8,low:2,high:10,weight:.75},shoulder:{mu:.5,tau:2,low:-.5,high:1.5,weight:.25}},
  regular: {label:'레귤러',chest:{mu:12,tau:8,low:8,high:16,weight:.75},shoulder:{mu:2,tau:2,low:1,high:3,weight:.25}},
  loose: {label:'루즈',chest:{mu:20,tau:10,low:16,high:26,weight:.75},shoulder:{mu:4,tau:3,low:2,high:6,weight:.25}},
};
export const validNumber = n => (typeof n === 'number' || typeof n === 'string') && String(n).trim() !== '' && Number.isFinite(Number(n)) && Number(n) > 0 && Number(n)<=300;
export function analyzeSizes(sizes = [], body = {}, preference = 'regular') {
  const rules = RULES[preference] || RULES.regular;
  const fields = ['chest','shoulder'].filter(key => validNumber(body[key]) && sizes.length && sizes.every(s => validNumber(s[key])));
  const complete = fields.includes('chest');
  const result = sizes.map(size => {
    const parts = fields.map(key => {
      const r = rules[key];
      const ease = (key === 'chest' ? 2 : 1) * Number(size[key]) - Number(body[key]);
      const score = Math.max(0,1-Math.abs(ease-r.mu)/r.tau);
      const state = ease < r.low ? '여유 부족' : ease > r.high ? '여유 과다' : '적정';
      return {key,ease,score,state,...r};
    });
    const total = parts.reduce((acc,p) => acc+p.weight,0);
    const fit = complete && total > 0 ? parts.reduce((acc,p)=>acc+p.score*p.weight,0)/total : null;
    return {...size,parts,fit,negativeChest: parts.some(p=>p.key==='chest' && p.ease<0)};
  });
  const eligible = result.filter(r=>r.fit !== null && !r.negativeChest);
  const best = eligible.length ? [...eligible].sort((a,b)=>b.fit-a.fit)[0] : null;
  const missingRequired=[];
  if(!validNumber(body.chest))missingRequired.push('신체 가슴둘레를 입력해 주세요.');
  const missingSizes=sizes.filter(s=>!validNumber(s.chest)).map(s=>s.name);
  if(missingSizes.length)missingRequired.push(`${missingSizes.join(' · ')}의 의류 가슴단면을 보완해 주세요.`);
  const excludedParts=['chest','shoulder'].filter(key=>!fields.includes(key)).map(key=>({key,reason:!validNumber(body[key])?'대응 신체 치수 미입력':'일부 사이즈의 의류 실측 미입력'}));
  return {sizes:result,fields,best:best && best.fit>0 ? best.name : null,complete,missingRequired,excludedParts};
}
export const decimal = n => Number(n.toFixed(1)).toLocaleString('ko-KR');
