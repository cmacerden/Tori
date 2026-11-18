import { z } from "zod";
export const roleSchema = z.enum(["student", "teacher"]);
export const nameSchema = z.string().trim().min(1).max(120);
export const passwordSchema = z.string().min(12).max(128);
export const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });
export const registrationSchema = loginSchema.extend({ name: nameSchema, role: roleSchema, password: passwordSchema });
export const profileSetupSchema = z.object({ name: nameSchema, role: roleSchema });
export const classInputSchema = z.object({ name: nameSchema });
export const joinClassSchema = z.object({ code: z.string().trim().regex(/^[A-Za-z0-9_-]{22}$/) });