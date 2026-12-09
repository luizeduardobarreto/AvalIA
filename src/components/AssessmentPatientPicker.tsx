import {useEffect,useState} from 'react';
import {api} from '../lib/api';
import {formatDateBr} from '../lib/api';
import type {AssessmentPatient} from '../lib/assessments';

export function AssessmentPatientPicker({clinicId,excludedId,selected,onChange,disabled}:{
  clinicId:string; excludedId?:string; selected:AssessmentPatient|null;
  onChange:(patient:AssessmentPatient|null)=>void; disabled?:boolean;
}) {
  const [query,setQuery] = useState('');
  const [results,setResults] = useState<AssessmentPatient[]>([]);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(false);
  useEffect(()=>{
    if (selected || query.trim().length<2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(()=>{
      api.admin.assessmentPatients(clinicId,query,controller.signal)
        .then(result=>{if (!controller.signal.aborted) setResults(result.patients.filter(item=>item.id!==excludedId));})
        .catch(failure=>{if (!controller.signal.aborted) setError(failure.message);})
        .finally(()=>{if (!controller.signal.aborted) setLoading(false);});
    },250);
    return ()=>{window.clearTimeout(timer);controller.abort();};
  },[query,selected,clinicId,excludedId]);

  if (selected) return <div className="av-assessment-actions">
    <strong>{selected.name}</strong>
    {selected.birthDate && <span className="page-sub">{formatDateBr(selected.birthDate)}</span>}
    <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={()=>{
      setQuery('');setResults([]);setError('');setLoading(false);onChange(null);
    }}>Trocar paciente</button>
  </div>;

  return <div className="av-assessment-panel">
    <label className="field-label">Buscar paciente pelo nome
      <input className="input" value={query} maxLength={120} disabled={disabled} onChange={event=>{
        const value=event.target.value;setQuery(value);setError('');setResults([]);setLoading(value.trim().length>=2);
      }}/>
    </label>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {loading && <p className="page-sub" role="status">Buscando pacientes…</p>}
    {!error && !loading && query.trim().length>=2 && !results.length && <p className="page-sub">Nenhum paciente encontrado.</p>}
    {results.length>0 && <div className="av-assessment-actions">{results.map(item=>
      <button key={item.id} type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={()=>onChange(item)}>
        {item.name}{item.birthDate && ` · ${formatDateBr(item.birthDate)}`}
      </button>)}</div>}
  </div>;
}
