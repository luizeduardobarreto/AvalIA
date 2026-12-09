import {useState} from 'react';
import {api} from '../lib/api';
import {instruments,type AssessmentTemplate,type Instrument} from '../lib/assessments';
import {RichTextEditor} from './RichTextEditor';

export function AssessmentTemplateEditor({clinicId,initial,onSaved,onClose}:{
  clinicId:string; initial?:Partial<AssessmentTemplate>; onSaved:(template:AssessmentTemplate)=>void; onClose:()=>void;
}) {
  const [name,setName]=useState(initial?.name ?? '');
  const [report,setReport]=useState(initial?.report ?? '');
  const [selected,setSelected]=useState(initial?.instruments ?? []);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  return <section className="panel av-assessment-panel">
    <h2>{initial?.id?'Editar modelo':'Novo modelo'}</h2>
    <label className="field-label">Nome do modelo
      <input className="input" value={name} maxLength={120} disabled={busy} onChange={event=>setName(event.target.value)}/>
    </label>
    <fieldset disabled={busy} className="av-assessment-actions">
      <legend>Instrumentos a abrir no rascunho</legend>
      {(Object.keys(instruments) as Instrument[]).map(instrument=><label key={instrument}>
        <input type="checkbox" checked={selected.includes(instrument)} onChange={event=>{
          setSelected(current=>event.target.checked?[...current,instrument]:current.filter(item=>item!==instrument));
        }}/> {instruments[instrument].label}
      </label>)}
    </fieldset>
    <p className="page-sub">Inclua títulos e textos genéricos que possam ser usados em outros pacientes.</p>
    <RichTextEditor label="Texto do modelo" value={report} onChange={setReport} disabled={busy} allowHeadings/>
    {error && <p role="alert" className="auth-error">{error}</p>}
    <div className="av-assessment-actions">
      <button type="button" className="btn btn-primary" disabled={busy || !name.trim()} onClick={async()=>{
        setBusy(true);setError('');
        try {onSaved(await api.admin.saveAssessmentTemplate(clinicId,{name,report,instruments:selected},initial?.id));}
        catch (failure) {setError((failure as Error).message);}
        finally {setBusy(false);}
      }}>Salvar modelo</button>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>Cancelar</button>
    </div>
  </section>;
}
