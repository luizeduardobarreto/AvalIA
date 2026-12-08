import React,{useCallback,useState} from 'react';
import {TeamPanel} from '../components/TeamPanel';
import {AcessosPanel} from '../components/AcessosPanel';
import type {AdminContextResponse} from '../lib/api';
export function ClinicalSettings({context}:{context:AdminContextResponse}) {
 const [notice,setNotice]=useState(''); const flash=useCallback((_tone:'ok'|'err',text:string)=>setNotice(text),[]);
 return <div className="av-workspace"><h1>Equipe e acessos</h1><p className="page-sub">Profissionais, registros e permissões de atendimento.</p>{notice&&<p role="status">{notice}</p>}
 <section className="panel"><h2>Profissionais</h2><TeamPanel clinicId={context.clinic.id} onNotice={flash}/></section>
 <section className="panel"><h2>Acesso ao prontuário</h2><AcessosPanel clinicId={context.clinic.id} meId={context.user.id} isOwner={context.clinics.find(c=>c.id===context.clinic.id)?.role==='owner'} onNotice={flash}/></section></div>;
}
