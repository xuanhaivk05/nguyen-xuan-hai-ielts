import { NextResponse } from 'next/server';
import { ensureSchema, getPool, isDatabaseConfigured } from '@/lib/server/db';
import { getSessionUsername } from '@/lib/server/session';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ configured: false, user: null });
  }

  const username = await getSessionUsername();
  if (!username) {
    return NextResponse.json({ configured: true, user: null });
  }

  try {
    await ensureSchema();
    const pool = getPool();
    const result = await pool.query<{
      username: string;
      display_name: string;
      avatar_url: string;
      created_at: Date;
    }>(
      `SELECT username, display_name, avatar_url, created_at
       FROM nxh_users
       WHERE username = $1
       LIMIT 1`,
      [username],
    );

    const row = result.rows[0];
    if (!row) {
      return NextResponse.json({ configured: true, user: null });
    }

    return NextResponse.json({
      configured: true,
      user: {
        username: row.username,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        createdAt: new Date(row.created_at).toISOString(),
      },
    });
  } catch {
    return NextResponse.json({ configured: true, user: null }, { status: 500 });
  }
}
