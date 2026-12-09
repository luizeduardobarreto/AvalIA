import { ConsultationEditor } from "./ConsultationEditor";
import { RichContent } from "./RichTextEditor";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  FlaskConical,
  History,
  IdCard,
  LayoutDashboard,
  MessageCircle,
  Paperclip,
  Plus,
  Printer,
  Save,
  Stethoscope,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  api,
  formatCurrency,
  formatDateBr,
  type AdminContextResponse,
} from "../lib/api";
import { bodyMarkSummary, type BodyMark } from "../lib/body-marks";
import { ExamesPanel } from "./ExamesPanel";
import { AnexosPanel } from "./AnexosPanel";
import { ProblemasPanel } from "./ProblemasPanel";
import { FolhaDeRosto } from "./FolhaDeRosto";
import { DocumentoClinico } from "./DocumentoClinico";
import { accessesOf, canSeeClinical } from "../lib/spaces";

interface PatientDetailPayload {
  clinic?: {
    name?: string;
    logoUrl?: string;
    specialty?: string;
    address?: string;
    city?: string;
    state?: string;
    phone?: string;
    email?: string;
  };
  patient: {
    id: string;
    name: string;
    phone: string;
    email?: string;
    cpf?: string;
    birthDate?: string;
    guardian1Name?: string;
    guardian2Name?: string;
    stage: string;
    estimatedValueCents: number;
    source?: string;
    allergies?: string;
    medications?: string;
    bloodType?: string;
    chiefComplaint?: string;
    tags?: string[];
    notes?: string;
    whatsappUrl?: string;
  };
  redacted?: boolean;
  appointments?: Array<{
    id: string;
    startsAt: string;
    status: string;
    serviceTitle?: string;
    professionalName?: string;
    priceCents?: number;
    depositStatus?: string;
  }>;
  notes?: Array<{
    id: string;
    createdAt: string;
    appointmentId?: string | null;
    title?: string;
    content?: string;
    professionalName?: string;
    professionalRole?: string;
    professionalRegistry?: string;
    type?: string;
    richContent?: Record<string, string>;
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
    cidCode?: string;
    cidLabel?: string;
    sigtapCode?: string;
    sigtapLabel?: string;
    prescription?: Array<{ drug?: string; medication?: string; dosage: string; instructions: string }>;
    bodyMarks?: BodyMark[];
  }>;
  proposals?: Array<{
    id: string;
    token: string;
    title: string;
    status: string;
    totalCents: number;
    createdAt: string;
    publicUrl?: string;
    items?: Array<{ title: string; qty?: number; unitCents?: number; totalCents?: number }>;
  }>;
  transactions?: Array<{
    id: string;
    description: string;
    type: string;
    status: string;
    amountCents: number;
    method?: string;
    dueDate?: string;
    paidAt?: string | null;
  }>;
}

const STAGES = [
  { key: "lead_site", label: "Lead do Site" },
  { key: "agendado", label: "Agendado" },
  { key: "confirmado_pix", label: "Confirmado (Pix)" },
  { key: "avaliado", label: "Avaliado" },
  { key: "em_tratamento", label: "Em Tratamento" },
  { key: "retorno_vip", label: "Retorno VIP" },
];

type DrawerTab = "folha" | "resumo" | "prontuario" | "historico" | "exames" | "anexos" | "propostas" | "financeiro";

type VisitNote = NonNullable<PatientDetailPayload["notes"]>[number];

function groupVisitNotes(notes: VisitNote[], appointments: NonNullable<PatientDetailPayload["appointments"]>) {
  const visits = new Map<string,{key:string; date:string; service?:string; notes:VisitNote[]}>();
  const appointmentsById = new Map(appointments.map(item=>[item.id,item]));
  for (const note of [...notes].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))) {
    const key = note.appointmentId ? `appointment-${note.appointmentId}` : `note-${note.id}`;
    const current = visits.get(key);
    if (current) {
      current.notes.push(note);
      continue;
    }
    const appointment = note.appointmentId ? appointmentsById.get(note.appointmentId) : undefined;
    visits.set(key,{key,date:appointment?.startsAt || note.createdAt,service:appointment?.serviceTitle,notes:[note]});
  }
  return [...visits.values()].sort((a,b)=>b.date.localeCompare(a.date));
}

type DesfechoTipo = "liberar" | "retorno" | "encaminhar";

interface SusMatch {
  code: string;
  formattedCode?: string;
  label: string;
  priceCents?: number;
}

export const PatientDrawer360: React.FC<{
  patientId: string | null;
  context: AdminContextResponse | null;
  onClose: () => void;
  onChanged: () => void;
  /** Aberta pela fila: o profissional esta atendendo esta consulta e finaliza por aqui. */
  atendimento?: { appointmentId: string; onFinished?: () => void } | null;
  /** Tela cheia (pagina do atendimento), em vez da gaveta por cima da lista. */
  asPage?: boolean;
  consultation?: boolean;
}> = ({ patientId, context, onClose, onChanged, atendimento = null, asPage = false, consultation = false }) => {
  const accesses = accessesOf(context?.clinics, context?.clinic?.id);
  const isGestao = accesses.includes("gestao");
  const canMoney = false;
  const canPlans = false;
  const canProblems = isGestao || accesses.includes("profissional");
  const myProfessionalId = context?.clinics?.find((c) => c.id === context?.clinic?.id)?.professionalId || "";
  const [data, setData] = useState<PatientDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<DrawerTab>("resumo");
  const requestTab = (next: DrawerTab) => { if (window.dispatchEvent(new Event("avalia:before-navigate", {cancelable:true}))) setTab(next); };
  const [desfecho, setDesfecho] = useState<{ open: boolean; tipo: DesfechoTipo; retornoDias: string; encaminhamento: string; recado: string; busy: boolean }>({
    open: false,
    tipo: "liberar",
    retornoDias: "30",
    encaminhamento: "",
    recado: "",
    busy: false,
  });
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  // Resumo editable form
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    cpf: "",
    birthDate: "",
    guardian1Name: "",
    guardian2Name: "",
    bloodType: "",
    allergies: "",
    medications: "",
    chiefComplaint: "",
    estimatedValueReais: "",
    notes: "",
  });

  // Nova Proposta
  const [propTitle, setPropTitle] = useState("");
  const [propNotes, setPropNotes] = useState("");
  const [propItems, setPropItems] = useState<Array<{ title: string; qty: number; unitReais: string }>>([
    { title: "", qty: 1, unitReais: "" },
  ]);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Impressão A4
  const [printDoc, setPrintDoc] = useState<{
    kind: "receita" | "atestado" | "guia" | "relatorio";
    note: NonNullable<PatientDetailPayload["notes"]>[number];
  } | null>(null);

  const loadPatient = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    try {
      const raw = (await api.admin.getPatient(patientId)) as unknown as PatientDetailPayload & {
        clinicalNotes?: PatientDetailPayload["notes"];
      };
      // O servidor devolve as evolucoes em "clinicalNotes".
      const res: PatientDetailPayload = { ...raw, notes: raw.notes || raw.clinicalNotes || [] };
      setData(res);
      const p = res.patient;
      setForm({
        name: p.name || "",
        phone: p.phone || "",
        email: p.email || "",
        cpf: p.cpf || "",
        birthDate: p.birthDate || "",
        guardian1Name: p.guardian1Name || "",
        guardian2Name: p.guardian2Name || "",
        bloodType: p.bloodType || "",
        allergies: p.allergies || "",
        medications: p.medications || "",
        chiefComplaint: p.chiefComplaint || "",
        estimatedValueReais: p.estimatedValueCents ? (p.estimatedValueCents / 100).toFixed(2) : "",
        notes: p.notes || "",
      });

    } catch (err) {
      setFeedback({
        kind: "err",
        msg: err instanceof Error ? err.message : "Erro ao carregar ficha do paciente.",
      });
    } finally {
      setLoading(false);
    }
  }, [patientId, context]);

  useEffect(() => {
    if (patientId) {
      setTab(canSeeClinical(accesses) ? (atendimento || consultation ? "prontuario" : "folha") : "resumo");
      setDesfecho((d) => ({ ...d, open: false, tipo: "liberar", recado: "", encaminhamento: "" }));
      setFeedback(null);
      loadPatient();
    }
  }, [patientId, loadPatient]);

  if (!patientId) return null;

  const patient = data?.patient;
  const hasRealAllergy =
    Boolean(patient?.allergies) &&
    !/^(nenhuma|nao|não|sem alergia|nada|n\/a)/i.test((patient?.allergies || "").trim());

  // LGPD: o paciente pode pedir os dados dele e pedir para sair do cadastro.
  const baixarDados = async () => {
    if (!patient) return;
    try {
      const dados = await api.admin.exportPatient(patient.id);
      const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `dados-${patient.name.normalize("NFD").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setFeedback({ kind: "ok", msg: "Arquivo baixado. Entregue ao paciente por um canal seguro." });
    } catch (err) {
      setFeedback({ kind: "err", msg: err instanceof Error ? err.message : "Não deu para gerar o arquivo." });
    }
  };

  const removerPaciente = async () => {
    if (!patient) return;
    const ok = window.confirm(
      `Remover ${patient.name} do cadastro?\n\nSe já foi atendido, a ficha é arquivada: some das listas e do CRM, e o prontuário fica guardado por 20 anos (lei). Se nunca foi atendido, os dados são apagados.`,
    );
    if (!ok) return;
    try {
      const r = await api.admin.deletePatient(patient.id);
      window.alert(r.message);
      onChanged();
      onClose();
    } catch (err) {
      setFeedback({ kind: "err", msg: err instanceof Error ? err.message : "Não deu para remover." });
    }
  };

  const handleStageChange = async (newStage: string) => {
    if (!patient) return;
    try {
      await api.admin.movePatientStage(patient.id, newStage);
      setFeedback({ kind: "ok", msg: "Etapa atualizada no funil." });
      await loadPatient();
      onChanged();
    } catch (err) {
      setFeedback({ kind: "err", msg: err instanceof Error ? err.message : "Erro ao mudar etapa." });
    }
  };

  const handleSaveResumo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return;
    try {
      const valCents = Math.round(
        (parseFloat(form.estimatedValueReais.replace(",", ".")) || 0) * 100,
      );
      const cadastro: Record<string, unknown> = {
        name: form.name,
        phone: form.phone,
        email: form.email,
        cpf: form.cpf,
        birthDate: form.birthDate,
        guardian1Name: form.guardian1Name,
        guardian2Name: form.guardian2Name,
      };
      if (canMoney) cadastro.estimatedValueCents = valCents;
      if (clinical) {
        Object.assign(cadastro, {
          bloodType: form.bloodType,
          allergies: form.allergies,
          medications: form.medications,
          chiefComplaint: form.chiefComplaint,
          notes: form.notes,
        });
      }
      await api.admin.updatePatient(patient.id, cadastro);
      setFeedback({ kind: "ok", msg: clinical ? "Ficha salva." : "Cadastro salvo." });
      await loadPatient();
      onChanged();
    } catch (err) {
      setFeedback({ kind: "err", msg: err instanceof Error ? err.message : "Erro ao salvar." });
    }
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return;
    const validItems = propItems
      .filter((it) => it.title.trim())
      .map((it) => ({
        title: it.title.trim(),
        qty: Math.max(1, Number(it.qty) || 1),
        unitCents: Math.round((parseFloat(it.unitReais.replace(",", ".")) || 0) * 100),
      }));
    if (!propTitle.trim() || validItems.length === 0) {
      setFeedback({ kind: "err", msg: "Informe o título e ao menos um item do plano." });
      return;
    }
    try {
      await api.admin.createProposal(patient.id, {
        title: propTitle.trim(),
        notes: propNotes.trim(),
        items: validItems,
      });
      setPropTitle("");
      setPropNotes("");
      setPropItems([{ title: "", qty: 1, unitReais: "" }]);
      setFeedback({ kind: "ok", msg: "Proposta criada com link Pix pronto." });
      await loadPatient();
      onChanged();
    } catch (err) {
      setFeedback({ kind: "err", msg: err instanceof Error ? err.message : "Erro ao criar proposta." });
    }
  };

  const copyProposalLink = (token: string) => {
    const url = `${window.location.origin}/p/${token}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedToken(token);
    window.setTimeout(() => setCopiedToken(null), 2000);
  };

  const finalizar = async () => {
    if (!atendimento) return;
    if (desfecho.tipo === "encaminhar" && !desfecho.encaminhamento.trim()) {
      setFeedback({ kind: "err", msg: "Diga para onde o paciente vai ser encaminhado." });
      return;
    }
    setDesfecho((d) => ({ ...d, busy: true }));
    try {
      await api.fila.finalizar(atendimento.appointmentId, {
        tipo: desfecho.tipo,
        retornoDias: desfecho.tipo === "retorno" ? Number(desfecho.retornoDias) || 30 : undefined,
        encaminhamento: desfecho.encaminhamento,
        recado: desfecho.recado,
      });
      atendimento.onFinished?.();
      onChanged();
      onClose();
    } catch (err) {
      setFeedback({ kind: "err", msg: err instanceof Error ? err.message : "Não deu para finalizar." });
      setDesfecho((d) => ({ ...d, busy: false }));
    }
  };

  const clinical = canSeeClinical(accesses) && !data?.redacted;
  const visits = clinical ? groupVisitNotes(data?.notes ?? [],data?.appointments ?? []) : [];

  const totalPaidCents = (data?.transactions || [])
    .filter((t) => t.type === "income" && t.status === "paid")
    .reduce((acc, t) => acc + t.amountCents, 0);

  return (
    <>
      <div
        className={asPage ? "p360-page" : "drawer-backdrop"}
        onMouseDown={(e) => {
          if (!asPage && e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className={`drawer drawer-360${asPage ? " is-page" : ""}`}
          role={asPage ? "region" : "dialog"}
          aria-modal={asPage ? undefined : true}
          aria-label={asPage ? "Atendimento" : "Ficha 360 do paciente"}
        >
          <div className="drawer-head">
            <div className="p360-head-stack">
              <div className="p360-head-top">
                <div className="p360-patient-identity">
                  <div className="p360-title-wrap">
                    <h2 className="p360-name">{patient?.name || "Carregando ficha…"}</h2>
                    <div className="p360-contact-line">
                      {patient?.phone && <span>{patient.phone}</span>}
                      {patient?.email && <span>{patient.email}</span>}
                      {patient?.cpf && <span>CPF {patient.cpf}</span>}
                    </div>
                  </div>
                </div>
                {asPage ? (
                  <button type="button" className="btn btn-secondary btn-sm p360-back" onClick={onClose}>
                    <ArrowLeft size={15} /> Voltar para pacientes
                  </button>
                ) : (
                  <button type="button" className="pulso-icon-btn" onClick={onClose} aria-label="Fechar ficha">
                    <X size={18} />
                  </button>
                )}
              </div>

              {patient && (
                <div className="p360-stage-row">
                  {isGestao && (
                    <>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={baixarDados} title="Cópia de tudo o que a clínica guarda deste paciente (LGPD)">
                        <Download size={14} />
                        Baixar dados
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={removerPaciente} title="O paciente pediu para sair do cadastro">
                        <Trash2 size={14} />
                        Remover
                      </button>
                    </>
                  )}

                  {isGestao && patient.whatsappUrl && (
                    <a
                      href={patient.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                    >
                      <MessageCircle size={14} />
                      WhatsApp
                    </a>
                  )}
                </div>
              )}

              {clinical && hasRealAllergy && (
                <div className="p360-allergy-banner" role="alert">
                  <AlertTriangle size={16} />
                  <span>
                    <strong>Alergia registrada:</strong> {patient?.allergies}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="p360-tabs" role="tablist" aria-label="Seções da ficha do paciente">
            {clinical && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "folha"}
                className={`p360-tab${tab === "folha" ? " is-active" : ""}`}
                onClick={() => requestTab("folha")}
              >
                <LayoutDashboard size={14} /> Folha de rosto
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={tab === "resumo"}
              className={`p360-tab${tab === "resumo" ? " is-active" : ""}`}
              onClick={() => requestTab("resumo")}
            >
              <IdCard size={14} /> Cadastro
            </button>
            {clinical && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "prontuario"}
                className={`p360-tab${tab === "prontuario" ? " is-active" : ""}`}
                onClick={() => requestTab("prontuario")}
              >
                <Stethoscope size={14} /> Prontuário
              </button>
            )}
            {clinical && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "historico"}
                className={`p360-tab${tab === "historico" ? " is-active" : ""}`}
                onClick={() => requestTab("historico")}
              >
                <History size={14} /> Histórico
                {visits.length > 0 && <span className="p360-tab-count">{visits.length}</span>}
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={tab === "exames"}
              className={`p360-tab${tab === "exames" ? " is-active" : ""}`}
              onClick={() => requestTab("exames")}
            >
              <FlaskConical size={14} /> Exames
            </button>
            {clinical && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "anexos"}
                className={`p360-tab${tab === "anexos" ? " is-active" : ""}`}
                onClick={() => requestTab("anexos")}
              >
                <Paperclip size={14} /> Anexos
              </button>
            )}
            {canPlans && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "propostas"}
              className={`p360-tab${tab === "propostas" ? " is-active" : ""}`}
              onClick={() => requestTab("propostas")}
            >
              <FileText size={14} /> Planos ({data?.proposals?.length || 0})
            </button>
            )}
            {canMoney && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "financeiro"}
              className={`p360-tab${tab === "financeiro" ? " is-active" : ""}`}
              onClick={() => requestTab("financeiro")}
            >
              <Wallet size={14} /> Financeiro
            </button>
            )}
          </div>

          <div className="drawer-body">
            {feedback && (
              <div className={feedback.kind === "ok" ? "p360-feedback-ok" : "p360-feedback-err"}>
                {feedback.msg}
              </div>
            )}

            {loading && !data ? (
              <div style={{ padding: 24, color: "var(--tinta-2)" }}>Carregando histórico 360°...</div>
            ) : (
              <>
                {canMoney && (
                <div className="p360-kpi-strip">
                  <div className="p360-kpi-cell">
                    <span className="p360-kpi-label">Valor em Jogo</span>
                    <span className="p360-kpi-val mono">
                      {formatCurrency(patient?.estimatedValueCents || 0)}
                    </span>
                  </div>
                  <div className="p360-kpi-cell">
                    <span className="p360-kpi-label">Já Pago</span>
                    <span className="p360-kpi-val mono">{formatCurrency(totalPaidCents)}</span>
                  </div>
                  <div className="p360-kpi-cell">
                    <span className="p360-kpi-label">Consultas</span>
                    <span className="p360-kpi-val mono">{data?.appointments?.length || 0}</span>
                  </div>
                </div>
                )}

                {tab === "folha" && clinical && patient && (
                  <FolhaDeRosto
                    patientId={patient.id}
                    allergies={patient.allergies}
                    medications={patient.medications}
                    bloodType={patient.bloodType}
                    notes={data?.notes || []}
                    onOpenTab={(t) => setTab(t)}
                    canEditProblems={canProblems}
                  />
                )}

                {tab === "exames" && patient && (
                  <ExamesPanel patientId={patient.id} accesses={accesses} appointmentId={atendimento?.appointmentId} />
                )}

                {tab === "anexos" && patient && clinical && (
                  <AnexosPanel patientId={patient.id} appointmentId={atendimento?.appointmentId} canDeleteAll={isGestao} />
                )}

                {tab === "resumo" && (
                  <form className="p360-section" onSubmit={handleSaveResumo}>
                    <div className="p360-section-head">
                      <h3 className="p360-section-title">{clinical ? "Cadastro e dados clínicos" : "Cadastro do paciente"}</h3>
                      <button type="submit" className="btn btn-primary btn-sm">
                        <Save size={14} /> Salvar ficha
                      </button>
                    </div>
                    <div className="p360-form-grid">
                      <div>
                        <label className="field-label">Nome completo</label>
                        <input
                          className="input"
                          value={form.name}
                          onChange={(e) => setForm({ ...form, name: e.target.value })}
                          required
                        />
                      </div>
                      <div>
                        <label className="field-label">Telefone / WhatsApp</label>
                        <input
                          className="input mono"
                          value={form.phone}
                          onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        />
                      </div>
                      {(["guardian1Name", "guardian2Name"] as const).map((key, index) => (
                        <label className="field-label" key={key}>
                          Responsável {index + 1}
                          <input
                            className="input"
                            maxLength={140}
                            value={form[key]}
                            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                          />
                        </label>
                      ))}
                      <div>
                        <label className="field-label">E-mail</label>
                        <input
                          className="input"
                          value={form.email}
                          onChange={(e) => setForm({ ...form, email: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="field-label">CPF</label>
                        <input
                          className="input mono"
                          value={form.cpf}
                          onChange={(e) => setForm({ ...form, cpf: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="field-label">Nascimento</label>
                        <input
                          type="date"
                          className="input"
                          value={form.birthDate}
                          onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                        />
                      </div>
                      {canMoney && (
                      <div>
                        <label className="field-label">Valor estimado (R$)</label>
                        <input
                          className="input mono"
                          value={form.estimatedValueReais}
                          onChange={(e) => setForm({ ...form, estimatedValueReais: e.target.value })}
                        />
                      </div>
                      )}
                      {clinical && (
                      <>
                      <div className="p360-span-2">
                        <label className="field-label">Alergias (destaque vermelho no topo)</label>
                        <input
                          className="input"
                          value={form.allergies}
                          onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                          placeholder="Ex: Dipirona, Penicilina ou Nenhuma conhecida"
                        />
                      </div>
                      <div className="p360-span-2">
                        <label className="field-label">Medicamentos em uso</label>
                        <input
                          className="input"
                          value={form.medications}
                          onChange={(e) => setForm({ ...form, medications: e.target.value })}
                        />
                      </div>
                      <div className="p360-span-2">
                        <label className="field-label">Queixa principal</label>
                        <textarea
                          className="textarea"
                          rows={2}
                          value={form.chiefComplaint}
                          onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })}
                        />
                      </div>
                      </>
                      )}
                    </div>

                    {!clinical && (
                      <p className="ex-privacy">
                        Alergias, queixa e prontuário ficam com a equipe clínica. A recepção cuida do cadastro.
                      </p>
                    )}

                  </form>
                )}

                {tab === "prontuario" && clinical && (
                  <div className="p360-section">
                    <section className="p360-section p360-problemas">
                      <div className="p360-section-head">
                        <h3 className="p360-section-title">Problemas do paciente</h3>
                        <span className="p360-hint">Marque “Resolvido” quando a queixa acabar. O histórico fica guardado.</span>
                      </div>
                      {patient && <ProblemasPanel patientId={patient.id} canEdit={canProblems} refreshKey={data?.notes?.length || 0} />}
                    </section>
                    <ConsultationEditor patientId={patientId!} context={context!} onSaved={() => { void loadPatient(); onChanged(); }} />
                  </div>
                )}

                {tab === "historico" && clinical && (
                  <section className="p360-section p360-history" aria-labelledby="p360-history-title">
                    <h3 id="p360-history-title" className="p360-section-title">Histórico de atendimentos</h3>
                    {!visits.length && <p className="p360-visit-caption">Nenhum atendimento registrado neste prontuário.</p>}
                    {visits.map(visit=>{
                      const first = visit.notes[0];
                      return <details key={visit.key} name={`historico-${patientId}`} className="p360-visit">
                        <summary>
                          <span className="p360-visit-icon" aria-hidden="true"><Calendar size={18}/></span>
                          <span className="p360-visit-heading">
                            <strong>{formatDateBr(visit.date)} · {visit.service || "Atendimento"}</strong>
                            <span>{first.professionalName || "Profissional não informado"}{visit.notes.length>1 ? ` · ${visit.notes.length} registros` : ""}</span>
                          </span>
                          <ChevronDown className="p360-visit-chevron" size={18} aria-hidden="true"/>
                        </summary>
                        {visit.notes.map(n=>(
                          <div key={n.id} className="p360-visit-note">
                            <div className="p360-row-top">
                              <strong>
                                {n.title || "Registro clínico"}
                              </strong>
                              <div className="p360-inline-actions">
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setPrintDoc({ kind: "relatorio", note: n })}
                                >
                                  <Printer size={13} /> Relatório
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setPrintDoc({ kind: "receita", note: n })}
                                >
                                  Receita
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setPrintDoc({ kind: "atestado", note: n })}
                                >
                                  Atestado
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setPrintDoc({ kind: "guia", note: n })}
                                >
                                  Guia
                                </button>
                              </div>
                            </div>
                            {(n.cidCode || n.sigtapCode) && (
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                                {n.cidCode && (
                                  <span className="badge badge-info mono">
                                    CID {n.cidCode} {n.cidLabel ? `· ${n.cidLabel}` : ""}
                                  </span>
                                )}
                                {n.sigtapCode && (
                                  <span className="badge badge-neutral mono">
                                    SIGTAP {n.sigtapCode} {n.sigtapLabel ? `· ${n.sigtapLabel}` : ""}
                                  </span>
                                )}
                              </div>
                            )}
                            {(n.bodyMarks || []).length > 0 && (
                              <div className="p360-mark-chips">
                                {(n.bodyMarks || []).map((m, i) => (
                                  <span key={i} className={`p360-mark-chip k-${m.kind}`}>
                                    {bodyMarkSummary(m)}
                                  </span>
                                ))}
                              </div>
                            )}
                            {n.professionalName && <p className="p360-visit-caption">{n.professionalName}</p>}
                            <div className="p360-soap-block">
                              {([
                                ["subjective", "Anamnese e antecedentes"],
                                ["objective", "Exame e observações"],
                                ["assessment", "Avaliação e hipóteses"],
                                ["plan", "Conduta e próximos passos"],
                              ] as const).map(([key,label])=>(n[key] || n.richContent?.[key]) &&
                                <div className="p360-soap-line" key={key}>
                                  <strong>{label}</strong>
                                  <RichContent html={n.richContent?.[key]} text={n[key]}/>
                                </div>
                              )}
                              {n.content && !n.subjective && !n.objective && !n.assessment && !n.plan &&
                                !Object.values(n.richContent ?? {}).some(Boolean) &&
                                <div className="p360-soap-line"><strong>Registro</strong><RichContent text={n.content}/></div>}
                              {!!n.prescription?.length && (
                                <div className="p360-soap-line">
                                  <strong>Prescrição</strong>
                                  <ul>{n.prescription.map((item,index)=><li key={index}>
                                    {[item.drug || item.medication,item.dosage,item.instructions].filter(Boolean).join(" · ")}
                                  </li>)}</ul>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </details>;
                    })}
                  </section>
                )}

                {tab === "propostas" && canPlans && (
                  <div className="p360-section">
                    <form onSubmit={handleCreateProposal} className="p360-section">
                      <div className="p360-section-head">
                        <h3 className="p360-section-title">Novo Plano / Orçamento com Pix</h3>
                        <button type="submit" className="btn btn-primary btn-sm">
                          <Plus size={14} /> Gerar proposta
                        </button>
                      </div>
                      <div className="p360-form-grid">
                        <div className="p360-span-2">
                          <label className="field-label">Título do plano</label>
                          <input
                            className="input"
                            placeholder="Ex: Protocolo Longevidade 90 dias"
                            value={propTitle}
                            onChange={(e) => setPropTitle(e.target.value)}
                          />
                        </div>
                      </div>
                      {propItems.map((it, idx) => (
                        <div key={idx} className="p360-prop-item-row">
                          <input
                            className="input"
                            placeholder="Procedimento / etapa"
                            value={it.title}
                            onChange={(e) => {
                              const next = [...propItems];
                              next[idx] = { ...it, title: e.target.value };
                              setPropItems(next);
                            }}
                          />
                          <input
                            type="number"
                            min={1}
                            className="input mono"
                            value={it.qty}
                            onChange={(e) => {
                              const next = [...propItems];
                              next[idx] = { ...it, qty: Number(e.target.value) || 1 };
                              setPropItems(next);
                            }}
                          />
                          <input
                            className="input mono"
                            placeholder="Valor R$"
                            value={it.unitReais}
                            onChange={(e) => {
                              const next = [...propItems];
                              next[idx] = { ...it, unitReais: e.target.value };
                              setPropItems(next);
                            }}
                          />
                          {propItems.length > 1 && (
                            <button
                              type="button"
                              className="pulso-icon-btn"
                              onClick={() => setPropItems(propItems.filter((_, i) => i !== idx))}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ alignSelf: "flex-start" }}
                        onClick={() =>
                          setPropItems([...propItems, { title: "", qty: 1, unitReais: "" }])
                        }
                      >
                        <Plus size={13} /> Adicionar item
                      </button>
                    </form>

                    <div className="p360-list" style={{ marginTop: 16 }}>
                      {(data?.proposals || []).length === 0 ? (
                        <div style={{ color: "var(--tinta-2)", padding: 12 }}>
                          Nenhum orçamento enviado para este paciente.
                        </div>
                      ) : (
                        (data?.proposals || []).map((pr) => (
                          <div key={pr.id} className="p360-list-row">
                            <div className="p360-row-top">
                              <div>
                                <strong>{pr.title}</strong>
                                <div style={{ fontSize: 12, color: "var(--tinta-2)" }}>
                                  {formatDateBr(pr.createdAt)} ·{" "}
                                  <span className="mono">{formatCurrency(pr.totalCents)}</span>
                                </div>
                              </div>
                              <div className="p360-inline-actions">
                                <span className="badge badge-neutral">{pr.status}</span>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => copyProposalLink(pr.token)}
                                >
                                  {copiedToken === pr.token ? <Check size={13} /> : <Copy size={13} />}
                                  {copiedToken === pr.token ? "Copiado" : "Link /p/"}
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {tab === "financeiro" && canMoney && (
                  <div className="p360-section">
                    <h3 className="p360-section-title">Agendamentos ({data?.appointments?.length || 0})</h3>
                    <div className="p360-list">
                      {(data?.appointments || []).map((a) => (
                        <div key={a.id} className="p360-list-row">
                          <div className="p360-row-top">
                            <span>
                              <Calendar size={13} style={{ verticalAlign: "middle", marginRight: 6 }} />
                              <strong>{a.serviceTitle || "Consulta"}</strong> · {formatDateBr(a.startsAt)}
                            </span>
                            <span className="badge badge-neutral">{a.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <h3 className="p360-section-title" style={{ marginTop: 16 }}>
                      Transações ({data?.transactions?.length || 0})
                    </h3>
                    <div className="p360-list">
                      {(data?.transactions || []).map((tx) => (
                        <div key={tx.id} className="p360-list-row">
                          <div className="p360-row-top">
                            <div>
                              <strong>{tx.description}</strong>
                              <div style={{ fontSize: 12, color: "var(--tinta-2)" }}>
                                {tx.method || "pix"} · {tx.dueDate ? formatDateBr(tx.dueDate) : "—"}
                              </div>
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <div className="mono" style={{ fontWeight: 700 }}>
                                {formatCurrency(tx.amountCents)}
                              </div>
                              <span
                                className={`badge ${tx.status === "paid" ? "badge-ok" : "badge-warn"}`}
                              >
                                {tx.status === "paid" ? "Pago" : "Pendente"}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {atendimento && clinical && (
            <div className={`p360-atend${desfecho.open ? " is-open" : ""}`}>
              {!desfecho.open ? (
                <div className="p360-atend-bar">
                  <span className="p360-atend-live" aria-hidden="true" />
                  <span className="p360-atend-text">
                    <strong>Em atendimento</strong>
                    <span>Registre a evolução e finalize quando terminar.</span>
                  </span>
                  {(data?.notes || []).length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setPrintDoc({ kind: "relatorio", note: (data?.notes || [])[0] })}
                      title="Relatório da última evolução, para imprimir ou salvar em PDF"
                    >
                      <Printer size={16} /> Relatório
                    </button>
                  )}
                  <button type="button" className="btn btn-primary" onClick={() => setDesfecho((d) => ({ ...d, open: true }))}>
                    <Check size={16} /> Finalizar atendimento
                  </button>
                </div>
              ) : (
                <div className="p360-desfecho">
                  <div className="p360-desfecho-head">
                    <strong>Desfecho</strong>
                    <span>O que a recepção faz depois</span>
                  </div>
                  <div className="p360-desfecho-opts" role="radiogroup" aria-label="Desfecho do atendimento">
                    {(
                      [
                        ["liberar", "Liberar", "Atendimento concluído"],
                        ["retorno", "Retorno", "A recepção agenda"],
                        ["encaminhar", "Encaminhar", "Outro serviço"],
                      ] as Array<[DesfechoTipo, string, string]>
                    ).map(([k, label, hint]) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={desfecho.tipo === k}
                        className={`p360-desfecho-opt${desfecho.tipo === k ? " is-on" : ""}`}
                        onClick={() => setDesfecho((d) => ({ ...d, tipo: k }))}
                      >
                        <strong>{label}</strong>
                        <span>{hint}</span>
                      </button>
                    ))}
                  </div>
                  {desfecho.tipo === "retorno" && (
                    <div className="p360-desfecho-row">
                      <label className="field-label" htmlFor="ret-dias">
                        Retorno em
                      </label>
                      <div className="p360-ret-chips">
                        {["7", "15", "30", "60", "90", "180"].map((d) => (
                          <button
                            key={d}
                            type="button"
                            className={`ex-chip${desfecho.retornoDias === d ? " is-on" : ""}`}
                            onClick={() => setDesfecho((x) => ({ ...x, retornoDias: d }))}
                          >
                            {d} dias
                          </button>
                        ))}
                        <input
                          id="ret-dias"
                          className="input mono p360-ret-input"
                          inputMode="numeric"
                          value={desfecho.retornoDias}
                          onChange={(e) => setDesfecho((x) => ({ ...x, retornoDias: e.target.value.replace(/\D/g, "").slice(0, 3) }))}
                          aria-label="Dias até o retorno"
                        />
                      </div>
                    </div>
                  )}
                  {desfecho.tipo === "encaminhar" && (
                    <div className="p360-desfecho-row">
                      <label className="field-label" htmlFor="encaminha">
                        Encaminhar para
                      </label>
                      <input
                        id="encaminha"
                        className="input"
                        value={desfecho.encaminhamento}
                        onChange={(e) => setDesfecho((x) => ({ ...x, encaminhamento: e.target.value }))}
                        placeholder="Ex: Cardiologia, UPA, fisioterapia"
                      />
                    </div>
                  )}
                  <div className="p360-desfecho-row">
                    <label className="field-label" htmlFor="recado-rec">
                      Recado para a recepção (sem dado clínico)
                    </label>
                    <input
                      id="recado-rec"
                      className="input"
                      value={desfecho.recado}
                      onChange={(e) => setDesfecho((x) => ({ ...x, recado: e.target.value }))}
                      placeholder="Ex: trazer os exames no retorno"
                    />
                  </div>
                  <div className="p360-desfecho-foot">
                    <button type="button" className="btn btn-ghost" onClick={() => setDesfecho((d) => ({ ...d, open: false }))}>
                      Voltar
                    </button>
                    <button type="button" className="btn btn-primary" disabled={desfecho.busy} onClick={() => void finalizar()}>
                      <Check size={16} /> {desfecho.busy ? "Finalizando…" : "Finalizar e avisar a recepção"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {printDoc && patient && (
        <DocumentoClinico
          kind={printDoc.kind}
          note={printDoc.note}
          clinic={data?.clinic}
          patient={{ name: patient.name, cpf: patient.cpf, birthDate: patient.birthDate, phone: patient.phone }}
          onClose={() => setPrintDoc(null)}
        />
      )}
    </>
  );
};

