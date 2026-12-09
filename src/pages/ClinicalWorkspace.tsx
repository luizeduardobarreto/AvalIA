import React,{useEffect,useState} from 'react';
import {Search,Plus,Users} from 'lucide-react';
import {api,formatDateBr,type AdminContextResponse,type PatientListItem} from '../lib/api';
import {navigate} from '../lib/router';
import {accessesOf,canSeeClinical} from '../lib/spaces';
import {AssessmentWorkspace} from '../components/AssessmentWorkspace';
import {PatientDrawer360} from '../components/PatientDrawer360';
import {Paginacao,usePaginacao} from '../components/Paginacao';
import '../styles/atendimento.css';
import '../styles/avalia.css';
const todayBr=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});

function patientAge(birthDate:string|null|undefined,today:string) {
 if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate>today || Number.isNaN(Date.parse(birthDate))) return '—';
 const years=Number(today.slice(0,4))-Number(birthDate.slice(0,4))-Number(today.slice(5)<birthDate.slice(5));
 return years===1?'1 ano':`${years} anos`;
}

export function ClinicalWorkspace({context,patientId,assessmentId,onChanged}:{context:AdminContextResponse;patientId?:string;assessmentId?:string;onChanged:()=>void}) {
 const [patients,setPatients]=useState<PatientListItem[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[query,setQuery]=useState(''),[creating,setCreating]=useState(false),[saving,setSaving]=useState(false);
 const [form,setForm]=useState({name:'',birthDate:'',guardian1Name:'',guardian2Name:'',cpf:'',phone:'',email:''});
 const [assessmentPatient,setAssessmentPatient]=useState<string|undefined>(assessmentId ? patientId : undefined);
 const clinical=canSeeClinical(accessesOf(context.clinics,context.clinic.id));
 useEffect(()=>{let active=true;api.admin.listPatients({limit:2000}).then(r=>{if(active)setPatients((r.patients || []) as PatientListItem[]);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[context.clinic.id]);
 const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const matches=patients.filter(p=>norm([p.name,p.phone,p.email,p.cpf].join(' ')).includes(norm(query))).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 const pag=usePaginacao(matches,query);
 const today=todayBr.format(new Date());
 async function create(e:React.FormEvent){e.preventDefault();if(saving)return;setSaving(true);setError('');try{const r=await api.admin.createPatient({...form,source:'manual',stage:'agendado',estimatedValueCents:0});const p=r.patient as {id:string};onChanged();navigate(`/admin/pacientes/${encodeURIComponent(p.id)}`);}catch(e:any){setError(e.message);}finally{setSaving(false);}}
 if(patientId && clinical && assessmentPatient===patientId)
   return <AssessmentWorkspace key={`${context.clinic.id}:${patientId}`} patientId={patientId}
     clinicId={context.clinic.id} initialAssessmentId={assessmentId} onClose={()=>{setAssessmentPatient(undefined);if(assessmentId)navigate(`/admin/pacientes/${encodeURIComponent(patientId)}`,{replace:true});}}/>;
 if(patientId)return <div className="av-workspace"><div className="av-patient-actions">{clinical && <button className="btn btn-primary" onClick={()=>setAssessmentPatient(patientId)}>Avaliações</button>}{clinical && <button className="btn btn-primary" onClick={()=>navigate(`/admin/atendimentos/${encodeURIComponent(patientId)}`)}><Plus size={16}/>Nova consulta / retomar rascunho</button>}</div><PatientDrawer360 key={patientId} patientId={patientId} context={context} asPage onClose={()=>navigate('/admin/pacientes')} onChanged={onChanged}/></div>;
 return <div className="av-workspace"><header className="page-head"><div><span className="page-eyebrow">AvalIA · Atendimento clínico</span><h1 className="page-title">Pacientes</h1><p className="page-sub">Encontre um paciente para abrir seu prontuário.</p></div><button className="btn btn-primary" onClick={()=>setCreating(!creating)}><Plus size={16}/>Cadastrar paciente</button></header>
 {error&&<p className="auth-error" role="alert">{error}</p>}
 {creating&&<form className="panel av-create" onSubmit={create}><h2>Novo paciente</h2><div className="av-form-grid">{([{key:'name',label:'Nome completo',type:'text',required:true},{key:'birthDate',label:'Data de nascimento',type:'date'},{key:'guardian1Name',label:'Responsável 1',type:'text',maxLength:140},{key:'guardian2Name',label:'Responsável 2',type:'text',maxLength:140},{key:'cpf',label:'CPF',type:'text'},{key:'phone',label:'Telefone com DDD',type:'tel',required:true},{key:'email',label:'E-mail',type:'email'}] as const).map(f=><label className="field-label" key={f.key}>{f.label}<input className="input" type={f.type} required={'required' in f&&f.required} value={form[f.key]} maxLength={'maxLength' in f?f.maxLength:undefined} max={f.key==='birthDate'?new Date().toLocaleDateString('en-CA'):undefined} onChange={e=>setForm({...form,[f.key]:e.target.value})}/></label>)}</div><div className="page-actions"><button className="btn btn-secondary" type="button" disabled={saving} onClick={()=>setCreating(false)}>Cancelar</button><button className="btn btn-primary" disabled={saving}>{saving?'Salvando…':'Salvar e abrir cadastro'}</button></div></form>}
 <div className="av-list-tools"><label className="av-search"><Search size={18}/><input className="input" aria-label="Buscar paciente" placeholder="Buscar por nome, CPF ou contato" value={query} onChange={e=>setQuery(e.target.value)}/></label><span>{matches.length} pacientes</span></div>
 <div className="panel av-patient-table">
   {loading ? <p role="status">Carregando pacientes…</p> : matches.length===0 ?
     <div className="av-empty"><Users size={32}/><h2>{query?'Nenhum resultado':'Sua base de pacientes'}</h2>
       <p>{query?'Tente outro nome ou contato.':'Cadastre o primeiro paciente para começar o atendimento.'}</p></div>
     : <table className="data-table">
       <thead><tr><th>Paciente</th><th>Idade</th><th>Contato</th><th>Última consulta</th><th>Ações</th></tr></thead>
       <tbody>{pag.itens.map(patient=>{
         const path=`/admin/pacientes/${encodeURIComponent(patient.id)}`;
         return <tr key={patient.id}>
           <td><button className="av-name" onClick={()=>navigate(path)}>{patient.name}</button></td>
           <td>{patientAge(patient.birthDate,today)}</td>
           <td>{patient.phone || patient.email || '—'}</td>
           <td>{patient.lastVisitAt?formatDateBr(patient.lastVisitAt):'Sem consulta'}</td>
           <td><button className="btn btn-secondary btn-sm" onClick={()=>navigate(path)}>Abrir prontuário</button></td>
         </tr>;
       })}</tbody>
     </table>}
 </div>
 {!loading&&matches.length>0&&<Paginacao pagina={pag.pagina} paginas={pag.paginas} total={pag.total} porPagina={pag.porPagina} onPagina={pag.setPagina} onPorPagina={pag.setPorPagina} rotulo="pacientes"/>}</div>;
}
