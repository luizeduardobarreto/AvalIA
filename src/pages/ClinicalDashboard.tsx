import {useEffect,useState,type FormEvent} from 'react';
import {CalendarDays,ChevronLeft,ChevronRight,ClipboardCheck,FileText,Plus,Users} from 'lucide-react';
import {api,type PatientListItem} from '../lib/api';
import type {ClinicalDashboardData,ClinicalReminder,DashboardAssessment,ReminderInput} from '../lib/clinical-dashboard';
import {navigate} from '../lib/router';
import '../styles/clinical-dashboard.css';

const isoToday = ()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dateLabel = (day:string)=>new Date(day.slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR');
const patientPath = (id:string)=>`/admin/pacientes/${encodeURIComponent(id)}`;
const assessmentPath = (item:DashboardAssessment)=>`${patientPath(item.patientId)}/avaliacoes/${encodeURIComponent(item.id)}`;

function monthDays(month:string) {
  const [year,number]=month.split('-').map(Number);
  const first=new Date(Date.UTC(year,number-1,1));
  const last=new Date(Date.UTC(year,number,0)).getUTCDate();
  return [...Array<string|null>(first.getUTCDay()).fill(null),
    ...Array.from({length:last},(_,i)=>`${month}-${String(i+1).padStart(2,'0')}`)];
}

export default function ClinicalDashboard({clinicId}:{clinicId:string}) {
  const [day,setDay] = useState(isoToday);
  const [month,setMonth] = useState(day.slice(0,7));
  const [data,setData] = useState<ClinicalDashboardData|null>(null);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [assessmentPage,setAssessmentPage] = useState(1);
  const [reload,setReload] = useState(0);
  const [error,setError] = useState('');
  const [form,setForm] = useState<(ReminderInput & {id?:string})|null>(null);
  const [patients,setPatients] = useState<Array<{id:string;name:string}>>([]);

  useEffect(()=>{
    const request = new AbortController();
    setLoading(true);setError('');
    api.admin.clinicalDashboard(month,clinicId,assessmentPage,request.signal).then(setData)
      .catch(error=>{if (!request.signal.aborted) setError(error.message);})
      .finally(()=>{if (!request.signal.aborted) setLoading(false);});
    return ()=>request.abort();
  },[clinicId,month,assessmentPage,reload]);

  useEffect(()=>{
    if (!form || patients.length) return;
    let active=true;
    api.admin.listPatients({limit:2000}).then(response=>{if(active)setPatients(response.patients as PatientListItem[]);})
      .catch(()=>{if(active)setError('Não foi possível carregar a lista de pacientes.');});
    return ()=>{active=false;};
  },[!!form,patients.length]);

  function moveMonth(delta:number) {
    const [year,number]=month.split('-').map(Number);
    const next=new Date(Date.UTC(year,number-1+delta,1)).toISOString().slice(0,7);
    setForm(null);setMonth(next);setDay(next+'-01');
  }

  async function mutate(action:()=>Promise<unknown>,then?:()=>void) {
    setBusy(true);setError('');
    try {await action();then?.();setReload(count=>count+1);}
    catch(error){setError((error as Error).message);}
    finally {setBusy(false);}
  }
  function save(event:FormEvent) {
    event.preventDefault();
    if (!form) return;
    const {id,...input}=form;
    void mutate(()=>id ? api.admin.updateClinicalReminder(id,input,clinicId):api.admin.createClinicalReminder(input,clinicId),()=>{
      setMonth(input.dueOn.slice(0,7));setDay(input.dueOn);setForm(null);
    });
  }

  function renderReminder(item:ClinicalReminder) {
    return <li key={item.id} className="av-home-row">
      <div><strong>{item.title}</strong><small>{dateLabel(item.dueOn)}{item.completedAt?' · Concluído':''}</small>
        {item.patientId && <button className="av-name" onClick={()=>navigate(patientPath(item.patientId!))}>{item.patientName}</button>}</div>
      <div className="av-home-actions">
        <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>void mutate(()=>api.admin.updateClinicalReminder(item.id,{completed:!item.completedAt},clinicId))}>{item.completedAt?'Reabrir':'Concluir'}</button>
        <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>setForm({id:item.id,title:item.title,dueOn:item.dueOn,patientId:item.patientId})}>Editar</button>
        <button className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>{if(window.confirm('Excluir este lembrete?'))void mutate(()=>api.admin.deleteClinicalReminder(item.id,clinicId));}}>Excluir</button>
      </div>
    </li>;
  }
  const calendar = data?.reminders ?? [];
  const selected = calendar.filter(item=>item.dueOn===day);
  const pending = data?.assessments.filter(item=>item.status!=='finalized') ?? [];
  const monthLabel = new Date(month+'-01T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
  return <main className="av-workspace av-home">
    <header className="page-head"><div><h1 className="page-title">Dashboard</h1><p className="page-sub">Acompanhe suas avaliações, relatórios e lembretes.</p></div>
      <button className="btn btn-primary" onClick={()=>navigate('/admin/pacientes')}><Users size={17}/> Abrir prontuários</button>
    </header>
    {error && <p className="auth-error" role="alert">{error} <button className="btn btn-secondary btn-sm" onClick={()=>setReload(n=>n+1)}>Tentar novamente</button></p>}
    {loading && <p role="status">Atualizando painel…</p>}
    <div className="av-home-counts">
      {([
        [ClipboardCheck,'Avaliações em andamento',data?.counts.drafts],
        [FileText,'Relatórios finalizados',data?.counts.finalized],
        [CalendarDays,'Lembretes em aberto',data?.counts.openReminders],
      ] as const).map(([Icon,label,count])=><section className="panel av-home-stat" key={label}><Icon size={21}/><div><strong>{count ?? '—'}</strong><span>{label}</span></div></section>)}
    </div>
    <div className="av-home-grid">
      <div className="av-home-column">
        <section className="panel">
          <h2>Pendências de avaliação</h2>
          {!pending.length && !loading && <p className="page-sub">Nenhuma avaliação em andamento.</p>}
          <ul className="av-home-list">{pending.map(item=><li key={item.id} className="av-home-row">
            <div><strong>{item.title}</strong><small>{item.patientName} · {item.status==='tests'?'Aplicar ou concluir testes':'Revisar e finalizar relatório'}</small></div>
            <button className="btn btn-secondary btn-sm" onClick={()=>navigate(assessmentPath(item))}>Retomar</button>
          </li>)}</ul>
          {data && data.pages>1 && <div className="av-home-actions">
            <button className="btn btn-secondary btn-sm" disabled={loading || data.page<=1} onClick={()=>setAssessmentPage(data.page-1)}>Anterior</button>
            <span>Página {data.page} de {data.pages}</span>
            <button className="btn btn-secondary btn-sm" disabled={loading || data.page>=data.pages} onClick={()=>setAssessmentPage(data.page+1)}>Próxima</button>
          </div>}
        </section>
        <section className="panel">
          <h2>Relatórios recentes</h2>
          {!data?.recentReports.length && !loading && <p className="page-sub">Nenhum relatório finalizado.</p>}
          <ul className="av-home-list">{data?.recentReports.map(item=><li key={item.id} className="av-home-row">
            <div><strong>{item.title}</strong><small>{item.patientName} · {dateLabel(item.finalizedAt)}</small></div>
            <button className="btn btn-secondary btn-sm" onClick={()=>navigate(assessmentPath(item))}>Abrir relatório</button>
          </li>)}</ul>
        </section>
        {!!data?.recentVisits.length && <section className="panel"><h2>Atendimentos recentes</h2>
          <ul className="av-home-list">{data.recentVisits.map((item,i)=><li key={i} className="av-home-row">
            <div><strong>{item.patientName}</strong><small>{item.title || 'Atendimento'} · {dateLabel(item.createdAt)}</small></div>
            <button className="btn btn-secondary btn-sm" onClick={()=>navigate(patientPath(item.patientId))}>Prontuário</button>
          </li>)}</ul></section>}
      </div>
      <div className="av-home-column">
        <section className="panel">
          <div className="av-home-row"><h2>Calendário de lembretes</h2>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={()=>setForm({title:'',dueOn:day,patientId:null})}><Plus size={15}/> Novo lembrete</button>
          </div>
          <div className="av-calendar-head">
            <button className="btn btn-secondary btn-sm" aria-label="Mês anterior" disabled={busy} onClick={()=>moveMonth(-1)}><ChevronLeft size={18}/></button>
            <strong>{monthLabel}</strong>
            <button className="btn btn-secondary btn-sm" aria-label="Próximo mês" disabled={busy} onClick={()=>moveMonth(1)}><ChevronRight size={18}/></button>
          </div>
          <div className="av-calendar" aria-label={`Calendário de ${monthLabel}`}>
            {['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(label=><span className="av-calendar-week" key={label}>{label}</span>)}
            {monthDays(month).map((date,i)=>{
              if (!date) return <span key={i}/>;
              const count=calendar.filter(item=>item.dueOn===date && !item.completedAt).length;
              return <button type="button" key={date} aria-pressed={day===date} aria-current={date===data?.today?'date':undefined}
                aria-label={`${dateLabel(date)}${count?`, ${count} lembrete(s) em aberto`:''}`} onClick={()=>{setDay(date);setForm(null);}}>
                {Number(date.slice(-2))}{count>0 && <span className="av-calendar-count">{count}</span>}
              </button>;
            })}
          </div>
          {form && <form className="av-reminder-form" onSubmit={save}>
            <h3>{form.id?'Editar lembrete':'Novo lembrete'}</h3>
            <label className="field-label">Título<input className="input" required maxLength={160} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
            <label className="field-label">Data<input className="input" type="date" required value={form.dueOn} onChange={e=>setForm({...form,dueOn:e.target.value})}/></label>
            <label className="field-label">Paciente (opcional)<select className="input" value={form.patientId ?? ''} onChange={e=>setForm({...form,patientId:e.target.value || null})}>
              <option value="">Sem paciente</option>{patients.map(patient=><option key={patient.id} value={patient.id}>{patient.name}</option>)}
            </select></label>
            <div className="av-home-actions"><button type="submit" className="btn btn-primary" disabled={busy}>Salvar lembrete</button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>setForm(null)}>Cancelar</button></div>
          </form>}
          <h3>{dateLabel(day)}</h3>
          {!selected.length && <p className="page-sub">Nenhum lembrete nessa data.</p>}
          <ul className="av-home-list">{selected.map(renderReminder)}</ul>
        </section>
        {!!data?.upcoming.length && <section className="panel"><h2>Próximos lembretes</h2><ul className="av-home-list">{data.upcoming.map(renderReminder)}</ul></section>}
        {!!data?.overdue.length && <section className="panel"><h2>Lembretes atrasados</h2><ul className="av-home-list">{data.overdue.map(renderReminder)}</ul></section>}
      </div>
    </div>
  </main>;
}
