import reportFormat from './report-format.json' with {type:'json'};
import instruments from './instruments.json' with {type:'json'};
import {encryptSecret,decryptSecret} from './secrets.mjs';
import sanitizeHtml from 'sanitize-html';
import { createHash, randomBytes } from 'node:crypto';
import { createRateLimiter, hasClinicalAccess } from './auth.mjs';
import { scoreAssessmentApplication } from './assessment-scoring.mjs';

const path = '/patients/:id/assessments';
const sizes = Object.fromEntries(Object.entries(instruments).map(([id,item])=>[id,item.size]));
const inviteLifetime = 14 * 24 * 60 * 60 * 1000;
const tokenDigest = token => createHash('sha256').update(token).digest('hex');
const answerMax = (instrument, index) => {
  if (instrument==='family' && index>=26) return 1;
  if (instrument==='bpi01' && index>=52) return 3;
  if ((instrument==='sdqParentSummary' || instrument==='sdqTeacherSummary') && index<5) return 10;
  return instruments[instrument].max;
};
const activeInvites = "assessment_id=? AND received_at IS NULL AND revoked_at IS NULL AND expires_at>?";
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const resultKey = /^[0-9a-f-]{36}:[0-9a-f-]{36}:\d{1,10}$/i;
const resultKinds = ['table','chart'];
const image = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
function withFormTransaction(db, operation) {
  db.exec('SAVEPOINT assessment_form');
  try {
    operation();
    db.exec('RELEASE assessment_form');
  } catch (error) {
    db.exec('ROLLBACK TO assessment_form; RELEASE assessment_form');
    throw error;
  }
}
function reportAppearance(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Aparência do relatório inválida.');
  const {header,footer,accent,alignment,showBrand,letterhead,signatureImage,top,bottom,left,right} = raw;
  if ([header,footer].some(value=>typeof value!=='string' || value.length>240)
      || typeof accent!=='string' || !/^#[0-9a-f]{6}$/i.test(accent)
      || !['left','center'].includes(alignment) || typeof showBrand!=='boolean'
      || [top,bottom,left,right].some(value=>!Number.isInteger(value) || value<8 || value>45)
      || [[letterhead,1_400_050],[signatureImage,280_050]].some(([value,limit])=>
        typeof value!=='string' || value.length>limit || (value && !image.test(value)))) {
    throw Error('Revise o texto, as margens e os arquivos da aparência do relatório.');
  }
  const appearance = {header,footer,accent,alignment,showBrand,letterhead,signatureImage,top,bottom,left,right};
  if (raw.watermark !== undefined) {
    const {watermark} = raw;
    if (typeof watermark!=='string' || watermark.length>670_050 || (watermark && !image.test(watermark))) throw Error('Use uma imagem PNG, JPG ou WebP válida.');
    appearance.watermark = watermark;
  }
  const choices = {
    headerStyle:['line','band','plain'],footerStyle:['line','band','plain'],
    footerAlignment:['left','center','right'],signatureAlignment:['left','center','right'],
  };
  for (const [key,values] of Object.entries(choices)) {
    if (raw[key] === undefined) continue;
    if (!values.includes(raw[key])) throw Error('Estilo do relatório inválido.');
    appearance[key] = raw[key];
  }
  for (const [key,min,max] of [['watermarkOpacity',0,50],['watermarkWidth',25,85],['signatureWidth',25,80]]) {
    if (raw[key] === undefined) continue;
    if (!Number.isInteger(raw[key]) || raw[key]<min || raw[key]>max) throw Error('Tamanho ou opacidade inválida.');
    appearance[key] = raw[key];
  }
  if (raw.headerDetails !== undefined) {
    if (typeof raw.headerDetails!=='string' || raw.headerDetails.length>400) throw Error('Limite de 400 caracteres para os dados do cabeçalho.');
    appearance.headerDetails = raw.headerDetails;
  }
  if (raw.signatureLine !== undefined) {
    if (typeof raw.signatureLine!=='boolean') throw Error('Opção de assinatura inválida.');
    appearance.signatureLine = raw.signatureLine;
  }
  return appearance;
}

const rules = Object.fromEntries(Object.entries(instruments).map(([id,item])=>[id,item.rule]));

function ageAt(birth, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth || '') || birth > date) return null;
  return Number(date.slice(0,4)) - Number(birth.slice(0,4)) - Number(date.slice(5) < birth.slice(5));
}

function normalize(body, patient, resolveResult) {
  if (!body || typeof body.title !== 'string' || !body.title.trim() || body.title.length > 160 ||
      !Array.isArray(body.applications) || body.applications.length > 12 ||
      typeof body.report !== 'string' || body.report.length > 1400000) throw Error('Avaliação inválida.');
  const ids = new Set();
  const applications = body.applications.map(app => {
    if (!app || !uuid.test(app.id) || ids.has(app.id) || typeof app.instrument!=='string' || !Object.hasOwn(sizes,app.instrument) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(app.date) || !Number.isFinite(Date.parse(app.date)) ||
      new Date(app.date).toISOString().slice(0,10) !== app.date ||
      typeof app.informant !== 'string' || app.informant.length > 120 ||
      !['','F','M'].includes(app.normSex) || !Array.isArray(app.answers) ||
      app.answers.length !== sizes[app.instrument] ||
      app.answers.some((n,i) => n !== null && (!Number.isInteger(n) || n < 0 || n > answerMax(app.instrument,i)))) throw Error('Aplicação inválida.');
    if (app.instrument==='bpi01' && app.answers.slice(0,52).some((frequency,index)=>{
      const severity = app.answers[index+52];
      return frequency!==null && severity!==null && ((frequency===0)!==(severity===0));
    })) throw Error('No IPC, registre gravidade zero só quando a frequência for zero.');
    ids.add(app.id);
    const {id,instrument,date,informant,normSex,answers} = app;
    const age = ageAt(patient.birth_date,date);
    const rows = scoreAssessmentApplication({instrument,answers,age,normSex});
    const complete = answers.every(n => n !== null);
    const context = instrument==='qiiahsdAdultLocal' ? app.context : undefined;
    if (context!==undefined && (!Array.isArray(context) || context.length!==instruments[instrument].context ||
      context.some(value=>typeof value!=='string' || value.length>120))) throw Error('Confira os dados complementares da aplicação.');
    return {id,instrument,date,informant:informant.trim(),normSex,answers,age,rows,rule:rules[instrument],
      table:complete && app.table === true, chart:complete && app.chart === true,
      ...(context && {context:context.map(value=>value.trim())})};
  });
  const references = new Set();
  const report = sanitizeHtml(body.report,{allowedTags:[...reportTextTags,'img','div'],
    allowedAttributes:{...reportTextAttributes,img:['src','alt'],div:['data-result-key','data-result-kind']}, allowedSchemesByTag:{img:['data']},
    exclusiveFilter: frame => {
      if (frame.tag === 'img') return !image.test(frame.attribs.src || '');
      const ref = frame.attribs['data-result-key'];
      if (!ref) return false;
      if (!resultKey.test(ref) || !resultKinds.includes(frame.attribs['data-result-kind'])) return true;
      references.add(ref);
      return false;
    }});
  if (references.size > 36) throw Error('Use até 36 aplicações no relatório.');
  const results = Object.fromEntries([...references].flatMap(ref => {
    const result = resolveResult(ref,applications);
    return result ? [[ref,result]] : [];
  }));
  if (body.finalize === true && Object.keys(results).length !== references.size)
    throw Error('Revise os resultados pendentes ou removidos antes de finalizar.');
  return {title:body.title.trim(), applications, report, results};
}

const reportTextTags=['p','br','strong','em','u','s','ul','ol','li','h1','h2','h3','blockquote','hr','sup','sub','span'];
const alignmentAttribute={name:'data-report-align',values:Object.keys(reportFormat.align)};
const reportTextAttributes={
  p:[alignmentAttribute],h1:[alignmentAttribute],h2:[alignmentAttribute],h3:[alignmentAttribute],
  hr:['data-page-break'],span:Object.entries(reportFormat).filter(([key])=>key!=='align')
    .map(([key,values])=>({name:`data-report-${key}`,values:Object.keys(values)})),
};

// Keep reusable formatting and drop embedded clinical results and images.
function reusableReport(report, includeText = false) {
  const clean = sanitizeHtml(report,{allowedTags:reportTextTags,
    allowedAttributes:reportTextAttributes, nonTextTags:['script','style','textarea','option','div']});
  if (includeText) return clean;
  return (clean.match(/<h[123]>[\s\S]*?<\/h[123]>|<hr\b[^>]*>/gi) ?? []).map(block=>block.startsWith('<h') && !block.startsWith('<hr') ? block+'<p></p>' : block).join('');
}

function blankApplications(instrumentIds) {
  const date = today();
  return instrumentIds.map(instrument=>({id:crypto.randomUUID(),instrument,date,informant:instruments[instrument].self?'Paciente':'',
    normSex:'',answers:Array(sizes[instrument]).fill(null),table:false,chart:false}));
}

export function installAssessments(router, db) {
  db.exec(`CREATE TABLE IF NOT EXISTS clinical_assessments (
    id TEXT PRIMARY KEY, clinic_id TEXT NOT NULL, patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL, finalized_at TEXT, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS assessment_form_invites (
      id TEXT PRIMARY KEY, assessment_id TEXT NOT NULL REFERENCES clinical_assessments(id) ON DELETE CASCADE,
      token_digest TEXT NOT NULL UNIQUE, instrument TEXT NOT NULL, expires_at INTEGER NOT NULL,
      received_at TEXT, revoked_at TEXT, draft_json TEXT, encrypted_token TEXT);
    CREATE INDEX IF NOT EXISTS assessment_form_invites_assessment ON assessment_form_invites(assessment_id);
    CREATE TABLE IF NOT EXISTS clinical_assessment_final_versions (
      assessment_id TEXT NOT NULL REFERENCES clinical_assessments(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL, payload TEXT NOT NULL, finalized_at TEXT NOT NULL,
      PRIMARY KEY (assessment_id,revision));
    CREATE TABLE IF NOT EXISTS assessment_templates (
      id TEXT PRIMARY KEY, clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL, report TEXT NOT NULL, instruments TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS assessment_templates_owner ON assessment_templates(clinic_id,user_id,updated_at);
    CREATE TABLE IF NOT EXISTS assessment_report_defaults (
      clinic_id TEXT NOT NULL, user_id TEXT NOT NULL, appearance TEXT NOT NULL,
      PRIMARY KEY (clinic_id,user_id));
    CREATE INDEX IF NOT EXISTS idx_clinical_assessments_patient ON clinical_assessments(clinic_id,patient_id,user_id,updated_at);`);
  if (!db.prepare('PRAGMA table_info(clinical_assessments)').all().some(column=>column.name==='deleted_at')) {
    db.exec('ALTER TABLE clinical_assessments ADD COLUMN deleted_at TEXT');
  }
  if (!db.prepare('PRAGMA table_info(assessment_form_invites)').all().some(column=>column.name==='draft_json')) {
    db.exec('ALTER TABLE assessment_form_invites ADD COLUMN draft_json TEXT');
  }
  if (!db.prepare('PRAGMA table_info(assessment_form_invites)').all().some(column=>column.name==='encrypted_token')) {
    db.exec('ALTER TABLE assessment_form_invites ADD COLUMN encrypted_token TEXT');
  }
  router.use(path,(req,res,next) => {
    if (!hasClinicalAccess(req)) return res.status(403).json({error:'Acesso clínico necessário.'});
    const patient = db.prepare('SELECT id, name, birth_date FROM patients WHERE id=? AND clinic_id=? AND archived_at IS NULL').get(req.params.id,req.clinic.id);
    if (!patient) return res.status(404).json({error:'Paciente não encontrado.'});
    res.locals.assessmentPatient = patient;
    next();
  });
  const key = req => [req.clinic.id,req.params.id,req.user.id];
  const getSigner = req => {
    if (!req.professionalId || req.verComo) return null;
    const row = db.prepare('SELECT name, registry FROM professionals WHERE id=? AND clinic_id=? AND active=1')
      .get(req.professionalId,req.clinic.id);
    const name = row?.name?.trim(), registry = row?.registry?.trim();
    return name && registry ? {name,registry} : null;
  };
  const invites = db.prepare(`SELECT id,instrument,expires_at AS expiresAt,received_at AS receivedAt,revoked_at AS revokedAt
    FROM assessment_form_invites WHERE assessment_id=? ORDER BY rowid DESC`);
  const pending = db.prepare(`SELECT COUNT(*) AS total FROM assessment_form_invites WHERE ${activeInvites}`);
  const revokeAll = db.prepare('UPDATE assessment_form_invites SET revoked_at=?, draft_json=NULL, encrypted_token=NULL WHERE assessment_id=? AND received_at IS NULL AND revoked_at IS NULL');
  const view = row => ({...JSON.parse(row.payload), invitations:invites.all(row.id),id:row.id,revision:row.revision,finalizedAt:row.finalized_at,deletedAt:row.deleted_at,updatedAt:row.updated_at});
  router.get(path,(req,res) => {
    const rows = db.prepare(`SELECT id,revision,finalized_at AS finalizedAt,deleted_at AS deletedAt,updated_at AS updatedAt,
      json_extract(payload,'$.title') AS title FROM clinical_assessments
      WHERE clinic_id=? AND patient_id=? AND user_id=? ORDER BY updated_at DESC`).all(...key(req));
    res.json({assessments:rows, patientName:res.locals.assessmentPatient.name, signer:getSigner(req)});
  });
  const find = db.prepare('SELECT * FROM clinical_assessments WHERE clinic_id=? AND patient_id=? AND user_id=? AND id=?');
  const visible = (...args) => {
    const row = find.get(...args);
    return row?.deleted_at ? undefined : row;
  };
  router.post(path+'/:assessmentId/lifecycle',(req,res) => {
    const row = find.get(...key(req),req.params.assessmentId);
    if (!row) return res.status(404).json({error:'Avaliação não encontrada.'});
    if (row.revision !== req.body?.revision) return res.status(409).json({error:'A avaliação mudou. Atualize o histórico e tente novamente.'});
    const {action} = req.body;
    const now = new Date().toISOString();
    if (action==='reopen' && row.finalized_at && !row.deleted_at) {
      db.exec('SAVEPOINT reopen_assessment');
      try {
        db.prepare('INSERT INTO clinical_assessment_final_versions VALUES(?,?,?,?)')
          .run(row.id,row.revision,row.payload,row.finalized_at);
        db.prepare('UPDATE clinical_assessments SET finalized_at=NULL,revision=revision+1,updated_at=? WHERE id=?').run(now,row.id);
        db.exec('RELEASE reopen_assessment');
      } catch (error) {
        db.exec('ROLLBACK TO reopen_assessment; RELEASE reopen_assessment');
        throw error;
      }
    } else if ((action==='delete' && !row.deleted_at) || (action==='restore' && row.deleted_at)) {
      withFormTransaction(db,()=>{
        db.prepare('UPDATE clinical_assessments SET deleted_at=?,revision=revision+1,updated_at=? WHERE id=?')
          .run(action==='delete'?now:null,now,row.id);
        if (action==='delete') revokeAll.run(now,row.id);
      });
    } else return res.status(409).json({error:'A ação não está disponível para o estado atual da avaliação.'});
    res.json(view(find.get(...key(req),row.id)));
  });
  const defaultsFor = req => {
    const row = db.prepare('SELECT appearance FROM assessment_report_defaults WHERE clinic_id=? AND user_id=?')
      .get(req.clinic.id,req.user.id);
    return row ? JSON.parse(row.appearance) : null;
  };
  router.get('/report-appearance',(req,res) => {
    if (!hasClinicalAccess(req)) return res.status(403).json({error:'Acesso clínico necessário.'});
    res.json({appearance:defaultsFor(req), signer:getSigner(req)});
  });
  const saveDefaults = (req,res) => {
    if (!hasClinicalAccess(req)) return res.status(403).json({error:'Acesso clínico necessário.'});
    try {
      const appearance = reportAppearance(req.body?.appearance);
      db.prepare(`INSERT INTO assessment_report_defaults VALUES(?,?,?) ON CONFLICT(clinic_id,user_id)
        DO UPDATE SET appearance=excluded.appearance`).run(req.clinic.id,req.user.id,JSON.stringify(appearance));
      res.json({appearance});
    } catch (error) {return res.status(400).json({error:error.message});}
  };
  router.put('/report-appearance',saveDefaults);
  router.put(path+'/appearance',saveDefaults);
  const templateScope = req => [req.clinic.id,req.user.id];
  const selectTemplate = db.prepare('SELECT * FROM assessment_templates WHERE clinic_id=? AND user_id=? AND id=?');
  const templateView = row => ({id:row.id,name:row.name,report:row.report,instruments:JSON.parse(row.instruments)});
  for (const route of ['/assessment-templates','/assessment-center']) {
    router.use(route,(req,res,next)=>{
      if (!hasClinicalAccess(req)) return res.status(403).json({error:'Acesso clínico necessário.'});
      next();
    });
  }
  router.get('/assessment-templates',(req,res)=>{
    const rows = db.prepare('SELECT * FROM assessment_templates WHERE clinic_id=? AND user_id=? ORDER BY updated_at DESC')
      .all(...templateScope(req));
    res.json({templates:rows.map(templateView)});
  });
  function saveTemplate(req,res) {
    const {name,report,instruments} = req.body ?? {};
    if (typeof name!=='string' || !name.trim() || name.length>120 || typeof report!=='string' || report.length>100000 ||
      !Array.isArray(instruments) || instruments.length>12 || instruments.some(item=>typeof item!=='string' || !Object.hasOwn(sizes,item)))
      return res.status(400).json({error:'Informe um nome e revise o conteúdo do modelo.'});
    const scope = templateScope(req);
    const existing = req.params.templateId ? selectTemplate.get(...scope,req.params.templateId) : null;
    if (req.params.templateId && !existing) return res.status(404).json({error:'Modelo não encontrado.'});
    if (!existing && db.prepare('SELECT count(*) n FROM assessment_templates WHERE clinic_id=? AND user_id=?').get(...scope).n>=100)
      return res.status(409).json({error:'Remova um modelo antes de criar outro. Limite de 100 modelos.'});
    const id = existing?.id ?? crypto.randomUUID();
    const values = [name.trim(),reusableReport(report,true),JSON.stringify(instruments),new Date().toISOString()];
    if (existing) db.prepare('UPDATE assessment_templates SET name=?,report=?,instruments=?,updated_at=? WHERE id=?').run(...values,id);
    else db.prepare('INSERT INTO assessment_templates VALUES(?,?,?,?,?,?,?)').run(id,...scope,...values);
    res.status(existing?200:201).json(templateView(selectTemplate.get(...scope,id)));
  }
  router.post('/assessment-templates',saveTemplate);
  router.put('/assessment-templates/:templateId',saveTemplate);
  router.delete('/assessment-templates/:templateId',(req,res)=>{
    const result = db.prepare('DELETE FROM assessment_templates WHERE clinic_id=? AND user_id=? AND id=?')
      .run(...templateScope(req),req.params.templateId);
    if (!result.changes) return res.status(404).json({error:'Modelo não encontrado.'});
    res.json({ok:true});
  });

  router.get('/assessment-center/patients',(req,res)=>{
    const search = typeof req.query.q==='string' ? req.query.q.trim().slice(0,120) : '';
    const patients = search.length<2 ? [] : db.prepare(`SELECT id,name,birth_date AS birthDate FROM patients
      WHERE clinic_id=? AND archived_at IS NULL AND instr(lower(name),lower(?))>0 ORDER BY name,id LIMIT 25`).all(req.clinic.id,search);
    res.json({patients});
  });

  router.get('/assessment-center',(req,res)=>{
    const scope = templateScope(req);
    const query = typeof req.query.q==='string' ? req.query.q.trim().slice(0,120) : '';
    const filter = ['draft','tests','waiting','report','finalized','all'].includes(req.query.filter) ? req.query.filter : 'draft';
    const now = Date.now();
    const view = `WITH matching AS (
      SELECT a.id,a.patient_id AS patientId,p.name AS patientName,a.finalized_at AS finalizedAt,a.updated_at AS updatedAt,
        json_extract(a.payload,'$.title') AS title,
        EXISTS (SELECT 1 FROM json_each(a.payload,'$.applications') app
          WHERE trim(coalesce(json_extract(app.value,'$.informant'),''))='' OR
            EXISTS (SELECT 1 FROM json_each(app.value,'$.answers') WHERE type='null')) AS incomplete,
        coalesce(json_array_length(a.payload,'$.applications'),0) AS applications,
        trim(coalesce(json_extract(a.payload,'$.report'),'')) NOT IN ('','<p></p>') AS hasReport
      FROM clinical_assessments a JOIN patients p ON p.id=a.patient_id AND p.clinic_id=a.clinic_id AND p.archived_at IS NULL
      WHERE a.clinic_id=? AND a.user_id=? AND a.deleted_at IS NULL
        AND (instr(lower(p.name),lower(?))>0 OR instr(lower(json_extract(a.payload,'$.title')),lower(?))>0)
    ), forms AS (
      SELECT i.assessment_id,
        count(*) FILTER (WHERE i.received_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>?) AS pending,
        count(*) FILTER (WHERE i.received_at IS NULL AND i.revoked_at IS NULL AND i.expires_at<=?) AS expired,
        count(i.received_at) AS received
      FROM matching a JOIN assessment_form_invites i ON i.assessment_id=a.id
      GROUP BY i.assessment_id
    ), assessments AS (
      SELECT a.id,a.patientId,a.patientName,a.finalizedAt,a.updatedAt,a.title,
        coalesce(f.pending,0) AS pending,coalesce(f.expired,0) AS expired,coalesce(f.received,0) AS received,
        CASE WHEN a.finalizedAt IS NOT NULL THEN 'finalized'
          WHEN f.pending>0 THEN 'waiting'
          WHEN a.incomplete OR (a.applications=0 AND NOT a.hasReport) THEN 'tests'
          ELSE 'report' END AS status
      FROM matching a LEFT JOIN forms f ON f.assessment_id=a.id
    )`;
    const state = filter==='all' ? '' : filter==='draft' ? "WHERE status<>'finalized'" : 'WHERE status=?';
    const args = [...scope,query,query,now,now,...(state==='WHERE status=?' ? [filter] : [])];
    const total = db.prepare(`${view} SELECT count(*) AS n FROM assessments ${state}`).get(...args).n;
    const pages = Math.max(1,Math.ceil(total/20));
    const requested = Number(req.query.page);
    const page = Number.isSafeInteger(requested) ? Math.min(pages,Math.max(1,requested)) : 1;
    const items = db.prepare(`${view} SELECT * FROM assessments ${state}
      ORDER BY CASE status WHEN 'waiting' THEN 1 WHEN 'finalized' THEN 2 ELSE 0 END, updatedAt DESC,id DESC
      LIMIT 20 OFFSET ?`).all(...args,(page-1)*20);
    res.json({items,page,pages,responsible:req.user.name});
  });

  router.get(path+'/:assessmentId',(req,res) => {
    const row = visible(...key(req),req.params.assessmentId);
    return row ? res.json(view(row)) : res.status(404).json({error:'Avaliação não encontrada.'});
  });
  router.post(path,(req,res) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    let payload = {title:'Nova avaliação',applications:[],report:''};
    const defaults = defaultsFor(req);
    if (defaults) payload.appearance = defaults;
    if (req.body?.templateId) {
      const source = selectTemplate.get(...templateScope(req),String(req.body.templateId));
      if (!source) return res.status(404).json({error:'Modelo não encontrado.'});
      payload.title = source.name;
      payload.report = source.report;
      payload.applications = blankApplications(JSON.parse(source.instruments));
    } else if (req.body?.copyReportFrom) {
      const source = db.prepare(`SELECT payload FROM clinical_assessments
        WHERE clinic_id=? AND user_id=? AND id=? AND patient_id<>? AND deleted_at IS NULL AND finalized_at IS NOT NULL`)
        .get(...templateScope(req),String(req.body.copyReportFrom),req.params.id);
      if (!source) return res.status(404).json({error:'Relatório de origem não encontrado.'});
      const original = JSON.parse(source.payload);
      payload.title = 'Cópia de relatório';
      payload.report = reusableReport(original.report,req.body.includeText===true);
      if (original.appearance) payload.appearance = {...original.appearance,signatureImage:''};
    } else if (req.body?.copyFrom) {
      const original = visible(...key(req),String(req.body.copyFrom));
      if (!original?.finalized_at) return res.status(404).json({error:'Relatório finalizado não encontrado.'});
      payload = JSON.parse(original.payload);
      payload.title = `${payload.title.slice(0,144)} — cópia`;
      payload.report = payload.report.replaceAll(`data-result-key="${original.id}:`,`data-result-key="${id}:`);
      if (payload.results) {
        payload.results = Object.fromEntries(Object.entries(payload.results).map(([ref,result])=>[
          ref.startsWith(original.id+':') ? id+ref.slice(original.id.length) : ref,result,
        ]));
      }
    }
    db.prepare('INSERT INTO clinical_assessments (id,clinic_id,patient_id,user_id,revision,payload,finalized_at,updated_at) VALUES(?,?,?,?,1,?,NULL,?)')
      .run(id,...key(req),JSON.stringify(payload),now);
    res.status(201).json(view(find.get(...key(req),id)));
  });
  router.post(path+'/:assessmentId/forms',(req,res) => {
    const row = visible(...key(req),req.params.assessmentId);
    if (!row) return res.status(404).json({error:'Avaliação não encontrada.'});
    if (req.verComo || row.finalized_at || row.revision !== req.body?.revision)
      return res.status(409).json({error:'Atualize o rascunho antes de gerar um formulário.'});
    const {instrument} = req.body;
    if (typeof instrument!=='string' || !Object.hasOwn(instruments,instrument) || !instruments[instrument].online)
      return res.status(400).json({error:'Esta versão não está disponível para envio online.'});
    if (!/^\d{4}-\d{2}-\d{2}$/.test(res.locals.assessmentPatient.birth_date || ''))
      return res.status(400).json({error:'Cadastre a data de nascimento do paciente antes de gerar um link.'});
    if (JSON.parse(row.payload).applications.length + pending.get(row.id,Date.now()).total >= 12)
      return res.status(409).json({error:'A avaliação atingiu o limite de aplicações e convites ativos.'});
    const id = crypto.randomUUID();
    const token = randomBytes(32).toString('base64url');
    const now = new Date().toISOString();
    withFormTransaction(db,()=>{
      db.prepare('INSERT INTO assessment_form_invites(id,assessment_id,token_digest,instrument,expires_at,encrypted_token) VALUES(?,?,?,?,?,?)')
        .run(id,row.id,tokenDigest(token),instrument,Date.now()+inviteLifetime,encryptSecret(token));
      db.prepare('UPDATE clinical_assessments SET revision=revision+1,updated_at=? WHERE id=?').run(now,row.id);
    });
    res.set('Cache-Control','no-store').status(201).json({token,formId:id,assessment:view(find.get(...key(req),row.id))});
  });
  router.get(path+'/:assessmentId/forms/:formId/link',(req,res)=>{
    res.set('Cache-Control','no-store');
    const row = visible(...key(req),req.params.assessmentId);
    if (!row || req.verComo || row.finalized_at) return res.status(404).json({error:'Avaliação indisponível.'});
    const form = db.prepare(`SELECT encrypted_token FROM assessment_form_invites WHERE id=? AND ${activeInvites}`)
      .get(req.params.formId,row.id,Date.now());
    const token = decryptSecret(form?.encrypted_token);
    if (!token) return res.status(409).json({error:'Este link não pode ser recuperado. Cancele o convite e gere um novo, se necessário.'});
    res.json({token});
  });
  router.delete(path+'/:assessmentId/forms/:formId',(req,res) => {
    const row = visible(...key(req),req.params.assessmentId);
    if (!row || req.verComo) return res.status(404).json({error:'Avaliação não encontrada.'});
    const changed = db.prepare(`UPDATE assessment_form_invites SET revoked_at=?, draft_json=NULL, encrypted_token=NULL WHERE id=? AND ${activeInvites}`)
      .run(new Date().toISOString(),req.params.formId,row.id,Date.now());
    if (!changed.changes) return res.status(409).json({error:'O formulário já foi encerrado. Atualize a avaliação.'});
    res.json({invitations:invites.all(row.id)});
  });
  router.put(path+'/:assessmentId',(req,res) => {
    const row = visible(...key(req),req.params.assessmentId);
    if (!row) return res.status(404).json({error:'Avaliação não encontrada.'});
    if (row.finalized_at || row.revision !== req.body?.revision) return res.status(409).json({error:'A avaliação foi finalizada ou alterada em outra aba.'});
    let payload;
    try {
      const previous = JSON.parse(row.payload);
      payload = normalize(req.body,res.locals.assessmentPatient,(ref, applications) => {
        const [sourceId,applicationId,revision] = ref.split(':');
        if (sourceId !== row.id && previous.results?.[ref]) return previous.results[ref];
        const source = sourceId === row.id ? row : visible(...key(req),sourceId);
        if (!source || (sourceId !== row.id && source.revision !== Number(revision))) {
          throw Error('A avaliação de origem foi alterada ou está indisponível. Remova o bloco e selecione o resultado novamente.');
        }
        const sourcePayload = sourceId === row.id ? {title:req.body.title,applications} : JSON.parse(source.payload);
        const app = sourcePayload.applications.find(app => app.id === applicationId);
        if (!app?.informant || !app.rows?.length || app.rows.some(score => score.score === null)) return null;
        const {instrument,date,informant,rows,rule} = app;
        return {instrument,date,informant,rows,rule,title:sourcePayload.title};
      });
      const online = new Map(previous.applications.filter(app=>app.online).map(app=>[app.id,app]));
      for (const app of payload.applications) {
        const original = online.get(app.id);
        if (!original) continue;
        if (app.instrument !== original.instrument) throw Error('A versão de um formulário recebido não pode ser alterada.');
        app.online = original.online;
      }
      if (req.body.appearance !== undefined) payload.appearance = reportAppearance(req.body.appearance);
      else if (previous.appearance) payload.appearance = previous.appearance;
    }
    catch (error) { return res.status(400).json({error:error.message}); }
    const includeSigner = req.body.includeSigner ?? Boolean(JSON.parse(row.payload).signer);
    if (includeSigner === true) {
      payload.signer = getSigner(req);
      if (!payload.signer) return res.status(400).json({error:'Preencha o nome e o registro no conselho em Meu perfil antes de incluir a assinatura.'});
    }
    const now = new Date().toISOString();
    const final = req.body.finalize === true;
    const waiting = pending.get(row.id,Date.now()).total;
    if (payload.applications.length + waiting > 12 || (final && waiting))
      return res.status(409).json({error:final ? 'Aguarde as respostas ou cancele os links pendentes antes de finalizar.' :
        'O limite de 12 inclui os formulários pendentes.'});
    if (final && ((!payload.applications.length && !/[^\s<>]/.test(payload.report.replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ')) && !Object.keys(payload.results).length && !payload.report.includes('<img ')) || payload.applications.some(app => !app.informant || app.answers.includes(null)))) {
      return res.status(400).json({error:'Complete as respostas e identifique os informantes antes de finalizar.'});
    }
    db.prepare('UPDATE clinical_assessments SET payload=?,revision=revision+1,updated_at=?,finalized_at=? WHERE id=?')
      .run(JSON.stringify(payload),now,final ? now : null,row.id);
    res.json(view(find.get(...key(req),row.id)));
  });
}

export function installPublicAssessmentForms(app, db, csrfGuard) {
  const route = '/api/public/assessment-form';
  const byIp = createRateLimiter({windowMs:15*60*1000,maxAttempts:60});
  const byToken = createRateLimiter({windowMs:15*60*1000,maxAttempts:12});
  function access(req,res,next) {
    res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'});
    const {token,birthDate} = req.body ?? {};
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
      return res.status(404).json({error:'Link indisponível.'});
    const digest = tokenDigest(token);
    if (!byIp.check(req.ip).allowed || !byToken.check(digest).allowed)
      return res.status(429).json({error:'Muitas tentativas. Aguarde alguns minutos.'});
    byIp.hit(req.ip);
    const row = db.prepare(`SELECT invite.*, a.payload, a.finalized_at, a.deleted_at, p.name, p.birth_date
      FROM assessment_form_invites invite JOIN clinical_assessments a ON a.id=invite.assessment_id
      JOIN patients p ON p.id=a.patient_id AND p.clinic_id=a.clinic_id AND p.archived_at IS NULL WHERE invite.token_digest=?`).get(digest);
    if (!row || row.received_at || row.revoked_at || row.deleted_at || row.finalized_at || row.expires_at<=Date.now())
      return res.status(410).json({error:'Este formulário foi encerrado ou o link expirou.'});
    if (!row.birth_date || birthDate !== row.birth_date) {
      byToken.hit(digest);
      return res.status(403).json({error:'Confira a data de nascimento do paciente.'});
    }
    res.locals.formInvite = row;
    next();
  }
  app.post(route+'/open',csrfGuard,access,(_req,res) => {
    const row = res.locals.formInvite;
    const draft = row.draft_json ? JSON.parse(row.draft_json) : undefined;
    res.json({instrument:row.instrument,patientName:row.name,birthDate:row.birth_date,draft});
  });

  function readResponse(req, row, finalize) {
    const {answers,context} = req.body;
    const {instrument} = row;
    const informant = instruments[instrument].self ? row.name.trim().slice(0,120) : req.body.informant;
    const fieldCount = instruments[instrument].context;
    if (!Array.isArray(answers) || answers.length!==sizes[instrument] ||
        answers.some((answer,i)=>answer===null ? finalize : !Number.isInteger(answer) || answer<0 || answer>answerMax(instrument,i)) ||
        typeof informant!=='string' || informant.length>120 || (finalize && !informant.trim()) ||
        !Array.isArray(context) || context.length!==fieldCount ||
        context.some(value=>typeof value!=='string' || value.length>120) ||
        ((instrument==='family' || instrument==='school') &&
          context.slice(2,instrument==='family'?10:11).some(value=>!(!finalize && value==='') && !['0','1','2','3'].includes(value)))) {
      return null;
    }
    return {answers,informant:informant.trim(),context:context.map(value=>value.trim())};
  }

  function matchesDraft(req, row) {
    const revision = row.draft_json ? JSON.parse(row.draft_json).revision : null;
    return (req.body.draftRevision ?? null)===revision;
  }

  app.post(route+'/draft',csrfGuard,access,(req,res) => {
    const row = res.locals.formInvite;
    if (!matchesDraft(req,row)) return res.status(409).json({error:'O rascunho mudou em outra aba. Reabra o link para carregar a versão salva.'});
    const response = readResponse(req,row,false);
    if (!response) return res.status(400).json({error:'Confira os campos antes de salvar o rascunho.'});
    const revision = crypto.randomUUID();
    db.prepare('UPDATE assessment_form_invites SET draft_json=? WHERE id=?')
      .run(JSON.stringify({...response,revision}),row.id);
    res.json({revision});
  });

  app.post(route+'/submit',csrfGuard,access,(req,res) => {
    const row = res.locals.formInvite;
    if (!matchesDraft(req,row)) return res.status(409).json({error:'O rascunho mudou em outra aba. Reabra o link para carregar a versão salva.'});
    const response = readResponse(req,row,true);
    if (!response) return res.status(400).json({error:'Confira a identificação e complete todos os itens do formulário.'});
    const {answers,informant,context} = response;
    const {instrument} = row;
    const payload = JSON.parse(row.payload);
    if (payload.applications.length>=12) return res.status(409).json({error:'Peça ao profissional para revisar a avaliação.'});
    const now = new Date().toISOString();
    const date = today();
    const age = ageAt(row.birth_date,date);
    const normSex = '';
    const rows = scoreAssessmentApplication({instrument,answers,age,normSex});
    payload.applications.push({id:row.id,instrument,date,informant,answers,age,normSex,rows,rule:rules[instrument],
      table:false,chart:false,online:{receivedAt:now,answers,informant,context}});
    withFormTransaction(db,()=>{
      db.prepare('UPDATE assessment_form_invites SET received_at=?, draft_json=NULL, encrypted_token=NULL WHERE id=?').run(now,row.id);
      db.prepare('UPDATE clinical_assessments SET payload=?,revision=revision+1,updated_at=? WHERE id=?')
        .run(JSON.stringify(payload),now,row.assessment_id);
    });
    res.json({ok:true});
  });
}
