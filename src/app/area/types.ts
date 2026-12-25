export type ClassType = {
  id: string;
  name: string;
  color: string;
  description: string;
  packageEligible: boolean;
};

export type Level = {
  id: string;
  name: string;
};

export type Announcement = {
  id: string;
  message: string;
  // Avviso promozionale: mostra il bottone "Prenota" per la classe o l'evento
  // collegato (al massimo uno dei due).
  classId: string | null;
  classDate: string | null; // yyyy-mm-dd
  eventSlug: string | null;
};

export type ClientNotice = {
  id: string;
  message: string;
  kind:
    | "custom"
    | "package_assigned"
    | "welcome"
    | "waitlist_promoted"
    | "survey_published"
    | "sequence_assigned"
    | "individual_class_accepted"
    | "individual_class_rejected"
    | "new_classes";
  linkPath: string | null;
  createdAt: string;
  read: boolean;
};

export type AvailableIndividualSlot = {
  id: string;
  date: string; // yyyy-mm-dd
  time: string; // HH:mm
};

export type IndividualClassRequestStatus = "pending" | "accepted" | "rejected" | "cancelled";

// La richiesta di lezione individuale del cliente corrente, se ne ha una in
// corso (o l'ultima gestita) — vedi RequestIndividualClassModal e
// AreaShell.submitIndividualClassRequest.
export type MyIndividualClassRequest = {
  id: string;
  status: IndividualClassRequestStatus;
  notes: string;
  proposedSlots: AvailableIndividualSlot[];
  createdAt: string;
};

export type PublicClass = {
  id: string;
  date: string; // yyyy-mm-dd
  time: string; // HH:mm
  // Null per le lezioni individuali, che non hanno tipologia.
  typeId: string | null;
  levelId: string;
  capacity: number;
  description: string;
  playlistUrl: string;
  bookingsOpen: boolean;
  isFree: boolean;
  bookedCount: number;
  waitlistCount: number;
  myStatus: "booked" | "waitlist" | null;
  isPersonal: boolean;
};

export type PublicEvent = {
  slug: string;
  name: string;
  date: string; // yyyy-mm-dd
  time: string; // HH:mm
  location: string;
};

export type MyBooking = {
  id: string;
  classId: string;
  date: string;
  time: string;
  typeId: string | null;
  levelId: string;
  isFree: boolean;
  status: "booked" | "waitlist";
  paymentStatus: "unpaid" | "paid" | "partial" | "package" | "gift";
  paymentAmount: number;
  price: number;
  isPersonal: boolean;
};

export type MyPackage = {
  id: string;
  size: number;
  price: number;
  paidAmount: number;
  date: string;
  used: number;
  remaining: number;
};

export type MyLedgerEntry = {
  id: string;
  kind: "debt" | "credit";
  amount: number;
  note: string;
  date: string;
};

export type MyEventBooking = {
  id: string;
  eventId: string;
  eventName: string;
  eventSlug: string;
  date: string;
  time: string;
  status: "booked" | "waitlist";
  paymentStatus: "unpaid" | "paid";
  price: number;
  plusOne: boolean;
  plusOneName: string | null;
  cancellationDisabled: boolean;
};
