import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { changeInitialPassword } from "@/lib/initial-password.functions";
import { initialPasswordChangeSchema } from "@/lib/initial-password";
import { Field } from "@/components/field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function InitialPasswordForm() {
  const change = useServerFn(changeInitialPassword);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = initialPasswordChangeSchema.safeParse({ currentPassword, password, confirmation });
    if (!parsed.success) return setMessage(parsed.error.issues[0]?.message ?? "Verifique as palavras-passe.");
    setBusy(true);
    setMessage("");
    try {
      await change({ data: parsed.data });
      setCurrentPassword("");
      setPassword("");
      setConfirmation("");
      await qc.invalidateQueries({ queryKey: ["permissoes"] });
      await navigate({ to: "/", replace: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível alterar a palavra-passe. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="mt-2 text-muted-foreground">Antes de aceder, substitua a palavra-passe inicial por uma só sua.</p>
      {message && <Alert variant="destructive" className="mt-6">{message}</Alert>}
      <form onSubmit={submit} className="mt-6 space-y-6">
        <Field label="Palavra-passe atual">
          {(control) => <Input {...control} type="password" autoComplete="current-password" required maxLength={256} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} disabled={busy} />}
        </Field>
        <Field label="Nova palavra-passe" hint="Use pelo menos 12 caracteres, diferentes da palavra-passe inicial.">
          {(control) => <Input {...control} type="password" autoComplete="new-password" required minLength={12} maxLength={256} value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />}
        </Field>
        <Field label="Confirmar nova palavra-passe">
          {(control) => <Input {...control} type="password" autoComplete="new-password" required minLength={12} maxLength={256} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={busy} />}
        </Field>
        <Button type="submit" disabled={busy} className="w-full sm:w-auto">
          <LockKeyhole aria-hidden="true" />{busy ? "A guardar…" : "Guardar e entrar"}
        </Button>
      </form>
    </>
  );
}