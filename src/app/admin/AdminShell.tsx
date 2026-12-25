"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Calendar as CalendarIcon, Users, Wallet, PiggyBank, Bell, History, BarChart3, Settings as SettingsIcon, Ticket, Calculator, Route, BookOpen, ClipboardList, ScrollText, CalendarClock, Sparkles, House, MoreHorizontal } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logout } from "@/app/actions";
import { COLORS } from "./colors";
import { Logo } from "./Logo";
import { dateKey, classEffectivePrice, isPastClass, overdueClassPayments } from "./utils";
import { classTitle } from "@/lib/classTitle";
import { ThemeToggle } from "./ThemeToggle";
import { BottomNav, Toast, toastTone, useToast, type ToastAction } from "./ui";
import { NotificationsPanel } from "./NotificationsPanel";
import { detachPushSubscription, PushOwnershipSync } from "./PushSettings";
import { MoreMenu, MoreSheet, type MoreMenuGroup } from "./MoreMenu";
import * as db from "./data";
import { adminResetClientPassword, adminGetClientAuthStatus, adminResendActivationEmail, adminResendPasswordReset, notifyClassChanged } from "./actions";
import { ScheduleChangeNotifyModal } from "./ScheduleChangeNotifyModal";
import { diffEventSchedule, type EventChange } from "@/lib/eventChange";
import { notifyClassFull } from "@/lib/notifications";
import { ADMIN_ROUTE_BY_KEY } from "./routes";
import { requestLeave } from "./leaveGuard";
import type {
  AdminData,
  Announcement,
  AnnouncementTarget,
  ClassItem,
  ClassType,
  ClientItem,
  ClientNotice,
  Expense,
  LedgerEntry,
  Level,
  NotificationItem,
  PackageItem,
  PackageWithUsage,
  Settings,
} from "./types";

// Le voci meno quotidiane, raggruppate per argomento: stesso elenco nel menu a
// tendina del computer e nel pannello "Altro" del telefono.
export const moreMenuGroups: MoreMenuGroup[] = [
  {
    label: "Classi",
    items: [
      { key: "individual-requests", label: "Classi individuali", icon: CalendarClock },
      { key: "events", label: "Eventi", icon: Ticket },
    ],
  },
  {
    label: "Pratica",
    items: [
      { key: "sequences", label: "Sequenze", icon: Route },
      { key: "pose-catalog", label: "Catalogo posizioni", icon: BookOpen },
    ],
  },
  {
    label: "Comunicazione",
    items: [
      { key: "notices", label: "Avvisi", icon: Bell },
      { key: "surveys", label: "Sondaggi", icon: ClipboardList },
    ],
  },
  {
    label: "Conti",
    items: [
      { key: "earnings", label: "Guadagni", icon: PiggyBank },
      { key: "tools", label: "Strumenti", icon: Calculator },
    ],
  },
  {
    label: "Sistema",
    items: [
      { key: "stats", label: "Statistiche", icon: BarChart3 },
      { key: "worklog", label: "Registro", icon: History },
      { key: "automation-logs", label: "Log automazioni", icon: ScrollText },
      { key: "settings", label: "Impostazioni", icon: SettingsIcon },
    ],
  },
];

type AdminContextValue = {
  supabase: SupabaseClient;
  classTypes: ClassType[];
  levels: Level[];
  settings: Settings;
  bookingsOpen: boolean;
  bookingsTogglePending: boolean;
  classes: ClassItem[];
  clients: ClientItem[];
  packages: PackageItem[];
  packagesWithUsage: PackageWithUsage[];
  ledger: LedgerEntry[];
  expenses: Expense[];
  announcements: Announcement[];
  clientNotices: ClientNotice[];
  notifications: NotificationItem[];
  typeById: Record<string, ClassType>;
  levelById: Record<string, Level>;
  classesByDay: Record<string, ClassItem[]>;
  recentClientIds: string[];
  showToast: (msg: string, action?: ToastAction) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  saveClassItem: (item: ClassItem) => Promise<void>;
  deleteClassItem: (id: string) => void;
  moveClass: (id: string, targetDate: string) => void;
  markClassPaymentPaid: (classId: string, clientId: string) => void;
  upsertClient: (client: ClientItem) => void;
  deleteClientItem: (id: string) => void;
  setClientDisabled: (id: string, disabled: boolean, cancelFuture: boolean) => void;
  mergeClients: (removeId: string, keepId: string) => Promise<void>;
  resetClientPassword: (id: string) => Promise<string>;
  getClientAuthStatus: (id: string) => Promise<{ email: string; emailConfirmed: boolean } | null>;
  resendClientActivation: (id: string) => Promise<boolean>;
  resendClientPasswordReset: (id: string) => Promise<boolean>;
  refreshClientsAndClasses: () => Promise<void>;
  addClassType: (name: string, color: string) => Promise<void>;
  updateClassType: (id: string, patch: Partial<Pick<ClassType, "name" | "color" | "packageEligible" | "defaultCapacity" | "description">>) => Promise<void>;
  removeType: (id: string) => Promise<void>;
  addLevel: (name: string) => Promise<void>;
  removeLevel: (id: string) => Promise<void>;
  updateLevel: (id: string, name: string) => Promise<void>;
  saveDefaults: (next: Settings) => Promise<void>;
  toggleBookingsOpen: () => Promise<void>;
  sellPackage: (args: { clientId: string; paidAmount: number; linkClassIds: string[] }) => Promise<void>;
  recordPackagePayment: (packageId: string, amount: number) => void;
  updatePackageDetails: (id: string, patch: Partial<{ date: string; manualAdjustment: number; paidAmount: number }>) => void;
  deletePackageItem: (id: string) => void;
  addLedgerEntry: (args: { clientId: string; kind: "debt" | "credit"; amount: number; note: string }) => Promise<void>;
  deleteLedgerEntry: (id: string) => void;
  addExpense: (args: { amount: number; note: string; date: string }) => Promise<void>;
  deleteExpense: (id: string) => void;
  addAnnouncement: (message: string, target?: AnnouncementTarget) => Promise<void>;
  updateAnnouncement: (id: string, patch: Partial<Pick<Announcement, "message" | "active">>) => void;
  deleteAnnouncement: (id: string) => void;
  sendPersonalNotices: (clientIds: string[], message: string) => Promise<void>;
  deleteClientNotice: (id: string) => void;
  overdue: { clientCount: number; total: number };
  pendingRequests: number;
};

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used within <AdminShell>");
  return ctx;
}

export function AdminShell({ initial, children }: { initial: AdminData; children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [pendingRequests, setPendingRequests] = useState(0);

  const [classTypes, setClassTypes] = useState<ClassType[]>(initial.classTypes);
  const [levels, setLevels] = useState<Level[]>(initial.levels);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [bookingsOpen, setBookingsOpenState] = useState(initial.bookingsOpen);
  const [bookingsTogglePending, setBookingsTogglePending] = useState(false);
  const [classes, setClasses] = useState<ClassItem[]>(initial.classes);
  const [clients, setClients] = useState<ClientItem[]>(initial.clients);
  const [packages, setPackages] = useState<PackageItem[]>(initial.packages);
  const [ledger, setLedger] = useState<LedgerEntry[]>(initial.ledger);
  const [expenses, setExpenses] = useState<Expense[]>(initial.expenses);
  const [announcements, setAnnouncements] = useState<Announcement[]>(initial.announcements);
  const [clientNotices, setClientNotices] = useState<ClientNotice[]>(initial.clientNotices);
  const [notifications, setNotifications] = useState<NotificationItem[]>(initial.notifications);
  const { toast, show, dismiss } = useToast();
  const [classChange, setClassChange] = useState<{ before: ClassItem; after: ClassItem; change: EventChange } | null>(null);

  const showToast = useCallback((msg: string, action?: ToastAction) => show(msg, { tone: toastTone(msg), action }), [show]);

  // Richieste di classe individuale in attesa: il numero accanto ad "Altro".
  useEffect(() => {
    db.countPendingIndividualRequests(supabase).then(setPendingRequests).catch(() => {});
  }, [supabase, pathname, notifications.length]);

  // Il database riassegna le lezioni ai pacchetti in ordine di data (la più
  // vicina consuma per prima lo slot): dopo ogni modifica rilegge classi e
  // pacchetti così la schermata mostra l'assegnazione vera. Vale solo l'ultima
  // richiesta partita, per non sovrascrivere con dati più vecchi.
  const packageSyncSeq = useRef(0);
  function syncPackageAssignments() {
    const seq = ++packageSyncSeq.current;
    db.fetchClassesAndPackages(supabase)
      .then((next) => {
        if (seq !== packageSyncSeq.current) return;
        setClasses(next.classes);
        setPackages(next.packages);
      })
      .catch(() => {});
  }

  async function refreshClientsAndClasses() {
    const next = await db.fetchAdminData(supabase);
    setClients(next.clients);
    setClasses(next.classes);
  }

  // Quando l'app torna in primo piano (riaperta dal telefono, tab ripresa)
  // rilegge classi e prenotazioni: nel frattempo i clienti possono essersi
  // iscritti, e lavorare su dati vecchi porta a confusione.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      const seq = ++packageSyncSeq.current;
      db.fetchClassesAndPackages(supabase)
        .then((next) => {
          if (seq !== packageSyncSeq.current) return;
          setClasses(next.classes);
          setPackages(next.packages);
        })
        .catch(() => {});
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [supabase]);

  // ---- notifiche admin ----
  useEffect(() => {
    const channel = supabase
      .channel("admin-notifications-feed")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        (payload) => {
          const n = db.mapNotification(payload.new as Parameters<typeof db.mapNotification>[0]);
          setNotifications((cur) => [n, ...cur]);
          show(`${n.title}. ${n.message}`);
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, show]);

  function markNotificationRead(id: string) {
    setNotifications((cur) => cur.map((n) => (n.id === id ? { ...n, read: true } : n)));
    db.markNotificationRead(supabase, id).catch(() => {});
  }
  function markAllNotificationsRead() {
    setNotifications((cur) => cur.map((n) => ({ ...n, read: true })));
    db.markAllNotificationsRead(supabase).catch(() => {});
  }

  // ---- derived ----
  const typeById = useMemo(() => Object.fromEntries(classTypes.map((t) => [t.id, t])), [classTypes]);
  const levelById = useMemo(() => Object.fromEntries(levels.map((l) => [l.id, l])), [levels]);
  const classesByDay = useMemo(() => {
    const map: Record<string, ClassItem[]> = {};
    for (const c of classes) (map[c.date] = map[c.date] || []).push(c);
    Object.values(map).forEach((list) => list.sort((a, b) => (a.time || "").localeCompare(b.time || "")));
    return map;
  }, [classes]);
  const recentClientIds = useMemo(() => {
    const sorted = [...classes].sort((a, b) => (b.date + (b.time || "")).localeCompare(a.date + (a.time || "")));
    const seen: string[] = [];
    for (const c of sorted) {
      for (const cid of c.clientIds || []) {
        if (!seen.includes(cid)) seen.push(cid);
      }
      if (seen.length >= 8) break;
    }
    return seen.slice(0, 8);
  }, [classes]);
  const packagesWithUsage = useMemo<PackageWithUsage[]>(() => {
    const todayKey = dateKey(new Date());
    const usageByPkg: Record<string, { reserved: number; used: number }> = {};
    classes.forEach((c) => {
      Object.entries(c.payments || {}).forEach(([, pay]) => {
        if (pay.status === "package" && pay.packageId) {
          const u = (usageByPkg[pay.packageId] = usageByPkg[pay.packageId] || { reserved: 0, used: 0 });
          u.reserved += 1;
          if (c.date <= todayKey) u.used += 1;
        }
      });
    });
    return packages.map((p) => {
      const u = usageByPkg[p.id] || { reserved: 0, used: 0 };
      const adj = p.manualAdjustment || 0;
      const autoUsed = u.used;
      const usedCount = Math.min(p.size, Math.max(0, u.used + adj));
      const reservedTotal = Math.min(p.size, Math.max(0, u.reserved + adj));
      const remaining = Math.max(0, p.size - reservedTotal);
      return { ...p, autoUsed, usedCount, reservedTotal, remaining };
    });
  }, [classes, packages]);

  // ---- classes & bookings ----
  // Ritorna la Promise del salvataggio (a differenza delle altre azioni
  // "fire and forget" di questo file) perché il flusso di accettazione di
  // una richiesta di lezione individuale deve aspettare che la lezione sia
  // davvero salvata prima di collegarci la richiesta — vedi
  // src/app/admin/lezioni-individuali/page.tsx. In caso di errore la modifica
  // viene tolta dallo schermo e l'errore passa a chi ha chiamato, che lo mostra
  // (i moduli restano aperti con i dati scritti).
  async function saveClassItem(item: ClassItem): Promise<void> {
    const prev = classes.find((c) => c.id === item.id);
    const wasFull = !!prev && prev.capacity > 0 && prev.clientIds.length >= prev.capacity;
    const isFull = item.capacity > 0 && item.clientIds.length >= item.capacity;
    setClasses((cur) => {
      const exists = cur.some((c) => c.id === item.id);
      return exists ? cur.map((c) => (c.id === item.id ? item : c)) : [...cur, item];
    });
    try {
      await db.saveClass(supabase, item, prev);
    } catch {
      // Sullo schermo torna ciò che c'è davvero nel database.
      setClasses((cur) => (prev ? cur.map((c) => (c.id === item.id ? prev : c)) : cur.filter((c) => c.id !== item.id)));
      throw new Error("Il salvataggio della classe non è riuscito.");
    }
    syncPackageAssignments();
    if (prev) askClassChangeNotice(prev, item);
    // Per una lezione individuale "piena" (1/1) è lo stato atteso appena la
    // assegni, non un evento da segnalarti via email come per una classe di
    // gruppo che si riempie inaspettatamente.
    if (isFull && !wasFull && !item.isIndividual) {
      notifyClassFull({
        className: classTitle(item.isIndividual, item.typeId, typeById),
        date: item.date,
        time: item.time,
        capacity: item.capacity,
      }).catch(() => {});
    }
  }
  function deleteClassItem(id: string) {
    const prev = classes.find((c) => c.id === id);
    setClasses((cur) => cur.filter((c) => c.id !== id));
    db.deleteClass(supabase, id)
      .then(syncPackageAssignments)
      .catch(() => {
        if (prev) setClasses((cur) => [...cur, prev]);
        showToast("L'eliminazione non è riuscita.");
      });
  }
  function moveClass(id: string, targetDate: string) {
    const item = classes.find((c) => c.id === id);
    if (!item || item.date === targetDate) return;
    setClasses((cur) => cur.map((c) => (c.id === id ? { ...c, date: targetDate } : c)));
    db.moveClass(supabase, id, targetDate)
      .then(() => {
        syncPackageAssignments();
        askClassChangeNotice(item, { ...item, date: targetDate });
      })
      .catch(() => {
        setClasses((cur) => cur.map((c) => (c.id === id ? { ...c, date: item.date } : c)));
        showToast("Lo spostamento non è riuscito.");
      });
  }
  // Dopo un salvataggio riuscito: se giorno o orario sono cambiati, il
  // promemoria già mandato ("ci vediamo domani alle…") non vale più e va
  // rimandato; e se la lezione, pubblicata e non ancora passata, ha persone
  // prenotate, chiede se avvisarle (ScheduleChangeNotifyModal).
  function askClassChangeNotice(before: ClassItem, after: ClassItem) {
    const change = diffEventSchedule(
      { date: before.date, time: before.time, location: "" },
      { date: after.date, time: after.time, location: "" }
    );
    if (!change) return;
    db.resetClassReminders(supabase, after.id).catch(() => {});
    if (!after.published || isPastClass(after.date, after.time)) return;
    if (after.clientIds.length + after.waitlistIds.length === 0) return;
    setClassChange({ before, after, change });
  }
  function markClassPaymentPaid(classId: string, clientId: string) {
    const c = classes.find((x) => x.id === classId);
    if (!c) return;
    const price = c.payments[clientId]?.price ?? classEffectivePrice(c, settings.singleClassPrice);
    setClasses((cur) =>
      cur.map((x) =>
        x.id === classId
          ? { ...x, payments: { ...x.payments, [clientId]: { ...(x.payments[clientId] || { status: "unpaid", amount: 0, price }), status: "paid", amount: price } } }
          : x
      )
    );
    const before = c.payments[clientId] || { status: "unpaid" as const, amount: 0, price };
    const restore = () =>
      setClasses((cur) => cur.map((x) => (x.id === classId ? { ...x, payments: { ...x.payments, [clientId]: before } } : x)));
    db.markBookingPaid(supabase, classId, clientId, price)
      .then(() => {
        syncPackageAssignments();
        const name = clients.find((x) => x.id === clientId)?.name;
        showToast(name ? `Pagamento di ${name} registrato.` : "Pagamento registrato.", {
          label: "Annulla",
          onClick: () => {
            restore();
            db.setBookingPayment(supabase, classId, clientId, before)
              .then(syncPackageAssignments)
              .catch(() => {
                syncPackageAssignments();
                showToast("Errore nell'annullare il pagamento.");
              });
          },
        });
      })
      .catch(() => {
        restore();
        showToast("Errore nel registrare il pagamento.");
      });
  }

  // ---- clients ----
  function upsertClient(client: ClientItem) {
    setClients((cur) => {
      const exists = cur.some((c) => c.id === client.id);
      return exists ? cur.map((c) => (c.id === client.id ? client : c)) : [...cur, client];
    });
    db.upsertClient(supabase, client)
      .then(() => showToast("Cliente salvato."))
      .catch(() => showToast("Il salvataggio del cliente non è riuscito."));
  }
  function deleteClientItem(id: string) {
    setClients((cur) => cur.filter((c) => c.id !== id));
    setPackages((cur) => cur.filter((p) => p.clientId !== id));
    setLedger((cur) => cur.filter((e) => e.clientId !== id));
    setClasses((cur) =>
      cur.map((c) => {
        const payments = { ...c.payments };
        delete payments[id];
        return { ...c, clientIds: c.clientIds.filter((cid) => cid !== id), waitlistIds: c.waitlistIds.filter((cid) => cid !== id), payments };
      })
    );
    db.deleteClient(supabase, id).catch(() => showToast("L'eliminazione non è riuscita."));
  }
  function setClientDisabled(id: string, disabled: boolean, cancelFuture: boolean) {
    setClients((cur) => cur.map((c) => (c.id === id ? { ...c, disabled } : c)));
    db.setClientDisabled(supabase, id, disabled, cancelFuture)
      .then(() => {
        if (disabled && cancelFuture) db.fetchAdminData(supabase).then((next) => setClasses(next.classes));
      })
      .catch(() => showToast("Non è stato possibile aggiornare lo stato del cliente."));
  }
  async function mergeClients(removeId: string, keepId: string) {
    try {
      const result = await db.mergeClients(supabase, keepId, removeId);
      const next = await db.fetchAdminData(supabase);
      setClasses(next.classes);
      setClients(next.clients);
      setPackages(next.packages);
      setLedger(next.ledger);
      setClientNotices(next.clientNotices);
      const parts = [`${result.bookingsMoved} prenotazioni spostate`];
      if (result.packagesMoved) parts.push(`${result.packagesMoved} pacchetti`);
      if (result.ledgerMoved) parts.push(`${result.ledgerMoved} saldi`);
      if (result.bookingsSkipped) parts.push(`${result.bookingsSkipped} prenotazioni scartate per doppione`);
      showToast(`Clienti fusi: ${parts.join(", ")}.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "La fusione dei clienti non è riuscita.");
    }
  }
  async function resetClientPassword(id: string): Promise<string> {
    const res = await adminResetClientPassword(id);
    if (!res.ok || !res.password) {
      showToast(res.error || "Non è stato possibile resettare la password.");
      throw new Error(res.error || "reset failed");
    }
    return res.password;
  }
  async function getClientAuthStatus(id: string): Promise<{ email: string; emailConfirmed: boolean } | null> {
    const res = await adminGetClientAuthStatus(id);
    if (!res.ok || res.email === undefined || res.emailConfirmed === undefined) {
      showToast(res.error || "Non è stato possibile leggere lo stato dell'account.");
      return null;
    }
    return { email: res.email, emailConfirmed: res.emailConfirmed };
  }
  async function resendClientActivation(id: string) {
    const res = await adminResendActivationEmail(id);
    showToast(res.ok ? "Email di attivazione reinviata." : res.error || "Invio non riuscito.");
    return res.ok;
  }
  async function resendClientPasswordReset(id: string) {
    const res = await adminResendPasswordReset(id);
    showToast(res.ok ? "Email di reset password reinviata." : res.error || "Invio non riuscito.");
    return res.ok;
  }

  // ---- class types, levels, settings ----
  async function addClassType(name: string, color: string) {
    try {
      const t = await db.addClassType(supabase, name, color);
      setClassTypes((cur) => [...cur, t]);
    } catch {
      showToast("Errore nella creazione della tipologia.");
    }
  }
  async function updateClassType(id: string, patch: Partial<Pick<ClassType, "name" | "color" | "packageEligible" | "defaultCapacity" | "description">>) {
    setClassTypes((cur) => cur.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    try {
      await db.updateClassType(supabase, id, patch);
      if (patch.packageEligible !== undefined) syncPackageAssignments();
      showToast("Tipologia salvata.");
    } catch {
      showToast("Errore nel salvataggio della tipologia.");
    }
  }
  async function removeType(id: string) {
    setClassTypes((cur) => cur.filter((t) => t.id !== id));
    try {
      await db.deleteClassType(supabase, id);
    } catch {
      showToast("Errore nell'eliminazione della tipologia.");
    }
  }
  async function addLevel(name: string) {
    try {
      const l = await db.addLevel(supabase, name);
      setLevels((cur) => [...cur, l]);
    } catch {
      showToast("Errore nella creazione del livello.");
    }
  }
  async function removeLevel(id: string) {
    setLevels((cur) => cur.filter((l) => l.id !== id));
    try {
      await db.deleteLevel(supabase, id);
    } catch {
      showToast("Errore nell'eliminazione del livello.");
    }
  }
  async function updateLevel(id: string, name: string) {
    setLevels((cur) => cur.map((l) => (l.id === id ? { ...l, name } : l)));
    try {
      await db.updateLevel(supabase, id, name);
      showToast("Livello salvato.");
    } catch {
      showToast("Errore nel salvataggio del livello.");
    }
  }
  async function saveDefaults(next: Settings) {
    setSettings(next);
    try {
      await db.saveSettings(supabase, next);
      showToast("Impostazioni salvate.");
    } catch {
      showToast("Errore nel salvataggio delle impostazioni.");
    }
  }

  async function toggleBookingsOpen() {
    const next = !bookingsOpen;
    setBookingsTogglePending(true);
    setBookingsOpenState(next);
    try {
      await db.setBookingsOpen(supabase, next);
      showToast(next ? "Iscrizioni aperte." : "Iscrizioni chiuse.");
    } catch {
      setBookingsOpenState(!next);
      showToast("Errore nel cambiare lo stato delle iscrizioni.");
    } finally {
      setBookingsTogglePending(false);
    }
  }

  // ---- packages & ledger ----
  async function sellPackage({ clientId, paidAmount, linkClassIds }: { clientId: string; paidAmount: number; linkClassIds: string[] }) {
    try {
      const pkg = await db.sellPackage(supabase, {
        clientId,
        size: settings.packageSize,
        price: settings.packagePrice,
        paidAmount,
        date: dateKey(new Date()),
        linkClassIds,
      });
      setPackages((cur) => [...cur, pkg]);
      db.fetchClientNotices(supabase).then(setClientNotices).catch(() => {});
      if (linkClassIds.length > 0) {
        setClasses((cur) =>
          cur.map((c) => {
            if (!linkClassIds.includes(c.id)) return c;
            const curPay = c.payments[clientId];
            if (!curPay) return c;
            return { ...c, payments: { ...c.payments, [clientId]: { ...curPay, status: "package", packageId: pkg.id, amount: curPay.price } } };
          })
        );
      }
      syncPackageAssignments();
      showToast("Pacchetto registrato.");
    } catch {
      showToast("Errore nel salvataggio del pacchetto.");
    }
  }
  function recordPackagePayment(packageId: string, amount: number) {
    const pkg = packages.find((p) => p.id === packageId);
    if (!pkg) return;
    const newPaid = Math.min(pkg.price, pkg.paidAmount + (Number(amount) || 0));
    setPackages((cur) => cur.map((p) => (p.id === packageId ? { ...p, paidAmount: newPaid } : p)));
    db.updatePackage(supabase, packageId, { paidAmount: newPaid }).catch(() => showToast("Errore nel registrare il pagamento."));
  }
  function updatePackageDetails(id: string, patch: Partial<{ date: string; manualAdjustment: number; paidAmount: number }>) {
    setPackages((cur) => cur.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    db.updatePackage(supabase, id, patch)
      .then(() => {
        if (patch.date !== undefined || patch.manualAdjustment !== undefined) syncPackageAssignments();
      })
      .catch(() => showToast("Errore nel salvataggio del pacchetto."));
  }
  function deletePackageItem(id: string) {
    const prev = packages.find((p) => p.id === id);
    setPackages((cur) => cur.filter((p) => p.id !== id));
    db.deletePackage(supabase, id)
      .then(syncPackageAssignments)
      .catch(() => {
        if (prev) setPackages((cur) => [...cur, prev]);
        showToast("Errore nell'eliminazione del pacchetto.");
      });
  }
  async function addLedgerEntry(args: { clientId: string; kind: "debt" | "credit"; amount: number; note: string }) {
    try {
      const entry = await db.addLedgerEntry(supabase, { ...args, date: dateKey(new Date()) });
      setLedger((cur) => [...cur, entry]);
    } catch {
      showToast("Errore nel salvataggio.");
    }
  }
  function deleteLedgerEntry(id: string) {
    const prev = ledger.find((e) => e.id === id);
    setLedger((cur) => cur.filter((e) => e.id !== id));
    db.deleteLedgerEntry(supabase, id).catch(() => {
      if (prev) setLedger((cur) => [...cur, prev]);
      showToast("Errore nell'eliminazione.");
    });
  }

  // ---- expenses ----
  async function addExpense(args: { amount: number; note: string; date: string }) {
    try {
      const e = await db.addExpense(supabase, args);
      setExpenses((cur) => [...cur, e]);
    } catch {
      showToast("Errore nel salvataggio della spesa.");
    }
  }
  function deleteExpense(id: string) {
    setExpenses((cur) => cur.filter((e) => e.id !== id));
    db.deleteExpense(supabase, id).catch(() => showToast("Errore nell'eliminazione."));
  }

  // ---- avvisi per i clienti ----
  async function addAnnouncement(message: string, target: AnnouncementTarget = null) {
    try {
      const a = await db.addAnnouncement(supabase, message, target);
      setAnnouncements((cur) => [a, ...cur]);
    } catch {
      showToast("Errore nel salvataggio dell'avviso.");
    }
  }
  function updateAnnouncement(id: string, patch: Partial<Pick<Announcement, "message" | "active">>) {
    setAnnouncements((cur) => cur.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    db.updateAnnouncement(supabase, id, patch).catch(() => showToast("Errore nel salvataggio dell'avviso."));
  }
  function deleteAnnouncement(id: string) {
    setAnnouncements((cur) => cur.filter((a) => a.id !== id));
    db.deleteAnnouncement(supabase, id).catch(() => showToast("Errore nell'eliminazione."));
  }

  // ---- avvisi personali ai clienti ----
  async function sendPersonalNotices(clientIds: string[], message: string) {
    try {
      const created = await db.addPersonalNotices(supabase, clientIds, message);
      setClientNotices((cur) => [...created, ...cur]);
      showToast(`Avviso inviato a ${clientIds.length} ${clientIds.length === 1 ? "cliente" : "clienti"}.`);
    } catch {
      showToast("Errore nell'invio dell'avviso.");
    }
  }
  function deleteClientNotice(id: string) {
    setClientNotices((cur) => cur.filter((n) => n.id !== id));
    db.deleteClientNotice(supabase, id).catch(() => showToast("Errore nell'eliminazione."));
  }

  const currentMoreKey = Object.entries(ADMIN_ROUTE_BY_KEY).find(([, path]) => path === pathname)?.[0];

  // Ricalcolato a ogni render: le lezioni passano "nel passato" con il tempo.
  const overdue = overdueClassPayments(classes);
  const overdueLabel = `${overdue.clientCount} ${overdue.clientCount === 1 ? "cliente" : "clienti"} con pagamenti arretrati`;

  const mainNav = [
    { href: "/admin", label: "Home", icon: House, active: pathname === "/admin", badge: 0 },
    { href: "/admin/calendario", label: "Calendario", icon: CalendarIcon, active: pathname === "/admin/calendario", badge: 0 },
    { href: "/admin/clienti", label: "Clienti", icon: Users, active: pathname === "/admin/clienti", badge: 0 },
    { href: "/admin/pagamenti", label: "Pagamenti", icon: Wallet, active: pathname === "/admin/pagamenti", badge: overdue.clientCount },
  ];
  const moreBadges: Record<string, number> = { "individual-requests": pendingRequests };
  const goTo = (key: string) => requestLeave(() => router.push(ADMIN_ROUTE_BY_KEY[key]));
  const logoutForm = (
    <form
      action={async () => {
        await detachPushSubscription("admin");
        await logout();
      }}
    >
      <button type="submit" className="text-sm font-medium px-2" style={{ minHeight: 40, color: COLORS.inkSoft }}>
        Esci
      </button>
    </form>
  );

  const value: AdminContextValue = {
    supabase,
    classTypes,
    levels,
    settings,
    bookingsOpen,
    bookingsTogglePending,
    classes,
    clients,
    packages,
    packagesWithUsage,
    ledger,
    expenses,
    announcements,
    clientNotices,
    notifications,
    typeById,
    levelById,
    classesByDay,
    recentClientIds,
    showToast,
    markNotificationRead,
    markAllNotificationsRead,
    saveClassItem,
    deleteClassItem,
    moveClass,
    markClassPaymentPaid,
    upsertClient,
    deleteClientItem,
    setClientDisabled,
    mergeClients,
    resetClientPassword,
    getClientAuthStatus,
    resendClientActivation,
    resendClientPasswordReset,
    refreshClientsAndClasses,
    addClassType,
    updateClassType,
    removeType,
    addLevel,
    removeLevel,
    updateLevel,
    saveDefaults,
    toggleBookingsOpen,
    sellPackage,
    recordPackagePayment,
    updatePackageDetails,
    deletePackageItem,
    addLedgerEntry,
    deleteLedgerEntry,
    addExpense,
    deleteExpense,
    addAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    sendPersonalNotices,
    deleteClientNotice,
    overdue,
    pendingRequests,
  };

  return (
    <AdminContext.Provider value={value}>
      <div style={{ fontFamily: "var(--font-body)", background: COLORS.bg, color: COLORS.ink, minHeight: "100vh" }}>
        <PushOwnershipSync audience="admin" />
        <div className="p-5" style={{ maxWidth: 980, margin: "0 auto" }}>
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <Logo kicker="Gestionale" href="/admin" />

            <div className="flex items-center gap-1.5 justify-end">
              <nav aria-label="Sezioni principali" className="hidden md:flex rounded-lg overflow-hidden" style={{ border: `1px solid ${COLORS.border}` }}>
                {mainNav.map((n) => {
                  const Icon = n.icon;
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      aria-current={n.active ? "page" : undefined}
                      className="px-2.5 text-sm font-medium flex items-center gap-1.5"
                      style={{ minHeight: 40, background: n.active ? COLORS.primaryFill : "transparent", color: n.active ? "#fff" : COLORS.ink }}
                    >
                      <Icon size={15} /> {n.label}
                      {!!n.badge && (
                        <span
                          title={overdueLabel}
                          className="rounded-full text-white flex items-center justify-center"
                          style={{ minWidth: 19, height: 19, padding: "0 4px", fontSize: 12, fontWeight: 700, background: COLORS.dangerFill }}
                        >
                          {n.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
              <div className="hidden md:block">
                <MoreMenu groups={moreMenuGroups} activeKey={currentMoreKey ?? ""} onSelect={goTo} badges={moreBadges} />
              </div>
              <Link
                href="/?anteprima=1"
                title="Vai alla copertina del sito"
                aria-label="Vai alla copertina del sito"
                className="hidden md:flex items-center justify-center rounded-lg"
                style={{ width: 40, height: 40, border: `1px solid ${COLORS.border}`, color: COLORS.ink }}
              >
                <Sparkles size={16} />
              </Link>
              <NotificationsPanel notifications={notifications} onMarkRead={markNotificationRead} onMarkAllRead={markAllNotificationsRead} />
              <div className="hidden md:flex items-center gap-1.5">
                <ThemeToggle size={40} />
                {logoutForm}
              </div>
            </div>
          </div>

          {children}
          <div aria-hidden="true" style={{ height: "var(--bottom-nav-space)" }} />
        </div>

        <BottomNav
          label="Navigazione"
          items={[
            ...mainNav.map((n) => ({ ...n, badge: n.badge || undefined, badgeLabel: overdueLabel })),
            {
              label: "Altro",
              icon: MoreHorizontal,
              active: !mainNav.some((n) => n.active),
              onClick: () => setMoreOpen(true),
              badge: pendingRequests || undefined,
              badgeLabel: `${pendingRequests} richieste di classe individuale in attesa`,
            },
          ]}
        />
      </div>

      {moreOpen && (
        <MoreSheet
          groups={moreMenuGroups}
          activeKey={currentMoreKey ?? ""}
          badges={moreBadges}
          onClose={() => setMoreOpen(false)}
          onSelect={(key) => {
            setMoreOpen(false);
            goTo(key);
          }}
          footer={logoutForm}
        />
      )}

      <Toast toast={toast} onDismiss={dismiss} />

      {classChange && (
        <ScheduleChangeNotifyModal
          name={classTitle(classChange.after.isIndividual, classChange.after.typeId, typeById)}
          before={{ date: classChange.before.date, time: classChange.before.time, location: "" }}
          after={{ date: classChange.after.date, time: classChange.after.time, location: "" }}
          change={classChange.change}
          loadCounts={async () => {
            const withAccount = new Set(clients.filter((c) => c.hasAccount && !c.disabled).map((c) => c.id));
            const ids = [...classChange.after.clientIds, ...classChange.after.waitlistIds];
            return { clients: ids.filter((id) => withAccount.has(id)).length, guests: 0 };
          }}
          onClose={() => setClassChange(null)}
          onConfirm={async () => {
            const res = await notifyClassChanged(classChange.after.id, classChange.change);
            if (res.ok) showToast(`Avviso inviato a ${res.recipients ?? 0} persone, ${res.pushed ?? 0} notifiche sul telefono.`);
            return res;
          }}
        />
      )}
    </AdminContext.Provider>
  );
}
