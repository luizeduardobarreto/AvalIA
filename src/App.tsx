import { readVerComo, stopVerComo } from "./lib/ver-como";
import { Eye } from "lucide-react";
import React, { useMemo, Suspense, lazy, useCallback, useEffect, useState } from "react";
import {
  api,
  getStoredClinicId,
  setStoredClinicId,
  type AdminContextResponse,
  type AuthMeResponse,
  type OverviewResponse,
} from "./lib/api";
import { navigate, useRoute } from "./lib/router";
import { SPACES, accessesOf, professionalIdOf, readSpace, saveSpace, sectionAllowed, type Access } from "./lib/spaces";
import { AdminShell, type AdminShellBadges } from "./components/AdminShell";
import { AuthGate } from "./components/AuthGate";
import { AvaliaLogo } from "./components/AvaliaLogo";
import { ClinicalWorkspace } from "./pages/ClinicalWorkspace";
import { ClinicalSettings } from "./pages/ClinicalSettings";
const ReportSettings = lazy(() => import("./pages/ReportSettings"));
const ClinicalDashboard = lazy(() => import("./pages/ClinicalDashboard"));
const MeuPerfil = lazy(() => import("./pages/MeuPerfil").then((m) => ({ default: m.MeuPerfil })));

const THEME_STORAGE_KEY = "pulso_theme";
/** "Fazer depois" vale até fechar a aba: no próximo acesso o assistente volta, até terminar. */
const PRIMEIRO_ACESSO_DEPOIS = "pulso.primeiroAcesso.depois";

function readInitialTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // ignore
  }
  return "light";
}

function applyThemeToDom(theme: "light" | "dark"): void {
  const html = document.documentElement;
  html.classList.add("sem-transicao");
  html.setAttribute("data-theme", theme);
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      html.classList.remove("sem-transicao");
    });
  });
}

const ModuleFallback: React.FC = () => (
  <div className="panel" style={{ padding: 28 }}>
    <p className="panel-title">Carregando módulo...</p>
    <p className="panel-sub">Sincronizando dados em tempo real.</p>
  </div>
);

export const App: React.FC = () => {
  const { route } = useRoute();
  const [theme, setTheme] = useState<"light" | "dark">(readInitialTheme);
  const [auth, setAuth] = useState<AuthMeResponse | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [adminCtx, setAdminCtx] = useState<AdminContextResponse | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [adminError, setAdminError] = useState<string>("");
  const [adminRefreshing, setAdminRefreshing] = useState<boolean>(false);

  useEffect(() => {
    applyThemeToDom(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  }, []);

  // Espacos por equipe: o menu mostra so o espaco escolhido; a rota respeita a soma dos acessos.
  const verComo = useMemo(() => readVerComo(), []);
  const accesses = useMemo<Access[]>(() => accessesOf(adminCtx?.clinics, adminCtx?.clinic?.id), [adminCtx]);
  const [space, setSpaceState] = useState<Access>("gestao");
  useEffect(() => {
    if (adminCtx?.clinic?.id) setSpaceState(readSpace(adminCtx.clinic.id, accesses));
  }, [adminCtx?.clinic?.id, accesses]);
  const changeSpace = useCallback(
    (next: Access) => {
      setSpaceState(next);
      saveSpace(adminCtx?.clinic?.id, next);
      if (route.kind === "admin" && !SPACES[next].sections.includes(route.section)) navigate(`/admin/${SPACES[next].home}`);
    },
    [adminCtx?.clinic?.id, route],
  );
  useEffect(() => {
    if (route.kind !== "admin" || !adminCtx || !accesses.includes(space)) return;
    if (SPACES[space].sections.includes(route.section)) return;
    const other = accesses.find((a) => SPACES[a].sections.includes(route.section));
    if (other) {
      setSpaceState(other);
      saveSpace(adminCtx.clinic?.id, other);
    } else if (!sectionAllowed(accesses, route.section)) {
      navigate(`/admin/${SPACES[space].home}`, { replace: true });
    }
  }, [route, adminCtx, accesses, space]);

  const loadAdminState = useCallback(async (preferredClinicId?: string | null) => {
    setAdminError("");
    setAdminRefreshing(true);
    if (preferredClinicId) {
      setStoredClinicId(preferredClinicId);
    }
    try {
      const [ctx, ov] = await Promise.all([
        api.admin.getContext(preferredClinicId || undefined),
        // Atendente nao ve o resumo (financeiro): o painel abre mesmo sem ele.
        Promise.resolve(null),
      ]);
      setStoredClinicId(ctx.clinic.id);
      setAdminCtx(ctx);
      setOverview(ov);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Falha ao carregar o painel.");
    } finally {
      setAdminRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (route.kind !== "admin") return;

    let cancelled = false;
    setAuthLoading(true);
    api.auth
      .me()
      .then(async (me) => {
        if (cancelled) return;
        setAuth(me);
        if (me.authenticated) {
          const initialClinic =
            getStoredClinicId() || me.activeClinicId || me.clinics?.[0]?.id || null;
          await loadAdminState(initialClinic);

        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuth({
            authenticated: false,
            user: null,
            needsSetup: false,
            demoAvailable: true,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route.kind, loadAdminState]);

  const handleAuthenticated = useCallback(
    async (payload: AuthMeResponse) => {
      setAuth(payload);
      const nextClinic = payload.activeClinicId || payload.clinics?.[0]?.id || null;
      await loadAdminState(nextClinic);

    },
    [loadAdminState],
  );

  const handleSelectClinic = useCallback(
    (clinicId: string) => {
      if (!window.dispatchEvent(new Event("avalia:before-navigate", {cancelable:true}))) return;
      void loadAdminState(clinicId);
    },
    [loadAdminState],
  );

  const handleLogout = useCallback(async () => {
    if (!window.dispatchEvent(new Event("avalia:before-navigate", {cancelable:true}))) return;
    try {
      await api.auth.logout();
    } catch {
      // ignore
    }
    setAdminCtx(null);
    setOverview(null);
    setAuth((prev) => ({
      authenticated: false,
      user: null,
      needsSetup: prev?.needsSetup ?? false,
      demoAvailable: prev?.demoAvailable ?? true,
    }));
  }, []);

  if (authLoading || !auth) {
    return (
      <div className="auth-stage">
        <div className="panel" style={{ width: "min(420px, 100%)", alignItems: "center" }}>
          <span className="pulso-brand-mark">
            <AvaliaLogo size={22} />
          </span>
          <p className="panel-title">Abrindo o AvalIA...</p>
          <p className="panel-sub">Verificando sessão e contexto da clínica ativa.</p>
        </div>
      </div>
    );
  }

  if (!auth.authenticated || !auth.user) {
    return (
      <AuthGate
        needsSetup={auth.needsSetup}
        setupTokenRequired={Boolean(auth.setupTokenRequired)}
        demoAvailable={auth.demoAvailable}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const badges: AdminShellBadges = {
    riskCount: overview?.immediateActions?.length || 0,
    // Só o que pede ação na clínica (código revogado, preço caiu, regra mudou).
    susChangesCount: overview?.susClinicAlerts || 0,
  };

  const refreshActive = () => {
    if (adminCtx?.clinic?.id) void loadAdminState(adminCtx.clinic.id);
  };

  return (
    <AdminShell
      section={route.section}
      user={adminCtx?.user || auth.user}
      professionalName={adminCtx?.professionals.find(prof=>prof.id===adminCtx.professionalId)?.name}
      clinic={adminCtx?.clinic || auth.clinics?.[0] || null}
      clinics={adminCtx?.clinics || auth.clinics || []}
      space={space}
      accesses={accesses}
      onSpaceChange={changeSpace}
      theme={theme}
      badges={badges}
      onSelectClinic={handleSelectClinic}
      onToggleTheme={toggleTheme}
      onLogout={handleLogout}
    >
      {verComo && verComo.clinicId === adminCtx?.clinic?.id && (
        <div className="ver-como-bar" role="status">
          <Eye size={16} aria-hidden="true" />
          <span>
            <strong>Modo visitante:</strong> você está vendo o AvalIA como <strong>{SPACES[verComo.access].label}</strong>. Só para ver, nada é gravado.
          </span>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              stopVerComo();
              window.location.assign("/admin/configuracoes#acessos");
            }}
          >
            Sair do modo visitante
          </button>
        </div>
      )}
      {adminError && (
        <div className="auth-error" role="alert">
          {adminError}
        </div>
      )}

      {adminCtx ? (
        <Suspense fallback={<ModuleFallback />}>
          {!sectionAllowed(accesses,route.section) ? <ModuleFallback /> :
            route.section === "dashboard" ? <ClinicalDashboard key={adminCtx.clinic.id} clinicId={adminCtx.clinic.id} /> :
            route.section === "perfil" ? <MeuPerfil key={adminCtx.clinic.id} theme={theme} onToggleTheme={toggleTheme} onSaved={refreshActive} /> :
            route.section === "preferencias" ? <ReportSettings key={adminCtx.clinic.id} clinicId={adminCtx.clinic.id} /> :
            route.section === "configuracoes" ? <ClinicalSettings context={adminCtx} /> :
            <ClinicalWorkspace key={`${adminCtx.clinic.id}:${route.section}:${route.id || ""}:${route.assessmentId || ""}`} context={adminCtx} section={route.section} patientId={route.id} assessmentId={route.assessmentId} onChanged={refreshActive} />}
        </Suspense>
      ) : (
        <div className="panel">
          <p className="panel-title">Carregando clínica ativa...</p>
          <p className="panel-sub">Carregando pacientes e prontuários.</p>
        </div>
      )}

    </AdminShell>
  );
};
