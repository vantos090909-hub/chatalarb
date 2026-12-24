const KEY = 'chat-open-profile';

// Kept for the visit, so signing in first does not lose the profile the link was for.
const asked = new URLSearchParams(location.search).get('u');
if (asked && /^\d{1,12}$/.test(asked)) {
  sessionStorage.setItem(KEY, asked);
  const url = new URL(location.href);
  url.searchParams.delete('u');
  history.replaceState(null, '', url);
}

export const profileLink = (no: number) => `${location.origin}/?u=${no}`;

/** The account number of a profile link this visit began with, once. */
export function takeProfileLink(): string | null {
  const no = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return no;
}
