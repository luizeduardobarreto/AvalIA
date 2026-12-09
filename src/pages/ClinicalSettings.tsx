import {useCallback,useState} from 'react';
import {AcessosPanel} from '../components/AcessosPanel';
import type {AdminContextResponse} from '../lib/api';
export function ClinicalSettings({context}:{context:AdminContextResponse}) {
 const [notice,setNotice]=useState<{tone:"ok"|"err";text:string}|null>(null);
 const flash=useCallback((tone:"ok"|"err",text:string)=>setNotice({tone,text}),[]);
 return <div className="av-workspace"><h1>Equipe e acessos</h1><p className="page-sub">Cadastros profissionais e permissões de acesso.</p>
 {notice && <p role={notice.tone==="err"?"alert":"status"}>{notice.text}</p>}
 <section className="panel"><h2>Acesso ao prontuário</h2><AcessosPanel clinicId={context.clinic.id} meId={context.user.id} isOwner={context.clinics.find(c=>c.id===context.clinic.id)?.role==='owner'} onNotice={flash}/></section></div>;
}
