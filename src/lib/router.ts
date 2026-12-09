import { useEffect, useState } from "react";

export type AdminSection =
  | "dashboard"
  | "agenda"
  | "crm"
  | "radar"
  | "sus"
  | "financeiro"
  | "site"
  | "agencia"
  | "pacientes"
  | "conversas"
  | "configuracoes"
  | "preferencias"
  | "pedagio"
  | "ia"
  | "atendimentos"
  | "avaliacoes"
  | "servicos"
  | "relatorios"
  | "contratos"
  | "consulta"
  | "perfil";

export type AppRoute = { kind: "admin"; section: AdminSection; id?: string; assessmentId?:string };

export function parseRoute(pathname: string): AppRoute {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  const parts = clean.split("/").filter(Boolean);

  const allowed = new Set(["dashboard", "pacientes", "atendimentos", "avaliacoes", "configuracoes", "preferencias", "perfil"]);
  const section = (parts[0] === "admin" && allowed.has(parts[1]) ? parts[1] : "dashboard") as AdminSection;
  const assessment = section === "avaliacoes" ? parts[3] : section === "pacientes" && parts[3] === "avaliacoes" ? parts[4] : undefined;
  return { kind: "admin", section, id: allowed.has(parts[1]) && parts[2] ? decodeURIComponent(parts[2]) : undefined,
    assessmentId: assessment ? decodeURIComponent(assessment) : undefined };
}

export function adminPathFor(section: AdminSection): string {
  return section === "dashboard" ? "/admin" : `/admin/${section}`;
}

export function navigate(to: string, opts?: { replace?: boolean }): void {
  if (typeof window === "undefined") return;
  const target = to.startsWith("/") ? to : `/${to}`;
  if (window.location.pathname + window.location.search === target) return;

  if (!window.dispatchEvent(new Event("avalia:before-navigate", {cancelable:true}))) return;

  if (opts?.replace) {
    window.history.replaceState({}, "", target);
  } else {
    window.history.pushState({}, "", target);
  }
  window.dispatchEvent(new CustomEvent("pulso:navigate"));
  window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
}

export function useRoute(): { pathname: string; route: AppRoute } {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window === "undefined" ? "/" : window.location.pathname,
  );

  useEffect(() => {
    const sync = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", sync);
    window.addEventListener("pulso:navigate", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("pulso:navigate", sync);
    };
  }, []);

  return { pathname, route: parseRoute(pathname) };
}