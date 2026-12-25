"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CalendarClock, Check, ChevronRight, StickyNote } from "lucide-react";
import { COLORS, withAlpha } from "./colors";
import { Badge, CapacityBar } from "./ui";
import { useAdmin } from "./AdminShell";
import { dateKey, formatLune, isPastClass, owedAmount } from "./utils";
import { classTitle } from "@/lib/classTitle";
import { formatDateLong, formatDateShort } from "@/lib/dates";
import type { ClassItem, PaymentStatus } from "./types";

const PAYMENT_LABEL: Record<PaymentStatus, { label: string; color: string }> = {
  paid: { label: "Pagato", color: COLORS.success },
  package: { label: "Pacchetto", color: COLORS.primary },
  gift: { label: "Omaggio", color: COLORS.success },
  partial: { label: "Parziale", color: COLORS.goldText },
  unpaid: { label: "Da pagare", color: COLORS.danger },
};

// Una classe con i suoi iscritti: chi viene, chi ha pagato, e un tocco per
// segnare il pagamento senza aprire la scheda.
function ClassPanel({ c, onOpen }: { c: ClassItem; onOpen: () => void }) {
  const { typeById, levelById, clients, markClassPaymentPaid } = useAdmin();
  const color = (!c.isIndividual && c.typeId && typeById[c.typeId]?.color) || COLORS.primary;
  const clientById = useMemo(() => Object.fromEntries(clients.map((x) => [x.id, x])), [clients]);
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderLeft: `4px solid ${color}` }}>
      <button type="button" onClick={onOpen} className="flex items-center gap-3 w-full text-left px-4 py-3">
        <div className="flex-1 min-w-0">
          <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.ink }}>
            {c.time} · {classTitle(c.isIndividual, c.typeId, typeById)}
          </div>
          <div className="flex items-center gap-2 flex-wrap" style={{ fontSize: 13, color: COLORS.inkSoft }}>
            {levelById[c.levelId]?.name}
            {!c.published && <Badge color={COLORS.goldText}>Bozza</Badge>}
          </div>
        </div>
        <span className="flex items-center gap-1" style={{ fontSize: 13, fontWeight: 600, color: COLORS.primaryDark }}>
          Apri <ChevronRight size={16} />
        </span>
      </button>
      <div className="px-4 pb-3">
        {!c.isIndividual && (
          <div className="mb-2" style={{ maxWidth: 260 }}>
            <CapacityBar booked={c.clientIds.length} capacity={c.capacity} waiting={c.waitlistIds.length} />
          </div>
        )}
        {c.notes && (
          <div className="flex items-start gap-2 mb-2 p-2.5 rounded-lg" style={{ fontSize: 13, background: COLORS.subtle, whiteSpace: "pre-line" }}>
            <StickyNote size={15} className="flex-shrink-0" style={{ marginTop: 2 }} /> {c.notes}
          </div>
        )}
        {c.clientIds.length === 0 ? (
          <div style={{ fontSize: 13.5, color: COLORS.inkSoft }}>{c.isIndividual ? "Slot ancora libero." : "Ancora nessun iscritto."}</div>
        ) : (
          c.clientIds.map((id) => {
            const pay = c.payments[id];
            const status = pay?.status ?? "unpaid";
            const owed = pay ? owedAmount(pay) : 0;
            const meta = PAYMENT_LABEL[status];
            return (
              <div key={id} className="flex items-center justify-between gap-2 py-1" style={{ minHeight: 48, borderTop: `1px solid ${COLORS.border}` }}>
                <span className="min-w-0 truncate" style={{ fontSize: 14.5, fontWeight: 500 }}>
                  {clientById[id]?.name || "Cliente"}
                </span>
                {owed > 0 ? (
                  <button
                    type="button"
                    onClick={() => markClassPaymentPaid(c.id, id)}
                    className="flex items-center gap-1.5 px-3 rounded-lg flex-shrink-0"
                    style={{ minHeight: 40, fontSize: 13, fontWeight: 600, color: COLORS.primaryDark, border: `1px solid ${withAlpha(COLORS.primary, 45)}` }}
                  >
                    <Check size={14} /> Segna pagato, {formatLune(owed)}
                  </button>
                ) : (
                  <Badge color={meta.color}>{meta.label}</Badge>
                )}
              </div>
            );
          })
        )}
        {c.waitlistIds.length > 0 && (
          <div className="pt-2" style={{ fontSize: 13, color: COLORS.goldText, borderTop: `1px solid ${COLORS.border}` }}>
            In lista d&apos;attesa {c.waitlistIds.map((id) => clientById[id]?.name || "Cliente").join(", ")}
          </div>
        )}
      </div>
    </div>
  );
}

// Schermata iniziale del gestionale: la classe del giorno e chi viene. Se oggi
// non c'è niente, mostra già la prossima.
export function TodayView() {
  const router = useRouter();
  const { classes, typeById, overdue, pendingRequests } = useAdmin();
  const today = dateKey(new Date());

  const upcoming = useMemo(
    () => classes.filter((c) => c.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    [classes, today]
  );
  const todays = upcoming.filter((c) => c.date === today);
  const later = upcoming.filter((c) => c.date > today);
  const nextDate = later[0]?.date;
  // Quando la classe di oggi è finita da un pezzo resta comunque visibile: è il
  // momento in cui si segnano i pagamenti.
  const nextDay = todays.length === 0 && nextDate ? later.filter((c) => c.date === nextDate) : [];
  const rest = later.filter((c) => !nextDay.includes(c)).slice(0, 4);
  const open = (c: ClassItem) => router.push(`/admin/calendario?data=${c.date}&classe=${c.id}`);

  return (
    <div className="flex flex-col gap-5">
      <h1 style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 600, color: COLORS.heading, lineHeight: 1.15 }}>{formatDateLong(today)}</h1>

      {pendingRequests > 0 && (
        <button
          type="button"
          onClick={() => router.push("/admin/lezioni-individuali")}
          className="flex items-center gap-3 w-full text-left rounded-2xl px-4"
          style={{ minHeight: 56, background: withAlpha(COLORS.gold, 12), border: `1px solid ${withAlpha(COLORS.gold, 40)}` }}
        >
          <CalendarClock size={18} color={COLORS.goldText} className="flex-shrink-0" />
          <span className="flex-1" style={{ fontSize: 14, fontWeight: 600 }}>
            {pendingRequests === 1 ? "1 richiesta di classe individuale in attesa" : `${pendingRequests} richieste di classe individuale in attesa`}
          </span>
          <ChevronRight size={16} />
        </button>
      )}

      {todays.length > 0 ? (
        <section className="flex flex-col gap-3">
          {todays.map((c) => (
            <ClassPanel key={c.id} c={c} onOpen={() => open(c)} />
          ))}
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <div style={{ fontSize: 14, color: COLORS.inkSoft }}>
            {nextDate ? `Oggi non ci sono classi. La prossima è ${formatDateLong(nextDate).toLowerCase()}.` : "Non ci sono classi in programma."}
          </div>
          {nextDay.map((c) => (
            <ClassPanel key={c.id} c={c} onOpen={() => open(c)} />
          ))}
        </section>
      )}

      {overdue.clientCount > 0 && (
        <button
          type="button"
          onClick={() => router.push("/admin/pagamenti")}
          className="flex items-center gap-3 w-full text-left rounded-2xl px-4 py-3"
          style={{ background: withAlpha(COLORS.danger, 8), border: `1px solid ${withAlpha(COLORS.danger, 30)}` }}
        >
          <AlertCircle size={18} color={COLORS.danger} className="flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.danger }}>Pagamenti arretrati</div>
            <div style={{ fontSize: 13, color: COLORS.ink }}>
              {overdue.clientCount} {overdue.clientCount === 1 ? "cliente" : "clienti"}, {formatLune(overdue.total)} da classi già svolte
            </div>
          </div>
          <ChevronRight size={16} color={COLORS.danger} />
        </button>
      )}

      {rest.length > 0 && (
        <section className="md:hidden">
          <h2 className="mb-2" style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 600, color: COLORS.heading }}>
            Le prossime
          </h2>
          <div className="rounded-2xl overflow-hidden" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
            {rest.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => open(c)}
                className="flex items-center gap-3 w-full text-left px-4"
                style={{ minHeight: 56, borderTop: i > 0 ? `1px solid ${COLORS.border}` : "none", opacity: isPastClass(c.date, c.time) ? 0.6 : 1 }}
              >
                <span className="flex-shrink-0 rounded-full" style={{ width: 9, height: 9, background: (!c.isIndividual && c.typeId && typeById[c.typeId]?.color) || COLORS.primary }} />
                <span className="flex-1 min-w-0">
                  <span className="block truncate" style={{ fontSize: 14, fontWeight: 600 }}>
                    {classTitle(c.isIndividual, c.typeId, typeById)}
                  </span>
                  <span className="block" style={{ fontSize: 13, color: COLORS.inkSoft }}>
                    {formatDateShort(c.date)}, {c.time}
                  </span>
                </span>
                {!c.isIndividual && (
                  <span style={{ fontSize: 13, fontWeight: 600, color: COLORS.inkSoft, fontVariantNumeric: "tabular-nums" }}>
                    {c.clientIds.length}/{c.capacity || "∞"}
                  </span>
                )}
                <ChevronRight size={16} color={COLORS.inkSoft} />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
