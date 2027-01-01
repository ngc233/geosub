"use client";

import { useState } from "react";
import { ArrowRight, ArrowUp } from "lucide-react";
import type { SponsorCopy, SponsorLocale } from "../../lib/sponsor-copy";

type Props = {
  locale: SponsorLocale;
  copy: SponsorCopy["sandbox"];
  pages: SponsorCopy["sandboxPages"];
};

export default function SponsorPlacementSandbox({ locale, copy, pages }: Props) {
  const [brand, setBrand] = useState(copy.presets[0]);
  const [page, setPage] = useState(pages[0]);
  const name = brand.name.trim() || copy.fallbackName;
  const logo = name.match(/^[a-z0-9]{1,2}/i)?.[0].toUpperCase() ?? Array.from(name)[0];

  return (
    <section className="gs-sponsor-sandbox" id="sandbox" data-gs-ui="verdict">
      <div className="gs-sponsor-wrap">
        <div className="gs-sponsor-sandbox-head">
          <div>
            <span className="gs-sponsor-sandbox-kicker"><i className="gs-sponsor-dot" aria-hidden="true" />{copy.kicker}</span>
            <h2 className="gs-sponsor-sandbox-h2">{copy.h2}</h2>
          </div>
          <p className="gs-sponsor-sandbox-desc">{copy.desc}</p>
        </div>
        <div className="gs-sponsor-sandbox-grid">
          <div className="gs-sponsor-ctrl">
            <div role="group" aria-label={copy.presetLabel}>
              <span className="gs-sponsor-ctrl-label">{copy.presetLabel}</span>
              <div className="gs-sponsor-chip-row">
                {copy.presets.map((preset) => (
                  <button type="button" key={preset.key} className="gs-sponsor-chip-btn"
                    aria-pressed={brand.key === preset.key} onClick={() => setBrand(preset)}>
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="gs-sponsor-input-group" role="group" aria-label={copy.inputLabel}>
              <span className="gs-sponsor-ctrl-label">{copy.inputLabel}</span>
              <div className="gs-sponsor-input-2col">
                <input className="gs-sponsor-dark-input" maxLength={40} aria-label={copy.namePh}
                  placeholder={copy.namePh} value={brand.name}
                  onChange={(event) => setBrand({ ...brand, key: "", name: event.target.value })} />
                <input className="gs-sponsor-dark-input" maxLength={20} aria-label={copy.ctaPh}
                  placeholder={copy.ctaPh} value={brand.cta}
                  onChange={(event) => setBrand({ ...brand, cta: event.target.value })} />
              </div>
              <input className="gs-sponsor-dark-input" maxLength={90} aria-label={copy.tagPh}
                placeholder={copy.tagPh} value={brand.tagline}
                onChange={(event) => setBrand({ ...brand, tagline: event.target.value })} />
            </div>
            <div role="group" aria-label={copy.pageLabel}>
              <span className="gs-sponsor-ctrl-label">{copy.pageLabel}</span>
              <div className="gs-sponsor-chip-row">
                {pages.map((target) => (
                  <button type="button" key={target.slug} className="gs-sponsor-chip-btn"
                    aria-pressed={page.slug === target.slug} onClick={() => setPage(target)}>
                    {target.title}
                  </button>
                ))}
              </div>
            </div>
            <div className="gs-sponsor-ctrl-hint">{copy.hint}</div>
          </div>
          <div className="gs-sponsor-browser">
            <div className="gs-sponsor-browser-top">
              <span className="gs-sponsor-browser-dots" aria-hidden="true"><i /><i /><i /></span>
              <span className="gs-sponsor-browser-url">geosub.org/{locale}{page.slug}</span>
              <span className="gs-sponsor-browser-tag">{copy.browserTag}</span>
            </div>
            <div className="gs-sponsor-browser-body">
              <div className="gs-sponsor-sim-plan">
                <div><strong>{page.title}</strong><span>{page.subtitle}</span></div>
                <strong className="gs-sponsor-sim-price">{page.price}</strong>
              </div>
              <div className="gs-sponsor-sim-sponsor">
                <div className="gs-sponsor-sim-sponsor-meta">
                  <span className="gs-sponsor-sim-sponsor-badge">{copy.sponsorBadge}</span>
                  <span className="gs-sponsor-sim-rel">{'rel="sponsored nofollow noopener"'}</span>
                </div>
                <div className="gs-sponsor-sim-sponsor-row">
                  <span className="gs-sponsor-sim-logo" data-gs-ui="tag" aria-hidden="true">{logo}</span>
                  <div className="gs-sponsor-sim-copy">
                    <strong>{name}</strong>
                    <span>{brand.tagline.trim() || copy.fallbackTag}</span>
                  </div>
                  <span className="gs-sponsor-sim-cta" data-gs-ui="tag">
                    {brand.cta.trim() || copy.fallbackCta} <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </div>
              </div>
              <div className="gs-sponsor-sim-rule-line"><ArrowUp size={14} aria-hidden="true" /> {copy.ruleLine}</div>
              <div className="gs-sponsor-sim-table">
                <div className="gs-sponsor-sim-thead"><span>{copy.tableHeadL}</span><span>{copy.tableHeadR}</span></div>
                {page.rows.map(([region, price]) => (
                  <div className="gs-sponsor-sim-row" key={region}><span>{region}</span><strong>{price}</strong></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
