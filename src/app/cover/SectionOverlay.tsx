"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { X, MessageCircle, Mail } from "lucide-react";
import { InstagramIcon } from "./InstagramIcon";
import { ClassList } from "./ClassList";
import type { CardSection, CoverEvent, CoverSequence } from "./data";
import { CONTACT, getSection } from "./data";
import { ContactForm } from "./ContactForm";
import { SectionCard } from "./SectionCard";
import { CoverEvents } from "./CoverEvents";
import { CoverSequences } from "./CoverSequences";
import { Logo } from "./Logo";

const isInternal = (href: string) => href.startsWith("/");

export function SectionOverlay({
  section,
  events,
  sequences,
  phase,
  onClose,
  onOpenSection,
  onHome,
  homeHref,
}: {
  section: CardSection;
  events: CoverEvent[];
  sequences: CoverSequence[];
  phase: "open" | "closing";
  onClose: () => void;
  onOpenSection: (id: string) => void;
  onHome: () => void;
  homeHref: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className={`cover-overlay cover-overlay-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`section-title-${section.id}`}
      ref={dialogRef}
    >
      <div className="cover-overlay-top">
        <Logo href={homeHref} onHome={onHome} />
        <button type="button" className="cover-overlay-close" onClick={onClose} aria-label="Chiudi sezione" ref={closeRef}>
          <X size={18} />
        </button>
      </div>

      <div className="cover-overlay-panel">
        <div className="cover-overlay-grid">
          <div className="cover-overlay-visual">
            <SectionCard section={section} large />
          </div>

          <div className="cover-overlay-content">
            <p className="cover-overlay-kicker">{section.kicker}</p>
            <h2 id={`section-title-${section.id}`} className="cover-overlay-title">
              {section.title}
            </h2>
            <p className="cover-overlay-intro">{section.intro}</p>
            {section.paragraphs.map((p, i) => (
              <p key={i} className="cover-overlay-paragraph">
                {p}
              </p>
            ))}

            {section.bullets && (
              <ul className="cover-overlay-bullets">
                {section.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}

            {section.id === "eventi" && <CoverEvents events={events} />}
            {section.id === "classi" && <ClassList level={3} />}
            {section.id === "sequenze" && <CoverSequences sequences={sequences} />}

            {section.id === "contatti" && (
              <>
                <ContactForm />
                <div className="cover-overlay-socials">
                  <a href={CONTACT.instagramUrl} className="cover-social" aria-label="Instagram">
                    <InstagramIcon size={16} />
                  </a>
                  <a href={CONTACT.whatsappUrl} className="cover-social" aria-label="WhatsApp">
                    <MessageCircle size={16} />
                  </a>
                  <a href={`mailto:${CONTACT.email}`} className="cover-social" aria-label="Email">
                    <Mail size={16} />
                  </a>
                </div>
              </>
            )}

            {section.id !== "contatti" &&
              (section.cta.href.startsWith("#") && getSection(section.cta.href.slice(1)) ? (
                <button type="button" className="cover-btn" onClick={() => onOpenSection(section.cta.href.slice(1))}>
                  {section.cta.label}
                </button>
              ) : isInternal(section.cta.href) ? (
                <Link href={section.cta.href} className="cover-btn">
                  {section.cta.label}
                </Link>
              ) : (
                <a href={section.cta.href} className="cover-btn">
                  {section.cta.label}
                </a>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
