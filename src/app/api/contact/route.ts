import { NextResponse } from 'next/server';
import { contactMessage, validateContact } from '@/lib/contact';

/** How long the receiving service may take, in ms, before the visitor is told that it failed. */
const PATIENCE = 8000;

/**
 * Passes a valid message on to `CONTACT_WEBHOOK_URL`, as JSON. Any service that takes a webhook
 * will do: a form backend, an automation, a chat channel's adapter. Receipt is claimed only once
 * that service has claimed it, and personal data is deliberately not logged.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'Request body must be JSON.' }, { status: 400 });
  }

  const errors = validateContact(body);
  if (Object.keys(errors).length) {
    return NextResponse.json({ message: 'Validation failed.', errors }, { status: 422 });
  }

  const webhook = process.env.CONTACT_WEBHOOK_URL;
  if (!webhook) {
    return NextResponse.json({ message: 'Message delivery is not configured. Please write by email.' }, { status: 501 });
  }

  const delivered = await fetch(webhook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(contactMessage(body as Record<string, unknown>)),
    signal: AbortSignal.timeout(PATIENCE),
    cache: 'no-store',
  }).then((response) => response.ok, () => false);

  return delivered
    ? NextResponse.json({ message: 'Message received.' }, { status: 202 })
    : NextResponse.json({ message: 'The message could not be delivered. Please write by email.' }, { status: 502 });
}
