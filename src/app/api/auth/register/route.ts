import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSchema, getPool, isDatabaseConfigured } from '@/lib/server/db';
import {
  createSessionToken,
  getSessionCookieOptions,
  hashPasswordScrypt,
} from '@/lib/server/session';

const RegisterSchema = z.object({
  username: z.string().trim().min(3).max(32),
  password: z.string().min(4).max(128),
  displayName: z.string().trim().min(1).max(60),
  avatarUrl: z.string().min(1).max(600000).optional(),
});

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { configured: false, error: 'Server database is not configured.' },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ configured: true, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        configured: true,
        error:
          'Tên tài khoản cần 3–32 ký tự, mật khẩu tối thiểu 4 ký tự và tên hiển thị không được để trống.',
      },
      { status: 400 },
    );
  }

  const username = parsed.data.username.toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    return NextResponse.json(
      {
        configured: true,
        error:
          'Tên tài khoản cần từ 3–32 ký tự (chỉ gồm chữ cái không dấu, số, dấu chấm hoặc gạch dưới).',
      },
      { status: 400 },
    );
  }

  const displayName = parsed.data.displayName.trim();
  const avatarUrl = parsed.data.avatarUrl?.trim() || '/avatars/cat.svg';
  const passwordHash = hashPasswordScrypt(parsed.data.password);

  try {
    await ensureSchema();
    const pool = getPool();
    const result = await pool.query<{
      username: string;
      display_name: string;
      avatar_url: string;
      created_at: Date;
    }>(
      `INSERT INTO nxh_users (username, display_name, avatar_url, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (username) DO NOTHING
       RETURNING username, display_name, avatar_url, created_at`,
      [username, displayName, avatarUrl, passwordHash],
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        { configured: true, error: 'Tên tài khoản đã được sử dụng.' },
        { status: 409 },
      );
    }

    const row = result.rows[0];
    const user = {
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      createdAt: new Date(row.created_at).toISOString(),
    };

    const response = NextResponse.json({ configured: true, user });
    response.cookies.set(getSessionCookieOptions().name, createSessionToken(user.username), {
      ...getSessionCookieOptions(),
    });
    return response;
  } catch {
    return NextResponse.json(
      { configured: true, error: 'Không thể kết nối máy chủ tài khoản. Vui lòng thử lại.' },
      { status: 500 },
    );
  }
}
