export const USERS_STORAGE_KEY = 'nxh-ielts-users-v1' as const;
export const ACTIVE_USER_STORAGE_KEY = 'nxh-ielts-active-user-v1' as const;
export const AUTH_UPDATED_EVENT = 'nxh-ielts-auth-updated' as const;

export const CARTOON_AVATARS = [
  { id: 'cat', src: '/avatars/cat.svg', label: 'Mèo Cam' },
  { id: 'panda', src: '/avatars/panda.svg', label: 'Gấu Trúc' },
  { id: 'fox', src: '/avatars/fox.svg', label: 'Cáo Nhỏ' },
  { id: 'bunny', src: '/avatars/bunny.svg', label: 'Thỏ Trắng' },
  { id: 'bear', src: '/avatars/bear.svg', label: 'Gấu Nâu' },
  { id: 'owl', src: '/avatars/owl.svg', label: 'Cú Tím' },
] as const;

export type UserProfile = {
  username: string;
  displayName: string;
  avatarUrl: string;
  createdAt: string;
};

type StoredUserRecord = UserProfile & {
  salt: string;
  passwordHash: string;
};

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for minimal test environments without SubtleCrypto
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function makeSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 12);
  }
  return Math.random().toString(36).slice(2, 12);
}

function readUsersMap(): Record<string, StoredUserRecord> {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, StoredUserRecord>;
  } catch {
    return {};
  }
}

function writeUsersMap(map: Record<string, StoredUserRecord>): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function toPublicProfile(record: StoredUserRecord): UserProfile {
  return {
    username: record.username,
    displayName: record.displayName,
    avatarUrl: record.avatarUrl,
    createdAt: record.createdAt,
  };
}

function notifyAuthUpdated(): void {
  if (!isBrowser()) return;
  window.dispatchEvent(new CustomEvent(AUTH_UPDATED_EVENT));
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isUsernameTaken(username: string): boolean {
  const normalized = normalizeUsername(username);
  if (!normalized) return false;
  const users = readUsersMap();
  return Boolean(users[normalized]);
}

export function getActiveUser(): UserProfile | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (
      typeof parsed.username === 'string' &&
      parsed.username.trim().length > 0 &&
      typeof parsed.displayName === 'string' &&
      typeof parsed.avatarUrl === 'string'
    ) {
      return {
        username: parsed.username,
        displayName: parsed.displayName,
        avatarUrl: parsed.avatarUrl,
        createdAt:
          typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getActiveAccountScope(): string | null {
  return getActiveUser()?.username ?? null;
}

export function setActiveUserSession(profile: UserProfile | null): void {
  if (!isBrowser()) return;
  try {
    if (profile) {
      window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(profile));
    } else {
      window.localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  notifyAuthUpdated();
}

export async function syncSessionFromServer(): Promise<UserProfile | null> {
  if (!isBrowser() || typeof fetch !== 'function') return getActiveUser();
  try {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    const data = (await res.json()) as { configured?: boolean; user?: UserProfile | null };
    if (data.configured) {
      const serverUser = data.user ?? null;
      setActiveUserSession(serverUser);
      return serverUser;
    }
  } catch {
    // Fallback to local session when server is unreachable or in tests
  }
  return getActiveUser();
}

export async function registerAccount(input: {
  username: string;
  password: string;
  displayName: string;
  avatarUrl: string;
}): Promise<{ ok: true; user: UserProfile } | { ok: false; error: string }> {
  if (isBrowser() && typeof fetch === 'function') {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        user?: UserProfile;
        error?: string;
      };
      if (data.configured) {
        if (res.ok && data.user) {
          setActiveUserSession(data.user);
          return { ok: true, user: data.user };
        }
        return { ok: false, error: data.error || 'Không thể đăng ký tài khoản.' };
      }
    } catch {
      // Fallback to local registration when running offline or in unit tests
    }
  }

  const username = normalizeUsername(input.username);
  const displayName = input.displayName.trim();
  const password = input.password;

  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    return {
      ok: false,
      error:
        'Tên tài khoản cần từ 3–32 ký tự (chỉ gồm chữ cái không dấu, số, dấu chấm hoặc gạch dưới).',
    };
  }

  if (password.length < 4) {
    return { ok: false, error: 'Mật khẩu phải có ít nhất 4 ký tự.' };
  }

  if (!displayName) {
    return { ok: false, error: 'Vui lòng nhập tên hiển thị của bạn.' };
  }

  const users = readUsersMap();
  if (users[username]) {
    return {
      ok: false,
      error: 'Tên tài khoản đã được sử dụng.',
    };
  }

  const salt = makeSalt();
  const passwordHash = await hashPassword(password, salt);
  const record: StoredUserRecord = {
    username,
    displayName,
    avatarUrl: input.avatarUrl || CARTOON_AVATARS[0].src,
    createdAt: new Date().toISOString(),
    salt,
    passwordHash,
  };

  users[username] = record;
  writeUsersMap(users);

  const profile = toPublicProfile(record);
  setActiveUserSession(profile);
  return { ok: true, user: profile };
}

export async function loginAccount(input: {
  username: string;
  password: string;
}): Promise<{ ok: true; user: UserProfile } | { ok: false; error: string }> {
  if (isBrowser() && typeof fetch === 'function') {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        user?: UserProfile;
        error?: string;
      };
      if (data.configured) {
        if (res.ok && data.user) {
          setActiveUserSession(data.user);
          return { ok: true, user: data.user };
        }
        return { ok: false, error: data.error || 'Không thể đăng nhập.' };
      }
    } catch {
      // Fallback to local login when running offline or in unit tests
    }
  }

  const username = normalizeUsername(input.username);
  const users = readUsersMap();
  const record = users[username];

  if (!record) {
    return {
      ok: false,
      error: 'Không tìm thấy tài khoản này. Vui lòng kiểm tra lại hoặc đăng ký mới.',
    };
  }

  const candidateHash = await hashPassword(input.password, record.salt);
  if (candidateHash !== record.passwordHash) {
    return { ok: false, error: 'Mật khẩu không chính xác.' };
  }

  const profile = toPublicProfile(record);
  setActiveUserSession(profile);
  return { ok: true, user: profile };
}

export function updateActiveUserProfile(
  updates: Partial<Pick<UserProfile, 'displayName' | 'avatarUrl'>>,
): UserProfile | null {
  const active = getActiveUser();
  if (!active) return null;

  const users = readUsersMap();
  const record = users[active.username];
  const nextProfile: UserProfile = {
    ...active,
    ...(updates.displayName?.trim() ? { displayName: updates.displayName.trim() } : {}),
    ...(updates.avatarUrl ? { avatarUrl: updates.avatarUrl } : {}),
  };

  if (record) {
    users[active.username] = {
      ...record,
      displayName: nextProfile.displayName,
      avatarUrl: nextProfile.avatarUrl,
    };
    writeUsersMap(users);
  }

  setActiveUserSession(nextProfile);

  if (isBrowser() && typeof fetch === 'function') {
    void fetch('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...(updates.displayName?.trim() ? { displayName: updates.displayName.trim() } : {}),
        ...(updates.avatarUrl ? { avatarUrl: updates.avatarUrl } : {}),
      }),
    }).catch(() => undefined);
  }

  return nextProfile;
}

export function logoutAccount(): void {
  setActiveUserSession(null);
  if (isBrowser() && typeof fetch === 'function') {
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => undefined);
  }
}
