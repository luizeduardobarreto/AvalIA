import { hasClinicalAccess } from './auth.mjs';
import sanitizeHtml from 'sanitize-html';
export const clinicalFields = ['subjective', 'objective', 'assessment', 'plan'];
export function cleanRichContent(value = {}) {
  return Object.fromEntries(clinicalFields.map(key => [key, sanitizeHtml(String(value?.[key] || '').slice(0, 40000), { allowedTags: ['p','br','strong','em','s','ul','ol','li','h2','h3','blockquote'], allowedAttributes: {} })]));
}
export function installConsultationDrafts(router, db) {
  db.exec(`CREATE TABLE IF NOT EXISTS consultation_drafts (
    clinic_id TEXT NOT NULL, patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, payload TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL,
    PRIMARY KEY (clinic_id, patient_id, user_id));`);
  const columns = db.prepare('PRAGMA table_info(clinical_notes)').all().map(c => c.name);
  if (!columns.includes('rich_content_json')) db.exec("ALTER TABLE clinical_notes ADD COLUMN rich_content_json TEXT NOT NULL DEFAULT '{}'");
  if (!columns.includes('consultation_key')) db.exec('ALTER TABLE clinical_notes ADD COLUMN consultation_key TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_consultation_key ON clinical_notes(clinic_id, patient_id, consultation_key) WHERE consultation_key IS NOT NULL');
  router.get('/consultation-drafts', (req,res) => {
    if (!hasClinicalAccess(req)) return res.status(403).json({error:'Acesso clínico necessário.'});
    const drafts = db.prepare(`SELECT p.id AS patientId,p.name AS patientName,d.updated_at AS updatedAt
      FROM consultation_drafts d JOIN patients p ON p.id=d.patient_id AND p.clinic_id=d.clinic_id
      WHERE d.clinic_id=? AND d.user_id=? AND p.archived_at IS NULL
      ORDER BY d.updated_at DESC,p.id`).all(req.clinic.id,req.user.id);
    res.json({drafts});
  });
  router.use('/patients/:id/consultation-draft', (req,res,next) => {
    if (!hasClinicalAccess(req)) return res.status(403).json({error:'Acesso clínico necessário.'});
    const p = db.prepare('SELECT id FROM patients WHERE id=? AND clinic_id=?').get(req.params.id,req.clinic.id);
    if (!p) return res.status(404).json({error:'Paciente não encontrado.'});
    next();
  });
  router.get('/patients/:id/consultation-draft', (req,res) => {
    const row = db.prepare('SELECT * FROM consultation_drafts WHERE clinic_id=? AND patient_id=? AND user_id=?').get(req.clinic.id,req.params.id,req.user.id);
    res.json(row ? { draft:JSON.parse(row.payload), revision:row.revision, updatedAt:row.updated_at } : {draft:null,revision:0});
  });
  router.put('/patients/:id/consultation-draft', (req,res) => {
    const key=[req.clinic.id,req.params.id,req.user.id];
    const row=db.prepare('SELECT revision FROM consultation_drafts WHERE clinic_id=? AND patient_id=? AND user_id=?').get(...key);
    if ((row?.revision || 0) !== req.body.revision) return res.status(409).json({error:'Este rascunho mudou em outra aba. Copie seu texto e reabra a consulta para recuperar a versão salva.'});
    const body=req.body.draft;
    if (!body || !/^[a-zA-Z0-9-]{16,80}$/.test(body.id || '')) return res.status(400).json({error:'Rascunho inválido.'});
    if (clinicalFields.some(f => typeof body[f] !== 'string' || body[f].length > 4000)) return res.status(400).json({error:'Cada campo clínico aceita até 4.000 caracteres.'});
    if (db.prepare('SELECT id FROM clinical_notes WHERE clinic_id=? AND patient_id=? AND consultation_key=?').get(key[0],key[1],body.id)) return res.status(409).json({error:'Esta consulta já foi registrada. Reabra o prontuário.'});
    const draft={id:body.id, professionalId:String(body.professionalId || '').slice(0,100), ...Object.fromEntries(clinicalFields.map(f=>[f,body[f]])), richContent:cleanRichContent(body.richContent)};
    const revision=(row?.revision || 0)+1, updatedAt=new Date().toISOString();
    db.prepare(`INSERT INTO consultation_drafts VALUES(?,?,?,?,?,?) ON CONFLICT(clinic_id,patient_id,user_id) DO UPDATE SET payload=excluded.payload,revision=excluded.revision,updated_at=excluded.updated_at`).run(...key,JSON.stringify(draft),revision,updatedAt);
    res.json({revision,updatedAt});
  });
}
