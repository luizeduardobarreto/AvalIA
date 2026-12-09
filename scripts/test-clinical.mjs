import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {scoreAssessmentApplication} from '../server/assessment-scoring.mjs';
import {createApp} from '../server/index.mjs';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'avalia-clinical-'));
process.env.PULSO_SECRET_KEY_FILE=path.join(temp,'secret.key');
const {app,db}=createApp({dbPath:path.join(temp,'test.sqlite'),whatsappDir:path.join(temp,'wa'),examesDir:path.join(temp,'exames'),midiaDir:path.join(temp,'midia'),silent:true});
app.set('trust proxy','loopback');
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
 const draftList='/api/admin/consultation-drafts';
 assert.equal((await call(draftList)).status,401);
 const save=await call(url,'PUT',{draft,revision:0},H);assert.equal(save.status,200,JSON.stringify(save.data));
 assert.deepEqual((await call(draftList,'GET',undefined,H)).data.drafts,[
   {patientId:id,patientName:created.data.patient.name,updatedAt:save.data.updatedAt},
 ]);
 const recovered=await call(url,'GET',undefined,H);assert.equal(recovered.data.draft.subjective,draft.subjective);assert.ok(recovered.data.draft.richContent.subjective.includes('<strong>'));assert.ok(!recovered.data.draft.richContent.subjective.includes('<script'));assert.ok(!recovered.data.draft.richContent.subjective.includes('<img'));
 assert.equal((await call(url,'PUT',{draft,revision:0},H)).status,409);
 const reception=await call('/api/auth/demo-login','POST',{as:'recepcao'});assert.equal(reception.status,200);assert.equal((await call(url,'GET',undefined,{Cookie:reception.cookie,'X-Clinic-Id':ctx.data.clinic.id})).status,403);
 const other=db.prepare('SELECT id FROM clinics WHERE id != ? LIMIT 1').get(ctx.data.clinic.id);assert.ok(other);assert.equal((await call(url,'GET',undefined,{...H,'X-Clinic-Id':other.id})).status,404);
 const nurse=await call('/api/auth/demo-login','POST',{as:'enfermagem'});assert.equal(nurse.status,200);assert.equal((await call(url,'GET',undefined,{Cookie:nurse.cookie,'X-Clinic-Id':ctx.data.clinic.id})).data.draft,null);
 assert.equal((await call(draftList,'GET',undefined,{...H,Cookie:reception.cookie})).status,403);
 assert.deepEqual((await call(draftList,'GET',undefined,{...H,Cookie:nurse.cookie})).data.drafts,[]);
 assert.deepEqual((await call(draftList,'GET',undefined,{...H,'X-Clinic-Id':other.id})).data.drafts,[]);
 assert.equal((await call(url,'PUT',{draft:{...draft,subjective:'x'.repeat(4001)},revision:1},H)).status,400);
 const body={...draft,consultationKey:draft.id,noteType:'evolution',title:'Consulta clínica'};
 const note=await call(`/api/admin/patients/${id}/notes`,'POST',body,H);assert.equal(note.status,201,JSON.stringify(note.data));assert.ok(note.data.note.richContent.subjective.includes('<strong>'));
 const retry=await call(`/api/admin/patients/${id}/notes`,'POST',body,H);assert.equal(retry.status,200);assert.equal(retry.data.note.id,note.data.note.id);assert.equal(db.prepare('SELECT count(*) n FROM clinical_notes WHERE patient_id=?').get(id).n,1);
 assert.deepEqual((await call(draftList,'GET',undefined,H)).data.drafts,[]);
 assert.equal((await call(url,'GET',undefined,H)).data.draft,null);
 assert.equal((await call(url,'PUT',{draft,revision:0},H)).status,409);
 const detail=await call(`/api/admin/patients/${id}`,'GET',undefined,H);assert.equal(detail.data.clinicalNotes.length,1);
 assert.ok(db.prepare('SELECT last_visit_at FROM patients WHERE id=?').get(id).last_visit_at);
 const problemsUrl=`/api/admin/patients/${id}/problemas`;
 const openedProblem=await call(problemsUrl,'POST',{label:'Queixa de teste',cidCode:'R51'},H);
 assert.equal(openedProblem.status,201);
 const problem=openedProblem.data.problems.find(item=>item.cidCode==='R51');
 const problemUrl=problemsUrl+'/'+problem.id;
 assert.equal((await call(problemUrl,'PATCH',{status:'removido'},{Cookie:nurse.cookie,'X-Clinic-Id':ctx.data.clinic.id})).status,403);
 assert.equal((await call(problemUrl,'PATCH',{status:'removido'},{...H,'X-Clinic-Id':other.id})).status,404);
 const resolvedProblem=await call(problemUrl,'PATCH',{status:'resolvido'},H);
 assert.equal(resolvedProblem.status,200);
 const removedProblem=await call(problemUrl,'PATCH',{status:'removido'},H);
 assert.equal(removedProblem.status,200);
 assert.deepEqual(removedProblem.data.problems.find(item=>item.id===problem.id).history.map(entry=>entry.action),
   ['aberto','resolvido','removido']);
 assert.deepEqual((await call(problemUrl,'PATCH',{status:'removido'},H)).data,removedProblem.data);
 assert.equal((await call(problemUrl,'PATCH',{status:'pendente'},H)).status,409);
 assert.deepEqual((await call(problemsUrl,'GET',undefined,H)).data,removedProblem.data);
 const groups = [[3,5,10,13,16,17,21],[2,4,7,9,15,19,20],[1,6,8,11,12,14,18]];
 const expected = [
   [['Normal',5],['Leve',2],['Moderada',4],['Severa',3],['Extremamente severa',8]],
   [['Normal',4],['Leve',1],['Moderada',3],['Severa',2],['Extremamente severa',12]],
   [['Normal',8],['Leve',2],['Moderada',3],['Severa',4],['Extremamente severa',5]],
 ].map(ranges=>ranges.flatMap(([label,count])=>Array(count).fill(label)));
 for (let item=1;item<=21;item++) {
   const answers=Array(21).fill(0); answers[item-1]=1;
   assert.deepEqual(scoreAssessmentApplication({instrument:'dass21',answers}).map(row=>row.score),
     groups.map(group=>group.includes(item)?2:0));
 }
 for (const [i,group] of groups.entries()) for (let raw=0;raw<=21;raw++) {
   const answers=Array(21).fill(0);
   group.forEach((item,j)=>{answers[item-1]=Math.max(0,Math.min(3,raw-j*3));});
   const score=scoreAssessmentApplication({instrument:'dass21',answers})[i];
   assert.equal(score.score,raw*2);
   assert.equal(score.classification,expected[i][raw]);
 }
 const thresholds={
   family:[[15,17,12,13],[15,15,12,9],[19,16,13,9]],
   school:[[22,22,21,21],[25,25,21,17],[24,18,19,15]],
 };
 for (const [instrument,bands] of Object.entries(thresholds)) for (const [band,minimums] of bands.entries()) {
   for (const [i,minimum] of minimums.entries()) for (const delta of [-1,0]) {
     const answers=Array(instrument==='family'?41:26).fill(0);
     for(let j=0;j<9;j++) answers[j*2+i%2]=Math.max(0,Math.min(3,minimum+delta-j*3));
     const row=scoreAssessmentApplication({instrument,answers,age:5+band*3,normSex:i<2?'M':'F'})[i%2];
     assert.equal(row.classification,delta===0?'Atinge o limiar':'Abaixo do limiar');
   }
 }
 for(const instrument of ['family','school']) for(const count of [3,4]) {
   const answers=Array(instrument==='family'?41:26).fill(0);
   answers.fill(2,18,18+count);
   if(instrument==='family') answers.fill(1,26,26+count-1);
   const rows=scoreAssessmentApplication({instrument,answers,age:14,normSex:'M'});
   assert.equal(rows[0].classification,'Sem norma aplicável');
   assert.equal(rows[2].classification,count===4?'Atinge o limiar':'Abaixo do limiar');
   if(instrument==='family') assert.equal(rows[3].classification,count===4?'Atinge o limiar':'Abaixo do limiar');
   else assert.equal(rows.length,3);
 }
 const assessmentUrl=`/api/admin/patients/${id}/assessments`;
 assert.equal((await call(assessmentUrl)).status,401);
 assert.equal((await call(assessmentUrl,'GET',undefined,{Cookie:reception.cookie,'X-Clinic-Id':ctx.data.clinic.id})).status,403);
 assert.equal((await call(assessmentUrl,'GET',undefined,{...H,'X-Clinic-Id':other.id})).status,404);
 const crossOrigin={...H,Origin:'https://external.example'};
 assert.equal((await call(assessmentUrl,'POST',{},crossOrigin)).status,403);
 const crossOriginRead=await fetch(base+assessmentUrl,{headers:crossOrigin});
 assert.equal(crossOriginRead.headers.get('access-control-allow-origin'),null);
 // Invitations reserve a slot, require verification and import one scored application.
 const remoteDraft=await call(assessmentUrl,'POST',{},{...H,Origin:base});
 assert.equal(remoteDraft.status,201,JSON.stringify(remoteDraft.data));
 const remoteItem=assessmentUrl+'/'+remoteDraft.data.id;
 const publicForm='/api/public/assessment-form';
 let revision=remoteDraft.data.revision;
 assert.equal((await call(remoteItem+'/forms','POST',{instrument:'family',revision})).status,401);
 for (const [instrument,count,context] of [
   ['family',41,['Mãe','5',...Array(8).fill('2'),'','','']],
   ['school',26,['1º ano','4',...Array(9).fill('1')]],
   ['dass21',21,[]],
   ['scaredParent',41,['Pai','','','']],
   ['scaredChild',41,[]],
 ]) {
   const invite=await call(remoteItem+'/forms','POST',{instrument,revision},H);
   assert.equal(invite.status,201,JSON.stringify(invite.data));
   revision=invite.data.assessment.revision;
   const {token,formId}=invite.data;
   assert.ok(!JSON.stringify(invite.data.assessment).includes(token));
   const linkPath=remoteItem+'/forms/'+formId+'/link';
   assert.equal((await call(linkPath,'GET',undefined,H)).data.token,token);
   const center=await call('/api/admin/assessment-center?q=Paciente%20de%20teste&filter=draft','GET',undefined,H);
   assert.equal(center.data.items.find(item=>item.id===remoteDraft.data.id).status,'waiting');
   assert.equal(center.data.items.find(item=>item.id===remoteDraft.data.id).pending,1);

   const credential={token,birthDate:'2000-01-02'};
   const denied=await call(publicForm+'/open','POST',{...credential,birthDate:'2001-01-02'});
   assert.equal(denied.status,403);
   assert.equal(denied.data.patientName,undefined);
   const opened=await call(publicForm+'/open','POST',credential);
   assert.deepEqual(opened.data,{instrument,patientName:'Paciente de teste AvalIA',birthDate:'2000-01-02'});
   const informant=instrument==='dass21' || instrument==='scaredChild' ? undefined : 'Respondente fictício';
   const partialAnswers=[0,...Array(count-1).fill(null)];
   const partialContext=context.map(()=> '');
   const draft=await call(publicForm+'/draft','POST',{...credential,informant,answers:partialAnswers,context:partialContext});
   assert.equal(draft.status,200);
   const stillPending=await call(remoteItem,'GET',undefined,H);
   assert.ok(!stillPending.data.applications.find(item=>item.id===formId));
   assert.equal(stillPending.data.revision,revision);
   assert.equal((await call(publicForm+'/open','POST',credential)).data.draft.revision,draft.data.revision);
   const resumed=await call(publicForm+'/open','POST',credential);
   assert.deepEqual(resumed.data.draft.answers,partialAnswers);
   assert.deepEqual(resumed.data.draft.context,partialContext);
   assert.equal((await call(publicForm+'/draft','POST',{...credential,informant,answers:partialAnswers,context:partialContext})).status,409);
   const submission={...credential,informant,answers:Array(count).fill(1),context,draftRevision:draft.data.revision};
   assert.equal((await call(publicForm+'/submit','POST',{...submission,answers:[null,...submission.answers.slice(1)]})).status,400);
   assert.equal((await call(publicForm+'/submit','POST',submission)).status,200);
   assert.equal((await call(publicForm+'/submit','POST',submission)).status,410);
   assert.equal((await call(publicForm+'/open','POST',credential)).status,410);
   const received=await call(remoteItem,'GET',undefined,H);
   assert.equal(received.data.revision,revision+1);
   assert.equal((await call(remoteItem,'PUT',{...invite.data.assessment},H)).status,409);
   const imported=received.data.applications.find(item=>item.id===formId);
   assert.equal(imported.informant,informant ?? 'Paciente de teste AvalIA');
   assert.deepEqual(imported.answers,submission.answers);
   assert.equal(db.prepare('SELECT draft_json FROM assessment_form_invites WHERE id=?').get(formId).draft_json,null);
   assert.deepEqual(imported.online.context,context);
   assert.deepEqual(imported.rows,scoreAssessmentApplication(imported));
   assert.ok(received.data.invitations.find(item=>item.id===formId).receivedAt);
   revision=received.data.revision;
 }
 const canceled=await call(remoteItem+'/forms','POST',{instrument:'dass21',revision},H);
 assert.equal(canceled.status,201);
 assert.equal((await call(remoteItem,'PUT',{...canceled.data.assessment,finalize:true},H)).status,409);
 assert.equal((await call(remoteItem+'/forms/'+canceled.data.formId,'DELETE',undefined,H)).status,200);
 assert.equal((await call(publicForm+'/open','POST',{token:canceled.data.token,birthDate:'2000-01-02'})).status,410);
 const expired=await call(remoteItem+'/forms','POST',{instrument:'dass21',revision:canceled.data.assessment.revision},H);
 db.prepare('UPDATE assessment_form_invites SET expires_at=? WHERE id=?').run(Date.now()-1,expired.data.formId);
 assert.equal((await call(publicForm+'/open','POST',{token:expired.data.token,birthDate:'2000-01-02'})).status,410);
 // Keep the independent fixture outside of the dashboard's active assessments.
 assert.equal((await call(remoteItem+'/lifecycle','POST',{action:'delete',revision:expired.data.assessment.revision},H)).status,200);
 // Novos instrumentos: a avaliação manual e o formulário atribuem a mesma cotação.
 const newAssessment=await call(assessmentUrl,'POST',{},H);
 const newItem=assessmentUrl+'/'+newAssessment.data.id;
 const otherRespondent = {'X-Forwarded-For':'192.0.2.10'};
 let current=newAssessment.data;
 for (const [instrument,size,value,online,expected] of [
   ['aq50',50,0,true,24],['catq',25,0,true,55],['snapParent',26,2,true,18],['snapTeacher',26,2,true,18],
   ['qrshParent',18,2,true,36],['carsBr',15,2,false,30],['ata',23,1,false,23],['ybocs',10,2,false,10],
   ['bpi01',104,1,false,15],['qrshTeacher2020',23,2,true,46],['diva5Summary',4,5,false,5],
   ['sdqParentSummary',6,5,false,5],['sdqTeacherSummary',6,5,false,5],
   ['srsPreschoolSummary',1,46,false,76],['srsSchoolSummary',1,46,false,76],
   ['srsAdultSelfSummary',1,46,false,76],['srsAdultOtherSummary',1,46,false,76],
   ['portageLocal',535,1,false,50],['sociallySavvyLocal',110,3,true,100],
   ['qiiahsdAdultLocal',58,3,true,13],['ahsdInfanciaLocal',43,3,true,0],
 ]) {
   const form=await call(newItem+'/forms','POST',{instrument,revision:current.revision},H);
   const answers=Array(size).fill(value);
   if (online) {
     assert.equal(form.status,201);
     const opened=await call(publicForm+'/open','POST',{token:form.data.token,birthDate:'2000-01-02'},otherRespondent);
     assert.equal(opened.status,200,JSON.stringify(opened.data));
     assert.equal(opened.data.instrument,instrument);
     const context=instrument==='qiiahsdAdultLocal'?['6','','','','','','','']:[];
     const sent=await call(publicForm+'/submit','POST',{token:form.data.token,birthDate:'2000-01-02',
       informant:'Informante fictício',answers,context},otherRespondent);
     assert.equal(sent.status,200,JSON.stringify(sent.data));
     current=(await call(newItem,'GET',undefined,H)).data;
     assert.deepEqual(current.applications.at(-1).online.context,context);
   } else assert.equal(form.status,400);
   const application={id:crypto.randomUUID(),instrument,date:'2026-12-08',informant:'Informante fictício',normSex:'',answers};
   if (instrument==='bpi01') {
     const invalid={...application,answers:[0,...answers.slice(1)]};
     assert.equal((await call(newItem,'PUT',{...current,applications:[invalid]},H)).status,400);
   }
   if (instrument==='sdqParentSummary') {
     const invalid={...application,answers:[11,...answers.slice(1)]};
     assert.equal((await call(newItem,'PUT',{...current,applications:[invalid]},H)).status,400);
   }
   const saved=await call(newItem,'PUT',{...current,applications:[application]},H);
   assert.equal(saved.status,200,JSON.stringify(saved.data));
   assert.equal(saved.data.applications[0].rows[0].score,expected);
   if (online) assert.deepEqual(saved.data.applications[0].rows,current.applications.at(-1).rows);
   current=saved.data;
 }
 assert.equal((await call(newItem+'/lifecycle','POST',{action:'delete',revision:current.revision},H)).status,200);
 const profile=await call('/api/admin/me/perfil','PUT',{
   name:'Profissional AvalIA de Teste', professional:{registry:'CRP-SP 06/123456'},
 },H);
 assert.equal(profile.status,200);
 assert.equal(profile.data.professional.name,'Profissional AvalIA de Teste');
 const refreshedContext=await call('/api/admin/context','GET',undefined,H);
 assert.equal(refreshedContext.data.professionalId,profile.data.professional.id);
 assert.equal(refreshedContext.data.professionals.find(prof=>prof.id===refreshedContext.data.professionalId).name,profile.data.professional.name);
 assert.equal(refreshedContext.data.clinic.name,ctx.data.clinic.name);
 const signer={name:'Profissional AvalIA de Teste',registry:'CRP-SP 06/123456'};
 assert.deepEqual((await call(assessmentUrl,'GET',undefined,H)).data.signer,signer);
 const assessment=await call(assessmentUrl,'POST',{},H);
 assert.equal(assessment.status,201);
 const assessmentItem=`${assessmentUrl}/${assessment.data.id}`;
 const answers=Array(21).fill(0);
 [1,6,8].forEach(item=>{answers[item-1]=3;});
 const application={id:crypto.randomUUID(), instrument:'dass21', date:'2026-12-08', informant:'Paciente fictício',normSex:'',answers,table:false,chart:true};
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XwNuAAAAAElFTkSuQmCC';
 const input={...assessment.data,applications:[application],report:`<p>Síntese</p><img src="${image}" alt="Teste"><img src="https://example.com/x"><script>alert(1)</script>`};
 const incomplete=await call(assessmentItem,'PUT',{...input,finalize:true,applications:[{...application,answers:[null,...answers.slice(1)]}]},H);
 assert.equal(incomplete.status,400);
 const saved=await call(assessmentItem,'PUT',input,H);
 assert.equal(saved.status,200,JSON.stringify(saved.data));
 assert.equal(saved.data.applications[0].rows[2].score,18);
 assert.equal(saved.data.applications[0].rows[2].classification,'Leve');
 assert.ok(saved.data.report.includes(image));
 assert.ok(!saved.data.report.includes('example.com') && !saved.data.report.includes('script'));
 assert.equal((await call(assessmentItem,'PUT',input,H)).status,409);
 const restored=await call(assessmentItem,'GET',undefined,H);
 assert.deepEqual(restored.data,saved.data);
 const finalized=await call(assessmentItem,'PUT',{...saved.data,finalize:true,includeSigner:true,signer:{name:'Outro nome',registry:'Outro registro'}},H);
 assert.deepEqual(finalized.data.signer,signer);
 const renamed=await call('/api/admin/me/perfil','PUT',{name:'Nome Atualizado de Teste',professional:{registry:'CRM-SP 654321'}},H);
 assert.equal(renamed.status,200);
 assert.deepEqual((await call(assessmentItem,'GET',undefined,H)).data.signer,signer);
 assert.ok(finalized.data.finalizedAt);
 const targets=await call('/api/admin/assessment-center/patients?q=Paciente%20de%20teste','GET',undefined,H);
 assert.ok(targets.data.patients.some(item=>item.id===id));
 const RH={Cookie:reception.cookie,'X-Clinic-Id':ctx.data.clinic.id};
 assert.equal((await call('/api/admin/assessment-center','GET',undefined,RH)).status,403);
 const templateUrl='/api/admin/assessment-templates';
 const model=await call(templateUrl,'POST',{name:'Modelo de teste',report:'<h2>Síntese</h2><p>Texto reutilizável</p><img src="'+image+'">',instruments:['dass21']},H);
 assert.equal(model.status,201,JSON.stringify(model.data));
 assert.ok(!model.data.report.includes('<img'));
 const templateCopy=await call(assessmentUrl,'POST',{templateId:model.data.id},H);
 assert.equal(templateCopy.status,201);
 assert.equal(templateCopy.data.title,'Modelo de teste');
 assert.ok(templateCopy.data.report.includes('Texto reutilizável'));
 assert.deepEqual(templateCopy.data.applications[0].answers,Array(21).fill(null));
 assert.equal((await call(templateUrl+'/'+model.data.id,'DELETE',undefined,H)).status,200);
 assert.equal((await call(assessmentUrl,'POST',{templateId:model.data.id},H)).status,404);
 const otherPatient=await call('/api/admin/patients','POST',{name:'Destino de cópia de teste',phone:'11998981235'},H);
 assert.equal(otherPatient.status,201,JSON.stringify(otherPatient.data));
 const targetUrl='/api/admin/patients/'+otherPatient.data.patient.id+'/assessments';
 assert.equal((await call(assessmentUrl,'POST',{copyReportFrom:finalized.data.id},H)).status,404);
 const safeCopy=await call(targetUrl,'POST',{copyReportFrom:finalized.data.id,includeText:false},H);
 assert.equal(safeCopy.status,201);
 assert.ok(!safeCopy.data.report.includes('Síntese'));
 assert.deepEqual(safeCopy.data.applications,[]);
 assert.deepEqual(safeCopy.data.invitations,[]);
 assert.equal(safeCopy.data.finalizedAt,null);
 assert.equal(safeCopy.data.signer,undefined);
 const textCopy=await call(targetUrl,'POST',{copyReportFrom:finalized.data.id,includeText:true},H);
 assert.equal(textCopy.status,201);
 assert.ok(textCopy.data.report.includes('Síntese'));
 assert.ok(!textCopy.data.report.includes('<img'));
 assert.equal((await call(targetUrl+'/'+safeCopy.data.id+'/lifecycle','POST',{action:'delete',revision:safeCopy.data.revision},H)).status,200);
 assert.equal((await call(targetUrl+'/'+textCopy.data.id+'/lifecycle','POST',{action:'delete',revision:textCopy.data.revision},H)).status,200);
 assert.equal((await call(assessmentUrl+'/'+templateCopy.data.id+'/lifecycle','POST',{action:'delete',revision:templateCopy.data.revision},H)).status,200);

 assert.equal(finalized.data.applications[0].chart,true);
 assert.equal(finalized.data.applications[0].table,false);
 assert.equal((await call(assessmentItem,'PUT',finalized.data,H)).status,409);
 const appearance={header:'Clínica de teste',footer:'Contato de teste',accent:'#174e67',alignment:'center',
   showBrand:false,letterhead:image,signatureImage:image,top:24,bottom:18,left:15,right:20};
 const appearanceUrl='/api/admin/report-appearance';
 assert.equal((await call(appearanceUrl,'GET',undefined,{Cookie:reception.cookie,'X-Clinic-Id':ctx.data.clinic.id})).status,403);
 assert.equal((await call(appearanceUrl,'PUT',{appearance:{...appearance,accent:'red; color:blue'}},H)).status,400);
 assert.equal((await call(appearanceUrl,'PUT',{appearance:{...appearance,signatureImage:'data:image/svg+xml;base64,AAAA'}},H)).status,400);
 assert.equal((await call(appearanceUrl,'PUT',{appearance},H)).status,200);
 const withWatermark={...appearance,watermark:image,watermarkOpacity:18,watermarkWidth:60,headerStyle:'band'};
 assert.equal((await call(appearanceUrl,'PUT',{appearance:{...withWatermark,watermarkOpacity:200}},H)).status,400);
 assert.deepEqual((await call(appearanceUrl,'PUT',{appearance:{...withWatermark,clinicLogo:image,logoWidth:50}},H)).data.appearance,withWatermark);
 assert.deepEqual((await call(appearanceUrl,'GET',undefined,H)).data.appearance,withWatermark);
 const appearanceDraft=await call(assessmentUrl,'POST',{},H);
 assert.deepEqual(appearanceDraft.data.appearance,withWatermark);
 const appearanceDraftUrl=`${assessmentUrl}/${appearanceDraft.data.id}`;
 const signedLayout=await call(appearanceDraftUrl,'PUT',{...appearanceDraft.data,report:'<p>Relatório com timbrado</p>',
   includeSigner:true,finalize:true,appearance:{...withWatermark,top:30}},H);
 assert.equal(signedLayout.status,200);
 assert.equal(signedLayout.data.appearance.top,30);
 assert.equal((await call(appearanceUrl,'PUT',{appearance:{...appearance,header:'Novo padrão'}},H)).status,200);
 const persistedLayout=await call(appearanceDraftUrl,'GET',undefined,H);
 assert.deepEqual(persistedLayout.data.appearance,signedLayout.data.appearance);
 const composition=await call(assessmentUrl,'POST',{},H);
 const compositionUrl=`${assessmentUrl}/${composition.data.id}`;
 const ref=`${finalized.data.id}:${application.id}:${finalized.data.revision}`;
 const composedHtml=`<h2>Demanda</h2><p>Antes do resultado.</p><div data-result-key="${ref}" data-result-kind="table"></div><p>Interpretação depois da tabela.</p><hr data-page-break="true"><div data-result-key="${ref}" data-result-kind="chart"></div><img src="${image}">`;
 const compositionInput={...composition.data,report:composedHtml,results:{[ref]:{rows:[{score:999,thresholds:[999]}]}}};
 const composed=await call(compositionUrl,'PUT',compositionInput,H);
 assert.equal(composed.status,200,JSON.stringify(composed.data));
 assert.equal(composed.data.results[ref].rows[2].score,18);
 assert.deepEqual(composed.data.results[ref].rows[2].thresholds,[15,19,26,34]);
 assert.match(composed.data.report,/Antes do resultado.*data-result-kind="table".*Interpretação.*data-page-break.*data-result-kind="chart"/);
 const invalid=await call(compositionUrl,'PUT',{...composed.data,report:composedHtml.replaceAll(ref,`${crypto.randomUUID()}:${application.id}:1`),finalize:true},H);
 assert.equal(invalid.status,400);
 const finalizedComposition=await call(compositionUrl,'PUT',{...composed.data,finalize:true},H);
 assert.equal(finalizedComposition.status,200,JSON.stringify(finalizedComposition.data));
 const editableCopy=await call(assessmentUrl,'POST',{copyFrom:finalizedComposition.data.id},H);
 assert.equal(editableCopy.status,201);
 assert.notEqual(editableCopy.data.id,finalizedComposition.data.id);
 assert.equal(editableCopy.data.finalizedAt,null);
 assert.deepEqual(editableCopy.data.results,finalizedComposition.data.results);
 assert.equal(editableCopy.data.report,finalizedComposition.data.report);
 const expectedScaredGroup = [
   0,4,3,2,1,0,1,2,0,3,4,0,2,1,0,2,4,0,0,2,1,0,1,0,2,3,0,1,2,0,2,3,1,0,1,4,1,0,3,3,3,
 ];
 for (const instrument of ['scaredParent','scaredChild']) {
   for (const [index,group] of expectedScaredGroup.entries()) {
     const one=Array(41).fill(0);
     one[index]=2;
     assert.deepEqual(scoreAssessmentApplication({instrument,answers:one}).map(row=>row.score),
       Array.from({length:6},(_,i)=>i===group || i===5 ? 2 : 0));
   }
   for (const [group,cutoff] of [7,9,5,8,3,25].entries()) {
     for (const delta of [-1,0,1]) {
       let points=cutoff+delta;
       const scores=expectedScaredGroup.map(itemGroup=>{
         if (group!==5 && group!==itemGroup) return 0;
         const value=Math.min(2,points); points-=value; return value;
       });
       const row=scoreAssessmentApplication({instrument,answers:scores})[group];
       assert.equal(row.score,cutoff+delta);
       assert.equal(row.classification,delta<0?'Abaixo do limiar de rastreio':'Atinge o limiar de rastreio');
     }
   }
 }
 const lifecycle=async (item,action,headers=H)=>call(`${assessmentUrl}/${item.id}/lifecycle`,'POST',{action,revision:item.revision},headers);
 const reopened=await lifecycle(finalized.data,'reopen');
 assert.equal(reopened.status,200);
 assert.equal(reopened.data.finalizedAt,null);
 assert.equal(reopened.data.id,finalized.data.id);
 const past=db.prepare('SELECT payload FROM clinical_assessment_final_versions WHERE assessment_id=? AND revision=?').get(finalized.data.id,finalized.data.revision);
 assert.equal(JSON.parse(past.payload).report,finalized.data.report);
 assert.equal((await lifecycle(finalized.data,'delete')).status,409);
 const scared={...application,id:crypto.randomUUID(),instrument:'scaredParent',informant:'Responsável',answers:Array(41).fill(2)};
 const invalidScared={...scared,answers:[3,...scared.answers.slice(1)]};
 assert.equal((await call(assessmentItem,'PUT',{...reopened.data,applications:[invalidScared]},H)).status,400);
 const pendingScared={...scared,answers:[null,...scared.answers.slice(1)]};
 assert.equal((await call(assessmentItem,'PUT',{...reopened.data,applications:[pendingScared],finalize:true},H)).status,400);
 const updated=await call(assessmentItem,'PUT',{...reopened.data,applications:[scared],finalize:true},H);
 assert.equal(updated.status,200);
 assert.deepEqual(updated.data.applications[0].rows.map(row=>row.score),[26,18,16,14,8,82]);
 assert.equal((await lifecycle(updated.data,'delete',{...H,'X-Clinic-Id':other.id})).status,404);
 const deleted=await lifecycle(updated.data,'delete');
 assert.ok(deleted.data.deletedAt);
 assert.equal((await call(assessmentItem,'GET',undefined,H)).status,404);
 assert.equal((await call(assessmentItem,'PUT',deleted.data,H)).status,404);
 const history=await call(assessmentUrl,'GET',undefined,H);
 assert.ok(history.data.assessments.find(item=>item.id===updated.data.id).deletedAt);
 const composedAfterDeletion=await call(compositionUrl,'GET',undefined,H);
 assert.deepEqual(composedAfterDeletion.data.results,finalizedComposition.data.results);
 const recoveredAssessment=await lifecycle(deleted.data,'restore');
 assert.equal(recoveredAssessment.data.deletedAt,null);
 assert.equal(recoveredAssessment.data.finalizedAt,updated.data.finalizedAt);
 assert.deepEqual(recoveredAssessment.data.applications,updated.data.applications);
 const dashboardUrl='/api/admin/clinical-dashboard';
 const calendarMonth='2026-12';
 const calendarUrl=`${dashboardUrl}?month=${calendarMonth}`;
 const proEmail=`profissional-${crypto.randomUUID()}@example.test`;
 const proPassword=crypto.randomUUID();
 const member=await call('/api/admin/acessos','POST',{name:'Profissional Piloto',email:proEmail,password:proPassword,
   accesses:['profissional'],professionalId:'new',professionalRole:'Psicologia',registry:'CRP 00/000000'},H);
 assert.equal(member.status,201,JSON.stringify(member.data));
 const proLogin=await call('/api/auth/login','POST',{email:proEmail,password:proPassword});
 assert.equal(proLogin.status,200,JSON.stringify(proLogin.data));
 const proHeaders={Cookie:proLogin.cookie,'X-Clinic-Id':ctx.data.clinic.id};
 const proContext=await call('/api/admin/context','GET',undefined,proHeaders);
 assert.deepEqual(proContext.data.clinics.find(clinic=>clinic.id===ctx.data.clinic.id).accesses,['profissional']);
 assert.equal((await call('/api/admin/acessos','GET',undefined,proHeaders)).status,403);
 assert.equal((await call('/api/admin/acessos','POST',{},proHeaders)).status,403);
 assert.equal((await call('/api/admin/finance/transactions','GET',undefined,proHeaders)).status,403);
 assert.equal((await call(`/api/admin/patients/${id}`,'GET',undefined,proHeaders)).status,200);
 assert.equal((await call(`/api/admin/exames?patientId=${id}`,'GET',undefined,proHeaders)).status,200);
 assert.equal((await call(`/api/admin/anexos?patientId=${id}`,'GET',undefined,proHeaders)).status,200);
 const proAssessment=await call(assessmentUrl,'POST',{},proHeaders);
 assert.equal(proAssessment.status,201,JSON.stringify(proAssessment.data));
 const savePro=await call(`${assessmentUrl}/${proAssessment.data.id}`,'PUT',{...proAssessment.data,
   report:'<p>Relatório profissional de teste</p>',includeSigner:true},proHeaders);
 assert.equal(savePro.status,200,JSON.stringify(savePro.data));
 const pendingDashboard=await call(calendarUrl,'GET',undefined,proHeaders);
 assert.equal(pendingDashboard.status,200,JSON.stringify(pendingDashboard.data));
 assert.equal(pendingDashboard.data.assessments.find(item=>item.id===proAssessment.data.id)?.status,'report');
 const finishedPro=await call(`${assessmentUrl}/${proAssessment.data.id}`,'PUT',{...savePro.data,finalize:true,includeSigner:true},proHeaders);
 assert.equal(finishedPro.status,200,JSON.stringify(finishedPro.data));

 const reminderUrl=`${dashboardUrl}/reminders`;
 const reminder=await call(reminderUrl,'POST',{title:'Revisar devolutiva',dueOn:'2026-12-15',patientId:id},proHeaders);
 assert.equal(reminder.status,201,JSON.stringify(reminder.data));
 const reminderItem=`${reminderUrl}/${reminder.data.id}`;
 const ownDashboard=await call(calendarUrl,'GET',undefined,proHeaders);
 assert.equal(ownDashboard.data.counts.finalized,1);
 assert.equal(ownDashboard.data.recentReports[0].id,proAssessment.data.id);
 assert.equal(ownDashboard.data.reminders[0].patientName,'Paciente de teste AvalIA');
 assert.equal((await call(calendarUrl,'GET',undefined,{Cookie:reception.cookie,'X-Clinic-Id':ctx.data.clinic.id})).status,403);
 const adminDashboard=await call(calendarUrl,'GET',undefined,H);
 assert.ok(!adminDashboard.data.reminders.some(item=>item.id===reminder.data.id));
 assert.ok(!adminDashboard.data.recentReports.some(item=>item.id===proAssessment.data.id));
 assert.equal((await call(reminderItem,'PATCH',{completed:true},H)).status,404);
 assert.equal((await call(reminderUrl,'POST',{title:'Data inválida',dueOn:'2026-02-30'},proHeaders)).status,400);
 assert.equal((await call(reminderItem,'PATCH',{title:'Revisar em janeiro',dueOn:'2027-01-03',patientId:id},proHeaders)).status,200);
 assert.equal((await call(calendarUrl,'GET',undefined,proHeaders)).data.reminders.length,0);
 assert.ok((await call(reminderItem,'PATCH',{completed:true},proHeaders)).data.completedAt);
 assert.equal((await call(reminderItem,'DELETE',undefined,proHeaders)).status,200);
 console.log('PASS: conta de Consultório, avaliação e assinatura, dashboard e ciclo de lembretes com isolamento entre contas.');
 console.log('PASS: SCARED com 41 itens, limites, lacunas e pontuação máxima; reabertura, versão anterior, lixeira, restauração e isolamento.');
 console.log('PASS: relatório com blocos intercalados, origem verificada, escore fornecido pelo servidor, quebra de página e cópia editável.');
 console.log('PASS: 66 escores DASS-21, 21 mapeamentos de itens, 24 cortes Barkley, rascunho, imagem, seleção e relatório imutável.');
 console.log('PASS: cadastro, recuperação de rascunho, sanitização, conflito entre abas, autenticação, acesso clínico, isolamento entre clínicas, registro definitivo e repetição sem duplicidade.');
} finally {server.closeAllConnections();await new Promise(r=>server.close(r));db.close();fs.rmSync(temp,{recursive:true,force:true});}
