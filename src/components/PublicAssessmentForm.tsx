import {useState, type FormEvent} from 'react';
import {instruments, type Instrument} from '../lib/assessments';
import {formContextLabels, formSections} from '../lib/assessmentForms';
import '../styles/assessments.css';

type ResponseDraft = {revision:string; informant:string; answers:(number|null)[]; context:string[]};
type FormIdentity = {instrument:Instrument; patientName:string; birthDate:string; draft?:ResponseDraft};
const formatDate = (date:string) => date.split('-').reverse().join('/');

export function PublicAssessmentForm() {
  const [token] = useState(()=>window.location.hash.slice(1));
  const [birthDate,setBirthDate] = useState('');
  const [identity,setIdentity] = useState<FormIdentity|null>(null);
  const [busy,setBusy] = useState(false);
  const [sent,setSent] = useState(false);
  const [error,setError] = useState('');
  const [status,setStatus] = useState('');
  const [draftRevision,setDraftRevision] = useState<string|null>(null);
  const [answered,setAnswered] = useState(0);

  async function handleSubmit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const savingDraft = Boolean(identity && submitter?.getAttribute('value')==='draft');
    const fields = new FormData(event.currentTarget);
    const submission = identity ? {
      informant:String(fields.get('informant') ?? ''),
      draftRevision,
      answers:Array.from({length:instruments[identity.instrument].size},(_,i)=>{
        const value = fields.get('answer-'+i);
        return value===null || value==='' ? null : Number(value);
      }),
      context:formContextLabels[identity.instrument].map((_,i)=>String(fields.get('context-'+i) ?? '')),
    } : {};
    if (identity && !savingDraft && !window.confirm('Enviar as respostas ao profissional e encerrar este formulário?')) return;
    setBusy(true);setError('');setStatus('');
    try {
      const response = await fetch('/api/public/assessment-form/'+(identity ? (savingDraft?'draft':'submit') : 'open'),{
        method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token,birthDate,...submission}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível acessar o formulário.');
      if (savingDraft) {
        setDraftRevision(result.revision);
        setStatus('Rascunho salvo. Você pode continuar depois pelo mesmo link.');
      } else if (identity) {
        setSent(true);setIdentity(null);setBirthDate('');
        window.history.replaceState(null,'',window.location.pathname);
        window.scrollTo(0,0);
      } else {
        setIdentity(result);
        setDraftRevision(result.draft?.revision ?? null);
        setAnswered(result.draft?.answers.filter((answer:number|null)=>answer!==null).length ?? 0);
        if (result.draft) setStatus('Rascunho recuperado.');
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível enviar as respostas.');
    } finally {setBusy(false);}
  }

  const instrument = identity?.instrument;
  return <main className="av-public-form">
    <header className="av-public-header">
      <h1>{instrument ? instruments[instrument].label : 'Formulário de avaliação'}</h1>
      <div className="av-public-brand">
        <img src="/avalia-symbol.webp" alt=""/>
        <img src="/avalia-wordmark.webp" alt="AvalIA"/>
      </div>
    </header>
    {sent ? <p role="status">Respostas enviadas ao profissional. Este formulário foi encerrado.</p>
      : !/^[A-Za-z0-9_-]{43}$/.test(token) ? <p>Link indisponível. Solicite um novo link ao profissional.</p>
      : <form key={instrument ?? 'identification'} onSubmit={handleSubmit}>
        {!instrument || !identity ? <fieldset disabled={busy} className="av-assessment-panel">
          <p>Confirme a data de nascimento do paciente para abrir o formulário.</p>
          <label className="field-label">Data de nascimento<input className="input" type="date" required value={birthDate} onChange={e=>setBirthDate(e.target.value)}/></label>
        </fieldset> : <fieldset disabled={busy} className="av-assessment-panel">
          <div className="av-public-patient"><strong>{identity.patientName}</strong><span>Nascimento {formatDate(identity.birthDate)}</span></div>
          {!instruments[instrument].self && <label className="field-label">Nome de quem está respondendo
            <input className="input" name="informant" maxLength={120} defaultValue={identity.draft?.informant} required/>
          </label>}
          {formContextLabels[instrument].slice(0,instrument==='qiiahsdAdultLocal'?8:instrument==='scaredParent'?4:2).map((label,i)=><label className="field-label" key={label}>{label}
            <input className="input" name={'context-'+i} maxLength={120} defaultValue={identity.draft?.context[i]}/>
          </label>)}
          {formSections[instrument].map(section=><section key={section.title} className="av-public-section">
            <h2>{section.title}</h2><p>{section.instructions}</p>
            {section.items.map((item,i)=>{
              const supplemental = section.supplemental && i>=12 ? i-2 : null;
              return <div className="av-public-question" key={i}>
                <label className="field-label"><span>{section.numberedItems ? item : `${i+1}. ${item}`}</span>
                  <select className="input" name={(section.context?'context-':'answer-')+(section.start+i)}
                    defaultValue={(section.context ? identity.draft?.context[section.start+i] : identity.draft?.answers[section.start+i]) ?? ''}
                    onChange={event=>{
                      if (section.context || !event.currentTarget.form) return;
                      const values = new FormData(event.currentTarget.form);
                      setAnswered(Array.from(values.entries()).filter(([key,value])=>key.startsWith('answer-') && value!=='').length);
                    }} required>
                    <option value="" disabled>Selecione a resposta</option>
                    {section.choices.map((choice,index)=><option key={choice} value={index}>{choice}</option>)}
                  </select>
                </label>
                {supplemental!==null && <label className="field-label">{formContextLabels[instrument][supplemental]} (se aplicável)
                  <input className="input" name={'context-'+supplemental} maxLength={120} defaultValue={identity.draft?.context[supplemental]}/>
                </label>}
              </div>;
            })}
          </section>)}
          <p>Ao enviar, o formulário será encerrado e as respostas serão registradas na avaliação do paciente.</p>
        </fieldset>}
        <div className={instrument ? 'av-public-actions is-sticky' : 'av-public-actions'}>
          {error && <p role="alert" className="auth-error">{error}</p>}
          {status && <p role="status">{status}</p>}
          {instrument && (
            <div className="av-public-progress">
              <label htmlFor="av-form-progress">{answered} de {instruments[instrument].size} respostas do instrumento</label>
              <progress id="av-form-progress" max={instruments[instrument].size} value={answered}/>
            </div>
          )}
          <div className="av-public-buttons">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy?'Aguarde…':instrument?'Finalizar e enviar':'Abrir formulário'}
            </button>
            {instrument && <button type="submit" className="btn btn-secondary" formNoValidate value="draft" disabled={busy}>Salvar rascunho</button>}
          </div>
        </div>
      </form>}
  </main>;
}
