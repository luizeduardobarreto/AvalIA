const seededProfiles = [
  ["cli_helena", "prof_helena"],
  ["cli_helena", "prof_rafael"],
  ["cli_helena", "prof_camila"],
  ["cli_odontoprime", "prof_bruno"],
  ["cli_odontoprime", "prof_larissa"],
];

export function archiveDemoProfessionals(db) {
  const archive = db.prepare(`UPDATE professionals SET active = 0
    WHERE clinic_id = ? AND id = ? AND active = 1
    AND NOT EXISTS (
      SELECT 1 FROM clinic_members
      WHERE clinic_id = professionals.clinic_id AND professional_id = professionals.id AND user_id <> 'usr_admin'
    )`);
  const unlink = db.prepare("UPDATE clinic_members SET professional_id = NULL WHERE clinic_id = ? AND professional_id = ?");
  db.exec("SAVEPOINT archive_demo_profiles");
  try {
    for (const [clinicId, id] of seededProfiles) {
      if (archive.run(clinicId, id).changes) unlink.run(clinicId, id);
    }
    db.exec("RELEASE archive_demo_profiles");
  } catch (error) {
    db.exec("ROLLBACK TO archive_demo_profiles; RELEASE archive_demo_profiles");
    throw error;
  }
}
