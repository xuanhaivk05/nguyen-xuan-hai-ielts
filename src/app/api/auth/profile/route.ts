import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSchema, getPool, isDatabaseConfigured } from '@/lib/server/db';
import { getSessionUsername } from '@/lib/server/session';

const ProfileUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  avatarUrl: z.string().min(1).max(600000).optional(),
});

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ configured: false, user: null }, { status: 503 });
  }

  const username = await getSessionUsername();
  if (!username) {
    return NextResponse.json({ configured: true, error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ configured: true, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = ProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { configured: true, error: 'Invalid profile update.' },
      { status: 400 },
    );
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
      `UPDATE nxh_users
       SET display_name = COALESCE($2, display_name),
           avatar_url = COALESCE($3, avatar_url)
       WHERE username = $1
       RETURNING username, display_name, avatar_url, created_at`,
      [username, parsed.data.displayName ?? null, parsed.data.avatarUrl ?? null],
    );

    const row = result.rows[0];
    if (!row) {
      return NextResponse.json({ configured: true, error: 'User not found.' }, { status: 404 });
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
    return NextResponse.json(
      { configured: true, error: 'Failed to update profile.' },
      { status: 500 },
    );
  }
}
