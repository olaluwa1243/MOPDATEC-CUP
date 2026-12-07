'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

type Mode = 'signin' | 'bettor' | 'boardman';

const input =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none';

export default function AuthPanel({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [phone1, setPhone1] = useState('');
  const [phone2, setPhone2] = useState('');
  const [account, setAccount] = useState('');
  const [age, setAge] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);
    try {
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw new Error(err.message);
        onDone();
        return;
      }

      if (!age) throw new Error('You must confirm you are 18 or older.');
      if (password.length < 6) throw new Error('Password must be at least 6 characters.');
      const nick = nickname.trim();
      if (nick.length < 2 || nick.length > 20) throw new Error('Nickname must be 2 to 20 characters.');

      const { data: free, error: nickErr } = await supabase.rpc('nickname_available', {
        p_nickname: nick,
      });
      if (nickErr) throw new Error(nickErr.message);
      if (!free) throw new Error('That nickname is taken. Pick another one.');

      const { data, error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            role: mode,
            full_name: fullName.trim(),
            nickname: nick,
            phone1: phone1.trim(),
            phone2: phone2.trim(),
            account_details: account.trim(),
            age_confirmed: true,
          },
        },
      });
      if (err) throw new Error(err.message);
      if (!data.session) {
        setNotice('Account created. Check your email to confirm it, then sign in.');
        setMode('signin');
        return;
      }
      onDone();
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : 'Something went wrong');
    } finally {
      setPending(false);
    }
  };

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(m);
        setError(null);
      }}
      className={`flex-1 rounded-lg py-2 text-xs font-semibold ${
        mode === m ? 'bg-white text-emerald-950 shadow-sm' : 'text-emerald-100 hover:bg-emerald-800/40'
      }`}
    >
      {label}
    </button>
  );

  const registering = mode !== 'signin';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex gap-1 rounded-xl bg-emerald-900 p-1">
        {tab('signin', 'Sign in')}
        {tab('bettor', 'Join as bettor')}
        {tab('boardman', 'Join as boardman')}
      </div>

      {mode === 'boardman' && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Boardmen must be approved by the admin before they appear on the page. Only your nickname is shown
          publicly.
        </p>
      )}

      <form onSubmit={submit} className="space-y-3">
        {registering && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <input className={input} required placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              <input className={input} required placeholder="Nickname (public)" maxLength={20} value={nickname} onChange={(e) => setNickname(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input className={input} required type="tel" placeholder="Phone 1 (required)" value={phone1} onChange={(e) => setPhone1(e.target.value)} />
              <input className={input} type="tel" placeholder="Phone 2 (optional)" value={phone2} onChange={(e) => setPhone2(e.target.value)} />
            </div>
            <input
              className={input}
              required
              placeholder="Account details (bank, account number, name)"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            />
          </>
        )}
        <input className={input} required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className={input} required type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />

        {registering && (
          <label className="flex items-start gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} className="mt-0.5" />
            <span>
              I am 18 or older. I understand this app only records bets. Money is sent directly between people and
              the boardman, outside the app.
            </span>
          </label>
        )}

        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
        {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{notice}</p>}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-emerald-900 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          {pending ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>
      </form>
    </div>
  );
}
