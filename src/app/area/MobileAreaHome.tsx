"use client";

import Link from "next/link";
import { Check, ChevronRight, Sparkles } from "lucide-react";
import { COLORS, withAlpha } from "@/app/admin/colors";
import { Skeleton } from "@/app/admin/ui";
import { classTitle } from "@/lib/classTitle";
import { formatDateShort } from "@/lib/dates";
import { IndividualClassRequestCard } from "./IndividualClassRequestCard";
import { availabilityLabel } from "./helpers";
import { useArea } from "./AreaShell";

const headingStyle = { fontFamily: "var(--font-display)", fontSize: 21, fontWeight: 600, color: COLORS.heading } as const;

// Home del telefono, sotto alla prossima prenotazione: le classi in arrivo da
// prenotare, i prossimi eventi e la richiesta di una classe individuale. Le
// altre sezioni sono nella barra in basso.
export function MobileAreaHome() {
  const { upcomingClasses, upcomingReady, typeById, levelById, events, setSelected } = useArea();
  const upcoming = upcomingClasses.slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="mb-2" style={headingStyle}>
          Prossime classi
        </h2>
        {!upcomingReady ? (
          <Skeleton rows={4} height={62} />
        ) : (
          <div className="rounded-2xl overflow-hidden" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
            {upcoming.length === 0 && <div style={{ fontSize: 14, color: COLORS.inkSoft, padding: 16 }}>Nessuna classe in programma per ora.</div>}
            {upcoming.map((c, i) => {
              const avail = availabilityLabel(c);
              const booked = c.myStatus === "booked";
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelected(c)}
                  className="flex items-center gap-3 w-full text-left px-4 py-2.5"
                  style={{ minHeight: 64, borderTop: i > 0 ? `1px solid ${COLORS.border}` : "none", background: booked ? withAlpha(COLORS.primary, 7) : "transparent" }}
                >
                  <span className="flex-shrink-0 rounded-full" style={{ width: 9, height: 9, background: (c.typeId && typeById[c.typeId]?.color) || COLORS.primary }} />
                  <span className="flex-1 min-w-0">
                    <span className="block" style={{ fontSize: 15, fontWeight: 600 }}>
                      {classTitle(c.isPersonal, c.typeId, typeById)}
                    </span>
                    <span className="block" style={{ fontSize: 13, color: COLORS.inkSoft }}>
                      {formatDateShort(c.date)}, {c.time}
                      {levelById[c.levelId] && ` · ${levelById[c.levelId].name}`}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 text-right" style={{ fontSize: 13, fontWeight: 600, color: avail.color, maxWidth: 104 }}>
                    {booked && <Check size={14} className="flex-shrink-0" />}
                    {avail.text}
                  </span>
                </button>
              );
            })}
            <Link href="/area/calendario" className="flex items-center justify-between px-4 text-sm font-semibold" style={{ minHeight: 50, color: COLORS.primaryDark, borderTop: `1px solid ${COLORS.border}` }}>
              Vedi tutto il calendario <ChevronRight size={16} />
            </Link>
          </div>
        )}
      </section>

      {events.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2" style={headingStyle}>
            <Sparkles size={16} color={COLORS.gold} /> Prossimi eventi
          </h2>
          <div className="flex flex-col gap-2">
            {events.slice(0, 3).map((e) => (
              <a
                key={e.slug}
                href={`/eventi/${e.slug}`}
                className="flex items-center gap-3 px-4 py-2.5 rounded-xl"
                style={{ minHeight: 60, background: withAlpha(COLORS.gold, 12), border: `1px solid ${withAlpha(COLORS.gold, 35)}` }}
              >
                <span className="flex-1 min-w-0">
                  <span className="block" style={{ fontSize: 15, fontWeight: 600 }}>
                    {e.name}
                  </span>
                  <span className="block" style={{ fontSize: 13, color: COLORS.inkSoft }}>
                    {formatDateShort(e.date)}, {e.time}
                    {e.location && ` · ${e.location}`}
                  </span>
                </span>
                <ChevronRight size={16} />
              </a>
            ))}
          </div>
        </section>
      )}

      <IndividualClassRequestCard />
    </div>
  );
}
