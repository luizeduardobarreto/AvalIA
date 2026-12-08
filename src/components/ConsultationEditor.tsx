import React, {useEffect, useRef, useState} from 'react';
import {api, type AdminContextResponse} from '../lib/api';
import {RichTextEditor} from './RichTextEditor';
type Field='subjective'|'objective'|'assessment'|'plan';
type Draft=Record<Field,string>&{id:string;professionalId:string;richContent:Record<Field,string>};
const fields: {key:Field;label:string;hint:string}[]=[
 {key:'subjective',label:'Anamnese e antecedentes',hint:'Demanda, história atual, desenvolvimento e contexto familiar.'},
 {key:'objective',label:'Exame e observações',hint:'Exame físico, comportamento e observações da sessão.'},
 {key:'assessment',label:'Avaliação e hipóteses',hint:'Integração dos achados e hipóteses clínicas.'},
 {key:'plan',label:'Conduta e próximos passos',hint:'Orientações, encaminhamentos e planejamento da avaliação.'},
];
const blank=(professionalId:string):Draft=>({id:crypto.randomUUID(),professionalId,subjective:'',objective:'',assessment:'',plan:'',richContent:{subjective:'',objective:'',assessment:'',plan:''}});
export function ConsultationEditor({patientId,context,onSaved}:{patientId:string;context:AdminContextResponse;onSaved:()=>void}) {
 const [draft,setDraft]=useState<Draft|null>(null), [status,setStatus]=useState('Carregando rascunho…'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const latest=useRef<Draft|null>(null),revision=useRef(0), saved=useRef(''), queue=useRef(Promise.resolve()), alive=useRef(true), blocked=useRef(false), finishing=useRef(false);
 const defaultProf=context.clinics.find(c=>c.id===context.clinic.id)?.professionalId || context.professionals[0]?.id || '';
 useEffect(()=>{alive.current=true; let cancelled=false; api.admin.getConsultationDraft(patientId,context.clinic.id).then(r=>{if(cancelled)return;const d=r.draft || blank(defaultProf); revision.current=r.revision;latest.current=d;saved.current=JSON.stringify(d);setDraft(d);setStatus(r.draft?'Rascunho recuperado do banco':'Nova consulta');}).catch(e=>setError(e.message));return()=>{cancelled=true;alive.current=false;};},[patientId,context.clinic.id]);
 const persist=()=>{
   const task=queue.current.catch(()=>{}).then(async()=>{
     if(blocked.current) throw new Error('Reabra a consulta para resolver o conflito do rascunho.');
     const d=latest.current;if(!d || saved.current===JSON.stringify(d))return;
     if(alive.current)setStatus('Salvando…');
     try { const r=await api.admin.saveConsultationDraft(patientId,d,revision.current,context.clinic.id);revision.current=r.revision;saved.current=JSON.stringify(d);if(alive.current){setError('');setStatus('Rascunho salvo no banco');} }
     catch(e:any){if(e.status===409)blocked.current=true;if(alive.current){setError(e.message);setStatus('Não salvo — tente novamente');}throw e;}
   });queue.current=task;return task;
 };
 useEffect(()=>{if(!draft || finishing.current)return;const timer=setTimeout(()=>{void persist().catch(()=>{});},700);return()=>clearTimeout(timer);},[draft]);
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(latest.current && saved.current!==JSON.stringify(latest.current)){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);
 useEffect(()=>{const guard=(e:Event)=>{if(latest.current && saved.current!==JSON.stringify(latest.current)){e.preventDefault();setError('Aguarde o salvamento ou clique em Salvar rascunho antes de sair.');void persist().catch(()=>{});}};window.addEventListener('avalia:before-navigate',guard);return()=>window.removeEventListener('avalia:before-navigate',guard);},[]);
 // Flush pending edits on navigation; failed writes remain visibly unsaved before leaving.
 useEffect(()=>()=>{if(!finishing.current)void persist().catch(()=>{});},[]);
 function update(d:Draft){latest.current=d;setDraft(d);setStatus('Alterações pendentes');}
 async function finish(){
   if(!draft || busy)return;
   if(!fields.some(f=>draft[f.key].trim())){setError('Preencha ao menos um campo clínico.');return;}
   if(fields.some(f=>draft[f.key].length>4000)){setError('Cada campo aceita até 4.000 caracteres.');return;}
   setBusy(true);finishing.current=true;setError('');
   try{await persist();await api.admin.addClinicalNote(patientId,{...draft,noteType:'evolution',title:'Consulta clínica',consultationKey:draft.id});const d=blank(draft.professionalId);latest.current=d;saved.current=JSON.stringify(d);revision.current=0;setDraft(d);setStatus('Consulta registrada no prontuário');onSaved();}
   catch(e:any){setError(e.message);}
   finally{finishing.current=false;setBusy(false);}
 }
 if(!draft)return <div role="status">{error || status}{error && <button className="btn" onClick={()=>window.location.reload()}>Tentar novamente</button>}</div>;
 return <section className="av-consultation"><div className="av-consultation-head"><div><h3>Registro da consulta</h3><p role="status" aria-live="polite">{status}</p></div><div className="page-actions"><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void persist().catch(()=>{})}>Salvar rascunho</button><button type="button" className="btn btn-primary" disabled={busy} onClick={()=>void finish()}>{busy?'Registrando…':'Registrar no prontuário'}</button></div></div>
 {error && <p className="auth-error" role="alert">{error}</p>}
 <label className="field-label">Profissional responsável<select className="input" value={draft.professionalId} disabled={busy} onChange={e=>update({...draft,professionalId:e.target.value})}><option value="">Usuário atual: {context.user.name}</option>{context.professionals.filter(p=>p.active).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <div className="av-editor-grid">{fields.map(f=><div key={f.key}><h4>{f.label}</h4><p className="panel-sub">{f.hint}</p><RichTextEditor label={f.label} value={draft.richContent[f.key]} disabled={busy} onChange={(html,text)=>{const current=latest.current!;update({...current,[f.key]:text,richContent:{...current.richContent,[f.key]:html}});}}/><small className={draft[f.key].length>4000?'auth-error':''}>{draft[f.key].length}/4.000 caracteres</small></div>)}</div>
 <p className="panel-sub">O rascunho pertence ao seu usuário nesta clínica. O registro definitivo fica no histórico do paciente.</p></section>;
}
