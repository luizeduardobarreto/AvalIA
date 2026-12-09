import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

process.env.PULSO_DEMO = '1';
const data = mkdtempSync(path.join(tmpdir(),'avalia-pilot-'));
process.env.AVALIA_DATA_DIR = data;
process.env.PULSO_SECRET_KEY_FILE = path.join(data,'secret.key');
const {createApp} = await import('../server/index.mjs');
const serve = process.argv.includes('--serve');
const {app,db} = createApp({silent:true,dbPath:path.join(data,'pilot.sqlite'),
  whatsappDir:path.join(data,'whatsapp'),examesDir:path.join(data,'exames'),midiaDir:path.join(data,'midia')});
const server = app.listen(serve ? Number(process.env.PORT ?? 4327) : 0,'127.0.0.1');
try {
  await once(server,'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const auth = {};
  async function call(url,{method='GET',body,status=200,publicRoute=false}={}) {
    const response = await fetch(origin+url,{method,
      headers:{'Content-Type':'application/json',...(publicRoute ? {} : auth)},
      body:body===undefined ? undefined : JSON.stringify(body)});
    const result = await response.json();
    assert.equal(response.status,status,`${method} ${url}: ${result.error ?? 'status'}`);
    return {result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  auth.Cookie = (await call('/api/auth/demo-login',{method:'POST',body:{}})).cookie;
  const {result:context} = await call('/api/admin/context');
  auth['X-Clinic-Id'] = context.clinic.id;

  async function createCase(name,birthDate,phone) {
    const {result:{patient}} = await call('/api/admin/patients',{method:'POST',status:201,body:{name,birthDate,phone}});
    const list = `/api/admin/patients/${patient.id}/assessments`;
    const {result:draft} = await call(list,{method:'POST',body:{},status:201});
    const url = `${list}/${draft.id}`;
    return {url,birthDate,draft,link:`${origin}/admin/pacientes/${patient.id}/avaliacoes/${draft.id}`};
  }
  const values = (size,groups) => {
    const answers = Array(size).fill(0);
    for (const [value,items] of groups) for (const item of items) answers[item-1] = value;
    return answers;
  };
  const form = '/api/public/assessment-form';
  async function submit(test,instrument,answers,informant,context=[]) {
    const {result:invite} = await call(test.url+'/forms',{method:'POST',status:201,body:{instrument,revision:test.draft.revision}});
    const credentials = {token:invite.token,birthDate:test.birthDate};
    const {result:opened} = await call(form+'/open',{method:'POST',publicRoute:true,body:credentials});
    assert.equal(opened.instrument,instrument);
    await call(form+'/submit',{method:'POST',publicRoute:true,body:{...credentials,answers,informant,context}});
    await call(form+'/open',{method:'POST',publicRoute:true,status:410,body:credentials});
    test.draft = (await call(test.url)).result;
    const application = test.draft.applications.find(item=>item.id===invite.formId);
    assert.deepEqual(application.online.answers,answers);
    if (informant) assert.equal(application.informant,informant);
    return application;
  }
  const scores = rows => rows.map(row=>row.score);
  async function finish(test,title,expected) {
    const refs = test.draft.applications.map(item=>`${test.draft.id}:${item.id}:0`);
    const report = '<h2>Avaliação fictícia</h2>'+refs.map(ref=>['table','chart']
      .map(kind=>`<div data-result-key="${ref}" data-result-kind="${kind}"></div>`).join('')).join('');
    const {result:final} = await call(test.url,{method:'PUT',body:{...test.draft,title,report,finalize:true}});
    assert.ok(final.finalizedAt);
    assert.deepEqual(refs.map(ref=>scores(final.results[ref].rows)),expected);
    for (const ref of refs) for (const kind of ['table','chart']) {
      assert.ok(final.report.includes(`data-result-key="${ref}" data-result-kind="${kind}"`));
    }
    const {result:reopened} = await call(test.url);
    assert.deepEqual(reopened.results,final.results);
    console.log(`PASS: ${title} · ${expected.map(group=>group.join('/')).join(' | ')}`);
    if (serve) console.log(test.link);
  }

  const snap = await createCase('Piloto fictício SNAP','2016-03-15','11000000001');
  await submit(snap,'snapParent',values(26,[[2,[1,2,3,4,5,6,10,11,12,13,14,19,20,21]]]),'Família fictícia');
  await submit(snap,'snapTeacher',values(26,[[3,[1,2,3,4,5]],[2,[10,11,12,13,14,15,19,20,21,22]]]),'Escola fictícia');
  await finish(snap,'Piloto 1 · SNAP-IV',[[12,6,10,5,6,3],[15,5,12,6,8,4]]);

  const scared = await createCase('Piloto fictício SCARED','2014-04-20','11000000002');
  const atCutoff = values(41,[[2,[1,2,3,4,5,6,7,8,9,14,21]],[1,[10,11,12]]]);
  const belowCutoff = [...atCutoff];
  belowCutoff[10] = 0;
  const parent = await submit(scared,'scaredParent',belowCutoff,'Responsável fictício',['Responsável','','','']);
  const child = await submit(scared,'scaredChild',atCutoff);
  assert.equal(parent.rows.at(-1).classification,'Abaixo do limiar de rastreio');
  assert.equal(child.rows.at(-1).classification,'Atinge o limiar de rastreio');
  assert.deepEqual(child.rows.map(row=>row.thresholds),[[7],[9],[5],[8],[3],[25]]);
  await finish(scared,'Piloto 2 · SCARED',[[7,8,4,3,2,24],[7,8,4,3,3,25]]);

  const diva = await createCase('Piloto fictício DIVA','1990-05-12','11000000003');
  await call(diva.url+'/forms',{method:'POST',status:400,body:{instrument:'diva5Summary',revision:diva.draft.revision}});
  const application = {id:crypto.randomUUID(),instrument:'diva5Summary',answers:[5,4,6,2],
    date:'2026-12-09',informant:'Entrevista fictícia',normSex:'',table:false,chart:false};
  const {result:saved} = await call(diva.url,{method:'PUT',body:{...diva.draft,applications:[application]}});
  assert.ok(saved.applications[0].rows.every(row=>row.classification==='Resultado transcrito'));
  diva.draft = saved;
  await finish(diva,'Piloto 3 · DIVA-5',[[5,4,6,2]]);

  if (serve) {
    console.log(`Demo local com dados fictícios: ${origin}/admin?demo`);
    await new Promise(resolve=>{
      process.once('SIGINT',resolve);
      process.once('SIGTERM',resolve);
    });
  }
} finally {
  await new Promise(resolve=>server.close(resolve));
  db.close();
  rmSync(data,{recursive:true,force:true});
}
