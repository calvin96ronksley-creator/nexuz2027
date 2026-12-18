import { useState, type FormEvent } from 'react';
import { Shield, Sparkles, Swords, UserPlus, LogIn, X } from 'lucide-react';
import type { MultiplayerClient, OnlineCharacterData } from '../game/multiplayer';
import type { MemberRole } from '../game/types';

interface OnlineAuthModalProps {
  mpClient: MultiplayerClient;
  onSuccess: (character: OnlineCharacterData) => void;
  onClose: () => void;
}

const ROLES: { id: MemberRole; label: string; desc: string; icon: typeof Swords }[] = [
  { id: 'Krieger', label: 'Krieger', desc: 'Stärke & Ausdauer', icon: Swords },
  { id: 'Magier', label: 'Magier', desc: 'Intelligenz & Skill-Kraft', icon: Sparkles },
  { id: 'Waldläufer', label: 'Waldläufer', desc: 'Geschick & Tempo', icon: Shield },
  { id: 'Kleriker', label: 'Kleriker', desc: 'Weisheit & Heilung', icon: Shield },
];

export function OnlineAuthModal({ mpClient, onSuccess, onClose }: OnlineAuthModalProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<MemberRole>('Krieger');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = username.trim();
    if (!/^[a-zA-Z0-9ÄÖÜäöüß_-]{3,20}$/.test(cleanName)) {
      setError('Spielername: 3–20 Zeichen (Buchstaben, Zahlen, _ oder -).');
      return;
    }
    if (password.length < 6) {
      setError('Bitte gib ein Passwort mit mindestens 6 Zeichen ein.');
      return;
    }

    setLoading(true);
    try {
      const resp =
        mode === 'register'
          ? await mpClient.register(cleanName, password, role)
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
          Online-Konto
        </h2>
        <p className="mt-2 text-xs text-slate-300">
          Dein Held wird sicher in der Datenbank gespeichert. Alle Spieler starten gemeinsam in der sicheren Stadt.
        </p>

        {/* Mode tabs */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-md bg-slate-900/90 p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`cursor-pointer flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/50'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Neuer Held
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`cursor-pointer flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Anmelden
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5">
          <div>
            <label htmlFor="nexuz-username" className="mb-1 block text-xs font-medium text-slate-200">
              Spielername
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

          {mode === 'register' && (
            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-200">Klasse wählen</div>
              <div className="grid grid-cols-2 gap-2">
                {ROLES.map((r) => {
                  const Icon = r.icon;
                  const active = role === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRole(r.id)}
                      className={`cursor-pointer flex items-center gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-sky-400 bg-sky-950/50 text-sky-100'
                          : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{r.label}</div>
                        <div className="text-[10px] text-slate-400 truncate">{r.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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
                ? 'Held erstellen & Stadt betreten'
                : 'Anmelden & Held laden'}
          </button>
        </form>
      </div>
    </div>
  );
}
