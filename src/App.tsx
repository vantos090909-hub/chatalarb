import { useCallback, useEffect, useMemo, useState } from 'react';
import { EntryScreen, LoadFailedScreen, LoadingScreen, NewPasswordScreen, type EntryOption } from './auth/EntryScreen';
import { messageForCode } from './auth/messages';
import { useSession } from './auth/useSession';
import { ChatScreen } from './chat/ChatScreen';
import { actAs, enterAsGuest } from './lib/api';
import { ChatEngine, useChatState } from './lib/engine';
import { authRedirect } from './lib/supabase';

// Kept in the browser, so a guest who comes back within three days finds the same name and chats.
const GUEST_KEY = 'chat-guest-token';

export function App() {
  const { session, loading, signOut } = useSession();
  const [guestToken, setGuestToken] = useState(() => localStorage.getItem(GUEST_KEY));
  const [option, setOption] = useState<EntryOption | null>(null);
  const [recovering, setRecovering] = useState(authRedirect.isRecovery);
  const [error, setError] = useState(authRedirect.errorCode && messageForCode(authRedirect.errorCode));

  const leaveGuest = useCallback((next: EntryOption | null) => {
    localStorage.removeItem(GUEST_KEY);
    setGuestToken(null);
    setOption(next);
  }, []);

  // A member who signs out returns to the entry screen, not to an earlier guest visit.
  useEffect(() => {
    if (!session) return;
    leaveGuest(null);
    setError(null);
  }, [session, leaveGuest]);

  const memberId = session?.user.id;
  const loseSession = useCallback(
    (code: string) => {
      if (code === 'guest_expired') return leaveGuest('guest');
      setOption('member');
      setError(messageForCode('session_expired'));
      void signOut();
    },
    [leaveGuest, signOut]
  );

  if (session && recovering) return <NewPasswordScreen onDone={() => setRecovering(false)} />;
  if (memberId) {
    return <Chat key={memberId} guestToken={null} onLeave={() => void signOut()} onSessionLost={loseSession} />;
  }
  if (loading) return <LoadingScreen />;
  if (guestToken && !error) {
    return <Chat key={guestToken} guestToken={guestToken} onLeave={leaveGuest} onSessionLost={loseSession} />;
  }
  return (
    <EntryScreen
      initialOption={option ?? (error ? 'member' : null)}
      initialError={error}
      onGuest={async (details) => {
        const { token } = await enterAsGuest(details);
        localStorage.setItem(GUEST_KEY, token);
        setError(null);
        setGuestToken(token);
      }}
    />
  );
}

interface ChatProps {
  guestToken: string | null;
  onLeave: (next: EntryOption | null) => void;
  onSessionLost: (code: string) => void;
}

function Chat({ guestToken, onLeave, onSessionLost }: ChatProps) {
  const engine = useMemo(() => new ChatEngine(onSessionLost), [onSessionLost]);
  const state = useChatState(engine);

  useEffect(() => {
    actAs(guestToken ? { kind: 'guest', token: guestToken } : { kind: 'member' });
    return engine.start();
  }, [engine, guestToken]);

  if (state.phase === 'failed') return <LoadFailedScreen onRetry={engine.retry} onSignOut={() => onLeave(null)} />;
  if (!state.me) return <LoadingScreen />;
  return <ChatScreen engine={engine} state={state} me={state.me} onLeave={onLeave} />;
}
