import { COLORS } from "@/app/admin/colors";
import { WEEKDAYS, MONTHS, isPastClass, formatLune, owedAmount } from "@/app/admin/utils";
import type { MyBooking, MyEventBooking, MyLedgerEntry, MyPackage, PublicClass } from "./types";

export { isPastClass, formatLune };

export function formatNoticeDate(iso: string): string {
  const d = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString("it-IT", opts);
}

export function availabilityLabel(c: PublicClass): { text: string; color: string } {
  if (c.myStatus === "booked") return { text: "Prenotata", color: COLORS.primaryDark };
  if (c.myStatus === "waitlist") return { text: "In lista d'attesa", color: COLORS.primaryDark };
  if (isPastClass(c.date, c.time)) return { text: "Classe svolta", color: COLORS.inkSoft };
  if (!c.bookingsOpen) return { text: "Iscrizioni chiuse", color: COLORS.inkSoft };
  if (c.capacity <= 0) return { text: "Posti liberi", color: COLORS.success };
  const remaining = c.capacity - c.bookedCount;
  if (remaining <= 0) return { text: "Al completo", color: COLORS.danger };
  if (remaining === 1) return { text: "Ultimo posto", color: COLORS.goldText };
  return { text: `${remaining} posti liberi`, color: COLORS.success };
}

export function typeInitials(name?: string): string {
  if (!name) return "?";
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function canStillCancel(dateStr: string, timeStr: string): boolean {
  const dt = new Date(`${dateStr}T${(timeStr || "00:00").padEnd(5, "0")}:00`);
  return dt.getTime() - Date.now() >= 24 * 60 * 60 * 1000;
}

export function errorMessage(err: unknown): string | null {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return null;
}

export function formatUpcomingDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${WEEKDAYS[(new Date(y, m - 1, d).getDay() + 6) % 7]} ${d}`;
}

export function formatEventDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${WEEKDAYS[(new Date(y, m - 1, d).getDay() + 6) % 7]} ${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

// Tutto quello che il cliente deve, da qualunque parte arrivi, con il dettaglio:
// un numero solo invece di importi diversi in riquadri diversi.
export function computeBalance(
  bookings: MyBooking[],
  eventBookings: MyEventBooking[],
  packages: MyPackage[],
  ledger: MyLedgerEntry[]
): { total: number; parts: { label: string; amount: number }[] } {
  const classes = { past: 0, upcoming: 0 };
  for (const b of bookings) {
    if (b.status !== "booked") continue;
    classes[isPastClass(b.date, b.time) ? "past" : "upcoming"] += owedAmount({ status: b.paymentStatus, amount: b.paymentAmount, price: b.price });
  }
  const events = eventBookings.reduce((sum, e) => sum + (e.status === "booked" && e.paymentStatus !== "paid" ? e.price * (e.plusOne ? 2 : 1) : 0), 0);
  const pack = packages.reduce((sum, p) => sum + Math.max(0, p.price - p.paidAmount), 0);
  const debts = ledger.reduce((sum, e) => sum + (e.kind === "debt" ? e.amount : 0), 0);
  const credits = ledger.reduce((sum, e) => sum + (e.kind === "credit" ? e.amount : 0), 0);
  const parts = [
    { label: "Classi già svolte", amount: classes.past },
    { label: "Classi prenotate", amount: classes.upcoming },
    { label: "Pacchetto", amount: pack },
    { label: "Eventi", amount: events },
    { label: "Altri importi", amount: debts },
    { label: "Credito", amount: -credits },
  ].filter((x) => x.amount !== 0);
  return { total: parts.reduce((sum, x) => sum + x.amount, 0), parts };
}

// Lezioni/eventi già svolti che risultano ancora da saldare.
export function computeMyOverdue(bookings: MyBooking[], eventBookings: MyEventBooking[]): { count: number; total: number } {
  let count = 0;
  let total = 0;
  for (const b of bookings) {
    if (b.status !== "booked" || !isPastClass(b.date, b.time)) continue;
    const owed = owedAmount({ status: b.paymentStatus, amount: b.paymentAmount, price: b.price });
    if (owed > 0) {
      count++;
      total += owed;
    }
  }
  for (const e of eventBookings) {
    if (e.status !== "booked" || e.paymentStatus === "paid" || !isPastClass(e.date, e.time)) continue;
    const owed = e.price * (e.plusOne ? 2 : 1);
    if (owed > 0) {
      count++;
      total += owed;
    }
  }
  return { count, total };
}
