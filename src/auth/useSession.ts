import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

/** The signed-in member's Supabase session; null for guests. */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(supabase !== null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // "local" signs out this browser only and works even when the network is down.
  const signOut = useCallback(async () => {
    await supabase?.auth.signOut({ scope: 'local' });
  }, []);

  return { session, loading, signOut };
}
