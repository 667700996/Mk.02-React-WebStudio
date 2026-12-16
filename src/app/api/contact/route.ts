import { NextResponse } from 'next/server';
import { validateContact } from '@/lib/contact';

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

  // Delivery hook: connect an email provider or CRM here, then answer 202. Until then, never claim receipt.
  // Personal data is deliberately not logged.
  return NextResponse.json({ message: 'Message delivery is not configured. Please write by email.' }, { status: 501 });
}
