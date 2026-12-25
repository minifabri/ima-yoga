// Date in italiano leggibili, da usare ovunque al posto del formato tecnico
// yyyy-mm-dd. L'anno compare solo quando non è quello in corso.
function parse(dateStr: string): Date | null {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function withYear(d: Date, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions {
  return d.getFullYear() === new Date().getFullYear() ? opts : { ...opts, year: "numeric" };
}

// "Martedì 29 dicembre"
export function formatDateLong(dateStr: string): string {
  const d = parse(dateStr);
  if (!d) return dateStr;
  const label = d.toLocaleDateString("it-IT", withYear(d, { weekday: "long", day: "numeric", month: "long" }));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// "Mar 29 dic"
export function formatDateShort(dateStr: string): string {
  const d = parse(dateStr);
  if (!d) return dateStr;
  const label = d.toLocaleDateString("it-IT", withYear(d, { weekday: "short", day: "numeric", month: "short" }));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// "1 dicembre", per acquisti e note dove il giorno della settimana non serve
export function formatDay(dateStr: string): string {
  const d = parse(dateStr);
  if (!d) return dateStr;
  return d.toLocaleDateString("it-IT", withYear(d, { day: "numeric", month: "long" }));
}

// Le classi si tengono dal lunedì al venerdì: nel weekend si creano eventi, e
// il calendario infatti non mostra sabato e domenica.
export function isWeekend(dateStr: string): boolean {
  const d = parse(dateStr);
  return !!d && (d.getDay() === 0 || d.getDay() === 6);
}
