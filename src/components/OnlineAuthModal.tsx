import { useEffect, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { LogOut, Shield, Sparkles, Swords, X } from 'lucide-react';
import { auth, logOut, signInWithGoogle } from '../lib/firebase';
import type { MultiplayerClient, OnlineCharacterData, ProfileResponse } from '../game/multiplayer';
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
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<MemberRole>('Krieger');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    setLoading(true);
    setError(null);
    mpClient
      .fetchProfile()
      .then((res) => {
        if (!active) return;
        setProfile(res);
        if (res.needsSetup && firebaseUser.displayName && !username) {
          const suggested = firebaseUser.displayName
            .replace(/[^a-zA-Z0-9ÄÖÜäöüß_-]/g, '_')
            .slice(0, 20);
          if (suggested.length >= 3) setUsername(suggested);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Profil konnte nicht geladen werden.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser, mpClient]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google-Anmeldung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateHero = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = username.trim();
    if (!/^[a-zA-Z0-9ÄÖÜäöüß_-]{3,20}$/.test(cleanName)) {
      setError('Spielername: 3–20 Zeichen (Buchstaben, Zahlen, _ oder -).');
      return;
    }

    setLoading(true);
    try {
      const resp = await mpClient.setupProfile(cleanName, role);
      onSuccess(resp.character);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Held konnte nicht erstellt werden.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    setError(null);
    setProfile(null);
    await logOut();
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
          Online-Zugang
        </h2>

        {!authReady ? (
          <p className="mt-6 text-center text-xs text-slate-400">Anmeldung wird geprüft...</p>
        ) : !firebaseUser ? (
          <div className="mt-4 flex flex-col gap-4">
            <p className="text-xs leading-relaxed text-slate-300">
              Melde dich sicher mit deinem Google-Konto an, um deinen Helden dauerhaft in der Cloud zu speichern und gemeinsam in der sicheren Stadt <strong className="text-sky-300">Bastion von Nexuz</strong> zu starten.
            </p>

            {error && (
              <div className="rounded-md border border-red-500/50 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="cursor-pointer rounded-md border border-sky-300/60 bg-sky-500 px-4 py-2.5 text-sm font-bold text-[#07121e] shadow-[0_3px_0_#0369a1] transition-colors hover:bg-sky-400 disabled:cursor-wait disabled:opacity-60"
            >
              {loading ? 'Anmeldung läuft...' : 'Mit Google anmelden'}
            </button>
          </div>
        ) : !profile ? (
          <div className="mt-5 flex flex-col gap-3">
            <p className="text-center text-xs text-slate-300">
              {loading ? 'Heldendaten werden geladen...' : 'Bereit zum Laden.'}
            </p>
            {error && (
              <div className="rounded-md border border-red-500/50 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="cursor-pointer self-center text-xs text-slate-400 hover:text-slate-200"
            >
              Abmelden
            </button>
          </div>
        ) : profile.needsSetup ? (
          <form onSubmit={handleCreateHero} className="mt-4 flex flex-col gap-3.5">
            <p className="text-xs text-slate-300">
              Wähle deinen Spielernamen und deine Startklasse. Dein Abenteuer beginnt in der sicheren Stadt.
            </p>

            <div>
              <label htmlFor="nexuz-username" className="mb-1 block text-xs font-medium text-slate-200">
                Spielername
              </label>
              <input
                id="nexuz-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="z.B. Held_Aurelius"
                maxLength={20}
                autoFocus
                className="w-full rounded-md border border-slate-700 bg-slate-900/95 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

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
              {loading ? 'Erstelle Held...' : 'Held erstellen & Stadt betreten'}
            </button>

            <button
              type="button"
              onClick={handleSwitchAccount}
              className="cursor-pointer flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Konto wechseln
            </button>
          </form>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <div className="rounded-md border border-slate-700 bg-slate-900/80 p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Gespeicherter Held
              </div>
              <div className="mt-1 text-base font-bold text-amber-300">
                {profile.character.heroName}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs font-mono text-slate-300 tabular-nums">
                <span className="text-sky-300">{profile.character.role}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>Stufe {profile.character.level}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-amber-300">{profile.character.gold} Gold</span>
              </div>
            </div>

            {error && (
              <div className="rounded-md border border-red-500/50 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={() => onSuccess(profile.character)}
              className="cursor-pointer rounded-md border border-sky-300/60 bg-sky-500 px-4 py-2.5 text-sm font-bold text-[#07121e] shadow-[0_3px_0_#0369a1] transition-colors hover:bg-sky-400"
            >
              Bastion von Nexuz betreten
            </button>

            <button
              type="button"
              onClick={handleSwitchAccount}
              className="cursor-pointer flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Abmelden / Konto wechseln
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
