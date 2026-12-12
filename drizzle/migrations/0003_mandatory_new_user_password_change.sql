CREATE TABLE public.primeiros_acessos (
  user_id uuid PRIMARY KEY,
  initial_password_set boolean NOT NULL DEFAULT false,
  password_changed_at timestamptz
);
GRANT SELECT ON public.primeiros_acessos TO authenticated;
GRANT ALL ON public.primeiros_acessos TO service_role;
ALTER TABLE public.primeiros_acessos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Consultar o proprio primeiro acesso" ON public.primeiros_acessos FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.registar_primeiro_acesso()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.primeiros_acessos (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.registar_primeiro_acesso() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER registar_primeiro_acesso AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.registar_primeiro_acesso();

CREATE OR REPLACE FUNCTION public.precisa_alterar_password()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.primeiros_acessos WHERE user_id = (SELECT auth.uid()) AND password_changed_at IS NULL);
$$;
REVOKE EXECUTE ON FUNCTION public.precisa_alterar_password() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.precisa_alterar_password() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.conta_convite(_email text)
RETURNS TABLE (user_id uuid, pending boolean, initial_password_set boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id, (p.user_id IS NOT NULL AND p.password_changed_at IS NULL), COALESCE(p.initial_password_set, false)
  FROM auth.users u LEFT JOIN public.primeiros_acessos p ON p.user_id = u.id
  WHERE lower(u.email) = lower(_email) LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.conta_convite(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.conta_convite(text) TO service_role;

CREATE OR REPLACE FUNCTION public.tem_permissao(_perm text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT public.precisa_alterar_password() AND COALESCE((
    SELECT CASE _perm
      WHEN 'admin' THEN u.is_admin
      WHEN 'search' THEN u.can_search OR u.is_admin
      WHEN 'create' THEN u.can_create OR u.is_admin
      WHEN 'edit' THEN u.can_edit OR u.is_admin
      WHEN 'delete' THEN u.can_delete OR u.is_admin
      ELSE false END
    FROM public.utilizadores u WHERE u.email = lower(auth.jwt() ->> 'email')
  ), false);
$$;