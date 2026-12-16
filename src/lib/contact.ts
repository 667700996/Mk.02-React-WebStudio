export const contactReasons = ['Opportunity', 'Project', 'Collaboration', 'Something else'] as const;

export const MESSAGE_MAX = 2000;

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

  if (!name) errors.name = 'Please tell me your name.';
  if (!email) errors.email = 'An email address is needed to reply.';
  else if (!EMAIL_PATTERN.test(email)) errors.email = 'That email address doesn’t look complete.';
  if (fields.reason && !(contactReasons as readonly unknown[]).includes(fields.reason)) errors.reason = 'Choose one of the options.';
  if (message.length < 10) errors.message = 'A sentence or two of context helps — at least 10 characters.';
  else if (message.length > MESSAGE_MAX) errors.message = `Please keep it under ${MESSAGE_MAX} characters.`;

  return errors;
}
