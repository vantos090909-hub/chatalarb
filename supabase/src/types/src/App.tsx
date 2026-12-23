import { useEffect, useMemo, useState } from 'react';
import type { ChatMessage, GlobalAlert, Profile, Room } from '../chat';

const INITIAL_ROOMS: Room[] = [
  {
    id: 'room-general',
    name: 'الغرفة العامة',
    accent_color: '#0ea5e9',
    pinned_message: 'أهلاً بكم في شات العرب — التزموا بالأدب والاحترام.',
  },
  {
    id: 'room-vip',
    name: 'صالة VIP',
    accent_color: '#f59e0b',
    pinned_message: 'غرفة مخصصة للأعضاء المميزين.',
  },
];

const INITIAL_PROFILE: Profile = {
  id: 'local-guest',
  username: 'زائر',
  role: 'guest',
  level: 1,
  points: 0,
  country: 'سوريا',
  gender: 'other',
  name_color: '#38bdf8',
  text_color: '#e2e8f0',
  sound_enabled: true,
  block_private_media: false,
  hide_friends: false,
  bio: '',
};

export function App() {
  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);
  const [rooms] = useState<Room[]>(INITIAL_ROOMS);
  const [activeRoomId, setActiveRoomId] = useState<string>('room-general');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [alerts] = useState<GlobalAlert[]>([]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? rooms[0],
    [rooms, activeRoomId]
  );

  useEffect(() => {
    document.title = `شات العرب — ${activeRoom.name}`;
  }, [activeRoom.name]);

  const roomMessages = useMemo(
    () => messages.filter((m) => !m.is_private && m.room_id === activeRoom.id && !m.deleted_for_both),
    [messages, activeRoom.id]
  );

  function handleSend() {
    const text = draft.trim();
    if (!text) return;

    const newMsg: ChatMessage = {
      id: crypto.randomUUID(),
      room_id: activeRoom.id,
      sender_id: profile.id,
      is_private: false,
      kind: 'text',
      content: text,
      deleted_for_both: false,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, newMsg]);
    setDraft('');
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#090d16] text-[#e2e8f0] flex flex-col">
      <header className="border-b border-slate-800 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-sky-400">شات العرب</h1>
          <p className="text-xs text-slate-400">{activeRoom.name}</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={profile.username}
            onChange={(e) => setProfile((p) => ({ ...p, username: e.target.value || 'زائر' }))}
            className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm w-28"
            aria-label="اسم المستخدم"
          />
        </div>
      </header>

      {alerts.filter((a) => a.active).map((alert) => (
        <div key={alert.id} className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-sm text-amber-200">
          {alert.message}
        </div>
      ))}

      <div className="flex-1 grid grid-cols-1 md:grid-cols-[240px_1fr]">
        <aside className="border-b md:border-b-0 md:border-l border-slate-800 p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-400">الغرف</div>
          {rooms.map((room) => (
            <button
              key={room.id}
              type="button"
              onClick={() => setActiveRoomId(room.id)}
              className={`w-full text-right px-3 py-2 rounded text-sm transition ${
                room.id === activeRoom.id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'hover:bg-slate-900 text-slate-300'
              }`}
            >
              {room.name}
            </button>
          ))}
        </aside>

        <main className="flex flex-col h-[calc(100vh-120px)]">
          {activeRoom.pinned_message && (
            <div className="px-4 py-2 text-xs bg-slate-900/80 border-b border-slate-800 text-slate-300">
              {activeRoom.pinned_message}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {roomMessages.length === 0 ? (
              <p className="text-sm text-slate-500">لا توجد رسائل بعد في هذه الغرفة.</p>
            ) : (
              roomMessages.map((msg) => (
                <div key={msg.id} className="text-sm break-words">
                  {msg.content}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="border-t border-slate-800 p-3 flex items-center gap-2"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="اكتب رسالتك..."
              className="flex-1 bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm"
              aria-label="نص الرسالة"
            />
            <button type="submit" className="bg-sky-500 text-white rounded px-4 py-2 text-sm">
              إرسال
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}
