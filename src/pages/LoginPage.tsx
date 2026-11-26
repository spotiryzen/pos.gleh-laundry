import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Input, Label } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase } from '@/lib/supabase';

export function LoginPage() {
  const { session, profile, signIn, isConfigured } = useAuth();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (session && profile) {
    return <Navigate to="/" replace />;
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    const res = await signIn(email.trim(), password);
    setSubmitting(false);
    if (res.error) setError(res.error);
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError('Masukkan alamat email Anda terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSubmitting(false);
    if (resetErr) {
      setError('Gagal mengirim tautan atur ulang kata sandi.');
      return;
    }
    setInfo('Tautan atur ulang kata sandi telah dikirim ke email Anda.');
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-[380px] rounded-lg border border-border bg-surface p-7">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/brand/logo-primary.png"
            alt="Gleh Laundry"
            className="h-16 w-auto object-contain"
          />
          <p className="mt-2 text-[13px] font-medium text-brand-emerald">
            Bersih, Harum dan Cepat.
          </p>
        </div>

        {!isConfigured && (
          <div className="mb-4 rounded-md border border-[#f0dfb8] bg-[#fdf6e7] px-3.5 py-2.5 text-[12px] text-warning">
            Variabel <code className="font-mono">VITE_SUPABASE_URL</code> dan{' '}
            <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> belum diatur.
          </div>
        )}

        {mode === 'login' ? (
          <>
            <h1 className="text-[18px] font-semibold text-brand-emerald">Masuk ke akun Anda</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Gunakan akun staf Gleh Laundry yang terdaftar.
            </p>

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="kasir@glehlaundry.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <Label htmlFor="login-password">Kata Sandi</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-md border border-[#f2d0d0] bg-[#fceeee] px-3 py-2 text-[13px] text-danger">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Memproses...' : 'Masuk'}
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setInfo(null);
                  }}
                  className="text-[13px] text-brand-teal hover:underline"
                >
                  Lupa kata sandi?
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h1 className="text-[18px] font-semibold text-brand-emerald">Lupa Kata Sandi</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Kami akan mengirimkan tautan pemulihan ke email akun Anda.
            </p>

            <form onSubmit={handleForgot} className="mt-5 space-y-4">
              <div>
                <Label htmlFor="forgot-email">Email</Label>
                <Input
                  id="forgot-email"
                  type="email"
                  placeholder="nama@glehlaundry.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {error && (
                <div className="rounded-md border border-[#f2d0d0] bg-[#fceeee] px-3 py-2 text-[13px] text-danger">
                  {error}
                </div>
              )}
              {info && (
                <div className="rounded-md border border-[#cbe9d8] bg-[#ebf7f1] px-3 py-2 text-[13px] text-success">
                  {info}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Mengirim...' : 'Kirim Tautan Pemulihan'}
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setInfo(null);
                  }}
                  className="text-[13px] text-brand-teal hover:underline"
                >
                  Kembali ke halaman masuk
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      <p className="mt-6 text-[12px] text-muted-foreground">
        Bersih Terlihat, Segar Terasa, Cepat Terpercaya.
      </p>
    </div>
  );
}

export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Kata sandi minimal 8 karakter.');
      return;
    }
    if (password !== confirm) {
      setError('Konfirmasi kata sandi tidak sama.');
      return;
    }
    setSubmitting(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (err) {
      setError('Gagal memperbarui kata sandi. Pastikan tautan masih berlaku.');
      return;
    }
    setDone(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-[380px] rounded-lg border border-border bg-surface p-7">
        <div className="mb-5 flex justify-center">
          <img src="/brand/logo-primary.png" alt="Gleh Laundry" className="h-14 w-auto" />
        </div>
        <h1 className="text-[18px] font-semibold text-brand-emerald">Atur Kata Sandi Baru</h1>
        {done ? (
          <div className="mt-4 space-y-4">
            <p className="text-[14px] text-success">Kata sandi berhasil diperbarui.</p>
            <a
              href="/login"
              className="inline-flex h-10 w-full items-center justify-center rounded-md bg-brand-teal text-[14px] font-medium text-white hover:bg-brand-teal-hover"
            >
              Masuk Sekarang
            </a>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <Label htmlFor="new-password">Kata Sandi Baru</Label>
              <Input
                id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="confirm-password">Ulangi Kata Sandi Baru</Label>
              <Input
                id="confirm-password"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>
            {error && (
              <div className="rounded-md border border-[#f2d0d0] bg-[#fceeee] px-3 py-2 text-[13px] text-danger">
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Menyimpan...' : 'Simpan Kata Sandi'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
