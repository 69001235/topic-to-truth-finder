import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const autorizarEConvidar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    email: z.string().trim().toLowerCase().email().max(254),
    reenviar: z.boolean().default(false),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: admin, error: permissionError } = await context.supabase.rpc("tem_permissao", { _perm: "admin" });
    if (permissionError || !admin) throw new Error("Só os administradores podem autorizar e convidar utilizadores.");

    if (data.reenviar) {
      const { data: row, error } = await context.supabase.from("utilizadores").select("email").eq("email", data.email).maybeSingle();
      if (error || !row) throw new Error("Autorize primeiro este email.");
    } else {
      const { error } = await context.supabase.from("utilizadores").insert({ email: data.email });
      if (error) throw new Error(error.code === "23505" ? "Esse email já está autorizado. Use Enviar convite na respetiva linha." : "Não foi possível autorizar o email.");
    }

    // Only load privileged credentials after the authenticated database role check.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: accounts, error: accountError } = await supabaseAdmin.rpc("conta_convite", { _email: data.email });
    if (accountError) throw new Error("Não foi possível verificar a conta. Tente novamente.");
    const account = accounts?.[0];
    if (account && !account.pending) {
      return { status: "existing" as const, message: "Email autorizado. Esta pessoa já tem conta e mantém a sua palavra-passe habitual." };
    }
    const initialPassword = process.env["INITIAL_USER_PASSWORD"];
    if (!initialPassword || initialPassword.length < 12) {
      return { status: "failed" as const, message: "Email autorizado, mas a palavra-passe inicial não está configurada com pelo menos 12 caracteres. Configure-a antes de enviar o convite." };
    }
    // A previously created pending account may need initialization retried, but existing
    // accounts and accounts that have already changed their password are never reset.
    if (account && !account.initial_password_set) {
      const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(account.user_id, { password: initialPassword });
      if (passwordError) return { status: "failed" as const, message: "Não foi possível definir a palavra-passe inicial. Tente novamente." };
      const { error: stateError } = await supabaseAdmin.from("primeiros_acessos").update({ initial_password_set: true }).eq("user_id", account.user_id);
      if (stateError) return { status: "failed" as const, message: "Não foi possível confirmar a configuração inicial. Tente novamente." };
    }
    const { data: invitation, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
      redirectTo: "https://topic-to-truth-finder.lovable.app/auth/convite",
    });
    if (!error && invitation.user) {
      if (!account) {
        const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(invitation.user.id, { password: initialPassword });
        if (passwordError) return { status: "failed" as const, message: "Convite enviado, mas não foi possível definir a palavra-passe inicial. Tente Enviar convite novamente." };
        const { error: stateError } = await supabaseAdmin.from("primeiros_acessos").update({ initial_password_set: true }).eq("user_id", invitation.user.id);
        if (stateError) return { status: "failed" as const, message: "Convite enviado, mas não foi possível confirmar a configuração inicial. Tente novamente." };
      }
      return { status: "sent" as const, message: "Email autorizado e convite enviado. Partilhe a palavra-passe inicial por um canal privado; será obrigatório alterá-la antes de aceder." };
    }
    if (!error) return { status: "failed" as const, message: "Não foi possível confirmar a criação da conta. Tente novamente." };
    if (error.code === "email_exists" || error.code === "user_already_exists") {
      return { status: "existing" as const, message: "Email autorizado. Esta pessoa já tem conta e pode entrar com os seus dados habituais." };
    }
    // Preserve the authorization and expose a retry; never claim an email was sent on failure.
    return {
      status: "failed" as const,
      message: error.status === 429
        ? "Email autorizado, mas o limite de convites foi atingido. Tente Enviar convite mais tarde."
        : "Email autorizado, mas não foi possível enviar o convite. Tente Enviar convite na respetiva linha.",
    };
  });