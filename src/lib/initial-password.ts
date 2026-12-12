import { z } from "zod";

export const initialPasswordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Indique a palavra-passe atual.").max(256),
  password: z.string().min(12, "Use pelo menos 12 caracteres.").max(256),
  confirmation: z.string().min(1, "Confirme a nova palavra-passe.").max(256),
}).superRefine((data, ctx) => {
  if (data.password === data.currentPassword) {
    ctx.addIssue({ code: "custom", path: ["password"], message: "A nova palavra-passe tem de ser diferente da atual." });
  }
  if (data.password !== data.confirmation) {
    ctx.addIssue({ code: "custom", path: ["confirmation"], message: "As palavras-passe não coincidem." });
  }
});