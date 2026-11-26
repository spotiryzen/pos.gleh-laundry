import { z } from 'zod';

const serverEnvSchema = z.object({
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  N8N_WEBHOOK_URL: z.string().url().optional().or(z.literal('')),
  N8N_WEBHOOK_SECRET: z.string().optional().or(z.literal('')),
  N8N_CALLBACK_SECRET: z.string().optional().or(z.literal('')),
  META_WEBHOOK_VERIFY_TOKEN: z.string().optional().or(z.literal('')),
  META_APP_SECRET: z.string().optional().or(z.literal('')),
  N8N_DELIVERY_FORWARD_URL: z.string().url().optional().or(z.literal('')),
  APP_URL: z.string().url().optional().or(z.literal('')),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    SUPABASE_URL: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    N8N_WEBHOOK_URL: process.env.N8N_WEBHOOK_URL || '',
    N8N_WEBHOOK_SECRET: process.env.N8N_WEBHOOK_SECRET || '',
    N8N_CALLBACK_SECRET: process.env.N8N_CALLBACK_SECRET || '',
    META_WEBHOOK_VERIFY_TOKEN: process.env.META_WEBHOOK_VERIFY_TOKEN || '',
    META_APP_SECRET: process.env.META_APP_SECRET || '',
    N8N_DELIVERY_FORWARD_URL: process.env.N8N_DELIVERY_FORWARD_URL || '',
    APP_URL: process.env.APP_URL || '',
  });

  if (!parsed.success) {
    throw new Error('Konfigurasi environment server tidak valid.');
  }
  return parsed.data;
}

export function isN8nConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.N8N_WEBHOOK_URL && env.N8N_WEBHOOK_SECRET);
}
