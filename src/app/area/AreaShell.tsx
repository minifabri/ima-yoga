"use client";

import { createContext, useActionState, useCallback, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Bell,
  Bug,
  CalendarCheck,
  CalendarPlus,
  CalendarX,
  House,
  CalendarDays,
  ClipboardList,
  Clock,
  Download,
  ExternalLink,
  Gift,
  Megaphone,
  MessageCircle,
  Music,
  PackagePlus,
  Route,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { trackPageView } from "@/lib/track";
import { logout } from "@/app/actions";
import { deleteOwnAccount, type DeleteAccountState } from "./actions";
import { PrivacySettingsModal, type Consents } from "./PrivacySettingsModal";
import { EmailConsentPrompt } from "./EmailConsentPrompt";
import { COLORS, withAlpha } from "@/app/admin/colors";
import { ThemeToggle } from "@/app/admin/ThemeToggle";
import { detachPushSubscription, PushOwnershipSync, PushSettings } from "@/app/admin/PushSettings";
import { Logo } from "@/app/admin/Logo";
import { dateKey, getCalendarDays } from "@/app/admin/utils";
import * as db from "./data";
import { fetchVisibleSequences, fetchPoseCatalog } from "@/app/admin/data";
import { downloadIcsFile } from "@/lib/ics";
import { playlistServiceName } from "@/lib/playlist";
import { classTitle } from "@/lib/classTitle";
import { notifyClassFull, notifyIndividualClassRequest } from "@/lib/notifications";
import { RequestIndividualClassModal } from "./RequestIndividualClassModal";
import { InstallApp } from "./InstallApp";
import { availabilityLabel, canStillCancel, computeMyOverdue, errorMessage, formatLune, formatNoticeDate, isPastClass } from "./helpers";
import { BottomNav, CloseButton, ConfirmDialog, Modal, TitledModal, Toast, useToast } from "@/app/admin/ui";
import { formatDateLong } from "@/lib/dates";
import type {
  Announcement,
  AvailableIndividualSlot,
  ClassType,
  ClientNotice,
  Level,
  MyBooking,
  MyEventBooking,
  MyIndividualClassRequest,
  MyLedgerEntry,
  MyPackage,
  PublicClass,
  PublicEvent,
} from "./types";
import type { PoseCatalogItem, Sequence } from "@/app/admin/types";
import { InstagramIcon } from "@/app/cover/InstagramIcon";

const DISMISSED_ANNOUNCEMENTS_KEY = "ima-yoga-dismissed-announcements";

function readSeenAt(key: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

function writeSeenAt(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // localStorage non disponibile (es. modalità privata): il pallino ricomparirà ogni volta, non è grave
  }
}

export type CancelTarget = { classId: string; title: string; date: string; time: string; waitlist: boolean };

type AreaContextValue = {
  clientId: string;
  classTypes: ClassType[];
  levels: Level[];
  typeById: Record<string, ClassType>;
  levelById: Record<string, Level>;
  classes: PublicClass[];
  events: PublicEvent[];
  bookingsOpen: boolean;
  viewDate: Date;
  setViewDate: (d: Date) => void;
  days: Date[];
  // Prossime classi a partire da adesso, indipendenti dal mese aperto nel calendario.
  upcomingClasses: PublicClass[];
  // Finché sono false i dati non sono arrivati: si mostra il caricamento, non "nessuna classe".
  classesReady: boolean;
  upcomingReady: boolean;
  mineReady: boolean;
  goToNextClass: () => void;
  setSelected: (c: PublicClass | null) => void;
  myBookings: MyBooking[];
  myEventBookings: MyEventBooking[];
  myPackages: MyPackage[];
  myLedger: MyLedgerEntry[];
  sequences: Sequence[];
  poseCatalog: PoseCatalogItem[];
  sequencesReady: boolean;
  favoriteSequenceIds: Set<string>;
  toggleFavoriteSequence: (sequenceId: string) => void;
  pending: boolean;
  handleBook: (c: PublicClass) => Promise<void>;
  askCancel: (target: CancelTarget) => void;
  handleCancelEvent: (eventId: string) => Promise<void>;
  hasNewSequences: boolean;
  hasNewCalendar: boolean;
  myOverdue: { count: number; total: number };
  availableIndividualSlots: AvailableIndividualSlot[];
  individualSlotsLoading: boolean;
  myIndividualClassRequest: MyIndividualClassRequest | null;
  individualRequestModalOpen: boolean;
  openIndividualRequestModal: () => void;
  closeIndividualRequestModal: () => void;
  submitIndividualClassRequest: (slotIds: string[], notes: string) => Promise<void>;
  cancelMyIndividualClassRequest: () => Promise<void>;
};

const AreaContext = createContext<AreaContextValue | null>(null);

export function useArea() {
  const ctx = useContext(AreaContext);
  if (!ctx) throw new Error("useArea must be used within <AreaShell>");
  return ctx;
}

export function AreaShell({
  fullName,
  email,
  clientId,
  consents,
  askMarketingEmails,
  children,
}: {
  fullName: string;
  email: string;
  clientId: string;
  consents: Consents;
  askMarketingEmails: boolean;
  children: ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);
  // Valore iniziale: dopo la risposta il layout si aggiorna, ma la conferma
  // (con Annulla) deve restare finché non la chiude chi l'ha data.
  const [showEmailPrompt] = useState(askMarketingEmails);
  const pathname = usePathname();
  const isHome = pathname === "/area";
  const isMine = pathname === "/area/prenotazioni";
  const isSequenze = pathname.startsWith("/area/sequenze");
  const isCalendario = pathname === "/area/calendario";

  // Traccia la pagina vista per le statistiche visitatori admin. La pagina
  // di dettaglio di una sequenza (/area/sequenze/<id>) viene accorpata alla
  // sezione "/area/sequenze" per non frammentare il conteggio per singolo id.
  const trackedPath = pathname.startsWith("/area/sequenze/") ? "/area/sequenze" : pathname;
  useEffect(() => {
    trackPageView(supabase, trackedPath);
  }, [supabase, trackedPath]);

  const sequencesSeenKey = `ima-yoga-sequences-seen-${clientId}`;
  const calendarSeenKey = `ima-yoga-calendar-seen-${clientId}`;
  const [sequencesSeenAt, setSequencesSeenAt] = useState<number | null>(() => readSeenAt(sequencesSeenKey));
  const [calendarSeenAt, setCalendarSeenAt] = useState<number | null>(() => readSeenAt(calendarSeenKey));
  const [latestUpcomingClassCreatedAt, setLatestUpcomingClassCreatedAt] = useState<string | null>(null);

  const [viewDate, setViewDate] = useState(new Date());
  const [classTypes, setClassTypes] = useState<ClassType[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [classes, setClasses] = useState<PublicClass[]>([]);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [bookingsOpen, setBookingsOpen] = useState(true);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(DISMISSED_ANNOUNCEMENTS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [myBookings, setMyBookings] = useState<MyBooking[]>([]);
  const [myEventBookings, setMyEventBookings] = useState<MyEventBooking[]>([]);
  const [myPackages, setMyPackages] = useState<MyPackage[]>([]);
  const [myLedger, setMyLedger] = useState<MyLedgerEntry[]>([]);
  const [sequences, setSequences] = useState<Sequence[]>([]);
  const [poseCatalog, setPoseCatalog] = useState<PoseCatalogItem[]>([]);
  const [favoriteSequenceIds, setFavoriteSequenceIds] = useState<Set<string>>(new Set());
  const [myNotices, setMyNotices] = useState<ClientNotice[]>([]);
  const [unreadNoticeCount, setUnreadNoticeCount] = useState(0);
  const [myIndividualClassRequest, setMyIndividualClassRequest] = useState<MyIndividualClassRequest | null>(null);
  const [availableIndividualSlots, setAvailableIndividualSlots] = useState<AvailableIndividualSlot[]>([]);
  const [individualSlotsLoading, setIndividualSlotsLoading] = useState(false);
  const [individualRequestModalOpen, setIndividualRequestModalOpen] = useState(false);
  const [selected, setSelected] = useState<PublicClass | null>(null);
  const [justBookedId, setJustBookedId] = useState<string | null>(null);
  const [justCancelledId, setJustCancelledId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [pushSettingsOpen, setPushSettingsOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordPending, setPasswordPending] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMessage, setReportMessage] = useState("");
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportPending, setReportPending] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [privacySettingsOpen, setPrivacySettingsOpen] = useState(false);
  const [deleteConfirmWord, setDeleteConfirmWord] = useState("");
  const [deleteAccountState, deleteAccountFormAction, deleteAccountPending] = useActionState<DeleteAccountState, FormData>(
    deleteOwnAccount,
    { error: null }
  );
  const { toast, show, dismiss } = useToast();
  const [upcomingClasses, setUpcomingClasses] = useState<PublicClass[]>([]);
  const [upcomingReady, setUpcomingReady] = useState(false);
  const [classesReady, setClassesReady] = useState(false);
  const [mineReady, setMineReady] = useState(false);
  const [sequencesReady, setSequencesReady] = useState(false);
  const [singlePrice, setSinglePrice] = useState<number | null>(null);
  const [priceOverride, setPriceOverride] = useState<{ classId: string; price: number | null } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [bookError, setBookError] = useState<string | null>(null);

  const showToast = (msg: string) => show(msg);
  const showError = (msg: string) => show(msg, { tone: "error" });

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 6) {
      setPasswordError("La password deve avere almeno 6 caratteri.");
      return;
    }
    setPasswordPending(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPasswordPending(false);
    if (error) {
      setPasswordError("Non è stato possibile aggiornare la password.");
      return;
    }
    setChangePasswordOpen(false);
    setNewPassword("");
    showToast("Password aggiornata.");
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    setReportError(null);
    if (!reportMessage.trim()) {
      setReportError("Scrivi qualche parola su cosa non ha funzionato.");
      return;
    }
    setReportPending(true);
    try {
      await db.submitIssueReport(supabase, reportMessage.trim());
      setReportOpen(false);
      setReportMessage("");
      showToast("Segnalazione inviata, grazie!");
    } catch (err) {
      setReportError(errorMessage(err) || "Non è stato possibile inviare la segnalazione.");
    } finally {
      setReportPending(false);
    }
  }

  useEffect(() => {
    (async () => {
      const [types, lvls, open, notices, personalNotices] = await Promise.all([
        db.fetchClassTypes(supabase),
        db.fetchLevels(supabase),
        db.fetchBookingsOpen(supabase),
        db.fetchActiveAnnouncements(supabase),
        db.fetchMyNotices(supabase),
      ]);
      setClassTypes(types);
      setLevels(lvls);
      setBookingsOpen(open);
      setAnnouncements(notices);
      setMyNotices(personalNotices);
      setUnreadNoticeCount(personalNotices.filter((n) => !n.read).length);
    })();
  }, [supabase]);

  function toggleNotifications() {
    setProfileMenuOpen(false);
    setNotificationsOpen((v) => {
      const next = !v;
      if (next && unreadNoticeCount > 0) {
        setUnreadNoticeCount(0);
        setMyNotices((cur) => cur.map((n) => (n.read ? n : { ...n, read: true })));
        db.markAllNoticesRead(supabase).catch(() => {});
      }
      return next;
    });
  }

  function dismissAnnouncement(id: string) {
    setDismissedAnnouncementIds((cur) => {
      const next = [...cur, id];
      try {
        localStorage.setItem(DISMISSED_ANNOUNCEMENTS_KEY, JSON.stringify(next));
      } catch {
        // localStorage non disponibile (es. modalità privata): l'app funziona comunque
      }
      return next;
    });
  }

  // Bottone "Prenota" di un avviso: apre la scheda della classe, da cui si
  // prenota come dal calendario (che però ha in memoria solo il mese aperto).
  async function openAnnouncementClass(a: Announcement) {
    if (!a.classId || !a.classDate) return;
    try {
      const found = (await db.fetchPublicClasses(supabase, a.classDate, a.classDate)).find((c) => c.id === a.classId);
      if (found) setSelected(found);
      else showError("Questa classe non è più disponibile.");
    } catch {
      showError("Errore nel caricamento della classe.");
    }
  }

  // Link condiviso di una classe (/calendario?classe=<id>&data=<giorno>, che
  // porta qui): apre il mese e la scheda della classe, da cui si prenota.
  // Poi toglie i parametri, così la scheda non si riapre a ogni visita.
  const router = useRouter();
  const searchParams = useSearchParams();
  const linkedClassId = isCalendario ? searchParams.get("classe") : null;
  const linkedClassDate = isCalendario ? searchParams.get("data") : null;
  useEffect(() => {
    if (!linkedClassId || !linkedClassDate || !/^\d{4}-\d{2}-\d{2}$/.test(linkedClassDate)) return;
    let cancelled = false;
    db.fetchPublicClasses(supabase, linkedClassDate, linkedClassDate)
      .then((list) => {
        if (cancelled) return;
        const found = list.find((c) => c.id === linkedClassId);
        if (found) {
          const [y, m, d] = linkedClassDate.split("-").map(Number);
          setViewDate(new Date(y, m - 1, d));
          setSelected(found);
        } else {
          showError("Questa classe non è più disponibile.");
        }
      })
      .catch(() => {
        if (!cancelled) showError("Errore nel caricamento della classe.");
      })
      .finally(() => {
        if (!cancelled) router.replace("/area/calendario", { scroll: false });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedClassId, linkedClassDate, supabase]);

  function deleteNotice(id: string) {
    setMyNotices((cur) => cur.filter((n) => n.id !== id));
    db.deleteMyNotice(supabase, id).catch(() => {});
  }

  const visibleAnnouncements = announcements.filter((a) => !dismissedAnnouncementIds.includes(a.id));

  const days = useMemo(() => getCalendarDays(viewDate), [viewDate]);

  useEffect(() => {
    const from = dateKey(days[0]);
    const to = dateKey(days[days.length - 1]);
    let cancelled = false;
    db.fetchPublicClasses(supabase, from, to)
      .then((list) => {
        if (cancelled) return;
        setClasses(list);
        setClassesReady(true);
      })
      .catch(() => {
        if (!cancelled) show("Errore nel caricamento del calendario.", { tone: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [days, supabase, show]);

  // Le prossime classi della Home: sempre da oggi in avanti, qualunque mese si
  // stia sfogliando nel calendario.
  const loadUpcoming = useCallback(async () => {
    const until = new Date();
    until.setDate(until.getDate() + 60);
    const list = await db.fetchPublicClasses(supabase, dateKey(new Date()), dateKey(until));
    setUpcomingClasses(list.filter((c) => !isPastClass(c.date, c.time)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));
    setUpcomingReady(true);
  }, [supabase]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadUpcoming().catch(() => show("Errore nel caricamento delle prossime classi.", { tone: "error" }));
    db.fetchSingleClassPrice(supabase).then(setSinglePrice).catch(() => {});
  }, [loadUpcoming, show, supabase]);

  // Prezzo particolare della classe aperta, se ne ha uno.
  const selectedId = selected?.id;
  useEffect(() => {
    if (!selectedId) return;
    db.fetchClassPriceOverride(supabase, selectedId)
      .then((price) => setPriceOverride({ classId: selectedId, price }))
      .catch(() => {});
  }, [selectedId, supabase]);

  useEffect(() => {
    const from = dateKey(new Date());
    const future = new Date();
    future.setDate(future.getDate() + 180);
    const to = dateKey(future);
    db.fetchPublicEvents(supabase, from, to).then(setEvents).catch(() => {});
  }, [supabase]);

  useEffect(() => {
    db.fetchLatestUpcomingClassCreatedAt(supabase, dateKey(new Date()))
      .then(setLatestUpcomingClassCreatedAt)
      .catch(() => {});
  }, [supabase]);

  const hasNewSequences = sequences.some((s) => sequencesSeenAt === null || new Date(s.createdAt).getTime() > sequencesSeenAt);
  const hasNewCalendar =
    latestUpcomingClassCreatedAt !== null &&
    (calendarSeenAt === null || new Date(latestUpcomingClassCreatedAt).getTime() > calendarSeenAt);

  function markSequencesSeen() {
    const now = Date.now();
    setSequencesSeenAt(now);
    writeSeenAt(sequencesSeenKey, now);
  }

  function markCalendarSeen() {
    const now = Date.now();
    setCalendarSeenAt(now);
    writeSeenAt(calendarSeenKey, now);
  }

  useEffect(() => {
    // Marca la sezione come "vista" appena il cliente apre la pagina.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isSequenze) markSequencesSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSequenze]);

  useEffect(() => {
    // Su desktop la home (/area) mostra già il calendario, quindi conta come vista.
    const isDesktop = typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isCalendario || (isHome && isDesktop)) markCalendarSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCalendario, isHome]);

  useEffect(() => {
    Promise.all([fetchVisibleSequences(supabase), fetchPoseCatalog(supabase), db.fetchMyFavoriteSequenceIds(supabase)])
      .then(([seqs, poses, favIds]) => {
        setSequences(seqs);
        setPoseCatalog(poses);
        setFavoriteSequenceIds(new Set(favIds));
        setSequencesReady(true);
      })
      .catch(() => show("Errore nel caricamento delle sequenze.", { tone: "error" }));
  }, [supabase, show]);

  async function toggleFavoriteSequence(sequenceId: string) {
    const isFavorite = favoriteSequenceIds.has(sequenceId);
    setFavoriteSequenceIds((cur) => {
      const next = new Set(cur);
      if (isFavorite) next.delete(sequenceId);
      else next.add(sequenceId);
      return next;
    });
    try {
      if (isFavorite) await db.removeFavoriteSequence(supabase, clientId, sequenceId);
      else await db.addFavoriteSequence(supabase, clientId, sequenceId);
    } catch {
      // ripristina lo stato precedente se la scrittura fallisce (es. offline)
      setFavoriteSequenceIds((cur) => {
        const next = new Set(cur);
        if (isFavorite) next.add(sequenceId);
        else next.delete(sequenceId);
        return next;
      });
    }
  }

  async function refreshMine() {
    const [bookings, eventBookings, packages, ledger, individualRequest] = await Promise.all([
      db.fetchMyBookings(supabase),
      db.fetchMyEventBookings(supabase),
      db.fetchMyPackages(supabase),
      db.fetchMyLedger(supabase),
      db.fetchMyIndividualClassRequest(supabase),
    ]);
    setMyBookings(bookings);
    setMyEventBookings(eventBookings);
    setMyPackages(packages);
    setMyLedger(ledger);
    setMyIndividualClassRequest(individualRequest);
    setMineReady(true);
  }

  // Gli slot disponibili si caricano solo alla prima apertura del modale
  // (feature usata raramente): niente query in più a ogni caricamento
  // dell'area per chi non la usa mai.
  function openIndividualRequestModal() {
    setIndividualRequestModalOpen(true);
    if (availableIndividualSlots.length === 0) {
      setIndividualSlotsLoading(true);
      db.fetchAvailableIndividualSlots(supabase)
        .then(setAvailableIndividualSlots)
        .catch(() => showError("Errore nel caricamento delle date disponibili."))
        .finally(() => setIndividualSlotsLoading(false));
    }
  }
  function closeIndividualRequestModal() {
    setIndividualRequestModalOpen(false);
  }

  async function submitIndividualClassRequest(slotIds: string[], notes: string) {
    setPending(true);
    try {
      await db.requestIndividualClass(supabase, slotIds, notes);
      showToast("Richiesta inviata, ti scriverò appena la confermo.");
      setIndividualRequestModalOpen(false);
      await refreshMine();
      notifyIndividualClassRequest({ clientName: fullName, notes }).catch(() => {});
    } catch (err) {
      showError(errorMessage(err) || "Non è stato possibile inviare la richiesta.");
    } finally {
      setPending(false);
    }
  }

  async function cancelMyIndividualClassRequest() {
    if (!myIndividualClassRequest) return;
    setPending(true);
    try {
      await db.cancelIndividualClassRequest(supabase, myIndividualClassRequest.id);
      setMyIndividualClassRequest(null);
      showToast("Richiesta annullata.");
    } catch (err) {
      showError(errorMessage(err) || "Non è stato possibile annullare la richiesta.");
    } finally {
      setPending(false);
    }
  }

  async function handleCancelEvent(eventId: string) {
    setPending(true);
    try {
      await db.cancelMyEventBooking(supabase, eventId);
      setMyEventBookings((cur) => cur.filter((b) => b.eventId !== eventId));
      showToast("Prenotazione evento cancellata.");
    } catch {
      showError("Errore nella cancellazione.");
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    (async () => {
      try {
        await refreshMine();
      } catch {
        showError("Errore nel caricamento dei tuoi dati.");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  const typeById = useMemo(() => Object.fromEntries(classTypes.map((t) => [t.id, t])), [classTypes]);
  const levelById = useMemo(() => Object.fromEntries(levels.map((l) => [l.id, l])), [levels]);
  const selectedPast = !!selected && isPastClass(selected.date, selected.time);
  const canBook = !!selected && !selected.myStatus && !selectedPast && bookingsOpen && selected.bookingsOpen;
  const selectedTitle = selected ? classTitle(selected.isPersonal, selected.typeId, typeById) : "";
  // Le lezioni individuali non hanno tipologia (e quindi nemmeno la sua descrizione).
  const selectedPlaylistService = selected?.playlistUrl ? playlistServiceName(selected.playlistUrl) : null;
  const selectedTypeDescription = selected && !selected.isPersonal && selected.typeId ? typeById[selected.typeId]?.description : undefined;

  function goToNextClass() {
    if (upcomingClasses.length === 0) {
      showError("Nessuna classe futura in programma.");
      return;
    }
    const [y, m, d] = upcomingClasses[0].date.split("-").map(Number);
    setViewDate(new Date(y, m - 1, d));
    setSelected(upcomingClasses[0]);
  }

  function closeSelected() {
    setSelected(null);
    setJustBookedId(null);
    setJustCancelledId(null);
    setBookError(null);
  }

  async function refreshClasses() {
    const from = dateKey(days[0]);
    const to = dateKey(days[days.length - 1]);
    const [next] = await Promise.all([db.fetchPublicClasses(supabase, from, to), loadUpcoming().catch(() => {})]);
    setClasses(next);
    return next;
  }

  // Rilegge la singola classe: può essere di un mese diverso da quello aperto.
  async function refetchClass(c: { id: string; date: string }) {
    return (await db.fetchPublicClasses(supabase, c.date, c.date)).find((x) => x.id === c.id) ?? null;
  }

  async function handleBook(c: PublicClass) {
    setPending(true);
    setBookError(null);
    let status: "booked" | "waitlist";
    try {
      status = await db.bookClass(supabase, c.id);
    } catch (err) {
      // L'errore resta nella scheda, sotto agli occhi di chi ha appena toccato Prenota.
      setBookError(errorMessage(err) || "Non è stato possibile completare la prenotazione. Riprova.");
      setPending(false);
      return;
    }
    // Da qui la prenotazione c'è: se fallisce solo la rilettura dei dati non va
    // detto al cliente che non ha prenotato.
    showToast(status === "booked" ? "Prenotazione confermata." : "Classe piena, sei in lista d'attesa.");
    if (status === "booked") setJustBookedId(c.id);
    setSelected((cur) => (cur?.id === c.id ? { ...cur, myStatus: status, bookedCount: cur.bookedCount + (status === "booked" ? 1 : 0) } : cur));
    try {
      const [updated] = await Promise.all([refetchClass(c), refreshClasses(), refreshMine()]);
      if (updated) setSelected((cur) => (cur?.id === c.id ? updated : cur));
      if (status === "booked" && updated && updated.capacity > 0 && updated.bookedCount >= updated.capacity) {
        notifyClassFull({
          className: classTitle(updated.isPersonal, updated.typeId, typeById),
          date: updated.date,
          time: updated.time,
          capacity: updated.capacity,
        }).catch(() => {});
      }
    } catch {
      // I dati si aggiornano alla prossima apertura.
    } finally {
      setPending(false);
    }
  }

  async function handleCancel(target: CancelTarget) {
    const { classId } = target;
    setPending(true);
    try {
      await db.cancelBooking(supabase, classId);
    } catch (err) {
      showError(errorMessage(err) || "Non è stato possibile cancellare la prenotazione.");
      setPending(false);
      setCancelTarget(null);
      return;
    }
    setCancelTarget(null);
    show(target.waitlist ? "Sei uscito dalla lista d'attesa." : "Prenotazione cancellata. Il tuo tappetino ti aspetta quando vuoi tornare.", target.waitlist ? {} : { emoji: "🥀" });
    setJustBookedId((cur) => (cur === classId ? null : cur));
    setJustCancelledId(classId);
    setMyBookings((cur) => cur.filter((b) => b.classId !== classId));
    setSelected((cur) => (cur?.id === classId ? { ...cur, myStatus: null } : cur));
    try {
      const [updated] = await Promise.all([refetchClass({ id: classId, date: target.date }), refreshClasses(), refreshMine()]);
      if (updated) setSelected((cur) => (cur?.id === classId ? updated : cur));
    } catch {
      // I dati si aggiornano alla prossima apertura.
    } finally {
      setPending(false);
    }
  }

  const myOverdue = computeMyOverdue(myBookings, myEventBookings);

  // Cosa succede prenotando la classe aperta: pacchetto, prezzo o niente se non si sa ancora.
  const costLabel = (() => {
    if (!selected || selected.isPersonal) return null;
    if (selected.isFree) return "Questa classe è gratuita";
    const pack = mineReady && selected.typeId && typeById[selected.typeId]?.packageEligible ? myPackages.find((p) => p.remaining > 0) : undefined;
    if (pack) return `Usa il tuo pacchetto, ${pack.remaining === 1 ? "ti resta 1 classe" : `ti restano ${pack.remaining} classi`}`;
    if (!mineReady || priceOverride?.classId !== selected.id) return null;
    const price = priceOverride.price ?? singlePrice;
    return price == null ? null : `Costa ${formatLune(price)}`;
  })();

  const value: AreaContextValue = {
    clientId,
    classTypes,
    levels,
    typeById,
    levelById,
    classes,
    events,
    bookingsOpen,
    viewDate,
    setViewDate,
    days,
    upcomingClasses,
    classesReady,
    upcomingReady,
    mineReady,
    goToNextClass,
    setSelected,
    myBookings,
    myEventBookings,
    myPackages,
    myLedger,
    sequences,
    poseCatalog,
    sequencesReady,
    favoriteSequenceIds,
    toggleFavoriteSequence,
    pending,
    handleBook,
    askCancel: setCancelTarget,
    handleCancelEvent,
    hasNewSequences,
    hasNewCalendar,
    myOverdue,
    availableIndividualSlots,
    individualSlotsLoading,
    myIndividualClassRequest,
    individualRequestModalOpen,
    openIndividualRequestModal,
    closeIndividualRequestModal,
    submitIndividualClassRequest,
    cancelMyIndividualClassRequest,
  };

  return (
    <AreaContext.Provider value={value}>
      <div style={{ fontFamily: "var(--font-body)", background: COLORS.bg, color: COLORS.ink, minHeight: "100vh" }}>
        <div className="p-5" style={{ maxWidth: 860, margin: "0 auto" }}>
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Logo kicker={`Ciao ${fullName.split(" ")[0]}`} href="/area" />
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden md:flex rounded-lg overflow-hidden" style={{ border: `1px solid ${COLORS.border}` }}>
                <Link
                  href="/area/calendario"
                  className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium"
                  style={{ background: !isMine && !isSequenze ? COLORS.primaryFill : "transparent", color: !isMine && !isSequenze ? "#fff" : COLORS.ink }}
                >
                  Calendario
                  {hasNewCalendar && (
                    <span className="rounded-full flex-shrink-0" style={{ width: 6, height: 6, background: COLORS.gold }} />
                  )}
                </Link>
                <Link
                  href="/area/prenotazioni"
                  className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium"
                  style={{ background: isMine ? COLORS.primaryFill : "transparent", color: isMine ? "#fff" : COLORS.ink }}
                  title={myOverdue.count > 0 ? "Ci sono classi passate da saldare" : undefined}
                >
                  Le mie prenotazioni
                  {myOverdue.count > 0 && (
                    <span className="rounded-full flex-shrink-0" style={{ width: 6, height: 6, background: COLORS.goldText }} />
                  )}
                </Link>
                <Link
                  href="/area/sequenze"
                  className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium"
                  style={{ background: isSequenze ? COLORS.primaryFill : "transparent", color: isSequenze ? "#fff" : COLORS.ink }}
                >
                  Sequenze
                  {hasNewSequences && (
                    <span className="rounded-full flex-shrink-0" style={{ width: 6, height: 6, background: COLORS.gold }} />
                  )}
                </Link>
              </div>
              <div className="hidden md:block">
                <ThemeToggle />
              </div>
              <div className="relative">
                <button
                  onClick={toggleNotifications}
                  className="flex items-center justify-center rounded-lg relative"
                  aria-label="Notifiche"
                  style={{ width: 40, height: 40, border: `1px solid ${COLORS.border}`, color: COLORS.ink }}
                  title="Notifiche"
                >
                  <Bell size={16} />
                  {unreadNoticeCount > 0 && (
                    <span
                      className="absolute flex items-center justify-center rounded-full"
                      style={{
                        top: -4,
                        right: -4,
                        minWidth: 16,
                        height: 16,
                        padding: "0 3px",
                        fontSize: 11,
                        fontWeight: 700,
                        lineHeight: 1,
                        color: "#fff",
                        background: COLORS.dangerFill,
                      }}
                    >
                      {unreadNoticeCount}
                    </span>
                  )}
                </button>
                {notificationsOpen && (
                  <>
                    <div className="fixed inset-0" style={{ zIndex: 40 }} onClick={() => setNotificationsOpen(false)} />
                    <div
                      className="absolute right-0 mt-2 rounded-xl overflow-hidden"
                      style={{
                        zIndex: 41,
                        width: 320,
                        maxWidth: "88vw",
                        background: COLORS.card,
                        border: `1px solid ${COLORS.border}`,
                        boxShadow: "0 8px 24px rgba(74,58,115,0.14)",
                      }}
                    >
                      <div
                        className="px-3 py-2.5"
                        style={{ fontSize: 12.5, fontWeight: 700, color: COLORS.heading, borderBottom: `1px solid ${COLORS.border}` }}
                      >
                        Notifiche
                      </div>
                      <div style={{ maxHeight: 340, overflowY: "auto" }}>
                        {myNotices.length === 0 ? (
                          <div className="px-3 py-5 text-center" style={{ fontSize: 12.5, color: COLORS.inkSoft }}>
                            Nessuna notifica.
                          </div>
                        ) : (
                          myNotices.map((n) => {
                            const icon =
                              n.kind === "survey_published" ? (
                                <ClipboardList size={14} color={COLORS.primary} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              ) : n.kind === "sequence_assigned" ? (
                                <Route size={14} color={COLORS.gold} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              ) : n.kind === "package_assigned" ? (
                                <PackagePlus size={14} color={COLORS.gold} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              ) : n.kind === "welcome" ? (
                                <Sparkles size={14} color={COLORS.gold} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              ) : n.kind === "waitlist_promoted" ? (
                                <UserCheck size={14} color={COLORS.success} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              ) : n.kind === "individual_class_accepted" ? (
                                <CalendarCheck size={14} color={COLORS.success} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              ) : n.kind === "new_classes" ? (
                                <CalendarPlus size={14} color={COLORS.primary} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              ) : n.kind === "individual_class_rejected" ? (
                                <CalendarX size={14} color={COLORS.inkSoft} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              ) : (
                                <Bell size={14} color={COLORS.primary} style={{ flexShrink: 0, marginTop: 1, opacity: n.read ? 0.6 : 1 }} />
                              );
                            const rowStyle: CSSProperties = {
                              borderBottom: `1px solid ${COLORS.border}`,
                              background: n.read ? "transparent" : withAlpha(COLORS.primary, 7),
                            };
                            const content = (
                              <>
                                {icon}
                                <div className="flex-1 min-w-0">
                                  <div style={{ fontSize: 13, color: n.read ? COLORS.inkSoft : COLORS.ink, fontWeight: n.read ? 400 : 600 }}>{n.message}</div>
                                  <div style={{ fontSize: 11, color: COLORS.inkSoft }} className="mt-0.5">
                                    {formatNoticeDate(n.createdAt)}
                                  </div>
                                </div>
                                <button
                                  onClick={(e) => {
                                    e.preventDefault();
                                    deleteNotice(n.id);
                                  }}
                                  title="Elimina"
                                  aria-label="Elimina notifica"
                                  className="flex items-center justify-center"
                                  style={{ width: 36, height: 36, margin: "-6px -6px -6px 0", color: COLORS.inkSoft, flexShrink: 0 }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </>
                            );
                            return n.linkPath ? (
                              <Link
                                key={n.id}
                                href={n.linkPath}
                                onClick={() => setNotificationsOpen(false)}
                                className="flex items-start gap-2 px-3 py-2.5"
                                style={rowStyle}
                              >
                                {content}
                              </Link>
                            ) : (
                              <div key={n.id} className="flex items-start gap-2 px-3 py-2.5" style={rowStyle}>
                                {content}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
              <div className="relative">
                <button
                  onClick={() => {
                    setNotificationsOpen(false);
                    setProfileMenuOpen((v) => !v);
                  }}
                  className="flex items-center justify-center rounded-lg"
                  aria-label="Account"
                  style={{ width: 40, height: 40, border: `1px solid ${COLORS.border}`, color: COLORS.ink }}
                  title="Account"
                >
                  <User size={17} />
                </button>
                {profileMenuOpen && (
                  <>
                    <div className="fixed inset-0" style={{ zIndex: 40 }} onClick={() => setProfileMenuOpen(false)} />
                    <div
                      className="absolute right-0 mt-2 p-3 rounded-xl"
                      style={{ zIndex: 41, minWidth: 220, background: COLORS.card, border: `1px solid ${COLORS.border}`, boxShadow: "0 8px 24px rgba(74,58,115,0.14)" }}
                    >
                      <div
                        style={{ fontSize: 12, color: COLORS.inkSoft, wordBreak: "break-all", borderBottom: `1px solid ${COLORS.border}` }}
                        className="mb-2 pb-2"
                      >
                        {email}
                      </div>
                      <button
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setPushSettingsOpen(true);
                        }}
                        className="w-full text-left text-sm font-medium min-h-10"
                        style={{ color: COLORS.ink }}
                      >
                        Notifiche sul telefono
                      </button>
                      <button
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setInstallGuideOpen(true);
                        }}
                        className="w-full text-left text-sm font-medium min-h-10"
                        style={{ color: COLORS.ink }}
                      >
                        Installa l&apos;app
                      </button>
                      <button
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setChangePasswordOpen(true);
                        }}
                        className="w-full text-left text-sm font-medium min-h-10"
                        style={{ color: COLORS.ink }}
                      >
                        Cambia password
                      </button>
                      <button
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setPrivacySettingsOpen(true);
                        }}
                        className="w-full text-left text-sm font-medium min-h-10"
                        style={{ color: COLORS.ink }}
                      >
                        Privacy e consensi
                      </button>
                      <button
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setDeleteConfirmWord("");
                          setDeleteAccountOpen(true);
                        }}
                        className="w-full text-left text-sm font-medium min-h-10"
                        style={{ color: COLORS.danger }}
                      >
                        Elimina account
                      </button>
                      <form
                        action={async () => {
                          await detachPushSubscription("client");
                          await logout();
                        }}
                      >
                        <button type="submit" className="w-full text-left text-sm font-medium min-h-10" style={{ color: COLORS.danger }}>
                          Esci
                        </button>
                      </form>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <InstallApp
            showNudge={isHome}
            guideOpen={installGuideOpen}
            onGuideOpenChange={setInstallGuideOpen}
            onOpenPushSettings={() => setPushSettingsOpen(true)}
            pushSettingsOpen={pushSettingsOpen}
          />

          {showEmailPrompt && <EmailConsentPrompt />}

          {visibleAnnouncements.length > 0 && (
            <div className="flex flex-col gap-2 mb-4">
              {visibleAnnouncements.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start gap-2 text-sm rounded-lg px-3 py-2.5"
                  style={{ background: withAlpha(COLORS.gold, 14), color: COLORS.primaryDark, border: `1px solid ${withAlpha(COLORS.gold, 33)}` }}
                >
                  <Megaphone size={15} color={COLORS.gold} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span className="flex-1 rich-content" dangerouslySetInnerHTML={{ __html: a.message }} />
                  {a.classId && (
                    <button
                      onClick={() => openAnnouncementClass(a)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                      style={{ background: COLORS.primaryFill, flexShrink: 0 }}
                    >
                      Prenota
                    </button>
                  )}
                  {a.eventSlug && (
                    <Link
                      href={`/eventi/${a.eventSlug}`}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                      style={{ background: COLORS.primaryFill, flexShrink: 0 }}
                    >
                      Prenota
                    </Link>
                  )}
                  <button onClick={() => dismissAnnouncement(a.id)} title="Chiudi" aria-label="Chiudi avviso" className="flex items-center justify-center" style={{ width: 36, height: 36, margin: -8, color: COLORS.inkSoft, flexShrink: 0 }}>
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {children}

          <div className="mt-8 pt-5 flex items-center justify-center gap-5" style={{ borderTop: `1px solid ${COLORS.border}` }}>
            <a
              href="https://www.instagram.com/ima.yo.ga/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5"
              style={{ fontSize: 13, fontWeight: 600, color: COLORS.inkSoft }}
            >
              <InstagramIcon size={16} /> Instagram
            </a>
            <a
              href="https://chat.whatsapp.com/E3P9O46soqKDiUqgd3YOaf"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5"
              style={{ fontSize: 13, fontWeight: 600, color: COLORS.inkSoft }}
            >
              <MessageCircle size={16} /> WhatsApp
            </a>
          </div>
          <div aria-hidden="true" style={{ height: "var(--bottom-nav-space)" }} />
        </div>

        {selected && (
          <Modal onClose={closeSelected} width={400} label={selectedTitle} className={justBookedId === selected.id ? "relative booking-celebration-card" : "relative"}>
            <div className="p-5 overflow-y-auto">
              <div className="flex items-center justify-between gap-3 mb-2">
                <div style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 600, lineHeight: 1.15, color: COLORS.heading }}>{selectedTitle}</div>
                <CloseButton onClick={closeSelected} />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap" style={{ fontSize: 15, fontWeight: 600, color: COLORS.ink }}>
                {formatDateLong(selected.date)}, ore {selected.time}
                {selected.isFree && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full"
                    style={{ fontSize: 12, fontWeight: 700, color: COLORS.goldText, background: withAlpha(COLORS.gold, 16), padding: "1px 8px" }}
                  >
                    <Gift size={12} /> Gratuita
                  </span>
                )}
              </div>
              <div style={{ fontSize: 14, color: COLORS.inkSoft }} className="mb-3">
                {levelById[selected.levelId]?.name}
              </div>
              {(selectedTypeDescription || selected.description) && (
                <div className="mb-3 p-3 rounded-lg" style={{ background: COLORS.subtle, fontSize: 13.5, color: COLORS.ink, lineHeight: 1.5 }}>
                  {selectedTypeDescription && <div>{selectedTypeDescription}</div>}
                  {selected.description && <div className={selectedTypeDescription ? "mt-1.5" : ""}>{selected.description}</div>}
                </div>
              )}
              {selected.playlistUrl && (
                <a
                  href={selected.playlistUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full mb-3"
                  style={{ minHeight: 40, fontSize: 13, fontWeight: 600, color: COLORS.primaryDark, background: withAlpha(COLORS.primary, 10), border: `1px solid ${withAlpha(COLORS.primary, 25)}`, padding: "4px 14px" }}
                >
                  <Music size={14} color={COLORS.primary} />
                  Playlist della classe
                  {selectedPlaylistService && <span style={{ fontWeight: 500, color: COLORS.inkSoft }}>· {selectedPlaylistService}</span>}
                  <ExternalLink size={12} color={COLORS.inkSoft} />
                </a>
              )}
              <div style={{ fontSize: 14, fontWeight: 600, color: availabilityLabel(selected).color }}>{availabilityLabel(selected).text}</div>
              {canBook && costLabel && <div style={{ fontSize: 14, color: COLORS.ink }}>{costLabel}</div>}
              <div className="mb-4" />

              {selected.myStatus === "booked" && justBookedId === selected.id && (
                <div className="booking-celebration-text mb-3 text-center" style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 600, color: COLORS.goldText }}>
                  Complimenti, la classe è tua!
                </div>
              )}

              {!selected.myStatus && justCancelledId === selected.id && (
                <div className="booking-celebration-text mb-3 text-center">
                  <div style={{ fontSize: 26, lineHeight: 1 }} className="mb-1">
                    🤍
                  </div>
                  <div style={{ fontSize: 14, color: COLORS.inkSoft }}>Prenotazione cancellata. Ti aspetto alla prossima classe.</div>
                </div>
              )}

              {selected.myStatus === "booked" && !selectedPast && (
                <button
                  onClick={() =>
                    downloadIcsFile(`${selectedTitle}-${selected.date}`, [
                      { date: selected.date, time: selected.time, title: selectedTitle, description: levelById[selected.levelId]?.name },
                    ])
                  }
                  className="w-full mb-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5"
                  style={{ minHeight: 46, border: `1px solid ${COLORS.border}`, color: COLORS.primaryDark }}
                >
                  <Download size={15} /> Aggiungi al calendario
                </button>
              )}

              {bookError && (
                <div role="alert" className="mb-3 px-3 py-2.5 rounded-lg" style={{ fontSize: 14, lineHeight: 1.45, background: withAlpha(COLORS.danger, 12), color: COLORS.danger }}>
                  {bookError}
                </div>
              )}

              {selectedPast ? (
                <div style={{ fontSize: 14, color: COLORS.inkSoft }} className="text-center">
                  Questa classe è già passata.
                </div>
              ) : selected.myStatus ? (
                canStillCancel(selected.date, selected.time) ? (
                  <button
                    disabled={pending}
                    onClick={() => setCancelTarget({ classId: selected.id, title: selectedTitle, date: selected.date, time: selected.time, waitlist: selected.myStatus === "waitlist" })}
                    className="w-full rounded-lg text-sm font-semibold disabled:opacity-60"
                    style={{ minHeight: 46, color: COLORS.danger, border: `1px solid ${withAlpha(COLORS.danger, 45)}` }}
                  >
                    {selected.myStatus === "waitlist" ? "Esci dalla lista d'attesa" : "Cancella prenotazione"}
                  </button>
                ) : (
                  <div style={{ fontSize: 14, color: COLORS.inkSoft, lineHeight: 1.45 }} className="text-center">
                    Mancano meno di 24 ore, la prenotazione non si può più cancellare dall&apos;app.
                  </div>
                )
              ) : !bookingsOpen ? (
                <div style={{ fontSize: 14, color: COLORS.goldText, fontWeight: 600 }} className="text-center">
                  Le iscrizioni non sono ancora aperte.
                </div>
              ) : !selected.bookingsOpen ? (
                <div style={{ fontSize: 14, color: COLORS.inkSoft, fontWeight: 600 }} className="text-center">
                  Le iscrizioni per questa classe non sono aperte.
                </div>
              ) : (
                <button
                  disabled={pending}
                  onClick={() => handleBook(selected)}
                  className="w-full rounded-lg font-semibold text-white disabled:opacity-60"
                  style={{ minHeight: 50, fontSize: 16, background: COLORS.primaryFill }}
                >
                  {pending ? "Un attimo…" : selected.capacity > 0 && selected.bookedCount >= selected.capacity ? "Aggiungimi in lista d'attesa" : "Prenota"}
                </button>
              )}

              {!selectedPast && (canBook || (selected.myStatus && canStillCancel(selected.date, selected.time))) && (
                <div className="flex items-center gap-1.5 mt-3 justify-center" style={{ fontSize: 13, color: COLORS.inkSoft }}>
                  <Clock size={13} style={{ flexShrink: 0 }} />
                  {canStillCancel(selected.date, selected.time)
                    ? "Puoi cancellare fino a 24 ore prima."
                    : "Mancano meno di 24 ore, poi non potrai cancellare dall'app."}
                </div>
              )}
            </div>
          </Modal>
        )}

        {cancelTarget && (
          <ConfirmDialog
            title={cancelTarget.waitlist ? "Uscire dalla lista d'attesa?" : "Cancellare la prenotazione?"}
            confirmLabel={pending ? "Un attimo…" : cancelTarget.waitlist ? "Esci dalla lista" : "Cancella prenotazione"}
            cancelLabel="Torna indietro"
            pending={pending}
            onClose={() => !pending && setCancelTarget(null)}
            onConfirm={() => handleCancel(cancelTarget)}
          >
            {cancelTarget.title}, {formatDateLong(cancelTarget.date).toLowerCase()} alle {cancelTarget.time}.
            {!cancelTarget.waitlist && " Il tuo posto torna libero per gli altri."}
          </ConfirmDialog>
        )}

        <Toast toast={toast} onDismiss={dismiss} />

        <BottomNav
          label="Navigazione"
          items={[
            { label: "Home", icon: House, href: "/area", active: isHome },
            { label: "Calendario", icon: CalendarDays, href: "/area/calendario", active: isCalendario, badge: hasNewCalendar, badgeLabel: "Ci sono nuove classi" },
            { label: "Prenotazioni", icon: CalendarCheck, href: "/area/prenotazioni", active: isMine, badge: myOverdue.count > 0, badgeLabel: "Ci sono classi da saldare" },
            { label: "Sequenze", icon: Route, href: "/area/sequenze", active: isSequenze, badge: hasNewSequences, badgeLabel: "Ci sono nuove sequenze" },
          ]}
        />

        <PushOwnershipSync audience="client" />

        {pushSettingsOpen && (
          <TitledModal title="Notifiche" onClose={() => setPushSettingsOpen(false)} width={360}>
              <PushSettings audience="client" />
          </TitledModal>
        )}

        {changePasswordOpen && (
          <TitledModal title="Cambia password" onClose={() => setChangePasswordOpen(false)} width={360}>
              <form onSubmit={handleChangePassword} className="flex flex-col gap-3">
                <label className="block">
                  <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.inkSoft, marginBottom: 4 }}>Nuova password</div>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                    required
                    autoComplete="new-password"
                    style={{ width: "100%", border: `1px solid ${COLORS.border}`, borderRadius: 9, padding: "8px 10px", fontSize: 13, background: COLORS.bg, color: COLORS.ink, outline: "none" }}
                  />
                </label>
                {passwordError && (
                  <div className="text-sm rounded-lg px-3 py-2" style={{ background: withAlpha(COLORS.danger, 14), color: COLORS.danger }}>
                    {passwordError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={passwordPending}
                  className="py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: COLORS.primaryFill }}
                >
                  {passwordPending ? "Salvataggio…" : "Salva"}
                </button>
              </form>
          </TitledModal>
        )}

        {reportOpen && (
          <TitledModal title="Segnala un problema" onClose={() => setReportOpen(false)} width={380}>
              <div style={{ fontSize: 12.5, color: COLORS.inkSoft, lineHeight: 1.4 }} className="mb-3">
                Anche i guru possono sbagliare. Raccontaci cosa non ha funzionato.
              </div>
              <form onSubmit={handleSubmitReport} className="flex flex-col gap-3">
                <textarea
                  value={reportMessage}
                  onChange={(e) => setReportMessage(e.target.value)}
                  rows={4}
                  required
                  placeholder="Cosa hai trovato che non va?"
                  style={{
                    width: "100%",
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 9,
                    padding: "8px 10px",
                    fontSize: 13,
                    background: COLORS.bg,
                    color: COLORS.ink,
                    outline: "none",
                    resize: "vertical",
                  }}
                />
                {reportError && (
                  <div className="text-sm rounded-lg px-3 py-2" style={{ background: withAlpha(COLORS.danger, 14), color: COLORS.danger }}>
                    {reportError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={reportPending}
                  className="py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: COLORS.primaryFill }}
                >
                  {reportPending ? "Invio…" : "Invia segnalazione"}
                </button>
              </form>
          </TitledModal>
        )}

        {individualRequestModalOpen && (
          <RequestIndividualClassModal
            slots={availableIndividualSlots}
            loading={individualSlotsLoading}
            pending={pending}
            onClose={closeIndividualRequestModal}
            onSubmit={submitIndividualClassRequest}
          />
        )}

        {privacySettingsOpen && <PrivacySettingsModal initial={consents} onClose={() => setPrivacySettingsOpen(false)} />}

        {deleteAccountOpen && (
          <TitledModal title="Elimina account" onClose={() => !deleteAccountPending && setDeleteAccountOpen(false)} width={400}>
              <div style={{ fontSize: 12.5, color: COLORS.inkSoft, lineHeight: 1.5 }} className="mb-3">
                Non potrai più accedere e le tue eventuali prenotazioni future verranno cancellate. Lo storico delle classi svolte resta archiviato. L&apos;operazione non è reversibile.
              </div>
              <form action={deleteAccountFormAction} className="flex flex-col gap-3">
                <label className="block">
                  <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.inkSoft, marginBottom: 4 }}>
                    Scrivi <strong>UTTHITA HASTA PADANGUSTHASANA</strong> (in maiuscolo) per confermare
                  </div>
                  <input
                    type="text"
                    name="confirm"
                    value={deleteConfirmWord}
                    onChange={(e) => setDeleteConfirmWord(e.target.value)}
                    autoComplete="off"
                    style={{ width: "100%", border: `1px solid ${COLORS.border}`, borderRadius: 9, padding: "8px 10px", fontSize: 13, background: COLORS.bg, color: COLORS.ink, outline: "none" }}
                  />
                </label>
                {deleteAccountState.error && (
                  <div className="text-sm rounded-lg px-3 py-2" style={{ background: withAlpha(COLORS.danger, 14), color: COLORS.danger }}>
                    {deleteAccountState.error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={deleteAccountPending || deleteConfirmWord.trim() !== "UTTHITA HASTA PADANGUSTHASANA"}
                  className="py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: COLORS.dangerFill }}
                >
                  {deleteAccountPending ? "Eliminazione…" : "Elimina account"}
                </button>
              </form>
          </TitledModal>
        )}

        <button
          onClick={() => setReportOpen(true)}
          className="fixed flex items-center justify-center rounded-full"
          aria-label="Segnala un problema"
          style={{ bottom: "calc(16px + var(--bottom-nav-space))", right: 16, width: 40, height: 40, background: COLORS.card, border: `1px solid ${COLORS.border}`, color: COLORS.inkSoft, zIndex: 20 }}
          title="Segnala un problema"
        >
          <Bug size={16} />
        </button>
      </div>
    </AreaContext.Provider>
  );
}
