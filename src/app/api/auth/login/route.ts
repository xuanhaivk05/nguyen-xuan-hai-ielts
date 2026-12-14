import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSchema, getPool, isDatabaseConfigured } from '@/lib/server/db';
import {
  createSessionToken,
  getSessionCookieOptions,
  verifyPasswordScrypt,
} from '@/lib/server/session';

const LoginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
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

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { configured: true, error: 'Vui lòng nhập tên tài khoản và mật khẩu.' },
      { status: 400 },
    );
  }

  const username = parsed.data.username.toLowerCase();

  try {
    await ensureSchema();
    const pool = getPool();
    const result = await pool.query<{
      username: string;
      display_name: string;
      avatar_url: string;
      password_hash: string;
      created_at: Date;
    }>(
      `SELECT username, display_name, avatar_url, password_hash, created_at
       FROM nxh_users
       WHERE username = $1
       LIMIT 1`,
      [username],
    );

    const row = result.rows[0];
    if (!row) {
      return NextResponse.json(
        {
          configured: true,
          error: 'Không tìm thấy tài khoản này. Vui lòng kiểm tra lại hoặc đăng ký mới.',
        },
        { status: 401 },
      );
    }

    if (!verifyPasswordScrypt(parsed.data.password, row.password_hash)) {
      return NextResponse.json(
        { configured: true, error: 'Mật khẩu không chính xác.' },
        { status: 401 },
      );
    }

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
      { configured: true, error: 'Không thể đăng nhập lúc này. Vui lòng thử lại.' },
      { status: 500 },
    );
  }
}
