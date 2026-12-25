"use client";

import { CalendarContent } from "./CalendarContent";
import { TodayView } from "./TodayView";

// "Oggi": la classe del giorno con gli iscritti. Su computer e iPad sotto resta
// il calendario del mese, sul telefono il calendario ha la sua voce nella barra.
export default function AdminHomePage() {
  return (
    <>
      <TodayView />
      <div className="hidden md:block mt-8">
        <CalendarContent />
      </div>
    </>
  );
}
