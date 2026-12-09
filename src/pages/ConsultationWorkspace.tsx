import {useEffect,useState} from 'react';
import {ArrowLeft,CalendarDays,FileClock,Plus} from 'lucide-react';
import {AssessmentPatientPicker} from '../components/AssessmentPatientPicker';
import {ConsultationEditor} from '../components/ConsultationEditor';
import {api,formatDateBr,type AdminContextResponse,type AppointmentItem} from '../lib/api';
import type {AssessmentPatient} from '../lib/assessments';
import {navigate} from '../lib/router';
import '../styles/avalia.css';
import '../styles/consultation-workspace.css';

const todayBr=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const statusLabel:Record<AppointmentItem['status'],string>={
  scheduled:'Agendada',confirmed:'Confirmada',waiting:'Em espera',called:'Chamada',
  in_progress:'Em atendimento',completed:'Concluída',no_show:'Não compareceu',cancelled:'Cancelada',blocked:'Bloqueada',
};
const visitPath=(id:string)=>`/admin/atendimentos/${encodeURIComponent(id)}`;
const recordPath=(id:string)=>`/admin/pacientes/${encodeURIComponent(id)}`;
type DraftSummary=Awaited<ReturnType<typeof api.admin.listConsultationDrafts>>['drafts'][number];

function ConsultationDetail({context,patientId,onChanged}:{context:AdminContextResponse;patientId:string;onChanged:()=>void}) {
  const [name,setName]=useState('');
  const [error,setError]=useState('');
  const clinicId=context.clinic.id;
  useEffect(()=>{
    const controller=new AbortController();
    api.admin.getPatient(patientId,clinicId,controller.signal).then(result=>{
      if (!controller.signal.aborted) setName((result.patient as {name:string}).name);
    }).catch(error=>{if (!controller.signal.aborted) setError(error.message);});
    return ()=>controller.abort();
  },[patientId,clinicId]);

  return <main className="av-workspace av-visits">
    <header className="page-head">
      <div><h1 className="page-title">Consulta</h1><p className="page-sub">{name || (error?'Paciente indisponível':'Carregando paciente…')}</p></div>
      <div className="page-actions">
        <button type="button" className="btn btn-secondary" onClick={()=>navigate('/admin/atendimentos')}><ArrowLeft size={16}/>Voltar às consultas</button>
        {name && <button type="button" className="btn btn-secondary" onClick={()=>navigate(recordPath(patientId))}>Abrir prontuário</button>}
      </div>
    </header>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {name && <ConsultationEditor patientId={patientId} context={context} onSaved={onChanged}/>}
  </main>;
}

export default function ConsultationWorkspace({context,patientId,onChanged}:{
  context:AdminContextResponse;patientId?:string;onChanged:()=>void;
}) {
  const today=todayBr.format(new Date());
  const [date,setDate]=useState(today);
  const [appointments,setAppointments]=useState<AppointmentItem[]|null>(null);
  const [drafts,setDrafts]=useState<DraftSummary[]|null>(null);
  const [agendaError,setAgendaError]=useState('');
  const [draftError,setDraftError]=useState('');
  const [start,setStart]=useState(false);
  const [patient,setPatient]=useState<AssessmentPatient|null>(null);
  const clinicId=context.clinic.id;

  useEffect(()=>{
    if (patientId) return;
    const controller=new AbortController();
    setAppointments(null);setAgendaError('');
    api.admin.listAppointments({date},clinicId,controller.signal).then(result=>{
      if (!controller.signal.aborted) setAppointments(result.appointments.filter(item=>item.kind!=='block' && item.status!=='blocked'));
    }).catch(error=>{if (!controller.signal.aborted) setAgendaError(error.message);});
    return ()=>controller.abort();
  },[clinicId,date,patientId]);

  useEffect(()=>{
    if (patientId) return;
    const controller=new AbortController();
    setDrafts(null);setDraftError('');
    api.admin.listConsultationDrafts(clinicId,controller.signal).then(result=>{
      if (!controller.signal.aborted) setDrafts(result.drafts);
    }).catch(error=>{if (!controller.signal.aborted) setDraftError(error.message);});
    return ()=>controller.abort();
  },[clinicId,patientId]);

  if (patientId) return <ConsultationDetail key={patientId} context={context} patientId={patientId} onChanged={onChanged}/>;
  const draftPatients=new Set(drafts?.map(item=>item.patientId));

  return <main className="av-workspace av-visits">
    <header className="page-head">
      <div><h1 className="page-title">Consultas</h1><p className="page-sub">Veja os horários, abra um atendimento e retome seus rascunhos.</p></div>
      <button type="button" className="btn btn-primary" aria-expanded={start}
        onClick={()=>{setPatient(null);setStart(!start);}}><Plus size={16}/>Nova consulta</button>
    </header>
    {start && <section className="panel av-assessment-panel" aria-label="Abrir consulta por paciente">
      <h2>Escolher paciente</h2>
      <AssessmentPatientPicker clinicId={clinicId} selected={patient} onChange={setPatient}/>
      <div className="page-actions">
        <button type="button" className="btn btn-primary" disabled={!patient} onClick={()=>{
          if (!patient) return;
          setStart(false);navigate(visitPath(patient.id));
        }}>{patient && draftPatients.has(patient.id)?'Retomar consulta':'Abrir consulta'}</button>
        <button type="button" className="btn btn-secondary" onClick={()=>setStart(false)}>Cancelar</button>
      </div>
    </section>}
    <div className="av-visits-layout">
      <section className="panel av-visits-panel" aria-labelledby="av-visits-agenda">
        <div className="av-visits-heading">
          <h2 id="av-visits-agenda"><CalendarDays size={20} aria-hidden="true"/> Agenda</h2>
          <div className="av-visits-date">
            <label><span>Data</span><input className="input" type="date" value={date} onChange={e=>{if(e.target.value) setDate(e.target.value);}}/></label>
            <button type="button" className="btn btn-secondary btn-sm" disabled={date===today} onClick={()=>setDate(today)}>Hoje</button>
          </div>
        </div>
        {agendaError && <p role="alert" className="auth-error">{agendaError}</p>}
        {!appointments && !agendaError && <p role="status" className="page-sub">Carregando agenda…</p>}
        {appointments?.length===0 && <p className="page-sub">Nenhum atendimento agendado para {formatDateBr(date)}.</p>}
        {!!appointments?.length && <ul className="av-visits-list">
          {appointments.map(item=>{
            const id=item.patientId;
            const closed=['completed','cancelled','no_show'].includes(item.status);
            return <li key={item.id} className="av-visit-row">
              <time dateTime={item.startsAt}>{item.time}</time>
              <div className="av-visit-content">
                <strong>{item.patient?.name || item.title}</strong>
                <span>{item.service?.name || item.title}{item.professional?.name && ` · ${item.professional.name}`}</span>
                <span className={`av-visit-status av-visit-status--${item.status}`}>{statusLabel[item.status] || item.status}</span>
              </div>
              {id && <button type="button" className="btn btn-secondary btn-sm" onClick={()=>navigate(closed?recordPath(id):visitPath(id))}>
                {closed?'Prontuário':draftPatients.has(id)?'Retomar':'Abrir consulta'}
              </button>}
            </li>;
          })}
        </ul>}
      </section>
      <section className="panel av-visits-panel" aria-labelledby="av-visit-drafts">
        <div className="av-visits-heading"><h2 id="av-visit-drafts"><FileClock size={20} aria-hidden="true"/> Meus rascunhos</h2></div>
        {draftError && <p role="alert" className="auth-error">{draftError}</p>}
        {!drafts && !draftError && <p role="status" className="page-sub">Carregando rascunhos…</p>}
        {drafts?.length===0 && <p className="page-sub">Nenhum rascunho para retomar.</p>}
        {!!drafts?.length && <ul className="av-visits-list">
          {drafts.map(item=><li key={item.patientId} className="av-visit-draft">
            <div className="av-visit-content"><strong>{item.patientName}</strong><span>Salvo em {formatDateBr(item.updatedAt)}</span></div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={()=>navigate(visitPath(item.patientId))}>Retomar</button>
          </li>)}
        </ul>}
      </section>
    </div>
  </main>;
}
