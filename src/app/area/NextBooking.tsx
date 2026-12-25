"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { COLORS, withAlpha } from "@/app/admin/colors";
import { Skeleton } from "@/app/admin/ui";
import { classTitle } from "@/lib/classTitle";
import { formatDateLong } from "@/lib/dates";
import { canStillCancel, isPastClass } from "./helpers";
import { useArea } from "./AreaShell";

// La domanda più frequente di chi apre l'app: quando è la mia prossima classe?
export function NextBooking() {
  const { myBookings, mineReady, upcomingClasses, typeById, levelById, setSelected, askCancel, pending } = useArea();
  if (!mineReady) {
    return (
      <div className="mb-6">
        <Skeleton rows={1} height={132} />
      </div>
    );
  }
  const mine = myBookings.filter((b) => !isPastClass(b.date, b.time)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const next = mine.find((b) => b.status === "booked") ?? mine[0];
  const box = { background: withAlpha(COLORS.primary, 10), border: `1px solid ${withAlpha(COLORS.primary, 30)}` };

  if (!next) {
    return (
      <section className="mb-6 px-4 py-4 rounded-2xl" style={box}>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 600, lineHeight: 1.15, color: COLORS.heading }}>Non hai classi prenotate</h1>
        <p style={{ fontSize: 14, color: COLORS.inkSoft }}>Scegli la prossima dal calendario, bastano due tocchi.</p>
      </section>
    );
  }

  const title = classTitle(next.isPersonal, next.typeId, typeById);
  const waitlist = next.status === "waitlist";
  const full = upcomingClasses.find((c) => c.id === next.classId);
  return (
    <section className="mb-6 px-4 py-4 rounded-2xl" style={box}>
      <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.primaryDark }}>{waitlist ? "Sei in lista d'attesa per" : "La tua prossima classe"}</div>
      <h1 style={{ fontFamily: "var(--font-display)", fontSize: 28, fontWeight: 600, lineHeight: 1.15, color: COLORS.heading }}>{title}</h1>
      <p style={{ fontSize: 15, fontWeight: 600 }}>
        {formatDateLong(next.date)}, ore {next.time}
      </p>
      {levelById[next.levelId] && <p style={{ fontSize: 14, color: COLORS.inkSoft }}>{levelById[next.levelId].name}</p>}
      <div className="flex items-center gap-2 flex-wrap mt-3">
        {full && (
          <button type="button" onClick={() => setSelected(full)} className="px-4 rounded-lg text-sm font-semibold text-white" style={{ minHeight: 44, background: COLORS.primaryFill }}>
            Vedi la classe
          </button>
        )}
        {canStillCancel(next.date, next.time) && (
          <button
            type="button"
            disabled={pending}
            onClick={() => askCancel({ classId: next.classId, title, date: next.date, time: next.time, waitlist })}
            className="px-4 rounded-lg text-sm font-semibold disabled:opacity-60"
            style={{ minHeight: 44, color: COLORS.danger, border: `1px solid ${withAlpha(COLORS.danger, 45)}` }}
          >
            {waitlist ? "Esci dalla lista" : "Cancella"}
          </button>
        )}
        {mine.length > 1 && (
          <Link href="/area/prenotazioni" className="flex items-center gap-1 px-2 text-sm font-semibold" style={{ minHeight: 44, color: COLORS.primaryDark }}>
            {mine.length === 2 ? "Un'altra prenotazione" : `Altre ${mine.length - 1} prenotazioni`} <ChevronRight size={15} />
          </Link>
        )}
      </div>
    </section>
  );
}
