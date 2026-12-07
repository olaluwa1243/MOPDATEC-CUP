'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, LogOut, ShieldCheck } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import AdminNav from '@/components/AdminNav';

type State = 'loading' | 'signedout' | 'denied' | 'admin';

export default function AdminShell({ title, children }: { title: string; children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<State>('loading');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Only set state inside the auth callback. Database calls happen in the effect below.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    const t = setTimeout(() => setState((st) => (st === 'loading' ? 'signedout' : st)), 3000);
    return () => {
      clearTimeout(t);
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setState((st) => (st === 'loading' ? st : 'signedout'));
      return;
    }
    let cancelled = false;
    supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setState(data ? 'admin' : 'denied');
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setPending(false);
    if (err) setError(err.message);
  };

  const signOut = () => supabase.auth.signOut();

  if (state === 'loading') {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Checking sign in...</div>;
  }

  if (state === 'signedout') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <form onSubmit={login} className="w-full max-w-sm space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">MOPDATEC Admin</h1>
          </div>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Admin email"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl bg-emerald-900 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {pending ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    );
  }

  if (state === 'denied') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-rose-700">Access Denied</h1>
          <p className="mt-2 text-xs text-slate-600">{session?.user.email} is not a MOPDATEC Cup admin.</p>
          <button onClick={signOut} className="mt-4 w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white">
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100" title="Public view">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">{title}</h1>
              <p className="text-[11px] text-slate-500">{session?.user.email}</p>
            </div>
          </div>
          <button
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-3 pt-4 sm:px-4">
        <AdminNav />
        {children}
      </main>
    </div>
  );
}
