import sanitizeHtml from 'sanitize-html';
import { hasClinicalAccess } from './auth.mjs';
import { scoreAssessmentApplication } from './assessment-scoring.mjs';

const path = '/patients/:id/assessments';
const sizes = {dass21:21, family:41, school:26};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const image = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const rules = {dass21:'DASS-21 · Vignola e Tucci 2014, tabela 2', family:'DBRS · Barkley e Murphy, Artmed 2008, pp. 25–26', school:'DBRS · Barkley e Murphy, Artmed 2008, pp. 25–26'};

function ageAt(birth, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth || '') || birth > date) return null;
  return Number(date.slice(0,4)) - Number(birth.slice(0,4)) - Number(date.slice(5) < birth.slice(5));
}

function normalize(body, patient) {
  if (!body || typeof body.title !== 'string' || !body.title.trim() || body.title.length > 160 ||
      !Array.isArray(body.applications) || body.applications.length > 12 ||
      typeof body.report !== 'string' || body.report.length > 1400000) throw Error('Avaliação inválida.');
  const ids = new Set();
  const applications = body.applications.map(app => {
    if (!app || !uuid.test(app.id) || ids.has(app.id) || !Object.hasOwn(sizes,app.instrument) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(app.date) || !Number.isFinite(Date.parse(app.date)) ||
      new Date(app.date).toISOString().slice(0,10) !== app.date ||
      typeof app.informant !== 'string' || app.informant.length > 120 ||
      !['','F','M'].includes(app.normSex) || !Array.isArray(app.answers) ||
      app.answers.length !== sizes[app.instrument] ||
      app.answers.some((n,i) => n !== null && (!Number.isInteger(n) || n < 0 || n > (app.instrument === 'family' && i >= 26 ? 1 : 3)))) throw Error('Aplicação inválida.');
    ids.add(app.id);
    const {id,instrument,date,informant,normSex,answers} = app;
    const age = ageAt(patient.birth_date,date);
    const rows = scoreAssessmentApplication({instrument,answers,age,normSex});
    const complete = answers.every(n => n !== null);
    return {id,instrument,date,informant:informant.trim(),normSex,answers,age,rows,rule:rules[instrument],
      table:complete && app.table === true, chart:complete && app.chart === true};
  });
  const report = sanitizeHtml(body.report,{allowedTags:['p','br','strong','em','s','ul','ol','li','h2','h3','blockquote','img'],
    allowedAttributes:{img:['src','alt']}, allowedSchemesByTag:{img:['data']},
    exclusiveFilter: frame => frame.tag === 'img' && !image.test(frame.attribs.src || '')});
  return {title:body.title.trim(), applications, report};
}

export function installAssessments(router, db) {
  db.exec(`CREATE TABLE IF NOT EXISTS clinical_assessments (
    id TEXT PRIMARY KEY, clinic_id TEXT NOT NULL, patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL, finalized_at TEXT, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_clinical_assessments_patient ON clinical_assessments(clinic_id,patient_id,user_id,updated_at);`);
  router.use(path,(req,res,next) => {
    if (!hasClinicalAccess(req)) return res.status(403).json({error:'Acesso clínico necessário.'});
    const patient = db.prepare('SELECT id, name, birth_date FROM patients WHERE id=? AND clinic_id=?').get(req.params.id,req.clinic.id);
    if (!patient) return res.status(404).json({error:'Paciente não encontrado.'});
    res.locals.assessmentPatient = patient;
    next();
  });
  const key = req => [req.clinic.id,req.params.id,req.user.id];
  const view = row => ({...JSON.parse(row.payload),id:row.id,revision:row.revision,finalizedAt:row.finalized_at,updatedAt:row.updated_at});
  router.get(path,(req,res) => {
    const rows = db.prepare(`SELECT id,revision,finalized_at AS finalizedAt,updated_at AS updatedAt,
      json_extract(payload,'$.title') AS title FROM clinical_assessments
      WHERE clinic_id=? AND patient_id=? AND user_id=? ORDER BY updated_at DESC`).all(...key(req));
    res.json({assessments:rows, patientName:res.locals.assessmentPatient.name});
  });
  const find = db.prepare('SELECT * FROM clinical_assessments WHERE clinic_id=? AND patient_id=? AND user_id=? AND id=?');
  router.get(path+'/:assessmentId',(req,res) => {
    const row = find.get(...key(req),req.params.assessmentId);
    return row ? res.json(view(row)) : res.status(404).json({error:'Avaliação não encontrada.'});
  });
  router.post(path,(req,res) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare('INSERT INTO clinical_assessments VALUES(?,?,?,?,1,?,NULL,?)').run(id,...key(req),JSON.stringify({
      title:'Nova avaliação', applications:[], report:'',
    }),now);
    res.status(201).json(view(find.get(...key(req),id)));
  });
  router.put(path+'/:assessmentId',(req,res) => {
    const row = find.get(...key(req),req.params.assessmentId);
    if (!row) return res.status(404).json({error:'Avaliação não encontrada.'});
    if (row.finalized_at || row.revision !== req.body?.revision) return res.status(409).json({error:'A avaliação foi finalizada ou alterada em outra aba.'});
    let payload;
    try { payload = normalize(req.body,res.locals.assessmentPatient); }
    catch (error) { return res.status(400).json({error:error.message}); }
    const now = new Date().toISOString();
    const final = req.body.finalize === true;
    if (final && (!payload.applications.length || payload.applications.some(app => !app.informant || app.answers.includes(null)))) {
      return res.status(400).json({error:'Complete as respostas e identifique os informantes antes de finalizar.'});
    }
    db.prepare('UPDATE clinical_assessments SET payload=?,revision=revision+1,updated_at=?,finalized_at=? WHERE id=?')
      .run(JSON.stringify(payload),now,final ? now : null,row.id);
    res.json(view(find.get(...key(req),row.id)));
  });
}
