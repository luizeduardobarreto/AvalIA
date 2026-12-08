export type ClinicalReminder={id:string; title:string; dueOn:string; completedAt:string|null; patientId:string|null; patientName:string|null};
export type ReminderInput={title:string; dueOn:string; patientId:string|null};
export type DashboardAssessment={id:string;patientId:string;patientName:string;title:string};
export type ClinicalDashboardData={
  today:string;page:number;pages:number;
  counts:{drafts:number; finalized:number; openReminders:number};
  assessments:Array<DashboardAssessment & {updatedAt:string;status:'tests'|'report'|'finalized'}>;
  recentReports:Array<DashboardAssessment & {finalizedAt:string}>;
  recentVisits:Array<{patientId:string;patientName:string;title:string;createdAt:string}>;
  reminders:ClinicalReminder[];
  overdue:ClinicalReminder[];
  upcoming:ClinicalReminder[];
};
