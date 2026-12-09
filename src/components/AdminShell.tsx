import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ClipboardList,
  Activity,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  HeartHandshake,
  Kanban,
  Landmark,
  LogOut,
  Menu,
  MessageCircle,
  Contact,
  ListOrdered,
  Moon,
  Palette,
  Settings,
  BookOpenCheck,
  UserCog,
  Radar,
  Search,
  Sun,
  Tv,
  Wallet,
  X,
  Stethoscope,
  BarChart3,
  FileSignature,
  Sparkles,
} from "lucide-react";
import { api, type AuthUser, type ClinicBrief } from "../lib/api";
import { SPACES, type Access } from "../lib/spaces";
import { adminPathFor, navigate, type AdminSection } from "../lib/router";
import { AvaliaLogo } from "./AvaliaLogo";

export interface AdminShellBadges {
  riskCount?: number;
  susChangesCount?: number;
}

interface AdminShellProps {
  section: AdminSection;
  user: AuthUser;
  clinic: ClinicBrief | null;
  professionalName?: string;
  clinics: ClinicBrief[];
  theme: "light" | "dark";
  badges?: AdminShellBadges;
  onSelectClinic: (clinicId: string) => void;
  onToggleTheme: () => void;
  onLogout: () => void;
  /** Espaco de trabalho atual (Recepcao, Enfermagem, Consultorio, Gestao) e os acessos da pessoa. */
  space: Access;
  accesses: Access[];
  onSpaceChange: (space: Access) => void;
  children: React.ReactNode;
}

interface NavDef {
  id: AdminSection;
  label: string;
  shortDesc: string;
  group: "operacao" | "pacientes" | "faturamento" | "crescimento" | "sistema";
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}

const ALL_NAV_ITEMS: NavDef[] = [
 { id: "dashboard", label: "Início", shortDesc: "Avaliações, pendências e calendário", group: "operacao", icon: ClipboardList },
 { id: "pacientes", label: "Pacientes", shortDesc: "Cadastro e prontuário", group: "pacientes", icon: Contact },
 { id: "atendimentos", label: "Consultas", shortDesc: "Iniciar ou continuar um atendimento", group: "operacao", icon: Stethoscope },
 { id: "configuracoes", label: "Equipe e acessos", shortDesc: "Profissionais e permissões", group: "sistema", icon: Settings },
 { id: "preferencias", label: "Configurações", shortDesc: "Aparência dos relatórios", group: "sistema", icon: Settings },
 { id: "perfil", label: "Meu perfil", shortDesc: "Dados profissionais", group: "sistema", icon: UserCog },
];

const GROUP_LABELS: Record<NavDef["group"], string> = {
  operacao: "Operação",
  pacientes: "Pacientes",
  faturamento: "Caixa & SUS",
  crescimento: "Crescimento",
  sistema: "Sistema",
};

const MINI_STORAGE_KEY = "pulso_sidebar_mini";

type CmdHit = { id: string; group: string; label: string; sub: string; run: () => void };

// Rótulos de apresentação para as duas clínicas herdadas da demonstração.
function exampleClinicLabel(id?: string): string | undefined {
  if (id === "cli_helena") return "Ambiente de avaliação";
  if (id === "cli_odontoprime") return "Ambiente de avaliação 2";
  return undefined;
}

function getInitials(name: string): string {
  const parts = String(name || "P")
    .replace(/^(Dra?\.|Clínica)\s+/i, "")
    .trim()
    .split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const AdminShell: React.FC<AdminShellProps> = ({
  section,
  user,
  clinic,
  professionalName,
  clinics,
  theme,
  badges,
  onSelectClinic,
  onToggleTheme,
  onLogout,
  space,
  accesses,
  onSpaceChange,
  children,
}) => {
  const spaceDef = SPACES[space] || SPACES.gestao;
  // Telão é coisa da recepção e da gestão; quem atende não precisa do botão.
  const tvOk = space === "gestao" || space === "recepcao";
  const quemAtende = space === "profissional" || space === "enfermagem";
  // Fora da gestao, o menu segue a ordem do espaco (o que a equipe mais usa vem primeiro).
  const NAV_ITEMS = (
    space === "gestao"
      ? ALL_NAV_ITEMS.filter((i) => spaceDef.sections.includes(i.id))
      : spaceDef.sections.map((id) => ALL_NAV_ITEMS.find((i) => i.id === id)).filter((i): i is NavDef => Boolean(i))
  ).map((i) => (quemAtende && i.id === "agenda" ? { ...i, label: space === "profissional" ? "Minha agenda" : "Agenda do dia" } : i));
  const [mini, setMini] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(MINI_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [cmdIndex, setCmdIndex] = useState(0);
  const cmdInputRef = useRef<HTMLInputElement | null>(null);
  const [remoteHits, setRemoteHits] = useState<CmdHit[]>([]);

  const toggleMini = () => {
    setMini((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MINI_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((open) => !open);
        setCmdQuery("");
        setCmdIndex(0);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (cmdOpen) {
      window.setTimeout(() => cmdInputRef.current?.focus(), 20);
    }
  }, [cmdOpen]);

  const exampleLabel = exampleClinicLabel(clinic?.id);
  const clinicLabel = exampleLabel || clinic?.name || "Clínica";
  const accountName = user.id === "usr_admin" && user.name === "Dra. Helena Vilar"
    ? "Conta de demonstração"
    : user.name;
  const identityName = exampleLabel ? clinicLabel : (professionalName || clinicLabel);
  const identitySubtitle = exampleLabel ? "Ambiente de testes"
    : professionalName ? clinic?.name : (clinic?.specialty || user.email);
  const clinicLogo = exampleLabel ? undefined : clinic?.logoUrl;
  const activeNav = NAV_ITEMS.find((item) => item.id === section) || NAV_ITEMS[0];

  // Busca de verdade: pacientes e, para quem atende, CID e procedimento SUS.
  useEffect(() => {
    const q = cmdQuery.trim();
    if (!cmdOpen || q.length < 2) {
      setRemoteHits([]);
      return;
    }
    let alive = true;
    const t = window.setTimeout(async () => {
      const hits: CmdHit[] = [];
      try {
        const r = (await api.admin.listPatients({ q, limit: 8 })) as { patients?: Array<{ id: string; name: string; phone?: string; birthDate?: string }> };
        const ql = q.toLowerCase();
        for (const p of (r.patients || []).filter((p) => p.name.toLowerCase().includes(ql) || String(p.phone || "").includes(q)).slice(0, 6)) {
          hits.push({
            id: `pat-${p.id}`,
            group: "Paciente",
            label: p.name,
            sub: p.birthDate ? `Nascimento ${p.birthDate.split("-").reverse().join("/")}` : "Abrir ficha",
            run: () => navigate(`/admin/pacientes/${encodeURIComponent(p.id)}`),
          });
        }
      } catch {
        /* sem acesso ou sem rede */
      }
      if (alive) setRemoteHits(hits);
    }, 220);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [cmdQuery, cmdOpen, space]);

  const commandActions = useMemo(() => {
    const list: Array<{
      id: string;
      group: string;
      label: string;
      sub: string;
      run: () => void;
    }> = [];

    for (const item of NAV_ITEMS) {
      list.push({
        id: `nav-${item.id}`,
        group: "Tela",
        label: item.label,
        sub: item.shortDesc,
        run: () => navigate(adminPathFor(item.id)),
      });
    }

    for (const c of clinics) {
      list.push({
        id: `clinic-${c.id}`,
        group: "Clínica",
        label: exampleClinicLabel(c.id) || c.name,
        sub: exampleClinicLabel(c.id) ? "Ambiente de testes" : `${c.specialty}${c.city ? ` · ${c.city}` : ""}`,
        run: () => onSelectClinic(c.id),
      });
    }

    list.push({
      id: "toggle-theme",
      group: "Ação",
      label: theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro",
      sub: "Alterna superfície clara e escura",
      run: () => onToggleTheme(),
    });

    const q = cmdQuery.trim().toLowerCase();
    if (!q) return list;
    return [
      ...list.filter(
        (a) =>
          a.label.toLowerCase().includes(q) ||
          a.sub.toLowerCase().includes(q) ||
          a.group.toLowerCase().includes(q),
      ),
      ...remoteHits,
    ];
  }, [clinics, cmdQuery, onSelectClinic, onToggleTheme, theme, space, remoteHits]);

  useEffect(() => {
    setCmdIndex(0);
  }, [cmdQuery]);

  const handleCmdKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCmdIndex((i) => Math.min(commandActions.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCmdIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && commandActions[cmdIndex]) {
      e.preventDefault();
      commandActions[cmdIndex].run();
      setCmdOpen(false);
    }
  };

  const renderBadge = (id: AdminSection) => {
    if (id === "radar" && badges?.riskCount && badges.riskCount > 0) {
      return <span className="fx-nav-badge">{badges.riskCount}</span>;
    }
    if (id === "sus" && badges?.susChangesCount && badges.susChangesCount > 0) {
      return <span className="fx-nav-badge">{badges.susChangesCount}</span>;
    }
    return null;
  };

  const groups = (["operacao", "pacientes", "faturamento", "crescimento", "sistema"] as NavDef["group"][]).filter((g) => NAV_ITEMS.some((i) => i.group === g));

  return (
    <div className={`pulso-shell fx-shell${mini ? " is-mini" : ""}`}>
      {mobileOpen && (
        <button
          type="button"
          className="pulso-mobile-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-label="Fechar menu lateral"
        />
      )}

      {/* ================= SIDEBAR ESCURA (ESTILO FLUX + MEDIX) ================= */}
      <div className={`pulso-sidebar-wrap fx-sidebar-wrap${mobileOpen ? " is-mobile-open" : ""}`}>
        <aside className="pulso-sidebar fx-sidebar" aria-label="Navegação principal">
          <div className="fx-brand-row">
            <button
              type="button"
              className="fx-brand-btn"
              onClick={() => {
                navigate(adminPathFor("dashboard"));
                setMobileOpen(false);
              }}
              title="AvalIA — Atendimento"
              aria-label="AvalIA — Atendimento"
            >
              <span className="fx-brand-mark" aria-hidden="true">
                <AvaliaLogo size={18} />
              </span>
              {!mini && <img className="fx-brand-wordmark" src="/avalia-wordmark.webp" alt="" draggable={false} />}
            </button>
            <button
              type="button"
              className="px-icon-btn px-collapse"
              onClick={toggleMini}
              aria-label={mini ? "Expandir menu lateral" : "Recolher menu lateral"}
              title={mini ? "Expandir menu" : "Recolher menu"}
            >
              {mini ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
          </div>

          <label className="px-clinic" title={clinicLabel}>
            <span className={`px-clinic-avatar${clinicLogo ? " has-logo" : ""}`} aria-hidden="true">
              {clinicLogo ? <img src={clinicLogo} alt="" /> : getInitials(identityName)}
            </span>
            {!mini && (
              <span className="px-clinic-meta">
                <span className="px-clinic-name">{identityName}</span>
                <span className="px-clinic-sub">{identitySubtitle}</span>
              </span>
            )}
            {!mini && clinics.length > 1 && <ChevronDown size={15} className="px-clinic-chev" aria-hidden="true" />}
            <select
              className="px-clinic-select"
              aria-label="Selecionar clínica ativa"
              value={clinic?.id || ""}
              onChange={(e) => onSelectClinic(e.target.value)}
              disabled={clinics.length < 2}
            >
              {clinics.map((c) => (
                <option key={c.id} value={c.id}>
                  {exampleClinicLabel(c.id) || c.name}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="px-search"
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery("");
              setMobileOpen(false);
            }}
            aria-label="Busca rápida (Ctrl+K)"
            title="Busca rápida (Ctrl+K)"
          >
            <Search size={15} strokeWidth={2} />
            {!mini && (
              <>
                <span className="px-search-text">Buscar</span>
                <kbd className="px-kbd">⌘K</kbd>
              </>
            )}
          </button>

          {accesses.length > 1 && (
            <div className={`px-spaces${mini ? " is-mini" : ""}`} role="radiogroup" aria-label="Espaço de trabalho">
              {accesses.map((a) => {
                const def = SPACES[a];
                const on = a === space;
                return (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`px-space c-${def.color}${on ? " is-on" : ""}`}
                    title={`${def.label}: ${def.hint}`}
                    onClick={() => {
                      onSpaceChange(a);
                      setMobileOpen(false);
                    }}
                  >
                    <span className="px-space-dot" aria-hidden="true" />
                    {!mini && <span>{def.label}</span>}
                  </button>
                );
              })}
            </div>
          )}
          {accesses.length === 1 && !mini && (
            <div className={`px-space-tag c-${spaceDef.color}`}>
              <span className="px-space-dot" aria-hidden="true" />
              {spaceDef.label}
            </div>
          )}
          {!mini && (
            <div className="px-user" title={user.email}>
              {user.avatarUrl ? <img className="px-user-photo" src={user.avatarUrl} alt="" /> : null}
              <span>
                Entrou como <strong>{accountName}</strong>
              </span>
            </div>
          )}

          <nav className="fx-nav" aria-label="Módulos do painel">
            {groups.map((grp) => (
              <div key={grp} className="fx-nav-group">
                {!mini && space === "gestao" && <div className="fx-nav-group-label">{GROUP_LABELS[grp]}</div>}
                {NAV_ITEMS.filter((i) => i.group === grp).map((item) => {
                  const Icon = item.icon;
                  const active = item.id === section;
                  return (
                    <a
                      key={item.id}
                      href={adminPathFor(item.id)}
                      className={`fx-nav-item${active ? " is-active" : ""}`}
                      aria-current={active ? "page" : undefined}
                      title={mini ? item.label : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(adminPathFor(item.id));
                        setMobileOpen(false);
                      }}
                    >
                      <span className="fx-nav-icon" aria-hidden="true">
                        <Icon size={18} strokeWidth={active ? 2.1 : 1.75} />
                      </span>
                      {!mini && <span className="fx-nav-label">{item.label}</span>}
                      {!mini && renderBadge(item.id)}
                    </a>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="px-foot">
            <button
              type="button"
              className="px-icon-btn"
              onClick={onToggleTheme}
              title={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
              aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
            >
              {theme === "dark" ? <Sun size={16} strokeWidth={1.9} /> : <Moon size={16} strokeWidth={1.9} />}
            </button>
            <button type="button" className="px-icon-btn" onClick={onLogout} title="Sair do painel" aria-label="Sair do painel">
              <LogOut size={16} strokeWidth={1.9} />
            </button>
          </div>
        </aside>
      </div>

      {/* ================= CANVAS PRINCIPAL ================= */}
      <div className="fx-content-col">
        <header className="px-mobile-bar">
          <button type="button" className="px-icon-btn" onClick={() => setMobileOpen(true)} aria-label="Abrir navegação">
            <Menu size={18} strokeWidth={1.9} />
          </button>
          <span className="px-mobile-title">
            <span className="fx-brand-mark" aria-hidden="true">
              <AvaliaLogo size={15} />
            </span>
            {activeNav.label}
          </span>
          <button
            type="button"
            className="px-icon-btn"
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery("");
            }}
            aria-label="Busca rápida"
          >
            <Search size={17} strokeWidth={1.9} />
          </button>
        </header>

        <main className="pulso-main fx-main">
          <div className="pulso-main-inner fx-main-inner">{children}</div>
        </main>
      </div>

      {/* ================= COMMAND PALETTE (CTRL+K) ================= */}
      {cmdOpen && (
        <div
          className="cmd-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Busca rápida e comandos"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCmdOpen(false);
          }}
        >
          <div className="cmd-dialog">
            <div className="cmd-search-bar">
              <Search size={18} strokeWidth={1.9} />
              <input
                ref={cmdInputRef}
                className="cmd-input"
                type="text"
                placeholder={space === "gestao" ? "Paciente, tela, clínica ou ação..." : space === "recepcao" ? "Paciente ou tela..." : "Paciente, CID, procedimento SUS ou tela..."}
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                onKeyDown={handleCmdKeyDown}
              />
              <button
                type="button"
                className="pulso-icon-btn"
                onClick={() => setCmdOpen(false)}
                aria-label="Fechar busca rápida"
              >
                <X size={16} strokeWidth={1.8} />
              </button>
            </div>

            <div className="cmd-list" role="listbox">
              {commandActions.length === 0 ? (
                <div style={{ padding: "24px 16px", color: "var(--tinta-2)" }}>
                  Nada encontrado para "{cmdQuery}".
                </div>
              ) : (
                commandActions.map((act, idx) => (
                  <button
                    key={act.id}
                    type="button"
                    role="option"
                    aria-selected={idx === cmdIndex}
                    className={`cmd-item${idx === cmdIndex ? " is-selected" : ""}`}
                    onMouseEnter={() => setCmdIndex(idx)}
                    onClick={() => {
                      act.run();
                      setCmdOpen(false);
                    }}
                  >
                    <span className="cmd-item-left">
                      <span style={{ display: "flex", flexDirection: "column" }}>
                        <strong>{act.label}</strong>
                        <span className="cmd-item-sub">{act.sub}</span>
                      </span>
                    </span>
                    <span className="badge badge-neutro">{act.group}</span>
                  </button>
                ))
              )}
            </div>

            <div className="cmd-footer">
              <span>Use ↑ ↓ para navegar e Enter para abrir</span>
              <span className="mono">Esc fecha</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
