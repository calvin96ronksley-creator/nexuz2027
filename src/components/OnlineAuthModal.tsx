import { useState, type FormEvent } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import type { MultiplayerClient, OnlineCharacterData } from '../game/multiplayer';

interface OnlineAuthModalProps {
  mpClient: MultiplayerClient;
  onSuccess: (character: OnlineCharacterData) => void;
  onClose: () => void;
}

export function OnlineAuthModal({ mpClient, onSuccess, onClose }: OnlineAuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = username.trim();
    if (!/^[a-zA-Z0-9ÄÖÜäöüß_-]{3,20}$/.test(cleanName)) {
      setError('Nutzername: 3–20 Zeichen (Buchstaben, Zahlen, _ oder -).');
      return;
    }
    if (password.length < 6) {
      setError('Passwort muss mindestens 6 Zeichen lang sein.');
      return;
    }

    setLoading(true);
    try {
      const resp =
        mode === 'register'
          ? await mpClient.register(cleanName, password)
          : await mpClient.login(cleanName, password);
      onSuccess(resp.character);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verbindung zum Server fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-lg border border-sky-500/50 bg-[#0d1220] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Schließen"
          className="cursor-pointer absolute right-4 top-4 rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="text-[11px] font-mono uppercase tracking-wider text-sky-300">
          Nexuz2027 Online · Bastion von Nexuz
        </p>
        <h2
          className="mt-1 text-lg font-bold text-amber-300"
          style={{ fontFamily: 'var(--font-pixel)' }}
        >
          Online spielen
        </h2>
        <p className="mt-2 text-xs text-slate-300">
          Erstelle ein neues Konto oder melde dich an — danach startest du sofort in der sicheren Stadt.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-md border border-slate-800 bg-slate-900/90 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`cursor-pointer flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'border border-sky-400/50 bg-sky-500/20 text-sky-200'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Registrieren
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`cursor-pointer flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Anmelden
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5">
          <div>
            <label htmlFor="nexuz-username" className="mb-1 block text-xs font-medium text-slate-200">
              Nutzername
            </label>
            <input
              id="nexuz-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="z.B. Held_Aurelius"
              maxLength={20}
              autoFocus
              className="w-full rounded-md border border-slate-700 bg-slate-900/95 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="nexuz-password" className="mb-1 block text-xs font-medium text-slate-200">
              Passwort
            </label>
            <input
              id="nexuz-password"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mindestens 6 Zeichen"
              maxLength={128}
              className="w-full rounded-md border border-slate-700 bg-slate-900/95 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-md border border-red-500/50 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-1 cursor-pointer rounded-md border border-sky-300/60 bg-sky-500 px-4 py-2.5 text-sm font-bold text-[#07121e] shadow-[0_3px_0_#0369a1] transition-colors hover:bg-sky-400 disabled:cursor-wait disabled:opacity-60"
          >
            {loading
              ? 'Verbinde...'
              : mode === 'register'
                ? 'Konto erstellen & starten'
                : 'Anmelden & starten'}
          </button>
        </form>
      </div>
    </div>
  );
}
