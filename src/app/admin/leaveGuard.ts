// Protezione dalle uscite accidentali: chi ha modifiche non salvate (oggi
// l'editor delle sequenze) registra qui un controllo, e la navigazione fatta
// via codice (menu "Altro" di AdminShell) passa da requestLeave invece di
// cambiare pagina direttamente.
type LeaveGuard = (proceed: () => void) => void;

let guard: LeaveGuard | null = null;

export function setLeaveGuard(next: LeaveGuard | null) {
  guard = next;
}

export function requestLeave(proceed: () => void) {
  if (guard) guard(proceed);
  else proceed();
}
