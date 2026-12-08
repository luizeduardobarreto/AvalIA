import {hasClinicalAccess} from './auth.mjs';

const dayLabel = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
function validDay(value) {
  return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
}

export function installClinicalDashboard(router,db) {
  db.exec(`CREATE TABLE IF NOT EXISTS clinical_reminders (
    id TEXT PRIMARY KEY, clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL,
    due_on TEXT NOT NULL, completed_at TEXT,
    patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL
  );
  CREATE INDEX IF NOT EXISTS idx_clinical_reminders_scope ON clinical_reminders(clinic_id,user_id,due_on);`);
  const base='/clinical-dashboard';
  router.use(base,(req,res,next)=>{
    if (!hasClinicalAccess(req)) return res.status(403).json({error:'Acesso clínico necessário.'});
    next();
  });
  const scope=req=>[req.clinic.id,req.user.id];
  const fields='r.id,r.title,r.due_on AS dueOn,r.completed_at AS completedAt,r.patient_id AS patientId,p.name AS patientName';
  const reminderQuery=`SELECT ${fields} FROM clinical_reminders r LEFT JOIN patients p ON p.id=r.patient_id AND p.clinic_id=r.clinic_id`;
  const reminder=db.prepare(`${reminderQuery} WHERE r.clinic_id=? AND r.user_id=? AND r.id=?`);
  const assessmentQuery=`FROM clinical_assessments a JOIN patients p ON p.id=a.patient_id AND p.clinic_id=a.clinic_id
    WHERE a.clinic_id=? AND a.user_id=? AND a.deleted_at IS NULL`;
  const needsAnswers=`(json_array_length(a.payload,'$.applications')=0 AND trim(json_extract(a.payload,'$.report')) IN ('','<p></p>'))
    OR EXISTS (SELECT 1 FROM json_each(a.payload,'$.applications') app
      WHERE trim(coalesce(json_extract(app.value,'$.informant'),''))=''
        OR EXISTS (SELECT 1 FROM json_each(app.value,'$.answers') answer WHERE answer.type='null'))`;

  router.get(base,(req,res)=>{
    const today=dayLabel.format(new Date());
    const month=String(req.query.month ?? today.slice(0,7));
    if (!validDay(month+'-01')) return res.status(400).json({error:'Mês inválido.'});
    const firstDay=month+'-01';
    const [y,m]=month.split('-').map(Number);
    const nextMonth=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
    const key=scope(req);
    const counts=db.prepare(`SELECT count(*) FILTER (WHERE a.finalized_at IS NULL) AS drafts,
      count(*) FILTER (WHERE a.finalized_at IS NOT NULL) AS finalized ${assessmentQuery}`).get(...key);
    const requestedPage=Number(req.query.page ?? 1);
    const pages=Math.max(1,Math.ceil(counts.drafts/12));
    const page=Number.isSafeInteger(requestedPage) ? Math.min(pages,Math.max(1,requestedPage)) : 1;
    const offset=(page-1)*12;
    const assessments=db.prepare(`SELECT a.id,p.id AS patientId,p.name AS patientName,
      json_extract(a.payload,'$.title') AS title,a.updated_at AS updatedAt,
      CASE WHEN a.finalized_at IS NOT NULL THEN 'finalized' WHEN (${needsAnswers}) THEN 'tests' ELSE 'report' END AS status
      ${assessmentQuery} AND a.finalized_at IS NULL ORDER BY a.updated_at DESC LIMIT 12 OFFSET ?`).all(...key,offset);
    const recentReports=db.prepare(`SELECT a.id,p.id AS patientId,p.name AS patientName,
      json_extract(a.payload,'$.title') AS title,a.finalized_at AS finalizedAt
      ${assessmentQuery} AND a.finalized_at IS NOT NULL ORDER BY a.finalized_at DESC LIMIT 6`).all(...key);
    const recentVisits=req.professionalId ? db.prepare(`SELECT p.id AS patientId,p.name AS patientName,n.title,n.created_at AS createdAt
      FROM clinical_notes n JOIN patients p ON p.id=n.patient_id AND p.clinic_id=n.clinic_id
      WHERE n.clinic_id=? AND n.professional_id=? ORDER BY n.created_at DESC LIMIT 6`).all(req.clinic.id,req.professionalId) : [];
    const reminders=db.prepare(`${reminderQuery} WHERE r.clinic_id=? AND r.user_id=? AND r.due_on>=? AND r.due_on<? ORDER BY r.due_on,r.title`)
      .all(...key,firstDay,nextMonth);
    const overdue=db.prepare(`${reminderQuery} WHERE r.clinic_id=? AND r.user_id=? AND r.completed_at IS NULL AND r.due_on<? ORDER BY r.due_on,r.title LIMIT 12`)
      .all(...key,today);
    const openReminders=db.prepare('SELECT count(*) AS total FROM clinical_reminders WHERE clinic_id=? AND user_id=? AND completed_at IS NULL').get(...key).total;
    const upcoming=db.prepare(`${reminderQuery} WHERE r.clinic_id=? AND r.user_id=? AND r.completed_at IS NULL AND r.due_on>? ORDER BY r.due_on,r.title LIMIT 8`)
      .all(...key,today);
    res.json({today,page,pages,upcoming,counts:{...counts,openReminders},assessments,recentReports,recentVisits,reminders,overdue});
  });

  function checkedReminder(req,res) {
    const title=typeof req.body?.title==='string' ? req.body.title.trim() : '';
    const {dueOn,patientId=null}=req.body ?? {};
    if (!title || title.length>160 || !validDay(dueOn)) {
      res.status(400).json({error:'Informe um título e uma data válidos.'});
      return null;
    }
    if (patientId!==null && (typeof patientId!=='string' || !db.prepare('SELECT id FROM patients WHERE id=? AND clinic_id=?').get(patientId,req.clinic.id))) {
      res.status(404).json({error:'Paciente não encontrado nesta clínica.'});
      return null;
    }
    return {title,dueOn,patientId};
  }
  router.post(base+'/reminders',(req,res)=>{
    const data=checkedReminder(req,res);
    if (!data) return;
    const id=crypto.randomUUID();
    db.prepare('INSERT INTO clinical_reminders (id,clinic_id,user_id,title,due_on,patient_id) VALUES (?,?,?,?,?,?)')
      .run(id,...scope(req),data.title,data.dueOn,data.patientId);
    res.status(201).json(reminder.get(...scope(req),id));
  });
  router.patch(base+'/reminders/:id',(req,res)=>{
    const key=[...scope(req),req.params.id];
    const previous=reminder.get(...key);
    if (!previous) return res.status(404).json({error:'Lembrete não encontrado.'});
    if (typeof req.body?.completed==='boolean') {
      db.prepare('UPDATE clinical_reminders SET completed_at=? WHERE clinic_id=? AND user_id=? AND id=?')
        .run(req.body.completed ? new Date().toISOString() : null,...key);
    } else {
      const data=checkedReminder(req,res);
      if (!data) return;
      db.prepare('UPDATE clinical_reminders SET title=?,due_on=?,patient_id=? WHERE clinic_id=? AND user_id=? AND id=?')
        .run(data.title,data.dueOn,data.patientId,...key);
    }
    res.json(reminder.get(...key));
  });
  router.delete(base+'/reminders/:id',(req,res)=>{
    const deleted=db.prepare('DELETE FROM clinical_reminders WHERE clinic_id=? AND user_id=? AND id=?').run(...scope(req),req.params.id);
    if (!deleted.changes) return res.status(404).json({error:'Lembrete não encontrado.'});
    res.json({ok:true});
  });
}
