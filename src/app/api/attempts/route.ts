import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureSchema, getPool, isDatabaseConfigured } from '@/lib/server/db';
import { getSessionUsername } from '@/lib/server/session';
import type { SavedAttempt } from '@/types/contracts';

const AttemptEnvelopeSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().min(1),
});

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ configured: false, attempts: [] }, { status: 503 });
  }

  const username = await getSessionUsername();
  if (!username) {
    return NextResponse.json({ configured: true, attempts: [] }, { status: 401 });
  }

  try {
    await ensureSchema();
    const pool = getPool();
    const result = await pool.query<{ payload: SavedAttempt }>(
      `SELECT payload
       FROM nxh_attempts
       WHERE username = $1
       ORDER BY created_at DESC`,
      [username],
    );

    return NextResponse.json({
      configured: true,
      attempts: result.rows.map((r) => r.payload),
    });
  } catch {
    return NextResponse.json({ configured: true, attempts: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ configured: false }, { status: 503 });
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

  const parsed = AttemptEnvelopeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { configured: true, error: 'Invalid attempt payload.' },
      { status: 400 },
    );
  }

  try {
    await ensureSchema();
    const pool = getPool();
    const createdAt = Number.isNaN(Date.parse(parsed.data.createdAt))
      ? new Date().toISOString()
      : parsed.data.createdAt;

    await pool.query(
      `INSERT INTO nxh_attempts (id, username, created_at, payload)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (username, id)
       DO UPDATE SET payload = EXCLUDED.payload, created_at = EXCLUDED.created_at`,
      [parsed.data.id, username, createdAt, JSON.stringify(body)],
    );

    return NextResponse.json({ configured: true, ok: true });
  } catch {
    return NextResponse.json(
      { configured: true, error: 'Failed to save attempt.' },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ configured: false }, { status: 503 });
  }

  const username = await getSessionUsername();
  if (!username) {
    return NextResponse.json({ configured: true, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await ensureSchema();
    const pool = getPool();
    await pool.query(`DELETE FROM nxh_attempts WHERE username = $1`, [username]);
    return NextResponse.json({ configured: true, ok: true });
  } catch {
    return NextResponse.json(
      { configured: true, error: 'Failed to clear attempts.' },
      { status: 500 },
    );
  }
}
