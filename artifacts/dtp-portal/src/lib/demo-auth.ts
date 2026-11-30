/* Accesso dimostrativo: involucro tipizzato di window.DTPAuth (public/mockups/dtp-auth.js).
   La logica vive in quel file, condiviso con le pagine HTML e con i test: qui non va duplicata.
   Non è un sistema di sicurezza: credenziali in chiaro, controlli solo nel browser. */
import { useEffect, useState } from 'react';

export type DemoRole = 'lr' | 'amm' | 'op' | 'tec' | 'com' | 'ops' | 'cdg';
export type Decision = { allow: boolean; reason: string; redirect?: string };

interface DemoAuthApi {
  ROLES: Record<DemoRole, { label: string; area: string }>;
  ACCOUNTS: { user: string; password: string; role: DemoRole }[];
  PAGES: Record<string, { code: string; open?: boolean; roles?: DemoRole[] }>;
  authenticate(user: string, password: string): { user: string; role: DemoRole } | null;
  /** Solleva un errore (isStorageError) se il browser non consente di salvare la sessione. */
  login(role: DemoRole): boolean;
  isStorageError(error: unknown): error is Error;
  clearSession(): void;
  getRole(): DemoRole | null;
  /** Azzera richieste di modifica, codici di configurazione e sconto, bozza di V-02 e account simulato, subentro e delegati (e lo stato del vecchio primo setup, se presente). */
  resetDemoData(): void;
  /** Azzera lo stato della visita guidata della homepage del legale rappresentante: alla prossima apertura di H riparte. */
  resetTour(): void;
  homeFor(role: DemoRole): string;
  decide(file: string, role: DemoRole | null): Decision;
  destinationAfterLogin(role: DemoRole, next?: string | null): string;
  reasonText(reason: string, role: DemoRole | null): string;
  setFlash(text: string): void;
  takeFlash(): string | null;
  logout(opts?: { navigate?: boolean }): void;
  urls: { login(next?: string): string; workspace(): string; page(file: string): string };
}

declare global {
  interface Window { DTPAuth?: DemoAuthApi }
}

export function demoAuth(): DemoAuthApi {
  const api = window.DTPAuth;
  if (!api) throw new Error('Modulo di accesso demo non caricato (mockups/dtp-auth.js).');
  return api;
}

/* Il messaggio di cortesia va letto una sola volta per caricamento di pagina (StrictMode rimonta i componenti). */
let flash: string | null | undefined;
export function takeFlashOnce(): string | null {
  if (flash === undefined) flash = demoAuth().takeFlash();
  return flash;
}

export type DemoSession = { role: DemoRole | null };
const readSession = (): DemoSession => ({ role: demoAuth().getRole() });

/* Ruolo corrente, riletti a ogni ritorno sulla pagina (tasto Indietro, bfcache, altra scheda). */
export function useDemoSession(): [DemoSession, () => void] {
  const [session, setSession] = useState<DemoSession>(readSession);
  useEffect(() => {
    const refresh = () => setSession(readSession());
    window.addEventListener('pageshow', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return [session, () => setSession(readSession())];
}
