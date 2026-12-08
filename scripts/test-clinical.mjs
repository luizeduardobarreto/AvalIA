import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../server/index.mjs';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'avalia-clinical-'));
process.env.PULSO_SECRET_KEY_FILE=path.join(temp,'secret.key');
const {app,db}=createApp({dbPath:path.join(temp,'test.sqlite'),whatsappDir:path.join(temp,'wa'),examesDir:path.join(temp,'exames'),midiaDir:path.join(temp,'midia'),silent:true});
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const base=`http://127.0.0.1:${server.address().port}`;
async function call(url,method='GET',body,headers={}){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
try {
 const login=await call('/api/auth/demo-login','POST',{});assert.equal(login.status,200);
 const H={Cookie:login.cookie};const ctx=await call('/api/admin/context','GET',undefined,H);assert.equal(ctx.status,200);H['X-Clinic-Id']=ctx.data.clinic.id;
 const created=await call('/api/admin/patients','POST',{name:'Paciente de teste AvalIA',phone:'11998981234',birthDate:'2000-01-02',stage:'agendado'},H);assert.equal(created.status,201);const id=created.data.patient.id;const url=`/api/admin/patients/${id}/consultation-draft`;
 assert.equal((await call(url)).status,401);
 const empty=await call(url,'GET',undefined,H);assert.equal(empty.data.revision,0);
 const draft={id:crypto.randomUUID(),professionalId:ctx.data.professionals[0].id,subjective:'História clínica',objective:'Observações',assessment:'Hipótese',plan:'Retorno',richContent:{subjective:'<p><strong>História clínica</strong><script>alert(1)</script><img src=x onerror=alert(1)></p>'}};
 const save=await call(url,'PUT',{draft,revision:0},H);assert.equal(save.status,200,JSON.stringify(save.data));
 const recovered=await call(url,'GET',undefined,H);assert.equal(recovered.data.draft.subjective,draft.subjective);assert.ok(recovered.data.draft.richContent.subjective.includes('<strong>'));assert.ok(!recovered.data.draft.richContent.subjective.includes('<script'));assert.ok(!recovered.data.draft.richContent.subjective.includes('<img'));
 assert.equal((await call(url,'PUT',{draft,revision:0},H)).status,409);
 const reception=await call('/api/auth/demo-login','POST',{as:'recepcao'});assert.equal(reception.status,200);assert.equal((await call(url,'GET',undefined,{Cookie:reception.cookie,'X-Clinic-Id':ctx.data.clinic.id})).status,403);
 const other=db.prepare('SELECT id FROM clinics WHERE id != ? LIMIT 1').get(ctx.data.clinic.id);assert.ok(other);assert.equal((await call(url,'GET',undefined,{...H,'X-Clinic-Id':other.id})).status,404);
 const nurse=await call('/api/auth/demo-login','POST',{as:'enfermagem'});assert.equal(nurse.status,200);assert.equal((await call(url,'GET',undefined,{Cookie:nurse.cookie,'X-Clinic-Id':ctx.data.clinic.id})).data.draft,null);
 assert.equal((await call(url,'PUT',{draft:{...draft,subjective:'x'.repeat(4001)},revision:1},H)).status,400);
 const body={...draft,consultationKey:draft.id,noteType:'evolution',title:'Consulta clínica'};
 const note=await call(`/api/admin/patients/${id}/notes`,'POST',body,H);assert.equal(note.status,201,JSON.stringify(note.data));assert.ok(note.data.note.richContent.subjective.includes('<strong>'));
 const retry=await call(`/api/admin/patients/${id}/notes`,'POST',body,H);assert.equal(retry.status,200);assert.equal(retry.data.note.id,note.data.note.id);assert.equal(db.prepare('SELECT count(*) n FROM clinical_notes WHERE patient_id=?').get(id).n,1);
 assert.equal((await call(url,'GET',undefined,H)).data.draft,null);
 assert.equal((await call(url,'PUT',{draft,revision:0},H)).status,409);
 const detail=await call(`/api/admin/patients/${id}`,'GET',undefined,H);assert.equal(detail.data.clinicalNotes.length,1);
 assert.ok(db.prepare('SELECT last_visit_at FROM patients WHERE id=?').get(id).last_visit_at);
 console.log('PASS: cadastro, recuperação de rascunho, sanitização, conflito entre abas, autenticação, acesso clínico, isolamento entre clínicas, registro definitivo e repetição sem duplicidade.');
} finally {server.closeAllConnections();await new Promise(r=>server.close(r));db.close();fs.rmSync(temp,{recursive:true,force:true});}
