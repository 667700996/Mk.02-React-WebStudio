'use client';

import { ChangeEvent, FocusEvent, FormEvent, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import {
  MESSAGE_MAX,
  contactReasons,
  validateContact,
  type ContactErrors,
  type ContactFields,
} from '@/lib/contact';
import { siteConfig } from '@/lib/siteConfig';

const initial: ContactFields = { name: '', email: '', company: '', reason: 'Opportunity', message: '' };

type FieldName = keyof ContactFields;

export default function ContactForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [fields, setFields] = useState(initial);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [sent, setSent] = useState(false);

  const errors: ContactErrors = validateContact(fields);
  const visibleError = (name: FieldName) => (touched[name] ? errors[name] : undefined);

  const onChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = event.target;
    setFields((current) => ({ ...current, [name]: value }));
    setSent(false);
  };

  const onBlur = (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const name = event.target.name as FieldName;
    if (fields[name].trim()) setTouched((current) => ({ ...current, [name]: true }));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched({ name: true, email: true, message: true, reason: true });

    const firstInvalid = (Object.keys(errors) as FieldName[])[0];
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    const subject = `${fields.reason} — ${fields.name.trim()}${fields.company.trim() ? ` / ${fields.company.trim()}` : ''}`;
    const body = `Hi Commonline,\n\n${fields.message.trim()}\n\n—\n${fields.name.trim()}\n${fields.email.trim()}${
      fields.company.trim() ? `\n${fields.company.trim()}` : ''
    }`;
    window.location.href = `mailto:${siteConfig.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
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

  return (
    <form ref={formRef} className="contact-form" onSubmit={onSubmit} noValidate>
      <div className="field">
        <label htmlFor="contact-name">Your name</label>
        <input {...field('name')} autoComplete="name" onBlur={onBlur} required />
        {errorFor('name')}
      </div>

      <div className="field">
        <label htmlFor="contact-email">Email address</label>
        <input {...field('email')} type="email" inputMode="email" autoComplete="email" onBlur={onBlur} required />
        {errorFor('email')}
      </div>

      <div className="field">
        <label htmlFor="contact-company">
          Company <span className="t-meta">Optional</span>
        </label>
        <input {...field('company')} autoComplete="organization" />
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
        <button type="submit" className="button button--solid">
          Open in email <Icon name="arrow-up-right" />
        </button>
        <p className="t-meta" role="status">
          {sent
            ? `Your email app should open with the message drafted. Nothing happened? Write to ${siteConfig.email}.`
            : 'Drafts the message in your email app — nothing is stored.'}
        </p>
      </div>
    </form>
  );
}
