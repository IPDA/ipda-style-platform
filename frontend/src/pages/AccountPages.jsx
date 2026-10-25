import React, {useState} from 'react';
import {ArrowLeft, ArrowRight, Check, ChevronRight, Info, LoaderCircle, Ruler, ShieldCheck, Sparkles, UserRound} from 'lucide-react';
import {BODY_FIELDS, DEMO_BODY, EMPTY_BODY} from '../lib/storage.mjs';
import {RULES} from '../lib/fit.mjs';
import './account.css';

const fieldLabel = field => field.key === 'hip' ? '엉덩이둘레' : field.label;
const fitKeys = ['slim', 'regular', 'loose'];
const fitDescriptions = {slim:'몸에 가깝게', regular:'편안한 기본 핏', loose:'넉넉한 여유'};
const displayValue = value => value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value)) && Number(value) > 0
  ? Number(value).toLocaleString('ko-KR', {maximumFractionDigits:2}) : null;
const exampleKeys = profile => {
  const filled = BODY_FIELDS.filter(field => displayValue(profile?.body?.[field.key]) !== null).map(field => field.key);
  return Array.isArray(profile?.exampleFields)
    ? filled.filter(key => profile.exampleFields.includes(key))
    : profile?.isExample === true ? filled : [];
};

function FitOptions({value, onChange, disabled = false}) {
  return <div className="fit-tabs a-fit-options" role="group" aria-label="선호 핏 선택">
    {fitKeys.map(key => <button type="button" key={key} className={value === key ? 'selected active' : ''}
      aria-pressed={value === key} disabled={disabled} onClick={() => onChange(key)}>
      <span>{RULES[key].label}</span><small>{fitDescriptions[key]}</small>
      {value === key && <Check size={14} aria-hidden="true"/>}
    </button>)}
  </div>;
}

export function BodySetupPage({profile, onSave, onCancel}) {
  const [body, setBody] = useState(() => ({...EMPTY_BODY, ...profile?.body}));
  const [preference, setPreference] = useState(() => RULES[profile?.preference] ? profile.preference : 'regular');
  const [exampleFields, setExampleFields] = useState(() => exampleKeys(profile));
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const filled = BODY_FIELDS.filter(field => displayValue(body[field.key]) !== null).length;
  const isExample = exampleFields.length > 0;

  function changeField(key, value) {
    setBody(previous => ({...previous, [key]:value}));
    setExampleFields(previous => previous.filter(field => field !== key));
    setFieldErrors(previous => ({...previous, [key]:undefined}));
    setError('');
  }

  function loadExample() {
    setBody({...DEMO_BODY});
    setExampleFields(BODY_FIELDS.map(field => field.key));
    setFieldErrors({});
    setError('');
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const nextBody = {...EMPTY_BODY};
    const errors = {};
    for (const field of BODY_FIELDS) {
      const raw = String(body[field.key] ?? '').trim();
      if (!raw) continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value <= 0 || value > field.max) {
        errors[field.key] = `0보다 크고 ${field.max}${field.unit} 이하로 입력해 주세요.`;
      } else nextBody[field.key] = value;
    }
    setFieldErrors(errors);
    setError('');
    if (Object.keys(errors).length) {
      const first = BODY_FIELDS.find(field => errors[field.key]);
      document.getElementById(`a-body-${first.key}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const saved = await onSave({...profile, body:nextBody, preference, saved:true, isExample, exampleFields});
      if (saved === false) throw new Error('신체정보를 저장하지 못했습니다. 브라우저 저장 권한을 확인해 주세요.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="a-account-page a-body-page">
    <header className="page-heading a-heading">
      <div><p className="eyebrow">MY BODY, MY FIT</p><h1>나에게 맞는 옷을<br className="a-mobile-break"/> 찾아볼까요?</h1>
        <p className="a-lead">직접 잰 신체 치수를 입력하면<br className="a-mobile-break"/> 의류의 실측값과 함께 비교할 수 있어요.</p></div>
      {onCancel && <button className="text-button a-back" type="button" onClick={onCancel} disabled={busy}><ArrowLeft size={16} aria-hidden="true"/> 돌아가기</button>}
    </header>

    <div className="a-setup-layout">
      <aside className="a-measure-intro" aria-label="신체정보 입력 안내">
        <span className="a-measure-symbol"><Ruler size={38} strokeWidth={1.15} aria-hidden="true"/></span>
        <p className="a-caption">YOUR MEASUREMENTS</p>
        <h2>사진과 치수,<br/>각자의 역할이 있어요.</h2>
        <p>가상 착용은 외관을 보여주고,<br/>직접 입력한 치수는<br/>예상 여유분의 근거가 됩니다.</p>
        <div className="a-measure-steps">
          <div><span>01</span><p><strong>가슴둘레</strong>상의 실측 핏 계산에 필요해요.</p></div>
          <div><span>02</span><p><strong>어깨너비</strong>입력하면 어깨도 함께 비교해요.</p></div>
          <div><span>03</span><p><strong>나머지 항목</strong>현재는 체형 참고 정보로 저장해요.</p></div>
        </div>
        <p className="a-intro-foot"><Info size={14} aria-hidden="true"/>사진에서 신체 치수를 자동으로 측정하지 않아요.</p>
      </aside>

      <form className="a-body-form" noValidate onSubmit={save}>
        <div className="a-form-section-head"><div><p className="a-step-label">01 / BODY PROFILE</p><h2>신체 치수</h2></div><span>{filled} / 6 입력</span></div>
        <div className="a-body-fields">
          {BODY_FIELDS.map(field => <label className="field a-body-field" key={field.key} htmlFor={`a-body-${field.key}`}>
            <span className="a-label-row"><strong>{fieldLabel(field)}</strong><span className="a-field-meta">{exampleFields.includes(field.key) && <span className="a-example-badge">예시</span>}<small>{field.key === 'chest' ? '상의 핏에 필요' : field.key === 'shoulder' ? '선택 비교' : '참고'}</small></span></span>
            <div className={`a-input-with-unit ${fieldErrors[field.key] ? 'a-invalid' : ''}`}><input
              id={`a-body-${field.key}`} type="number" inputMode="decimal" step="any" min="0.1" max={field.max}
              value={body[field.key] ?? ''} onChange={event => changeField(field.key, event.target.value)}
              placeholder="미입력" disabled={busy} aria-invalid={Boolean(fieldErrors[field.key])}
              aria-describedby={fieldErrors[field.key] ? `a-error-${field.key}` : undefined}/><span aria-hidden="true">{field.unit}</span></div>
            {fieldErrors[field.key] && <small className="a-field-error" id={`a-error-${field.key}`}>{fieldErrors[field.key]}</small>}
          </label>)}
        </div>
        <p className="a-inline-note"><Info size={14} aria-hidden="true"/>모든 항목은 비워 두고 저장할 수 있어요. 가슴둘레가 없으면 상의 실측 핏 분석을 보류합니다.</p>

        <div className="a-example-row"><div><Sparkles size={17} aria-hidden="true"/><span>먼저 화면을 살펴보고 싶다면</span></div>
          <button className="text-button" type="button" onClick={loadExample} disabled={busy}>시연용 예시 불러오기 <ArrowRight size={14} aria-hidden="true"/></button></div>
        {isExample && <p className="notice a-example-notice" role="status">예시값 {exampleFields.length}개 포함. ‘예시’가 표시된 항목은 가상 수치이며 사진 속 인물의 실제 치수가 아닙니다. 각 항목을 직접 수정하면 해당 표시가 사라져요.</p>}

        <div className="a-preference-section"><div className="a-form-section-head"><div><p className="a-step-label">02 / PREFERRED FIT</p><h2>어떤 핏을 좋아하세요?</h2></div></div>
          <FitOptions value={preference} disabled={busy} onChange={value => {setPreference(value);setError('');}}/>
          <p className="a-inline-note">선호 핏에 따라 참고 여유분 기준이 달라져요. 실제 착용감은 원단과 패턴 등에 따라 달라질 수 있습니다.</p>
        </div>

        {error && <p className="a-save-error" role="alert">{error}</p>}
        <div className="a-form-actions"><button className="primary a-save-button" type="submit" disabled={busy}>
          {busy ? <LoaderCircle size={17} className="a-loading" aria-hidden="true"/> : null}{busy ? '저장하는 중' : '신체정보 저장하기'}{!busy && <ArrowRight size={17} aria-hidden="true"/>}</button>
          {onCancel && <button className="text-button a-later" type="button" onClick={onCancel} disabled={busy}>나중에 입력하기</button>}
        </div>
        <p className="a-local-note"><ShieldCheck size={14} aria-hidden="true"/>치수는 이 브라우저에 저장돼요. 계정으로 다른 기기에 동기화되지 않습니다.</p>
      </form>
    </div>
  </section>;
}

export function MyPage({profile, onEdit, onPreference, onAbout, onPhotos, onRules}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const body = {...EMPTY_BODY, ...profile?.body};
  const preference = RULES[profile?.preference] ? profile.preference : 'regular';
  const hasMeasurements = BODY_FIELDS.some(field => displayValue(body[field.key]) !== null);
  const examples = exampleKeys(profile);

  async function changePreference(next) {
    if (pending || next === preference) return;
    setError('');
    setPending(true);
    try {
      const saved = await onPreference(next);
      if (saved === false) throw new Error('선호 핏을 저장하지 못했습니다. 다시 시도해 주세요.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '선호 핏을 변경하지 못했습니다.');
    } finally {setPending(false);}
  }

  return <section className="a-account-page a-my-page">
    <header className="page-heading a-heading"><div><p className="eyebrow">MY IPDA</p><h1>나의 피팅 기준</h1><p className="a-lead">내 신체정보와 선호하는 핏을 관리하세요.</p></div></header>

    <div className="a-my-layout">
      <aside className="a-guest-card"><div className="a-avatar"><UserRound size={34} strokeWidth={1.3} aria-hidden="true"/></div>
        <p className="a-caption">LOCAL PROFILE</p><h2>게스트 프로필</h2><p>이 브라우저에서<br/>나만의 피팅을 시작해요.</p>
        <span className="a-guest-badge">계정 인증 미구현</span>
        <div className="a-guest-separator"/>
        <p className="a-guest-note">현재는 로그인 없이 이용하는 시연입니다. 저장한 정보는 다른 브라우저나 기기에 연결되지 않아요.</p>
      </aside>

      <div className="a-my-content">
        <section className="a-my-section" aria-labelledby="a-profile-title"><div className="a-form-section-head"><div><p className="a-step-label">BODY PROFILE</p><h2 id="a-profile-title">내 신체정보</h2></div><button className="text-button" type="button" onClick={onEdit}>수정하기 <ChevronRight size={15} aria-hidden="true"/></button></div>
          <div className="a-profile-status"><span className={`a-status-dot ${hasMeasurements ? 'a-ready' : ''}`}/>{profile?.isExample || examples.length ? '시연용 예시값 포함' : hasMeasurements ? '직접 입력한 신체정보' : '아직 입력한 치수가 없어요'}</div>
          <dl className="a-profile-grid">{BODY_FIELDS.map(field => {const value = displayValue(body[field.key]);return <div key={field.key}><dt>{fieldLabel(field)}{examples.includes(field.key) && <span className="a-example-badge">예시</span>}</dt><dd className={value === null ? 'a-no-value' : ''}>{value === null ? '미입력' : <>{value}<small>{field.unit}</small></>}</dd></div>;})}</dl>
          {profile?.isExample || examples.length ? <p className="notice a-example-notice">표시한 가상 예시값이 포함되어 있습니다. 사진 속 인물의 실제 치수가 아니며, 직접 입력한 항목과 구분해 확인해 주세요. 실제 사용 전 예시 항목도 직접 잰 값으로 수정하세요.</p> : <p className="a-inline-note">상의 Fit은 가슴둘레와 선택 입력한 어깨너비를 사용해요. 나머지는 현재 참고 정보로 저장됩니다.</p>}
          {!displayValue(body.chest) && <button className="secondary a-missing-chest" type="button" onClick={onEdit}>가슴둘레를 입력하고 실측 핏 확인하기 <ArrowRight size={15} aria-hidden="true"/></button>}
        </section>

        <section className="a-my-section" aria-labelledby="a-fit-title"><div className="a-form-section-head"><div><p className="a-step-label">PREFERRED FIT</p><h2 id="a-fit-title">내가 선호하는 핏</h2></div>{pending && <span role="status">저장 중…</span>}</div>
          <FitOptions value={preference} disabled={pending} onChange={changePreference}/>
          <p className="a-inline-note">선택한 선호 핏으로 실측 참고 기준을 바꿔요. 가상 이미지는 사이즈·신체 치수를 반영해 새로 생성되지 않습니다.</p>
          {error && <p className="a-save-error" role="alert">{error}</p>}
        </section>

        <section className="a-my-section a-guides" aria-labelledby="a-guide-title"><div className="a-form-section-head"><div><p className="a-step-label">GUIDE</p><h2 id="a-guide-title">IPDA 이용 안내</h2></div></div>
          <button type="button" onClick={onPhotos}><span><Ruler size={19} strokeWidth={1.4} aria-hidden="true"/><span><strong>사진과 측정 가이드</strong><small>가상 피팅 입력과 치수 측정 전 확인하세요.</small></span></span><ChevronRight size={17} aria-hidden="true"/></button>
          <button type="button" onClick={onRules}><span><Info size={19} strokeWidth={1.4} aria-hidden="true"/><span><strong>예상 핏은 어떻게 계산하나요?</strong><small>여유분·참고 점수·분석 한계 알아보기</small></span></span><ChevronRight size={17} aria-hidden="true"/></button>
          <button type="button" onClick={onAbout}><span><UserRound size={19} strokeWidth={1.4} aria-hidden="true"/><span><strong>서비스와 현재 구현 범위</strong><small>지금 가능한 기능과 다음 계획을 확인하세요.</small></span></span><ChevronRight size={17} aria-hidden="true"/></button>
        </section>

        <section className="a-storage-policy" aria-labelledby="a-storage-title"><h2 id="a-storage-title"><ShieldCheck size={19} strokeWidth={1.4} aria-hidden="true"/>어디에 저장되나요?</h2>
          <dl><div><dt>신체 치수·선호 핏</dt><dd>현재 브라우저에 보관</dd></div><div><dt>등록 의류 정보·의류 사진</dt><dd>현재 브라우저에 보관</dd></div><div><dt>인물 사진·새 생성 결과</dt><dd>새로고침 전까지만 유지</dd></div></dl>
          <p>브라우저 데이터를 삭제하면 저장한 정보도 사라집니다. 생성에 동의한 사진은 외부 모델로 전송되며, 제공처의 보관 정책은 이 앱의 저장 방식과 별개예요.</p>
        </section>
      </div>
    </div>
  </section>;
}

