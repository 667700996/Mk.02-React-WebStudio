import { NextResponse } from 'next/server';
import { validateContact, type ContactFields } from '@/lib/contact';

export async function POST(request: Request) {
  let body: Partial<ContactFields>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'Request body must be JSON.' }, { status: 400 });
  }

  const errors = validateContact(body);
  if (Object.keys(errors).length) {
    return NextResponse.json({ message: 'Validation failed.', errors }, { status: 422 });
  }

  // Delivery hook: connect an email provider or CRM here. Personal data is deliberately not logged.
  return NextResponse.json({ message: 'Received.' }, { status: 202 });
}
