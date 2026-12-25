"use client";

import { CalendarContent } from "./CalendarContent";
import { NextBooking } from "./NextBooking";
import { MobileAreaHome } from "./MobileAreaHome";

export default function AreaHomePage() {
  return (
    <>
      <NextBooking />
      <div className="md:hidden">
        <MobileAreaHome />
      </div>
      <div className="hidden md:block">
        <CalendarContent />
      </div>
    </>
  );
}
