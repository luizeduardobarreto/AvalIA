import {useState, type FormEvent} from 'react';
import {instruments, type Instrument} from '../lib/assessments';
import {formContextLabels, formSections} from '../lib/assessmentForms';
import '../styles/assessments.css';

type FormIdentity = {instrument:Instrument; patientName:string; birthDate:string};
const formatDate = (date:string) => date.split('-').reverse().join('/');

export function PublicAssessmentForm() {
  const [token] = useState(()=>window.location.hash.slice(1));
  const [birthDate,setBirthDate] = useState('');
  const [identity,setIdentity] = useState<FormIdentity|null>(null);
  const [busy,setBusy] = useState(false);
  const [sent,setSent] = useState(false);
  const [error,setError] = useState('');

  async function handleSubmit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const submission = identity ? {
      informant:fields.get('informant'),
      answers:Array.from({length:instruments[identity.instrument].size},(_,i)=>{
        const value = fields.get('answer-'+i);
        return value===null || value==='' ? null : Number(value);
      }),
      context:formContextLabels[identity.instrument].map((_,i)=>String(fields.get('context-'+i) ?? '')),
    } : {};
    if (identity && !window.confirm('Enviar as respostas ao profissional e encerrar este formulário?')) return;
    setBusy(true);setError('');
    try {
      const response = await fetch('/api/public/assessment-form/'+(identity?'submit':'open'),{
        method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token,birthDate,...submission}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível acessar o formulário.');
      if (identity) {
        setSent(true);setIdentity(null);setBirthDate('');
        window.history.replaceState(null,'',window.location.pathname);
        window.scrollTo(0,0);
      } else setIdentity(result);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível enviar as respostas.');
    } finally {setBusy(false);}
  }

  const instrument = identity?.instrument;
  return <main className="av-public-form">
    <header><strong>AvalIA</strong><h1>{instrument ? instruments[instrument].label : 'Formulário de avaliação'}</h1></header>
    {sent ? <p role="status">Respostas enviadas ao profissional. Este formulário foi encerrado.</p>
      : !/^[A-Za-z0-9_-]{43}$/.test(token) ? <p>Link indisponível. Solicite um novo link ao profissional.</p>
      : <form key={instrument ?? 'identification'} onSubmit={handleSubmit}>
        {!instrument || !identity ? <fieldset disabled={busy} className="av-assessment-panel">
          <p>Confirme a data de nascimento do paciente para abrir o formulário.</p>
          <label className="field-label">Data de nascimento<input className="input" type="date" required value={birthDate} onChange={e=>setBirthDate(e.target.value)}/></label>
        </fieldset> : <fieldset disabled={busy} className="av-assessment-panel">
          <p><strong>{identity.patientName}</strong> · Nascimento {formatDate(identity.birthDate)}</p>
          <label className="field-label">{instrument==='dass21'?'Seu nome':'Nome de quem está respondendo'}
            <input className="input" name="informant" maxLength={120} required/>
          </label>
          {formContextLabels[instrument].slice(0,instrument==='scaredParent'?4:2).map((label,i)=><label className="field-label" key={label}>{label}
            <input className="input" name={'context-'+i} maxLength={120}/>
          </label>)}
          {formSections[instrument].map(section=><section key={section.title} className="av-public-section">
            <h2>{section.title}</h2><p>{section.instructions}</p>
            {section.items.map((item,i)=>{
              const supplemental = section.supplemental && i>=12 ? i-2 : null;
              return <div className="av-public-question" key={i}>
                <label className="field-label"><span>{i+1}. {item}</span>
                  <select className="input" name={(section.context?'context-':'answer-')+(section.start+i)} defaultValue="" required>
                    <option value="" disabled>Selecione a resposta</option>
                    {section.choices.map((choice,index)=><option key={choice} value={index}>{index} · {choice}</option>)}
                  </select>
                </label>
                {supplemental!==null && <label className="field-label">{formContextLabels[instrument][supplemental]} (se aplicável)
                  <input className="input" name={'context-'+supplemental} maxLength={120}/>
                </label>}
              </div>;
            })}
          </section>)}
          <p>Ao enviar, o formulário será encerrado e as respostas serão registradas na avaliação do paciente.</p>
        </fieldset>}
        {error && <p role="alert" className="auth-error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy?'Aguarde…':instrument?'Finalizar e enviar respostas':'Abrir formulário'}</button>
      </form>}
  </main>;
}
