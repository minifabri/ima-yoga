"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDateLong } from "@/lib/dates";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { dateKey, genId } from "./utils";
import { ConfirmDialog } from "./ui";
import { DaySheet } from "./DaySheet";
import { CalendarView } from "./CalendarView";
import { ClassFormModal } from "./ClassFormModal";
import { PersonalClassFormModal } from "./PersonalClassFormModal";
import * as db from "./data";
import { useAdmin } from "./AdminShell";
import type { ClassItem, EventItem } from "./types";

type ClassClipboard = {
  typeId: string;
  levelId: string;
  time: string;
  capacity: number;
  notes: string;
  description: string;
  playlistUrl: string;
  bookingsOpen: boolean;
  priceOverride: number | null;
  isFree: boolean;
};
type ClassModalState = { mode: "new"; date: Date } | { mode: "edit"; classItem: ClassItem } | null;
type PersonalClassModalState = { mode: "new"; date: Date } | { mode: "edit"; classItem: ClassItem } | null;

function parseDateParam(value: string | null): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m) return null;
  return new Date(y, m - 1, d || 1);
}

export function CalendarContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    supabase,
    classesByDay,
    typeById,
    levelById,
    classTypes,
    levels,
    clients,
    packagesWithUsage,
    recentClientIds,
    settings,
    classes,
    saveClassItem,
    deleteClassItem,
    moveClass,
    upsertClient,
    showToast,
  } = useAdmin();

  const clientById = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c])), [clients]);
  const [viewDate, setViewDate] = useState<Date>(() => parseDateParam(searchParams.get("data")) || new Date());
  const [events, setEvents] = useState<EventItem[]>([]);
  const [clipboard, setClipboard] = useState<ClassClipboard | null>(null);
  const [classModal, setClassModal] = useState<ClassModalState>(null);
  const [personalClassModal, setPersonalClassModal] = useState<PersonalClassModalState>(null);
  const [confirmDeleteClass, setConfirmDeleteClass] = useState<string | null>(null);
  const [daySheet, setDaySheet] = useState<Date | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Scorciatoia "Nuova classe" della Home (?nuova=1): apre il modulo già pronto,
  // sul primo giorno feriale perché sabato e domenica ci sono solo eventi.
  const wantsNew = searchParams.get("nuova") === "1";
  const [openedNew, setOpenedNew] = useState(false);
  if (wantsNew !== openedNew) {
    setOpenedNew(wantsNew);
    if (wantsNew) {
      const date = new Date();
      while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() + 1);
      setClassModal({ mode: "new", date });
    }
  }

  // Arrivo dalla Home (?data=…&classe=…): apre subito la scheda di quella classe.
  const linkedId = searchParams.get("classe");
  const [openedLink, setOpenedLink] = useState<string | null>(null);
  if (linkedId !== openedLink) {
    setOpenedLink(linkedId);
    const linked = linkedId ? classes.find((c) => c.id === linkedId) : undefined;
    if (linked?.isIndividual) setPersonalClassModal({ mode: "edit", classItem: linked });
    else if (linked) setClassModal({ mode: "edit", classItem: linked });
  }

  useEffect(() => {
    db.fetchEvents(supabase).then(setEvents).catch(() => {});
  }, [supabase]);

  useEffect(() => {
    const monthKey = dateKey(viewDate);
    if (searchParams.get("data") === monthKey && !searchParams.get("classe") && !searchParams.get("nuova")) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("data", monthKey);
    params.delete("classe");
    params.delete("nuova");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewDate, pathname]);

  const monthEvents = useMemo(() => {
    return events
      .filter((e) => e.published && !e.archived)
      .filter((e) => {
        const [y, m] = e.date.split("-").map(Number);
        return y === viewDate.getFullYear() && m === viewDate.getMonth() + 1;
      })
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }, [events, viewDate]);

  function goToNextClass() {
    const todayStr = dateKey(new Date());
    const upcoming = [...classes].filter((c) => c.date >= todayStr).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    if (upcoming.length === 0) {
      showToast("Nessuna classe futura in programma.");
      return;
    }
    const [y, m] = upcoming[0].date.split("-").map(Number);
    setViewDate(new Date(y, m - 1, 1));
  }

  function copyClass(item: ClassClipboard) {
    setClipboard(item);
    showToast("Classe copiata. Scegli un giorno vuoto e incolla.");
  }
  function pasteClass(dateStr: string) {
    if (!clipboard) return;
    const item: ClassItem = { id: genId(), date: dateStr, ...clipboard, published: false, clientIds: [], waitlistIds: [], payments: {}, isIndividual: false, personalClientId: null };
    saveClassItem(item)
      .then(() => showToast("Classe incollata come bozza."))
      .catch(() => showToast("Errore, la classe non è stata incollata."));
  }

  // Classe nuova ripetuta ogni settimana: la prima con gli iscritti scelti, le
  // altre vuote. Se una non si salva si dice quante mancano, senza rifare le altre.
  async function saveWithRepeats(item: ClassItem, repeatWeeks: number) {
    await saveClassItem(item);
    setClassModal(null);
    let failed = 0;
    for (let w = 1; w < repeatWeeks; w++) {
      const [y, m, d] = item.date.split("-").map(Number);
      const copy: ClassItem = { ...item, id: genId(), date: dateKey(new Date(y, m - 1, d + 7 * w)), clientIds: [], waitlistIds: [], payments: {} };
      await saveClassItem(copy).catch(() => failed++);
    }
    if (failed > 0) showToast(`Errore, ${failed} classi su ${repeatWeeks} non sono state create. Controlla le ultime settimane.`);
    else showToast(repeatWeeks > 1 ? `${repeatWeeks} classi create.` : "Classe salvata.");
  }

  const today = dateKey(new Date());
  const monthDrafts = classes.filter((c) => {
    const [y, m] = c.date.split("-").map(Number);
    return !c.published && !c.isIndividual && c.date >= today && y === viewDate.getFullYear() && m === viewDate.getMonth() + 1;
  });
  async function publishDrafts() {
    setPublishing(true);
    let failed = 0;
    for (const c of monthDrafts) await saveClassItem({ ...c, published: true }).catch(() => failed++);
    setPublishing(false);
    setConfirmPublish(false);
    showToast(failed > 0 ? `Errore, ${failed} classi non sono state pubblicate.` : monthDrafts.length === 1 ? "Classe pubblicata." : `${monthDrafts.length} classi pubblicate.`);
  }
  function openClass(classItem: ClassItem) {
    if (classItem.isIndividual) setPersonalClassModal({ mode: "edit", classItem });
    else setClassModal({ mode: "edit", classItem });
  }

  return (
    <>
      <CalendarView
        viewDate={viewDate}
        setViewDate={setViewDate}
        classesByDay={classesByDay}
        typeById={typeById}
        levelById={levelById}
        clientById={clientById}
        clipboard={clipboard}
        monthEvents={monthEvents}
        onGoToNextClass={goToNextClass}
        onAddClass={(date) => setClassModal({ mode: "new", date })}
        onAddPersonalClass={(date) => setPersonalClassModal({ mode: "new", date })}
        onOpenClass={openClass}
        onMoveClass={moveClass}
        onPasteClass={pasteClass}
        onOpenEvents={() => router.push("/admin/eventi")}
        onOpenDay={setDaySheet}
        draftCount={monthDrafts.length}
        onPublishDrafts={() => setConfirmPublish(true)}
      />

      {daySheet && (
        <DaySheet
          title={formatDateLong(dateKey(daySheet))}
          classes={classesByDay[dateKey(daySheet)] || []}
          typeById={typeById}
          clientById={clientById}
          canPaste={!!clipboard}
          onClose={() => setDaySheet(null)}
          onOpenClass={(c) => {
            setDaySheet(null);
            openClass(c);
          }}
          onAddClass={() => {
            setClassModal({ mode: "new", date: daySheet });
            setDaySheet(null);
          }}
          onAddPersonalClass={() => {
            setPersonalClassModal({ mode: "new", date: daySheet });
            setDaySheet(null);
          }}
          onPaste={() => {
            pasteClass(dateKey(daySheet));
            setDaySheet(null);
          }}
        />
      )}

      {confirmPublish && (
        <ConfirmDialog
          title={monthDrafts.length === 1 ? "Pubblicare 1 bozza?" : `Pubblicare ${monthDrafts.length} bozze?`}
          confirmLabel={publishing ? "Pubblico…" : "Pubblica"}
          tone="primary"
          pending={publishing}
          onConfirm={publishDrafts}
          onClose={() => !publishing && setConfirmPublish(false)}
        >
          Le classi di questo mese diventano visibili ai clienti, che possono ricevere l&apos;avviso delle nuove classi.
        </ConfirmDialog>
      )}

      {classModal && (
        <ClassFormModal
          data={classModal}
          classTypes={classTypes}
          levels={levels}
          clients={clients}
          packages={packagesWithUsage}
          recentClientIds={recentClientIds}
          defaultTime={settings.time}
          defaultCapacity={settings.capacity}
          singleClassPrice={settings.singleClassPrice}
          onClose={() => setClassModal(null)}
          onSave={saveWithRepeats}
          onDelete={(id) => setConfirmDeleteClass(id)}
          onAddClient={upsertClient}
          onOpenSettings={() => {
            setClassModal(null);
            router.push("/admin/impostazioni");
          }}
          onCopy={copyClass}
        />
      )}

      {personalClassModal && (
        <PersonalClassFormModal
          data={personalClassModal}
          levels={levels}
          clients={clients}
          defaultTime={settings.time}
          singleClassPrice={settings.singleClassPrice}
          onClose={() => setPersonalClassModal(null)}
          onSave={async (item) => {
            await saveClassItem(item);
            setPersonalClassModal(null);
            showToast("Classe salvata.");
          }}
          onDelete={(id) => setConfirmDeleteClass(id)}
          onAddClient={upsertClient}
        />
      )}

      {confirmDeleteClass && (
        <ConfirmDialog
          title="Eliminare questa classe?"
          confirmLabel="Elimina"
          onClose={() => setConfirmDeleteClass(null)}
          onConfirm={() => {
            deleteClassItem(confirmDeleteClass);
            setClassModal(null);
            setPersonalClassModal(null);
            setConfirmDeleteClass(null);
          }}
        >
          L&apos;azione non può essere annullata. Le prenotazioni associate andranno perse.
        </ConfirmDialog>
      )}
    </>
  );
}
