import React, { useState } from 'react';
import { X, LogIn, UserPlus, Loader2 } from 'lucide-react';
import { apiUrl, setAuthSession } from '../../config/api';

export const AuthModal = ({ isOpen, onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'signup') {
        const signupRes = await fetch(apiUrl('/api/v1/auth/signup'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        if (!signupRes.ok) {
          const errData = await signupRes.json().catch(() => ({}));
          throw new Error(errData.detail || 'Signup failed');
        }
      }

      const loginRes = await fetch(apiUrl('/api/v1/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!loginRes.ok) {
        const errData = await loginRes.json().catch(() => ({}));
        throw new Error(errData.detail || 'Invalid email or password');
      }
      const data = await loginRes.json();
      setAuthSession(data.access_token, email.trim().toLowerCase());
      onAuthSuccess?.(email.trim().toLowerCase());
      onClose();
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl glass-popup p-6 text-[var(--text)]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
            {mode === 'login' ? <LogIn className="w-4 h-4 text-[var(--success)]" /> : <UserPlus className="w-4 h-4 text-[var(--success)]" />}
            {mode === 'login' ? 'Sign In to Cypher' : 'Create Cypher Account'}
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-3)] mb-4">
          Optional: Sign in to isolate your repositories and chat history, or continue in anonymous dev mode.
        </p>

        {error && (
          <div className="mb-4 px-3 py-2 rounded-lg bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--text-2)] mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2 rounded-lg bg-[var(--glass-inset)] border border-[var(--border)] text-sm text-[var(--text)] placeholder-zinc-500 focus:outline-none focus:border-[var(--border-accent)]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-2)] mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 rounded-lg bg-[var(--glass-inset)] border border-[var(--border)] text-sm text-[var(--text)] placeholder-zinc-500 focus:outline-none focus:border-[var(--border-accent)]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 rounded-lg btn btn-primary font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-[var(--text-3)]">
          {mode === 'login' ? (
            <>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(''); }}
                className="text-[var(--text)] underline hover:text-[var(--success)] cursor-pointer"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className="text-[var(--text)] underline hover:text-[var(--success)] cursor-pointer"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
