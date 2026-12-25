import type { SupabaseClient } from "@supabase/supabase-js";
import { dateKey } from "@/app/admin/utils";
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

type DB = SupabaseClient;

// Prezzo di listino e regole del pacchetto, per dire al cliente quanto costa una
// classe prima di prenotarla. Il calcolo vero lo fa comunque book_class().
export async function fetchSingleClassPrice(supabase: DB): Promise<number | null> {
  const { data } = await supabase.from("settings").select("single_class_price").eq("id", 1).maybeSingle();
  return data ? Number(data.single_class_price) : null;
}

export async function fetchClassPriceOverride(supabase: DB, classId: string): Promise<number | null> {
  const { data, error } = await supabase.from("classes").select("price_override").eq("id", classId).maybeSingle();
  if (error) throw error;
  return data?.price_override == null ? null : Number(data.price_override);
}

export async function fetchClassTypes(supabase: DB): Promise<ClassType[]> {
  const { data } = await supabase.from("class_types").select("id, name, color, description, package_eligible").order("created_at");
  return (data ?? []).map((t) => ({ id: t.id, name: t.name, color: t.color, description: t.description ?? "", packageEligible: !!t.package_eligible }));
}

export async function fetchLevels(supabase: DB): Promise<Level[]> {
  const { data } = await supabase.from("levels").select("id, name");
  return data ?? [];
}

export async function fetchBookingsOpen(supabase: DB): Promise<boolean> {
  const { data } = await supabase.from("settings").select("bookings_open").eq("id", 1).maybeSingle();
  return data?.bookings_open ?? true;
}

export async function fetchActiveAnnouncements(supabase: DB): Promise<Announcement[]> {
  // active_announcements() scarta da sola gli avvisi collegati a classi o eventi
  // ormai passati (o non più pubblicati).
  const { data } = await supabase.rpc("active_announcements");
  return (data ?? []).map((a: { id: string; message: string; class_id: string | null; class_date: string | null; event_slug: string | null }) => ({
    id: a.id,
    message: a.message,
    classId: a.class_id,
    classDate: a.class_date,
    eventSlug: a.event_slug,
  }));
}

export async function fetchMyNotices(supabase: DB): Promise<ClientNotice[]> {
  const { data } = await supabase
    .from("client_notices")
    .select("id, message, kind, link_path, created_at, read")
    .order("created_at", { ascending: false })
    .limit(30);
  return (data ?? []).map((n) => ({ id: n.id, message: n.message, kind: n.kind, linkPath: n.link_path, createdAt: n.created_at, read: n.read }));
}

export async function markNoticeRead(supabase: DB, id: string): Promise<void> {
  await supabase.from("client_notices").update({ read: true }).eq("id", id);
}

export async function markAllNoticesRead(supabase: DB): Promise<void> {
  await supabase.from("client_notices").update({ read: true }).eq("read", false);
}

export async function deleteMyNotice(supabase: DB, id: string): Promise<void> {
  await supabase.from("client_notices").delete().eq("id", id);
}

export async function fetchMyFavoriteSequenceIds(supabase: DB): Promise<string[]> {
  const { data } = await supabase.from("sequence_favorites").select("sequence_id");
  return (data ?? []).map((r) => r.sequence_id);
}

export async function addFavoriteSequence(supabase: DB, clientId: string, sequenceId: string): Promise<void> {
  const { error } = await supabase.from("sequence_favorites").insert({ client_id: clientId, sequence_id: sequenceId });
  if (error) throw error;
}

export async function removeFavoriteSequence(supabase: DB, clientId: string, sequenceId: string): Promise<void> {
  const { error } = await supabase.from("sequence_favorites").delete().eq("client_id", clientId).eq("sequence_id", sequenceId);
  if (error) throw error;
}

export async function fetchPublicClasses(supabase: DB, from: string, to: string): Promise<PublicClass[]> {
  const { data, error } = await supabase.rpc("public_classes", { p_from: from, p_to: to });
  if (error) throw error;
  return (data ?? []).map(
    (r: {
      id: string;
      class_date: string;
      class_time: string;
      type_id: string | null;
      level_id: string;
      capacity: number;
      description: string | null;
      bookings_open: boolean;
      is_free: boolean;
      booked_count: number;
      waitlist_count: number;
      my_status: "booked" | "waitlist" | null;
      is_personal: boolean;
      playlist_url: string | null;
    }) => ({
      id: r.id,
      date: r.class_date,
      time: (r.class_time || "").slice(0, 5),
      typeId: r.is_personal ? null : r.type_id,
      levelId: r.level_id,
      capacity: r.capacity,
      description: r.description ?? "",
      playlistUrl: r.playlist_url ?? "",
      bookingsOpen: r.bookings_open,
      isFree: r.is_free,
      bookedCount: Number(r.booked_count),
      waitlistCount: Number(r.waitlist_count),
      myStatus: r.my_status,
      isPersonal: r.is_personal,
    })
  );
}

// Usato solo per il pallino "nuova lezione" sulla sezione Calendario: la data
// dell'ultima lezione pubblicata (tra quelle future), indipendentemente dal
// mese che il cliente ha aperto nel calendario vero e proprio.
export async function fetchLatestUpcomingClassCreatedAt(supabase: DB, from: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("classes")
    .select("created_at")
    .eq("published", true)
    .gte("class_date", from)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data && data.length > 0 ? data[0].created_at : null;
}

export async function fetchPublicEvents(supabase: DB, from: string, to: string): Promise<PublicEvent[]> {
  const { data, error } = await supabase.rpc("public_events", { p_from: from, p_to: to });
  if (error) throw error;
  return (data ?? []).map((r: { slug: string; name: string; event_date: string; event_time: string; location: string }) => ({
    slug: r.slug,
    name: r.name,
    date: r.event_date,
    time: (r.event_time || "").slice(0, 5),
    location: r.location,
  }));
}

type BookingRow = {
  id: string;
  class_id: string;
  status: "booked" | "waitlist";
  payment_status: "unpaid" | "paid" | "partial" | "package" | "gift";
  payment_amount: number;
  price: number;
  package_id: string | null;
  classes: {
    class_date: string;
    class_time: string;
    type_id: string | null;
    level_id: string;
    is_free: boolean;
    personal_client_id: string | null;
  } | null;
};

export async function fetchMyBookings(supabase: DB): Promise<MyBooking[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, class_id, status, payment_status, payment_amount, price, package_id, classes(class_date, class_time, type_id, level_id, is_free, personal_client_id)"
    )
    .order("class_date", { foreignTable: "classes" });
  if (error) throw error;
  return ((data ?? []) as unknown as BookingRow[])
    .filter((b) => b.classes)
    .map((b) => ({
      id: b.id,
      classId: b.class_id,
      date: b.classes!.class_date,
      time: (b.classes!.class_time || "").slice(0, 5),
      typeId: b.classes!.personal_client_id != null ? null : b.classes!.type_id,
      levelId: b.classes!.level_id,
      isFree: b.classes!.is_free,
      status: b.status,
      paymentStatus: b.payment_status,
      paymentAmount: Number(b.payment_amount),
      price: Number(b.price),
      isPersonal: b.classes!.personal_client_id != null,
    }));
}

type EventBookingRow = {
  id: string;
  status: "booked" | "waitlist";
  payment_status: "unpaid" | "paid";
  price: number;
  plus_one: boolean;
  plus_one_name: string | null;
  events: { id: string; name: string; slug: string; event_date: string; event_time: string; cancellation_disabled: boolean } | null;
};

export async function fetchMyEventBookings(supabase: DB): Promise<MyEventBooking[]> {
  const { data, error } = await supabase
    .from("event_bookings")
    .select("id, status, payment_status, price, plus_one, plus_one_name, events(id, name, slug, event_date, event_time, cancellation_disabled)")
    .order("event_date", { foreignTable: "events" });
  if (error) throw error;
  return ((data ?? []) as unknown as EventBookingRow[])
    .filter((b) => b.events)
    .map((b) => ({
      id: b.id,
      eventId: b.events!.id,
      eventName: b.events!.name,
      eventSlug: b.events!.slug,
      date: b.events!.event_date,
      time: (b.events!.event_time || "").slice(0, 5),
      status: b.status,
      paymentStatus: b.payment_status,
      price: Number(b.price),
      plusOne: b.plus_one,
      plusOneName: b.plus_one_name,
      cancellationDisabled: b.events!.cancellation_disabled,
    }));
}

export async function cancelMyEventBooking(supabase: DB, eventId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_event_booking", { p_event_id: eventId });
  if (error) throw error;
}

export async function fetchMyRawBookingsForPackages(
  supabase: DB
): Promise<{ packageId: string | null; date: string; status: "booked" | "waitlist" }[]> {
  const { data, error } = await supabase.from("bookings").select("package_id, status, classes(class_date)");
  if (error) throw error;
  return ((data ?? []) as unknown as { package_id: string | null; status: "booked" | "waitlist"; classes: { class_date: string } | null }[])
    .filter((b) => b.classes)
    .map((b) => ({ packageId: b.package_id, date: b.classes!.class_date, status: b.status }));
}

export async function fetchMyPackages(supabase: DB): Promise<MyPackage[]> {
  const { data, error } = await supabase.from("packages").select("*").order("purchase_date", { ascending: false });
  if (error) throw error;
  const bookings = await fetchMyRawBookingsForPackages(supabase);
  const todayKey = dateKey(new Date());

  return (data ?? []).map((p) => {
    const linked = bookings.filter((b) => b.packageId === p.id);
    const reserved = linked.length;
    const used = linked.filter((b) => b.date <= todayKey).length;
    const adj = p.manual_adjustment || 0;
    const usedCount = Math.min(p.size, Math.max(0, used + adj));
    const reservedTotal = Math.min(p.size, Math.max(0, reserved + adj));
    return {
      id: p.id,
      size: p.size,
      price: Number(p.price),
      paidAmount: Number(p.paid_amount),
      date: p.purchase_date,
      used: usedCount,
      remaining: Math.max(0, p.size - reservedTotal),
    };
  });
}

export async function fetchMyLedger(supabase: DB): Promise<MyLedgerEntry[]> {
  const { data, error } = await supabase.from("ledger_entries").select("*").order("entry_date", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((e) => ({
    id: e.id,
    kind: e.kind,
    amount: Number(e.amount),
    note: e.note ?? "",
    date: e.entry_date,
  }));
}

export async function bookClass(supabase: DB, classId: string): Promise<"booked" | "waitlist"> {
  const { data, error } = await supabase.rpc("book_class", { p_class_id: classId });
  if (error) throw error;
  return data as "booked" | "waitlist";
}

export async function cancelBooking(supabase: DB, classId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_booking", { p_class_id: classId });
  if (error) throw error;
}

export async function submitIssueReport(supabase: DB, message: string): Promise<void> {
  const { error } = await supabase.rpc("submit_issue_report", { p_message: message });
  if (error) throw error;
}

// Slot che l'admin ha pubblicato per un'eventuale lezione individuale: lezioni
// individuali senza cliente, che la RLS di classes nasconde ai clienti — le
// espone available_individual_slots() con solo id, data e ora. I passati
// restano qui (come per le classi normali) e vanno esclusi lato UI.
type SlotRow = { class_date: string; class_time: string };

export async function fetchAvailableIndividualSlots(supabase: DB): Promise<AvailableIndividualSlot[]> {
  const { data, error } = await supabase.rpc("available_individual_slots");
  if (error) throw error;
  return ((data ?? []) as (SlotRow & { id: string })[]).map((r) => ({ id: r.id, date: r.class_date, time: (r.class_time || "").slice(0, 5) }));
}

// Al massimo una richiesta pending per cliente (garantito da un indice unico
// lato DB), quindi .maybeSingle() è corretto qui. Le date che ha proposto le
// dà my_individual_request_slots(), per lo stesso motivo di sopra.
export async function fetchMyIndividualClassRequest(supabase: DB): Promise<MyIndividualClassRequest | null> {
  const { data, error } = await supabase
    .from("individual_class_requests")
    .select("id, notes, status, created_at")
    .eq("status", "pending")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: slotRows, error: slotsError } = await supabase.rpc("my_individual_request_slots");
  if (slotsError) throw slotsError;
  return {
    id: data.id,
    status: data.status,
    notes: data.notes ?? "",
    proposedSlots: ((slotRows ?? []) as (SlotRow & { slot_id: string })[]).map((r) => ({
      id: r.slot_id,
      date: r.class_date,
      time: (r.class_time || "").slice(0, 5),
    })),
    createdAt: data.created_at,
  };
}

export async function requestIndividualClass(supabase: DB, slotIds: string[], notes: string): Promise<string> {
  const { data, error } = await supabase.rpc("request_individual_class", { p_slot_ids: slotIds, p_notes: notes });
  if (error) throw error;
  return data as string;
}

export async function cancelIndividualClassRequest(supabase: DB, requestId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_individual_class_request", { p_request_id: requestId });
  if (error) throw error;
}
