import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Profile } from '../../supabase/src/types/chat';
import { supabase } from '../lib/supabase';

/** The signed-in member's session and profile; both are null for guests. */
export function useMember() {
  const [session, setSession] = useState<Session | null>(null);
  const [member, setMember] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(supabase !== null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Kept out of onAuthStateChange: calling Supabase inside that callback can deadlock.
  useEffect(() => {
    setMember(null);
    setLoadFailed(false);
    if (!supabase || !userId) return;

    let current = true;
    setLoading(true);
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single<Profile>()
      .then(({ data, error }) => {
        if (!current) return;
        if (error) console.error('Could not load the member profile', error);
        setMember(data);
        setLoadFailed(Boolean(error));
        setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [userId, attempt]);

  const rename = useCallback(
    async (username: string) => {
      if (!supabase || !userId) return false;
      const { data, error } = await supabase
        .from('profiles')
        .update({ username })
        .eq('id', userId)
        .select('*')
        .single<Profile>();
      if (error) {
        console.error('Could not save the username', error);
        return false;
      }
      setMember(data);
      return true;
    },
    [userId]
  );

  // "local" signs out this browser only and works even when the network is down.
  const signOut = useCallback(async () => {
    await supabase?.auth.signOut({ scope: 'local' });
  }, []);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { session, member, loading, loadFailed, retry, rename, signOut };
}
