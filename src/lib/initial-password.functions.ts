import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { initialPasswordChangeSchema } from "@/lib/initial-password";
import { createClient } from "@supabase/supabase-js";

export const changeInitialPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => initialPasswordChangeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: identity, error: identityError } = await context.supabase.auth.getUser();
    if (identityError || identity.user?.id !== context.userId) {
      throw new Error("A sessão expirou. Entre novamente.");
    }
    const { data: pending, error: stateError } = await context.supabase.rpc("precisa_alterar_password");
    if (stateError || !pending) throw new Error("Esta conta não tem uma alteração inicial pendente.");
    const initialPassword = process.env["INITIAL_USER_PASSWORD"];
    if (initialPassword && data.password === initialPassword) {
      throw new Error("Escolha uma palavra-passe diferente da palavra-passe inicial.");
    }

    // Middleware supplies bearer headers but no stored Auth session. Verify credentials
    // using a separate short-lived publishable client, never the privileged client.
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key || !identity.user.email) throw new Error("Não foi possível verificar a conta.");
    const authClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const { data: verified, error: verifyError } = await authClient.auth.signInWithPassword({
      email: identity.user.email,
      password: data.currentPassword,
    });
    if (verifyError || verified.user?.id !== context.userId) {
      throw new Error("Não foi possível alterar a palavra-passe. Verifique a palavra-passe atual.");
    }
    const { error: passwordError } = await authClient.auth.updateUser({
      password: data.password,
      current_password: data.currentPassword,
    });
    if (passwordError) {
      throw new Error("Não foi possível alterar a palavra-passe. Verifique a palavra-passe atual e use uma nova mais forte.");
    }

    // Only this verified server operation can release the data-access gate.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: updated, error } = await supabaseAdmin.from("primeiros_acessos")
      .update({ password_changed_at: new Date().toISOString() })
      .eq("user_id", context.userId).is("password_changed_at", null)
      .select("user_id").maybeSingle();
    if (error || !updated) {
      throw new Error("A palavra-passe foi alterada, mas o acesso não foi desbloqueado. Tente novamente usando a nova palavra-passe como atual.");
    }
    return { changed: true };
  });