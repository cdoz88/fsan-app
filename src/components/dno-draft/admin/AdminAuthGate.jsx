'use client';

import { useState, useEffect } from 'react';
import { useSession, signIn, signOut } from 'next-auth/react';
import { Loader2, ShieldAlert } from 'lucide-react';

export default function AdminAuthGate({ children }) {
  const { data: session, status } = useSession();

  const [isAdmin, setIsAdmin] = useState(false);
  const [isVerifyingRole, setIsVerifyingRole] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Verify WordPress Administrator Role via GraphQL (admin.fsan.com)
  useEffect(() => {
    async function verifyWpAdministrator() {
      if (status !== 'authenticated') {
        setIsAdmin(false);
        return;
      }

      const tokenRoles = (session?.user?.roles || []).map((r) =>
        String(r).toLowerCase()
      );

      if (!session?.user?.token) {
        setIsAdmin(tokenRoles.includes('administrator'));
        return;
      }

      setIsVerifyingRole(true);
      try {
        const roleQuery = `query GetViewerRole { viewer { roles { nodes { name } } } }`;
        const res = await fetch('https://admin.fsan.com/graphql', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.user.token}`,
          },
          body: JSON.stringify({ query: roleQuery }),
        });
        const json = await res.json();
        const liveRoles =
          json?.data?.viewer?.roles?.nodes?.map((r) => r.name.toLowerCase()) ||
          tokenRoles;

        setIsAdmin(liveRoles.includes('administrator'));
      } catch {
        setIsAdmin(tokenRoles.includes('administrator'));
      } finally {
        setIsVerifyingRole(false);
      }
    }

    verifyWpAdministrator();
  }, [status, session]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await signIn('credentials', {
        redirect: false,
        username,
        password,
      });
      if (res?.error) {
        setLoginError('Invalid WordPress credentials.');
      }
    } catch {
      setLoginError('Login failed. Please try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (status === 'loading' || isVerifyingRole) {
    return (
      <div className="min-h-screen bg-[#080c14] flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-amber-400" />
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-[#080c14] flex items-center justify-center p-4">
        <form
          onSubmit={handleAdminLogin}
          className="w-full max-w-md bg-[#0f172a] border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-5"
        >
          <div className="text-center space-y-2">
            <img
              src="/images/dno/DNO-Logo_Logo.webp"
              alt="Draft Night Out"
              className="h-14 mx-auto object-contain"
            />
            <h1 className="text-xl font-black uppercase tracking-wide text-white">
              Signage & Draft Control Room
            </h1>
            <p className="text-xs text-slate-400">
              Sign in with your WordPress Administrator account (admin.fsan.com)
            </p>
          </div>

          {loginError && (
            <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-300 font-semibold text-center">
              {loginError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              WordPress Username or Email
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition"
          >
            {isLoggingIn && <Loader2 className="w-4 h-4 animate-spin" />}
            Sign In to Control Room
          </button>
        </form>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#080c14] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#0f172a] border border-rose-500/40 rounded-2xl p-8 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-black uppercase text-white">
            Administrator Access Required
          </h2>
          <p className="text-xs text-slate-400">
            Signed in as <strong>{session?.user?.email}</strong>, which does not
            have the WordPress Administrator role.
          </p>
          <button
            onClick={() => signOut({ redirect: false })}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
          >
            Sign Out & Switch Account
          </button>
        </div>
      </div>
    );
  }

  return typeof children === 'function' ? children(session) : children;
}