"use client";

import { useMemo, useState } from "react";
import { CalendarCheck, CalendarClock, ChevronLeft, ChevronRight, Gift, LayoutGrid, List, Lock, Music, Sparkles, User } from "lucide-react";
import { COLORS, withAlpha } from "@/app/admin/colors";
import { WEEKDAYS, MONTHS, dateKey, isSameDay } from "@/app/admin/utils";
import { classTitle } from "@/lib/classTitle";
import { formatDateLong } from "@/lib/dates";
import { availabilityLabel, formatEventDate, isPastClass, typeInitials } from "./helpers";
import { useArea } from "./AreaShell";
import { Skeleton, useIsPhone } from "@/app/admin/ui";
import { IndividualClassRequestCard } from "./IndividualClassRequestCard";
import type { PublicClass } from "./types";

export function CalendarContent() {
  const { viewDate, setViewDate, days, classes, classesReady, typeById, levelById, bookingsOpen, events, setSelected, goToNextClass } = useArea();
  // Sul telefono si parte dall'elenco: nella griglia non c'è posto per nome e orario.
  const isPhone = useIsPhone();
  const [chosenMode, setChosenMode] = useState<"grid" | "list" | null>(null);
  const calendarMode = chosenMode ?? (isPhone ? "list" : "grid");
  const [showPast, setShowPast] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);

  const visibleClasses = useMemo(() => (onlyMine ? classes.filter((c) => c.myStatus) : classes), [classes, onlyMine]);
  const classesByDay = useMemo(() => {
    const map: Record<string, PublicClass[]> = {};
    for (const c of visibleClasses) (map[c.date] = map[c.date] || []).push(c);
    Object.values(map).forEach((list) => list.sort((a, b) => a.time.localeCompare(b.time)));
    return map;
  }, [visibleClasses]);
  // Nel mese in corso l'elenco parte da oggi; i giorni passati si aprono a richiesta.
  const today = new Date();
  const todayKey = dateKey(today);
  const isCurrentMonth = viewDate.getMonth() === today.getMonth() && viewDate.getFullYear() === today.getFullYear();
  const monthDays = days.filter((d) => d.getMonth() === viewDate.getMonth() && (classesByDay[dateKey(d)] || []).length > 0);
  const pastDays = isCurrentMonth ? monthDays.filter((d) => dateKey(d) < todayKey) : [];
  const listDays = showPast ? monthDays : monthDays.filter((d) => !pastDays.includes(d));
  // `events` arriva già ordinato per data crescente e filtrato sui prossimi
  // 180 giorni (vedi AreaShell): qui prendiamo i più vicini a prescindere dal
  // mese che si sta sfogliando nel calendario, altrimenti un evento del mese
  // prossimo resterebbe invisibile finché non ci si sposta manualmente lì.
  const upcomingEvents = events.slice(0, 3);

  return (
    <>
      {!bookingsOpen && (
        <div className="mb-4 flex items-center gap-2 text-sm rounded-lg px-3 py-2" style={{ background: withAlpha(COLORS.gold, 16), color: COLORS.goldText }}>
          <Lock size={15} /> Le iscrizioni non sono ancora aperte.
        </div>
      )}
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 600, textTransform: "capitalize", color: COLORS.heading }}>
          {MONTHS[viewDate.getMonth()]} {viewDate.getFullYear()}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setViewDate(new Date())}
            className="px-3 rounded-lg text-sm font-medium"
            style={{ minHeight: 40, border: `1px solid ${COLORS.border}` }}
          >
            Oggi
          </button>
          <button
            onClick={goToNextClass}
            className="flex items-center gap-1 px-3 rounded-lg text-sm font-medium"
            style={{ minHeight: 40, border: `1px solid ${COLORS.border}` }}
          >
            <CalendarClock size={13} /> Prossima classe
          </button>
          <button
            onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1))}
            className="flex items-center justify-center rounded-lg"
            aria-label="Mese precedente"
            style={{ width: 40, height: 40, border: `1px solid ${COLORS.border}` }}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1))}
            className="flex items-center justify-center rounded-lg"
            aria-label="Mese successivo"
            style={{ width: 40, height: 40, border: `1px solid ${COLORS.border}` }}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex rounded-lg overflow-hidden" style={{ border: `1px solid ${COLORS.border}` }}>
          <button
            onClick={() => setChosenMode("grid")}
            className="flex items-center gap-1.5 px-3 text-sm font-medium"
            style={{ minHeight: 40, background: calendarMode === "grid" ? COLORS.primaryFill : "transparent", color: calendarMode === "grid" ? "#fff" : COLORS.ink }}
          >
            <LayoutGrid size={13} /> Calendario
          </button>
          <button
            onClick={() => setChosenMode("list")}
            className="flex items-center gap-1.5 px-3 text-sm font-medium"
            style={{ minHeight: 40, background: calendarMode === "list" ? COLORS.primaryFill : "transparent", color: calendarMode === "list" ? "#fff" : COLORS.ink }}
          >
            <List size={13} /> Elenco
          </button>
        </div>
        <button
          onClick={() => setOnlyMine((v) => !v)}
          aria-pressed={onlyMine}
          className="flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium"
          style={{
            minHeight: 40,
            border: `1px solid ${onlyMine ? COLORS.primary : COLORS.border}`,
            background: onlyMine ? withAlpha(COLORS.primary, 12) : "transparent",
            color: onlyMine ? COLORS.primaryDark : COLORS.ink,
          }}
        >
          <CalendarCheck size={13} color={onlyMine ? COLORS.primary : undefined} /> Solo le mie
        </button>
      </div>

      {upcomingEvents.length > 0 && (
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles size={15} color={COLORS.gold} />
            <span style={{ fontSize: 13.5, fontWeight: 700, color: COLORS.heading }}>Prossimi eventi</span>
          </div>
          <div className="flex flex-col gap-1.5">
            {upcomingEvents.map((e) => (
              <a
                key={e.slug}
                href={`/eventi/${e.slug}`}
                className="flex items-start gap-2 p-2.5 rounded-lg"
                style={{ background: withAlpha(COLORS.gold, 12), border: `1px solid ${withAlpha(COLORS.gold, 35)}` }}
              >
                <span style={{ width: 6, height: 6, borderRadius: 999, background: COLORS.gold, marginTop: 5, flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: COLORS.ink, lineHeight: 1.45 }}>
                  <strong>{formatEventDate(e.date)}</strong> · {e.name}
                  {e.location && <span style={{ color: COLORS.inkSoft }}> · {e.location}</span>}
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {calendarMode === "grid" ? (
        <>
          <div className="grid grid-cols-5 mb-1">
            {WEEKDAYS.slice(0, 5).map((w) => (
              <div key={w} className="text-center py-2" style={{ fontSize: 11, fontWeight: 600, color: COLORS.inkSoft, textTransform: "uppercase" }}>
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {days.filter((d) => d.getDay() !== 0 && d.getDay() !== 6).map((d, i) => {
              const inMonth = d.getMonth() === viewDate.getMonth();
              const key = dateKey(d);
              const dayClasses = classesByDay[key] || [];
              const isToday = isSameDay(d, new Date());
              return (
                <div
                  key={i}
                  className="flex flex-col rounded-[10px] sm:rounded-xl p-1 sm:p-1.5 min-h-[56px] sm:min-h-[84px]"
                  style={{
                    background: inMonth ? COLORS.card : "transparent",
                    border: `1.5px solid ${inMonth ? COLORS.border : "transparent"}`,
                    opacity: inMonth ? 1 : 0.4,
                  }}
                >
                  {/* Mobile: card minimale */}
                  <div className="sm:hidden flex flex-col flex-1">
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: isToday ? 700 : 500,
                        color: isToday ? "#fff" : COLORS.ink,
                        background: isToday ? COLORS.primaryFill : "transparent",
                        width: 22,
                        height: 22,
                        borderRadius: 999,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: 3,
                      }}
                    >
                      {d.getDate()}
                    </span>
                    <div className="flex flex-col gap-1">
                      {dayClasses.map((c) => {
                        const type = c.typeId ? typeById[c.typeId] : undefined;
                        const title = classTitle(c.isPersonal, c.typeId, typeById);
                        const color = type?.color || COLORS.primary;
                        const avail = availabilityLabel(c);
                        const past = isPastClass(c.date, c.time);
                        return (
                          <button
                            key={c.id}
                            onClick={() => setSelected(c)}
                            title={`${c.time} · ${title}`}
                            className="flex flex-col items-center justify-center w-full"
                            style={{
                              minHeight: 40,
                              padding: "3px 2px",
                              borderRadius: 5,
                              background: withAlpha(color, past ? 6 : 12),
                              borderLeft: `2.5px solid ${color}`,
                              gap: 2,
                              opacity: past ? 0.5 : 1,
                            }}
                          >
                            <span className="flex items-center gap-0.5" style={{ fontSize: 13, fontWeight: 700, color: COLORS.ink, letterSpacing: 0.3 }}>
                              {c.isFree && <Gift size={10} color={COLORS.gold} />}
                              {c.isPersonal && <User size={10} color={COLORS.primary} />}
                              {typeInitials(title)}
                            </span>
                            <span style={{ width: 7, height: 7, borderRadius: 999, background: avail.color, flexShrink: 0 }} />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Desktop: card completa, come in origine */}
                  <div className="hidden sm:flex sm:flex-col sm:flex-1">
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: isToday ? 700 : 500,
                        color: isToday ? "#fff" : COLORS.ink,
                        background: isToday ? COLORS.primaryFill : "transparent",
                        width: 19,
                        height: 19,
                        borderRadius: 999,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: 4,
                      }}
                    >
                      {d.getDate()}
                    </span>
                    <div className="flex flex-col gap-1">
                      {dayClasses.map((c) => {
                        const type = c.typeId ? typeById[c.typeId] : undefined;
                        const color = type?.color || COLORS.primary;
                        const avail = availabilityLabel(c);
                        const past = isPastClass(c.date, c.time);
                        return (
                          <button
                            key={c.id}
                            onClick={() => setSelected(c)}
                            className="text-left truncate"
                            style={{
                              fontSize: 12,
                              padding: "3px 6px",
                              borderRadius: 6,
                              background: withAlpha(color, past ? 6 : 12),
                              borderLeft: `3px solid ${color}`,
                              color: COLORS.ink,
                              opacity: past ? 0.5 : 1,
                            }}
                          >
                            <div className="flex items-center gap-1" style={{ fontWeight: 700 }}>
                              {c.time}
                              {c.isFree && <span title="Classe gratuita" className="inline-flex"><Gift size={10} color={COLORS.gold} /></span>}
                              {c.isPersonal && <span title="Classe individuale" className="inline-flex"><User size={10} color={COLORS.primary} /></span>}
                              {c.playlistUrl && <span title="Con playlist" className="inline-flex"><Music size={10} color={COLORS.primary} /></span>}
                            </div>
                            <div>{classTitle(c.isPersonal, c.typeId, typeById)}</div>
                            <div style={{ color: avail.color, fontWeight: 600 }}>{avail.text}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-4">
          {pastDays.length > 0 && (
            <button type="button" onClick={() => setShowPast((v) => !v)} aria-expanded={showPast} className="self-start text-sm font-semibold underline" style={{ minHeight: 40, color: COLORS.primaryDark }}>
              {showPast ? "Nascondi i giorni passati" : "Mostra i giorni passati"}
            </button>
          )}
          {!classesReady ? (
            <Skeleton rows={4} />
          ) : (
            listDays.length === 0 && (
              <div style={{ fontSize: 14, color: COLORS.inkSoft }} className="px-1">
                <div className="mb-2">{onlyMine ? "Non hai prenotazioni in questo periodo." : "Nessuna classe in programma da qui a fine mese."}</div>
                <button
                  type="button"
                  onClick={() => (onlyMine ? setOnlyMine(false) : setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1)))}
                  className="px-4 rounded-lg text-sm font-semibold text-white"
                  style={{ minHeight: 44, background: COLORS.primaryFill }}
                >
                  {onlyMine ? "Vedi tutte le classi" : "Vai al mese prossimo"}
                </button>
              </div>
            )
          )}
          {listDays.map((d) => {
            const key = dateKey(d);
            const dayClasses = classesByDay[key] || [];
            const isToday = isSameDay(d, new Date());
            return (
              <div key={key}>
                <div
                  style={{ fontSize: 13.5, fontWeight: 700, color: isToday ? COLORS.primary : COLORS.inkSoft }}
                  className="mb-1.5"
                >
                  {formatDateLong(key)}
                  {isToday && " · Oggi"}
                </div>
                <div className="flex flex-col gap-1.5">
                  {dayClasses.map((c) => {
                    const type = c.typeId ? typeById[c.typeId] : undefined;
                    const color = type?.color || COLORS.primary;
                    const avail = availabilityLabel(c);
                    const past = isPastClass(c.date, c.time);
                    return (
                      <button
                        key={c.id}
                        onClick={() => setSelected(c)}
                        className="flex items-center justify-between text-left px-3.5 py-2.5 rounded-xl w-full gap-2"
                        style={{ minHeight: 60, background: COLORS.card, border: `1px solid ${COLORS.border}`, borderLeft: `3px solid ${color}`, opacity: past ? 0.55 : 1 }}
                      >
                        <div>
                          <div className="flex items-center gap-1" style={{ fontSize: 15, fontWeight: 600 }}>
                            {c.time} · {classTitle(c.isPersonal, c.typeId, typeById)}
                            {c.isFree && <span title="Classe gratuita" className="inline-flex"><Gift size={11} color={COLORS.gold} /></span>}
                            {c.isPersonal && <span title="Classe individuale" className="inline-flex"><User size={11} color={COLORS.primary} /></span>}
                            {c.playlistUrl && <span title="Con playlist" className="inline-flex"><Music size={11} color={COLORS.primary} /></span>}
                          </div>
                          <div style={{ fontSize: 13, color: COLORS.inkSoft }}>{levelById[c.levelId]?.name}</div>
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 600, color: avail.color, whiteSpace: "nowrap" }}>{avail.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-6">
        <IndividualClassRequestCard />
      </div>
    </>
  );
}
