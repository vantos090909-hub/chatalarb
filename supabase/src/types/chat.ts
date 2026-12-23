export type UserRole = 'guest' | 'member' | 'vip' | 'admin' | 'owner';
export type Gender = 'male' | 'female' | 'other';
export type MessageKind = 'text' | 'image' | 'video' | 'audio';

export interface Profile {
  id: string;
  username: string;
  role: UserRole;
  level: number;
  points: number;
  country: string;
  gender: Gender;
  name_color: string;
  text_color: string;
  sound_enabled: boolean;
  block_private_media: boolean;
  hide_friends: boolean;
  bio: string;
  bio_song_url?: string | null;
  updated_at?: string;
}

export interface Room {
  id: string;
  name: string;
  bg_image?: string | null;
  accent_color: string;
  tenant_id?: string | null;
  rent_expires_at?: string | null;
  pinned_message?: string | null;
}

export interface ChatMessage {
  id: string;
  room_id?: string | null;
  sender_id: string;
  recipient_id?: string | null;
  is_private: boolean;
  kind: MessageKind;
  content: string;
  deleted_for_both: boolean;
  created_at: string;
}

export interface IgnoreEntry {
  blocker_id: string;
  blocked_id: string;
}

export interface ReportEntry {
  id: string;
  reporter_id?: string | null;
  target_user_id?: string | null;
  last_messages: ChatMessage[];
  created_at: string;
}

export interface GlobalAlert {
  id: string;
  author_id?: string | null;
  message: string;
  active: boolean;
  created_at: string;
}
