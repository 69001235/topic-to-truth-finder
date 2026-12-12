import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useLocation } from "@tanstack/react-router";
import { permissoesQuery } from "@/lib/permissoes";
import { AppShell } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Presentation gate; tem_permissao independently enforces the same rule in RLS. */
export function PasswordAccessGate({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { data, isPending, error, refetch } = useQuery(permissoesQuery);
  if (pathname === "/auth" || pathname === "/auth/convite" || pathname === "/alterar-password") return children;
  if (isPending) return <AppShell><p role="status">A verificar acesso…</p></AppShell>;
  if (error) return <AppShell><Alert variant="destructive">Não foi possível verificar o acesso.</Alert><Button className="mt-4" onClick={() => void refetch()}>Tentar novamente</Button></AppShell>;
  if (data?.passwordChangeRequired) return <Navigate to="/alterar-password" replace />;
  return children;
}