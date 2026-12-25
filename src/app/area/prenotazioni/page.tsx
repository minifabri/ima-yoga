"use client";

import { useState } from "react";
import { ChevronDown, Clock, Download, Gift, History, Info, Moon, PackagePlus, Sparkles, User, X } from "lucide-react";
import { COLORS, withAlpha } from "@/app/admin/colors";
import { owedAmount } from "@/app/admin/utils";
import { downloadIcsFile } from "@/lib/ics";
import { classTitle } from "@/lib/classTitle";
import { canStillCancel, computeBalance, formatLune, isPastClass } from "../helpers";
import { ConfirmDialog, Skeleton } from "@/app/admin/ui";
import { formatDateLong, formatDateShort, formatDay } from "@/lib/dates";
import Link from "next/link";
import { useArea } from "../AreaShell";
import type { MyEventBooking } from "../types";

export default function AreaPrenotazioniPage() {
  const {
    myBookings,
    myEventBookings,
    myPackages,
    myLedger,
    typeById,
    levelById,
    pending,
    askCancel,
    mineReady,
    handleCancelEvent,
    myOverdue,
  } = useArea();
  const [confirmCancelEvent, setConfirmCancelEvent] = useState<MyEventBooking | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const upcomingBookings = myBookings.filter((b) => !isPastClass(b.date, b.time)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const pastBookings = myBookings.filter((b) => isPastClass(b.date, b.time)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const balance = computeBalance(myBookings, myEventBookings, myPackages, myLedger);

  function openHistory() {
    setHistoryOpen(true);
    requestAnimationFrame(() => document.getElementById("storico-classi")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const title = (
    <h1 className="mb-4" style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 600, color: COLORS.heading }}>
      Le mie prenotazioni
    </h1>
  );

  if (!mineReady) {
    return (
      <div>
        {title}
        <Skeleton rows={4} height={76} />
      </div>
    );
  }

  return (
    <div>
      {title}
      {myOverdue.count > 0 && (
        <div
          className="mb-5 flex items-start gap-2.5 rounded-xl px-3.5 py-2.5"
          style={{ background: withAlpha(COLORS.gold, 10), border: `1px solid ${withAlpha(COLORS.gold, 35)}` }}
        >
          <Info size={15} color={COLORS.goldText} className="flex-shrink-0" style={{ marginTop: 2 }} />
          <div style={{ fontSize: 12.5, color: COLORS.ink, lineHeight: 1.45 }}>
            Un piccolo promemoria, {myOverdue.count === 1 ? "risulta 1 classe già svolta" : `risultano ${myOverdue.count} classi già svolte`} ancora da saldare (
            {formatLune(myOverdue.total)}). Puoi regolare alla prossima classe.{" "}
            {pastBookings.length > 0 && (
              <button onClick={openHistory} className="font-semibold underline" style={{ color: COLORS.goldText }}>
                Vedi quali
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mb-6">
        <div className="flex items-center gap-2 mb-2">
          <Clock size={16} color={COLORS.heading} />
          <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600, color: COLORS.heading }}>Prossime classi</div>
        </div>
        {upcomingBookings.length === 0 ? (
          <div>
            <div style={{ fontSize: 14, color: COLORS.inkSoft }} className="mb-2">
              Non hai classi prenotate.
            </div>
            <Link href="/area/calendario" className="inline-flex items-center px-4 rounded-lg text-sm font-semibold text-white" style={{ minHeight: 44, background: COLORS.primaryFill }}>
              Scegli una classe
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {upcomingBookings.map((b) => {
              const title = classTitle(b.isPersonal, b.typeId, typeById);
              const level = levelById[b.levelId];
              const cancellable = canStillCancel(b.date, b.time);
              return (
                <div key={b.id} className="flex items-center justify-between p-3 rounded-xl flex-wrap gap-2" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
                  <div>
                    <div className="flex items-center gap-1" style={{ fontSize: 15, fontWeight: 600 }}>
                      {title}
                      {b.isFree && <span title="Classe gratuita" className="inline-flex"><Gift size={11} color={COLORS.gold} /></span>}
                      {b.isPersonal && <span title="Classe individuale" className="inline-flex"><User size={11} color={COLORS.primary} /></span>}
                    </div>
                    <div style={{ fontSize: 14 }}>
                      {formatDateLong(b.date)}, ore {b.time}
                    </div>
                    <div style={{ fontSize: 13, color: COLORS.inkSoft }}>
                      {level?.name} {b.status === "waitlist" && <span style={{ color: COLORS.goldText, fontWeight: 700 }}>· In lista d&apos;attesa</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        downloadIcsFile(`${title}-${b.date}`, [
                          { date: b.date, time: b.time, title, description: level?.name },
                        ])
                      }
                      title="Aggiungi al calendario"
                      className="flex items-center gap-1.5 text-sm font-semibold px-3 rounded-lg min-h-10"
                      style={{ color: COLORS.primaryDark, border: `1px solid ${COLORS.border}` }}
                    >
                      <Download size={12} /> Calendario
                    </button>
                    {cancellable ? (
                      <button
                        disabled={pending}
                        onClick={() => askCancel({ classId: b.classId, title, date: b.date, time: b.time, waitlist: b.status === "waitlist" })}
                        className="flex items-center gap-1.5 text-sm font-semibold px-3 rounded-lg min-h-10"
                        style={{ color: COLORS.danger, border: `1px solid ${withAlpha(COLORS.danger, 33)}` }}
                      >
                        <X size={13} /> Cancella
                      </button>
                    ) : (
                      <span style={{ fontSize: 13, color: COLORS.inkSoft }}>Non più cancellabile dall&apos;app</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {myEventBookings.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles size={16} color={COLORS.heading} />
            <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600, color: COLORS.heading }}>I tuoi eventi</div>
          </div>
          <div className="flex flex-col gap-2">
            {myEventBookings.map((b) => {
              const pastEvent = isPastClass(b.date, b.time);
              return (
                <div
                  key={b.id}
                  className="flex items-center justify-between p-3 rounded-xl flex-wrap gap-2"
                  style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, opacity: pastEvent ? 0.6 : 1 }}
                >
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>
                      {b.eventName}
                      {b.plusOne && <span style={{ fontWeight: 500, color: COLORS.inkSoft }}> · +1 {b.plusOneName}</span>}
                    </div>
                    <div style={{ fontSize: 14 }}>
                      {formatDateLong(b.date)}, ore {b.time}
                    </div>
                    <div style={{ fontSize: 13, color: COLORS.inkSoft }}>
                      {pastEvent ? (
                        <span style={{ fontStyle: "italic" }}>
                          Evento passato
                          {b.status === "booked" && b.paymentStatus !== "paid" && b.price > 0 && (
                            <span style={{ fontStyle: "normal", color: COLORS.goldText, fontWeight: 600 }}> · Da saldare {formatLune(b.price * (b.plusOne ? 2 : 1))}</span>
                          )}
                        </span>
                      ) : b.status === "waitlist" ? (
                        <span style={{ color: COLORS.goldText, fontWeight: 700 }}>In lista d&apos;attesa</span>
                      ) : b.paymentStatus === "paid" ? (
                        <span style={{ color: COLORS.success, fontWeight: 600 }}>Pagato</span>
                      ) : (
                        <span style={{ color: COLORS.danger, fontWeight: 600 }}>Da saldare {formatLune(b.price * (b.plusOne ? 2 : 1))}</span>
                      )}
                    </div>
                  </div>
                  {!pastEvent &&
                    (b.cancellationDisabled ? (
                      <span style={{ fontSize: 13, color: COLORS.inkSoft }}>Non cancellabile dall&apos;app</span>
                    ) : (
                      <button
                        disabled={pending}
                        onClick={() => setConfirmCancelEvent(b)}
                        className="flex items-center gap-1.5 text-sm font-semibold px-3 rounded-lg min-h-10"
                        style={{ color: COLORS.danger, border: `1px solid ${withAlpha(COLORS.danger, 33)}` }}
                      >
                        <X size={12} /> Cancella
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mb-6">
        <div className="flex items-center gap-2 mb-2">
          <PackagePlus size={16} color={COLORS.heading} />
          <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600, color: COLORS.heading }}>Il tuo pacchetto</div>
        </div>
        {myPackages.length === 0 ? (
          <div style={{ fontSize: 13, color: COLORS.inkSoft }}>Nessun pacchetto attivo.</div>
        ) : (
          <div className="flex flex-col gap-2">
            {myPackages.map((p) => {
              const debt = p.price - p.paidAmount;
              const booked = Math.max(0, p.size - p.used - p.remaining);
              return (
                <div key={p.id} className="p-3 rounded-xl" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }} className="mb-0.5">
                    {p.remaining === 1 ? "Ti resta 1 classe" : `Ti restano ${p.remaining} classi`} su {p.size}
                  </div>
                  <div style={{ fontSize: 13.5, color: COLORS.inkSoft }}>
                    {p.used} {p.used === 1 ? "svolta" : "svolte"}, {booked} {booked === 1 ? "prenotata" : "prenotate"}. Attivo dal {formatDay(p.date)}.
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: debt > 0 ? COLORS.danger : COLORS.success }} className="mt-1">
                    {debt > 0 ? `Da saldare ${formatLune(debt)} di ${formatLune(p.price)}` : `Saldato · ${formatLune(p.price)}`}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center gap-2 mb-2">
          <Moon size={16} color={COLORS.heading} />
          <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600, color: COLORS.heading }}>Il tuo saldo</div>
        </div>
        <div className="p-3.5 rounded-xl mb-2" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: balance.total > 0 ? COLORS.danger : COLORS.success }}>
            {balance.total > 0 ? `Da saldare ${formatLune(balance.total)}` : balance.total < 0 ? `Hai un credito di ${formatLune(-balance.total)}` : "Nessun saldo in sospeso"}
          </div>
          {balance.parts.length > 0 && (
            <dl className="mt-1.5">
              {balance.parts.map((x) => (
                <div key={x.label} className="flex justify-between gap-3 py-1" style={{ fontSize: 14, borderTop: `1px solid ${COLORS.border}` }}>
                  <dt style={{ color: COLORS.inkSoft }}>{x.label}</dt>
                  <dd style={{ fontWeight: 600 }}>{formatLune(x.amount)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <p style={{ fontSize: 13, color: COLORS.inkSoft, lineHeight: 1.5 }}>Le lune sono l&apos;unità con cui segniamo le classi in ima yoga, al posto dei prezzi.</p>
      </div>

      {pastBookings.length > 0 && (
        <div className="mt-6" id="storico-classi" style={{ scrollMarginTop: 16 }}>
          <button
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex items-center gap-2 w-full text-left"
            style={{ color: COLORS.heading }}
          >
            <History size={16} />
            <span style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600 }}>Storico classi svolte</span>
            <span style={{ fontSize: 12, color: COLORS.inkSoft }}>({pastBookings.length})</span>
            <ChevronDown
              size={16}
              color={COLORS.inkSoft}
              style={{ marginLeft: "auto", transform: historyOpen ? "rotate(180deg)" : "none", transition: "transform .15s" }}
            />
          </button>
          {historyOpen && (
            <div className="flex flex-col gap-1.5 mt-2">
              {pastBookings.map((b) => {
                const title = classTitle(b.isPersonal, b.typeId, typeById);
                const level = levelById[b.levelId];
                const owed = b.status === "booked" ? owedAmount({ status: b.paymentStatus, amount: b.paymentAmount, price: b.price }) : 0;
                return (
                  <div
                    key={b.id}
                    className="p-2.5 rounded-lg"
                    style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderLeft: owed > 0 ? `3px solid ${COLORS.goldText}` : undefined }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {formatDateShort(b.date)}, {b.time} · {title}
                    </div>
                    <div style={{ fontSize: 11, color: COLORS.inkSoft }}>
                      {level?.name}
                      {owed > 0 && <span style={{ color: COLORS.goldText, fontWeight: 600 }}> · Da saldare {formatLune(owed)}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {confirmCancelEvent && (
        <ConfirmDialog
          title="Cancellare la prenotazione?"
          confirmLabel="Cancella prenotazione"
          cancelLabel="Torna indietro"
          pending={pending}
          onClose={() => setConfirmCancelEvent(null)}
          onConfirm={() => {
            const eventId = confirmCancelEvent.eventId;
            setConfirmCancelEvent(null);
            handleCancelEvent(eventId);
          }}
        >
          {confirmCancelEvent.eventName}, {formatDateLong(confirmCancelEvent.date).toLowerCase()} alle {confirmCancelEvent.time}. L&apos;azione non può essere annullata.
        </ConfirmDialog>
      )}
    </div>
  );
}
