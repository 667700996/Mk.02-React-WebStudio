export const contactReasons = ['Opportunity', 'Project', 'Collaboration', 'Something else'] as const;

export const MESSAGE_MAX = 2000;
/** Room for any real name, company or address; the point is that there is a limit. */
export const LINE_MAX = 200;

export type ContactFields = {
  name: string;
  email: string;
  company: string;
  reason: (typeof contactReasons)[number];
  message: string;
};

export type ContactErrors = Partial<Record<keyof ContactFields, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * Shared by the client form and the API route so both enforce the same contract.
 * Accepts anything: request bodies are untrusted, so wrong types count as missing values.
 */
export function validateContact(input: unknown): ContactErrors {
  const fields = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const errors: ContactErrors = {};
  const name = text(fields.name);
  const email = text(fields.email);
  const message = text(fields.message);
  const tooLong = `Please keep it under ${LINE_MAX} characters.`;

  if (!name) errors.name = 'Please tell me your name.';
  else if (name.length > LINE_MAX) errors.name = tooLong;
  if (!email) errors.email = 'An email address is needed to reply.';
  else if (!EMAIL_PATTERN.test(email)) errors.email = 'That email address doesn’t look complete.';
  else if (email.length > LINE_MAX) errors.email = tooLong;
  if (text(fields.company).length > LINE_MAX) errors.company = tooLong;
  if (fields.reason && !(contactReasons as readonly unknown[]).includes(fields.reason)) errors.reason = 'Choose one of the options.';
  if (message.length < 10) errors.message = 'A sentence or two of context helps — at least 10 characters.';
  else if (message.length > MESSAGE_MAX) errors.message = `Please keep it under ${MESSAGE_MAX} characters.`;

  return errors;
}

/** The fields of a valid message and nothing else that came with them, as they are passed on. */
export function contactMessage(input: Record<string, unknown>): ContactFields {
  return {
    name: text(input.name),
    email: text(input.email),
    company: text(input.company),
    reason: (input.reason || contactReasons[0]) as ContactFields['reason'],
    message: text(input.message),
  };
}
