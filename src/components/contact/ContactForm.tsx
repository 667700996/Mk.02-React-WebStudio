'use client';

import { ChangeEvent, FocusEvent, FormEvent, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import {
  LINE_MAX,
  MESSAGE_MAX,
  contactReasons,
  validateContact,
  type ContactErrors,
  type ContactFields,
} from '@/lib/contact';
import { siteConfig } from '@/lib/siteConfig';

const initial: ContactFields = { name: '', email: '', company: '', reason: 'Opportunity', message: '' };

type FieldName = keyof ContactFields;

type Outcome = 'drafted' | 'sending' | 'sent' | 'failed';

/** `delivers`: the site can send the message itself. Otherwise the form drafts an email. */
export default function ContactForm({ delivers }: { delivers: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [fields, setFields] = useState(initial);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const errors: ContactErrors = validateContact(fields);
  const visibleError = (name: FieldName) => (touched[name] ? errors[name] : undefined);

  const onChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = event.target;
    setFields((current) => ({ ...current, [name]: value }));
    setOutcome(null);
  };

  const onBlur = (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const name = event.target.name as FieldName;
    if (fields[name].trim()) setTouched((current) => ({ ...current, [name]: true }));
  };

  const send = async () => {
    setOutcome('sending');
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    }).catch(() => null);
    setOutcome(response?.ok ? 'sent' : 'failed');
    if (!response?.ok) return;
    setFields(initial);
    setTouched({});
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (outcome === 'sending') return;
    setTouched({ name: true, email: true, message: true, reason: true });

    const firstInvalid = (Object.keys(errors) as FieldName[])[0];
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    if (delivers) {
      void send();
      return;
    }

    const subject = `${fields.reason} — ${fields.name.trim()}${fields.company.trim() ? ` / ${fields.company.trim()}` : ''}`;
    const body = `Hi Commonline,\n\n${fields.message.trim()}\n\n—\n${fields.name.trim()}\n${fields.email.trim()}${
      fields.company.trim() ? `\n${fields.company.trim()}` : ''
    }`;
    window.location.href = `mailto:${siteConfig.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setOutcome('drafted');
  };

  const field = (name: FieldName) => ({
    id: `contact-${name}`,
    name,
    value: fields[name],
    onChange,
    'aria-invalid': visibleError(name) ? true : undefined,
    'aria-describedby': visibleError(name) ? `contact-${name}-error` : undefined,
  });

  const errorFor = (name: FieldName) =>
    visibleError(name) ? (
      <p id={`contact-${name}-error`} className="field__error">
        {visibleError(name)}
      </p>
    ) : null;

  const remaining = MESSAGE_MAX - fields.message.length;
  const status = {
    idle: delivers ? 'Goes straight to the studio, with nothing else attached.' : 'Drafts the message in your email app — nothing is stored.',
    drafted: `Your email app should open with the message drafted. Nothing happened? Write to ${siteConfig.email}.`,
    sending: 'Sending…',
    sent: 'Sent. Thank you — a reply follows within one or two days.',
    failed: `That did not go through, and your message is still here. You can also write to ${siteConfig.email}.`,
  }[outcome ?? 'idle'];

  return (
    <form ref={formRef} className="contact-form" onSubmit={onSubmit} noValidate>
      <div className="field">
        <label htmlFor="contact-name">Your name</label>
        <input {...field('name')} autoComplete="name" maxLength={LINE_MAX} onBlur={onBlur} required />
        {errorFor('name')}
      </div>

      <div className="field">
        <label htmlFor="contact-email">Email address</label>
        <input {...field('email')} type="email" inputMode="email" autoComplete="email" maxLength={LINE_MAX} onBlur={onBlur} required />
        {errorFor('email')}
      </div>

      <div className="field">
        <label htmlFor="contact-company">
          Company <span className="t-meta">Optional</span>
        </label>
        <input {...field('company')} autoComplete="organization" maxLength={LINE_MAX} />
      </div>

      <div className="field field--select">
        <label htmlFor="contact-reason">I’m reaching out about</label>
        <select {...field('reason')}>
          {contactReasons.map((reason) => (
            <option key={reason}>{reason}</option>
          ))}
        </select>
      </div>

      <div className="field field--wide">
        <label htmlFor="contact-message">The interesting part</label>
        <textarea
          {...field('message')}
          rows={6}
          maxLength={MESSAGE_MAX}
          onBlur={onBlur}
          placeholder="A little context, the ambition, and what a great outcome looks like…"
          required
        />
        <div className="field__foot">
          {errorFor('message')}
          <span className="t-meta field__count" data-low={remaining < 100 || undefined}>
            {fields.message.length} / {MESSAGE_MAX}
          </span>
        </div>
      </div>

      <div className="contact-form__submit">
        <button type="submit" className="button button--solid" aria-disabled={outcome === 'sending'}>
          {delivers ? 'Send message' : 'Open in email'} <Icon name="arrow-up-right" />
        </button>
        <p className="t-meta" role="status">{status}</p>
      </div>
    </form>
  );
}
