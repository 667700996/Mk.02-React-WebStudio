import ContactForm from '@/components/contact/ContactForm';
import CopyEmail from '@/components/contact/CopyEmail';
import SectionHead from '@/components/SectionHead';
import { siteConfig } from '@/lib/siteConfig';

export default function ContactPage() {
  return (
    <>
      <header className="container page-hero">
        <p className="t-meta page-hero__kicker">
          <span className="status-dot" /> Available for select opportunities
        </p>
        <h1 className="t-display page-hero__title">
          Let’s make the next
          <br />
          <span className="t-mute">thing matter.</span>
        </h1>
        <CopyEmail email={siteConfig.email} />
      </header>

      <section className="section container" aria-labelledby="form-title">
        <div className="grid">
          <SectionHead index="01" label="Message" aside="Reply within 1–2 days" />
          <div className="contact-intro">
            <h2 id="form-title" className="t-h2">
              Tell me what
              <br />
              <span className="t-mute">you’re building.</span>
            </h2>
            <p className="t-body">
              Roles, ambitious products, creative collaborations, or the problem nobody has quite solved yet.
            </p>
          </div>
          <ContactForm delivers={Boolean(process.env.CONTACT_WEBHOOK_URL)} />
        </div>
      </section>
    </>
  );
}
