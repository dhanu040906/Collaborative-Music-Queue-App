// Remember which room an invite link pointed to while the user signs in.
// Only well-formed room paths are accepted, so this can never become an open redirect.
const KEY = 'mc_return_to';
const ROOM_PATH = /^\/room\/[A-Za-z0-9]{4,8}$/;

export function rememberRoom(code) {
  const path = `/room/${code}`;
  try { if (ROOM_PATH.test(path)) sessionStorage.setItem(KEY, path); } catch { /* storage blocked */ }
}

/** Returns the saved room path (and forgets it), or null. */
export function takeReturnTo() {
  try {
    const path = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return path && ROOM_PATH.test(path) ? path : null;
  } catch {
    return null;
  }
}
