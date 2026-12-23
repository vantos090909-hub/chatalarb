import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Keeps only the origin: Supabase also shows this address with /rest/v1/ on the end.
function projectOrigin(value: string | undefined): string | null {
  try {
    return new URL(value?.trim() ?? '').origin;
  } catch {
    return null;
  }
}

const url = projectOrigin(import.meta.env.VITE_SUPABASE_URL);
const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export interface AuthRedirect {
  errorCode: string | null;
  isRecovery: boolean;
}

// Supabase returns from Google and from email links with the outcome in the URL.
// Read it before createClient(), which consumes the hash.
function readAuthRedirect(): AuthRedirect {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const query = new URLSearchParams(window.location.search);
  const get = (key: string) => hash.get(key) ?? query.get(key);
  const errorCode = get('error_code') ?? get('error');

  if (errorCode) {
    window.history.replaceState(null, '', window.location.pathname);
  }
  return { errorCode, isRecovery: get('type') === 'recovery' && !errorCode };
}

function connect(): SupabaseClient | null {
  if (!url || !publicKey) return null;
  try {
    return createClient(url, publicKey);
  } catch (error) {
    console.error('Supabase configuration is invalid', error);
    return null;
  }
}

export const authRedirect = readAuthRedirect();
export const supabase = connect();

/**
 * Whether Google sign-in is switched on in Supabase. Checked before redirecting,
 * because a disabled provider sends the visitor to a raw JSON error page.
 */
export async function isGoogleEnabled(): Promise<boolean> {
  const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: publicKey! } });
  if (!response.ok) throw new Error(`Auth settings returned ${response.status}`);
  const settings = await response.json();
  return settings.external?.google === true;
}
