const list = (text: string) => text.trim().split(/\s+/);

export const EMOJI_GROUPS: { id: string; label: string; items: string[] }[] = [
  {
    id: 'faces',
    label: 'وجوه',
    items: list(`😀 😄 😁 😆 🥹 😅 😂 🤣 🥲 ☺️ 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😋 😛 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 🙁 😣 😖 😫 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 🤗 🤔 🫣 🤭 🫢 🫡 🤫 🫠 🤥 😶 🫥 😐 🫤 😑 😬 🙄 😯 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤧 😷 🤒 🤕 😈 👻 💀 🤖 🫨`),
  },
  {
    id: 'hands',
    label: 'أيدٍ وناس',
    items: list(`👋 🤚 ✋ 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤙 👈 👉 👆 👇 ☝️ 🫵 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✍️ 💪 👀 🧠 👶 🧒 👦 👧 🧑 👨 👩 🧔 👴 👵 🧕 👳 👮 🧑‍🍳 🧑‍🎓 🧑‍💻 🧑‍🚀 🤦 🤷 🙋 💃 🕺`),
  },
  {
    id: 'hearts',
    label: 'قلوب',
    items: list(`❤️ 🩷 🧡 💛 💚 🩵 💙 💜 🤎 🖤 🩶 🤍 💔 ❤️‍🔥 ❤️‍🩹 💕 💞 💓 💗 💖 💘 💝 💌 💋 💯 ✨ ⭐ 🌟 🔥 💥 💫 💦 💤 🎉 🎊 🎁 🎂 🏆 🥇 👑 💎 🧿 🪬 🌙 ☪️ 🕌 🕋 📿`),
  },
  {
    id: 'nature',
    label: 'طبيعة',
    items: list(`🌹 🥀 🌷 🌸 🪷 🌺 🌻 🌼 💐 🌿 ☘️ 🍀 🌴 🌵 🌳 ☀️ ⛅ 🌧️ ⛈️ ❄️ 🌈 🌊 🏜️ 🐪 🐫 🐎 🦅 🦁 🐯 🐺 🦊 🐱 🐶 🐰 🐼 🐨 🐵 🙈 🙉 🙊 🐣 🦋 🐝 🐢 🐬 🕊️`),
  },
  {
    id: 'food',
    label: 'طعام',
    items: list(`☕ 🫖 🍵 🧋 🥤 🧃 🥛 🧉 🍇 🍉 🍊 🍋 🍌 🥭 🍎 🍑 🍒 🍓 🫐 🥝 🍅 🫒 🥑 🌶️ 🫓 🥙 🧆 🍞 🧀 🍳 🍔 🍟 🍕 🌮 🥗 🍝 🍚 🍗 🍖 🍦 🍩 🍪 🍰 🍫 🍯 🍿`),
  },
  {
    id: 'fun',
    label: 'ترفيه',
    items: list(`⚽ 🏀 🏐 🎾 🏓 🥊 🏊 🚴 🎮 🕹️ 🎲 ♟️ 🎯 🎳 🎵 🎶 🎤 🎧 🎸 🎹 🥁 🪘 🎻 🎬 📺 📷 📱 💻 ⌚ 💡 📚 ✏️ 📌 💰 🛒 🚗 🏍️ ✈️ 🚀 ⛵ 🏠 🏝️ 🗺️ ⏰ ✅ ❌ ❓ ❗ ⚠️ 🔔 🔒 🆗`),
  },
];

const RECENT_KEY = 'chat-recent-emoji';

export function recentEmoji(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((item) => typeof item === 'string').slice(0, 16) : [];
  } catch {
    return [];
  }
}

export function rememberEmoji(emoji: string) {
  const next = [emoji, ...recentEmoji().filter((item) => item !== emoji)].slice(0, 16);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

const ONLY_EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[\u200d\ufe0f\s])+$/u;
/** Short emoji-only messages are shown larger, without a bubble. */
export const isBigEmoji = (text: string) => text.length <= 24 && ONLY_EMOJI.test(text);
