import {useEffect,useState} from 'react';
import {api,formatDateBr} from '../lib/api';
import {type AssessmentCenter as CenterData, type AssessmentPatient, type AssessmentTemplate} from '../lib/assessments';
import {navigate} from '../lib/router';
import {AssessmentWorkspace} from '../components/AssessmentWorkspace';
import {AssessmentTemplateEditor} from '../components/AssessmentTemplateEditor';
import {AssessmentPatientPicker} from '../components/AssessmentPatientPicker';
import '../styles/assessments.css';

const stages = {
  tests:{label:'Instrumentos pendentes',action:'Retomar instrumentos'},
  waiting:{label:'Aguardando formulários',action:'Acompanhar respostas'},
  report:{label:'Pronta para relatório',action:'Montar relatório'},
  finalized:{label:'Finalizada',action:'Abrir relatório'},
};
const queuePath='/admin/avaliacoes';
const evaluationPath=(patient:string,id:string)=>`${queuePath}/${encodeURIComponent(patient)}/${encodeURIComponent(id)}`;

export default function AssessmentCenter({clinicId,patientId,assessmentId}:{clinicId:string;patientId?:string;assessmentId?:string}) {
  const [tab,setTab]=useState<'assessments'|'templates'>('assessments');
  const [data,setData]=useState<CenterData|null>(null);
  const [templates,setTemplates]=useState<AssessmentTemplate[]>([]);
  const [editor,setEditor]=useState<Partial<AssessmentTemplate>|null>(null);
  const [start,setStart]=useState(false);
  const [patient,setPatient]=useState<AssessmentPatient|null>(null);
  const [templateId,setTemplateId]=useState('');
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('draft');
  const [page,setPage]=useState(1);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');

  useEffect(()=>{
    if (tab!=='assessments' || assessmentId) return;
    const request=new AbortController();
    setData(null);setError('');
    const timer=window.setTimeout(()=>{
      api.admin.assessmentCenter(clinicId,{q:query,filter,page},request.signal)
        .then(result=>{if (!request.signal.aborted) setData(result);})
        .catch(failure=>{if (!request.signal.aborted) setError(failure.message);});
    },200);
    return ()=>{request.abort();window.clearTimeout(timer);};
  },[clinicId,tab,query,filter,page,assessmentId]);

  useEffect(()=>{
    let active=true;
    api.admin.assessmentTemplates(clinicId).then(result=>{if (active) setTemplates(result.templates);})
      .catch(failure=>{if (active) setError(failure.message);});
    return ()=>{active=false;};
  },[clinicId]);

  function begin(id='') {setTemplateId(id);setPatient(null);setStart(true);setTab('assessments');setError('');}

  if (patientId && assessmentId) return <AssessmentWorkspace key={assessmentId} clinicId={clinicId} patientId={patientId}
    initialAssessmentId={assessmentId} fromCenter onClose={()=>{setStart(false);navigate(queuePath);}}/>;

  return <main className="av-workspace av-assessment">
    <header className="page-head"><div><h1 className="page-title">Central de Avaliações</h1>
      <p className="page-sub">Acompanhe instrumentos, formulários e relatórios por etapa.</p></div>
      <button className="btn btn-primary" onClick={()=>begin()} disabled={busy}>Nova avaliação</button>
    </header>
    <nav className="av-assessment-actions" aria-label="Central de Avaliações">
      <button className={`btn ${tab==='assessments'?'btn-primary':'btn-secondary'}`} onClick={()=>setTab('assessments')}>Avaliações</button>
      <button className={`btn ${tab==='templates'?'btn-primary':'btn-secondary'}`} onClick={()=>{setStart(false);setTab('templates');}}>Modelos</button>
    </nav>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {tab==='assessments' ? <>
      {start && <section className="panel av-assessment-panel">
        <h2>Nova avaliação</h2>
        <AssessmentPatientPicker clinicId={clinicId} selected={patient} onChange={setPatient} disabled={busy}/>
        <label className="field-label">Modelo inicial
          <select className="input" value={templateId} onChange={event=>setTemplateId(event.target.value)} disabled={busy}>
            <option value="">Em branco</option>{templates.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <div className="av-assessment-actions">
          <button className="btn btn-primary" disabled={busy || !patient} onClick={async()=>{
            if (!patient) return;
            setBusy(true);setError('');
            try {
              const created=await api.admin.createAssessment(patient.id,clinicId,templateId?{templateId}:undefined);
              setStart(false);navigate(evaluationPath(patient.id,created.id));
            } catch (failure) {setError((failure as Error).message);}
            finally {setBusy(false);}
          }}>Criar avaliação</button>
          <button className="btn btn-secondary" onClick={()=>setStart(false)} disabled={busy}>Cancelar</button>
        </div>
      </section>}
      <section className="panel av-assessment-panel">
        <div className="av-assessment-fields">
          <label className="field-label">Paciente ou título<input className="input" value={query} maxLength={120}
            onChange={event=>{setQuery(event.target.value);setPage(1);}}/></label>
          <label className="field-label">Situação<select className="input" value={filter} onChange={event=>{setFilter(event.target.value);setPage(1);}}>
            <option value="draft">Em andamento</option>
            <option value="tests">Instrumentos pendentes</option>
            <option value="waiting">Aguardando formulários</option>
            <option value="report">Prontas para relatório</option>
            <option value="finalized">Finalizadas</option>
            <option value="all">Todas</option>
          </select></label>
        </div>
        {!data && !error && <p role="status">Carregando avaliações…</p>}
        {data && !data.items.length && <p className="page-sub">Nenhuma avaliação encontrada.</p>}
        {!!data?.items.length && <div className="av-assessment-queue">
          <table className="data-table">
            <thead><tr><th>Avaliação</th><th>Etapa</th><th>Atualizada em</th><th>Próxima ação</th></tr></thead>
            <tbody>{data.items.map(item=><tr key={item.id}>
              <td><strong>{item.title}</strong><span className="av-queue-meta">{item.patientName}</span></td>
              <td><span className={`av-queue-stage av-queue-stage--${item.status}`}>{stages[item.status].label}</span>
                {(item.pending>0 || item.received>0 || item.expired>0) && <span className="av-queue-meta">
                  {item.pending} aguardando · {item.received} recebidos · {item.expired} expirados
                </span>}
              </td>
              <td>{formatDateBr(item.updatedAt)}</td>
              <td><button className="btn btn-secondary btn-sm" onClick={()=>navigate(evaluationPath(item.patientId,item.id))}>
                  {stages[item.status].action}
                </button>
              </td>
            </tr>)}</tbody>
          </table>
        </div>}
        {data && data.pages>1 && <div className="av-assessment-actions">
          <button className="btn btn-secondary btn-sm" disabled={data.page===1} onClick={()=>setPage(data.page-1)}>Anterior</button>
          <span>{data.page} de {data.pages}</span>
          <button className="btn btn-secondary btn-sm" disabled={data.page===data.pages} onClick={()=>setPage(data.page+1)}>Próxima</button>
        </div>}
      </section>
    </> : <>
      <section className="panel av-assessment-panel">
        <div className="av-assessment-actions"><h2>Meus modelos</h2><button className="btn btn-secondary" onClick={()=>setEditor({})}>Novo modelo</button></div>
        {!templates.length && <p className="page-sub">Nenhum modelo salvo.</p>}
        {templates.map(item=><article className="av-assessment-history-row" key={item.id}>
          <strong>{item.name}</strong><div className="av-assessment-actions">
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>begin(item.id)}>Usar modelo</button>
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>setEditor(item)}>Editar</button>
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={async()=>{
              if (!window.confirm(`Excluir o modelo “${item.name}”?`)) return;
              setBusy(true);setError('');
              try {
                await api.admin.deleteAssessmentTemplate(clinicId,item.id);
                setTemplates(items=>items.filter(model=>model.id!==item.id));
                if (editor?.id===item.id) setEditor(null);
              } catch (failure) {setError((failure as Error).message);}
              finally {setBusy(false);}
            }}>Excluir</button>
          </div>
        </article>)}
      </section>
      {editor && <AssessmentTemplateEditor key={editor.id ?? 'new'} clinicId={clinicId} initial={editor}
        onClose={()=>setEditor(null)} onSaved={saved=>{setTemplates(items=>[saved,...items.filter(item=>item.id!==saved.id)]);setEditor(null);}}/>}
    </>}
  </main>;
}
