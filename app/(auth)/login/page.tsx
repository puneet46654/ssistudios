'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

const inputClass =
  'h-14 w-full rounded-[18px] border border-border bg-[#F6F8FB] px-5 text-[14px] font-medium text-fg outline-none transition-all placeholder:text-subtle shadow-[inset_0_1px_2px_rgba(15,23,42,0.025)] hover:border-accent/25 hover:bg-white focus:border-accent/50 focus:bg-white focus:shadow-[0_0_0_4px_rgba(40,63,143,0.08),0_10px_28px_rgba(15,23,41,0.06)] disabled:cursor-not-allowed disabled:opacity-60';

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'success'>('idle');

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    setState('loading');
    setError('');
    const err = await login(username.trim(), password);
    if (err) {
      setError(err);
      setState('idle');
      return;
    }
    setState('success');
    const next = params.get('next');
    router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
    router.refresh();
  };

  const busy = state !== 'idle';

  return (
    <div className="mx-auto w-full max-w-[390px]">
      <div className="mb-8 flex flex-col items-center md:hidden">
        <div className="grid size-16 place-items-center rounded-[20px] border border-accent/20 bg-white shadow-[0_14px_35px_rgba(15,23,41,0.13)]">
          <Image src="/logos/ssilogo.png" alt="SSI" width={40} height={40} className="size-10 object-contain" />
        </div>
        <p className="mt-3 text-[17px] font-semibold tracking-[-0.02em] text-fg">SSI Studios</p>
        <p className="text-[12px] font-medium text-subtle">An SSI Maya application</p>
      </div>

      <h2 className="text-[26px] font-semibold tracking-[-0.035em] text-fg">Sign in</h2>
      <p className="mt-1 text-[14px] text-muted">Use your SSI Studios team account.</p>

      <div className="min-h-[60px] pt-4">
        {error && (
          <div role="alert" className="ssi-rise rounded-[14px] border border-red-200 bg-red-50 px-4 py-3 text-center text-[14px] font-medium text-red-600">
            {error}
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <div className="space-y-2">
          <label htmlFor="username" className="ml-1 block text-[12px] font-semibold uppercase tracking-[0.12em] text-fg/65">
            Username
          </label>
          <input
            id="username"
            name="username"
            autoComplete="username"
            autoFocus
            placeholder="Enter your username"
            value={username}
            disabled={busy}
            onChange={(e) => setUsername(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="ml-1 block text-[12px] font-semibold uppercase tracking-[0.12em] text-fg/65">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••••"
              value={password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
              className={cn(inputClass, 'pr-14')}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-xl text-subtle transition-colors hover:bg-accent/[0.06] hover:text-accent"
            >
              {showPassword ? <Eye className="size-[18px]" /> : <EyeOff className="size-[18px]" />}
            </button>
          </div>
        </div>

        <div className="pt-3">
          <button
            type="submit"
            disabled={busy}
            className={cn(
              'relative flex h-14 w-full items-center justify-center gap-2.5 overflow-hidden rounded-[18px] px-5 text-[14px] font-semibold text-white transition-all duration-300 disabled:cursor-not-allowed',
              state === 'success'
                ? 'bg-[#16A36A] shadow-[0_12px_30px_rgba(22,163,106,0.28)]'
                : 'ssi-gradient-btn shadow-[0_14px_32px_rgba(40,63,143,0.25)] hover:-translate-y-0.5',
            )}
          >
            <span className="pointer-events-none absolute inset-px rounded-[17px] border border-white/15" />
            {state === 'loading' ? (
              <>
                <Loader2 className="size-[19px] animate-spin" /> Signing in…
              </>
            ) : state === 'success' ? (
              <>
                <Check className="size-5" strokeWidth={2.8} /> Login successful
              </>
            ) : (
              'Sign in'
            )}
          </button>
        </div>
      </form>

      <p className="mt-8 text-center text-[13px] text-subtle">Need an account? Contact your SSI administrator.</p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-fg px-4 py-6 sm:px-6 sm:py-8">
      {/* Background */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(135deg,#283F8F_0%,#3A4456_46%,#0B1120_100%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_10%_5%,rgba(255,255,255,0.28),transparent_28%),radial-gradient(circle_at_90%_88%,rgba(40,63,143,0.30),transparent_34%),radial-gradient(circle_at_55%_45%,rgba(255,255,255,0.08),transparent_34%)]" />
        <div className="absolute -left-[18%] -top-[34%] size-[780px] rounded-full bg-white/[0.14] blur-[125px]" />
        <div className="absolute -bottom-[38%] -right-[20%] size-[760px] rounded-full bg-[#283F8F]/30 blur-[140px]" />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.9) 0.6px, transparent 0.6px)', backgroundSize: '18px 18px' }}
        />
      </div>

      {/* Card */}
      <div className="ssi-rise relative z-10 flex min-h-[590px] w-full max-w-[980px] overflow-hidden rounded-[32px] border border-white/20 shadow-[0_50px_140px_-30px_rgba(0,0,0,0.52)] sm:rounded-[46px]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-white/10 backdrop-blur-[42px] backdrop-saturate-150" />
          <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.30)_0%,rgba(255,255,255,0.12)_35%,rgba(255,255,255,0.025)_100%)]" />
          <div className="absolute left-[8%] top-0 h-px w-[70%] bg-gradient-to-r from-transparent via-white/80 to-transparent" />
        </div>

        {/* Brand side */}
        <section className="relative z-20 hidden w-[45%] flex-col justify-between p-12 text-white md:flex">
          <div className="flex items-center gap-3.5">
            <div className="grid size-[54px] place-items-center rounded-[17px] border border-white/35 bg-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_14px_34px_rgba(0,0,0,0.12)] backdrop-blur-2xl">
              <Image src="/logos/ssilogo.png" alt="SSI" width={32} height={32} className="size-8 object-contain drop-shadow-md" priority />
            </div>
            <span>
              <span className="block text-[19px] font-semibold tracking-[-0.025em]">SSI Studios</span>
              <span className="block text-[13px] font-medium text-white/70">An SSI Maya application</span>
            </span>
          </div>
          <div className="mb-4 max-w-[330px]">
            <p className="mb-2 text-[17px] font-medium tracking-wide text-white/80">Welcome to</p>
            <h1 className="bg-gradient-to-b from-white to-white/80 bg-clip-text text-[52px] font-semibold leading-[1.04] tracking-[-0.05em] text-transparent">
              SSI Studios
            </h1>
            <p className="mt-4 text-[14px] leading-relaxed text-white/70">
              Training certificates and file conversion for the SSI team, all in one place.
            </p>
            <div className="mt-7 inline-flex items-center rounded-full border border-white/30 bg-white/10 px-5 py-2 backdrop-blur-2xl">
              <span className="text-[12px] font-semibold uppercase tracking-[0.23em] text-white/90">An SSI Maya application</span>
            </div>
          </div>
        </section>

        {/* Form side */}
        <section className="relative z-30 flex w-full flex-col justify-center bg-white/[0.93] px-6 py-10 backdrop-blur-[36px] sm:px-10 md:w-[55%] md:rounded-l-[44px] md:border-l md:border-white/75 md:px-14 md:shadow-[-18px_0_55px_rgba(0,0,0,0.09)]">
          <Suspense>
            <LoginForm />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
