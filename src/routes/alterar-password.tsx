import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { permissoesQuery } from "@/lib/permissoes";
import { supabase } from "@/integrations/supabase/client";
import { InitialPasswordForm } from "@/components/initial-password-form";
import { AppShell } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";

export const Route = createFileRoute("/alterar-password")({
  head: () => ({ meta: [
    { title: "Alterar palavra-passe inicial · Suporte RAL+" },
    { name: "description", content: "Defina a sua palavra-passe pessoal antes do primeiro acesso ao Suporte RAL+." },
    { property: "og:title", content: "Alterar palavra-passe inicial · Suporte RAL+" },
    { property: "og:description", content: "Defina a sua palavra-passe pessoal antes do primeiro acesso ao Suporte RAL+." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ChangePasswordPage,
});

function ChangePasswordPage() {
  const { data: perms, isPending, error } = useQuery(permissoesQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    await supabase.auth.signOut();
    qc.clear();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <AppShell onSignOut={perms?.signedIn ? signOut : undefined}>
      <div className="grid grid-cols-12 gap-x-6">
        <div className="col-span-12 md:col-span-8 md:col-start-3 lg:col-span-6 lg:col-start-4">
          <h1>Alterar palavra-passe inicial</h1>
          {isPending ? <p role="status" className="mt-4">A verificar acesso…</p>
            : error ? <Alert variant="destructive" className="mt-6">Não foi possível verificar o acesso. Volte a entrar e tente novamente.</Alert>
            : !perms?.signedIn ? <p className="mt-6"><Link to="/auth" className="link">Entrar para alterar a palavra-passe</Link></p>
            : perms.passwordChangeRequired ? <InitialPasswordForm />
            : <p className="mt-6">Não tem uma alteração inicial pendente. <Link to="/" className="link">Voltar à pesquisa</Link></p>}
        </div>
      </div>
    </AppShell>
  );
}