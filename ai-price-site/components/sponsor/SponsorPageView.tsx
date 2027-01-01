import type { Metadata } from "next";
import { ArrowRight, Ban, Check } from "lucide-react";
import AuxiliaryStyles from "../AuxiliaryStyles";
import ContactTicketForm from "../contact/ContactTicketForm";
import { getSponsorCopy, getSponsorEmail, type SponsorLocale } from "../../lib/sponsor-copy";
import SponsorCopyEmailButton from "./SponsorCopyEmailButton";
import SponsorPlacementSandbox from "./SponsorPlacementSandbox";

export function getSponsorPageMetadata(locale: SponsorLocale): Metadata {
  const copy = getSponsorCopy(locale);
  return {
    title: copy.metaTitle,
    description: copy.metaDescription,
    robots: { index: false, follow: true },
  };
}

function SectionHeading({ kicker, h2, desc }: { kicker: string; h2: string; desc?: string }) {
  return (
    <div className="gs-sponsor-sec-head">
      <div>
        <span className="gs-sponsor-mono-label">{kicker}</span>
        <h2 className="gs-sponsor-h2">{h2}</h2>
      </div>
      {desc && <p className="gs-sponsor-sec-desc">{desc}</p>}
    </div>
  );
}

export default function SponsorPageView({ locale }: { locale: SponsorLocale }) {
  const resolvedLocale = locale;
  const copy = getSponsorCopy(resolvedLocale);
  const { hero, audience, placements, contactSection: contact } = copy;
  const email = getSponsorEmail();

  return (
    <div className="gs-public-unified gs-sponsor-scope" data-sponsor-locale={resolvedLocale}>
      <AuxiliaryStyles kind="contact" />
      <section className="gs-sponsor-hero">
        <div className="gs-sponsor-wrap">
          <div className="gs-sponsor-hero-meta">
            <span className="gs-sponsor-mono-label">{hero.kicker}</span>
            <span className="gs-sponsor-hero-status"><i className="gs-sponsor-dot" aria-hidden="true" />{hero.status}</span>
          </div>
          <h1 className="gs-sponsor-h1">{hero.h1}</h1>
          <div className="gs-sponsor-hero-bottom">
            <p className="gs-sponsor-lead">{hero.lead}</p>
            <div className="gs-sponsor-hero-ctas">
              <a href="#sandbox" className="gs-sponsor-btn-lime" data-gs-ui="button">
                {hero.ctaPrimary}<ArrowRight size={16} aria-hidden="true" />
              </a>
              <a href="#contact-form" className="gs-sponsor-btn-ghost" data-gs-ui="button">{hero.ctaSecondary}</a>
            </div>
          </div>
          <div className="gs-sponsor-ledger">
            {copy.metrics.map(({ value, label, detail }) => {
              const [number, ...unit] = value.split(" ");
              return (
                <div className="gs-sponsor-ledger-cell" key={label}>
                  <div className="gs-sponsor-ledger-num">{number}{unit.length > 0 && <span> {unit.join(" ")}</span>}</div>
                  <div className="gs-sponsor-ledger-title">{label}</div>
                  <div className="gs-sponsor-ledger-sub">{detail}</div>
                </div>
              );
            })}
          </div>
          <p className="gs-sponsor-ledger-note">{copy.methodologyNote}</p>
        </div>
      </section>

      <SponsorPlacementSandbox locale={resolvedLocale} copy={copy.sandbox} pages={copy.sandboxPages} />

      <section className="gs-sponsor-section" id="audience">
        <div className="gs-sponsor-wrap">
          <SectionHeading {...audience} />
          <div className="gs-sponsor-split-ledger">
            {[audience.zh, audience.en].map((track) => (
              <article className="gs-sponsor-track" key={track.route}>
                <div className="gs-sponsor-track-top">
                  <h3 className="gs-sponsor-mono-label">{track.route}</h3>
                  <span className="gs-sponsor-pill-low">{track.pill}</span>
                </div>
                {"clicksNum" in track ? (
                  <>
                    <div className="gs-sponsor-track-stats">
                      <div>
                        <strong className="gs-sponsor-stat-big">{track.clicksNum}</strong>
                        <span className="gs-sponsor-stat-lbl">{track.clicksLbl}</span>
                      </div>
                      <div>
                        <strong className="gs-sponsor-stat-big gs-sponsor-stat-accent">{track.ctrNum}</strong>
                        <span className="gs-sponsor-stat-lbl">{track.ctrLbl}</span>
                      </div>
                    </div>
                    <div className="gs-sponsor-bar-thin" aria-hidden="true"><i /></div>
                    <p>{track.desc}</p>
                  </>
                ) : (
                  <>
                    <div className="gs-sponsor-track-stats">
                      <div>
                        <strong className="gs-sponsor-stat-big gs-sponsor-stat-accent">{track.growthNum}</strong>
                        <span className="gs-sponsor-stat-lbl">{track.growthLbl}</span>
                      </div>
                      <div className="gs-sponsor-mini-bars" aria-hidden="true">
                        <span className="is-base" /><span className="is-mid" /><span className="is-hi" /><span className="is-top" />
                      </div>
                    </div>
                    <p>{track.desc}</p>
                    <div className="gs-sponsor-meta-list">{track.pagesMeta}</div>
                    <div className="gs-sponsor-meta-list">{track.regionsMeta}</div>
                  </>
                )}
                <div className="gs-sponsor-fit-divider">
                  <strong className="gs-sponsor-fit-title">{track.fitTitle}</strong>
                  <ul className="gs-sponsor-check-list">
                    {track.fit.map((item) => <li key={item}><Check size={16} aria-hidden="true" />{item}</li>)}
                  </ul>
                  {"exclusion" in track ? (
                    <div className="gs-sponsor-policy-ban"><Ban size={16} aria-hidden="true" />{track.exclusion}</div>
                  ) : (
                    <div className="gs-sponsor-policy-models">
                      {track.modelsLabel}
                      {track.models.map((model) => <span className="gs-sponsor-pill-muted" key={model}>{model}</span>)}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
          <div className="gs-sponsor-cats-strip"><strong>{audience.catsLabel}</strong><span>{audience.catsText}</span></div>
        </div>
      </section>

      <section className="gs-sponsor-section gs-sponsor-section-border" id="placements">
        <div className="gs-sponsor-wrap">
          <SectionHeading {...placements} />
          <div className="gs-sponsor-spec-matrix">
            <div className="gs-sponsor-spec-cols">
              {placements.items.map((item) => (
                <article key={item.num} className={item.featured ? "gs-sponsor-spec-col is-featured" : "gs-sponsor-spec-col"}>
                  <div className="gs-sponsor-spec-head">
                    <span className="gs-sponsor-spec-num">{item.num}</span>
                    <span className={item.featured ? "gs-sponsor-pill-low" : "gs-sponsor-pill-muted"}>{item.badge}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                  <dl className="gs-sponsor-spec-dl">
                    {item.specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                  </dl>
                </article>
              ))}
            </div>
            <div className="gs-sponsor-rate-bar">
              <div>
                <strong>{placements.schedule}</strong>
                <p>{copy.pricingNotice}</p>
                <small>{placements.delivery}</small>
              </div>
              <a href="#contact-form" className="gs-sponsor-btn-ink" data-gs-ui="button">
                {placements.cta}<ArrowRight size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="gs-sponsor-section gs-sponsor-section-border" id="safety">
        <div className="gs-sponsor-wrap">
          <SectionHeading kicker={copy.safetyKicker} h2={copy.brandSafetyTitle} />
          <div className="gs-sponsor-safety-grid">
            {copy.brandSafety.map(({ num, title, desc }) => (
              <article className="gs-sponsor-safety-item" key={num}>
                <span className="gs-sponsor-safety-num">{num}</span>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
          <div className="gs-sponsor-process">
            {copy.processSteps.map(({ num, title, desc }) => (
              <div className="gs-sponsor-step" key={num}>
                <span className="gs-sponsor-step-badge" data-gs-ui="tag">{num}</span>
                <div><strong>{title}</strong><p>{desc}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="gs-sponsor-section gs-sponsor-section-border" id="sponsor-contact">
        <div className="gs-sponsor-wrap gs-sponsor-contact-grid">
          <div>
            <span className="gs-sponsor-mono-label">{contact.kicker}</span>
            <h2 className="gs-sponsor-h2">{contact.h2}</h2>
            <p className="gs-sponsor-sec-desc">{contact.desc}</p>
            <div className="gs-sponsor-channels">
              <div className="gs-sponsor-channel-row">
                <div><span>{contact.emailLabel}</span><a href={`mailto:${email}`}>{email}</a></div>
                <SponsorCopyEmailButton email={email} copy={contact.copy} copied={contact.copied} failed={contact.failed} />
              </div>
            </div>
            <ul className="gs-sponsor-brief-list">
              {contact.brief.map((item) => <li key={item}><i className="gs-sponsor-dot" aria-hidden="true" />{item}</li>)}
            </ul>
            <a href="#placements" className="gs-sponsor-formats-link">{placements.kicker}</a>
          </div>
          <ContactTicketForm canvas locale={resolvedLocale} initialCategory="advertising" />
        </div>
      </section>
    </div>
  );
}
