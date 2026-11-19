/**
 * Trading session status for a market hub, from its local time.
 * Uses a standard 08:00–17:00 local business day, Monday to Friday. This is an
 * approximation: it ignores public holidays and each exchange's exact hours.
 */
const OPEN_MINUTE = 8 * 60;
const CLOSE_MINUTE = 17 * 60;
const DAYS = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
const formatters = new Map();

function localTime(tz, now) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }));
  }
  const parts = Object.fromEntries(formatters.get(tz).formatToParts(now).map((p) => [p.type, p.value]));
  return { day: DAYS[parts.weekday], minute: Number(parts.hour) * 60 + Number(parts.minute), clock: `${parts.hour}:${parts.minute}` };
}

/**
 * @returns {{open:boolean, minutesToChange:number, localClock:string}}
 */
export function sessionStatus(tz, now = new Date()) {
  const { day, minute, clock } = localTime(tz, now);
  const weekday = day <= 5;
  const open = weekday && minute >= OPEN_MINUTE && minute < CLOSE_MINUTE;
  let minutesToChange;
  if (open) {
    minutesToChange = CLOSE_MINUTE - minute;
  } else {
    // Minutes until the next weekday 08:00.
    let daysAhead = minute < OPEN_MINUTE && weekday ? 0 : 1;
    let nextDay = ((day - 1 + daysAhead) % 7) + 1;
    while (nextDay > 5) {
      daysAhead += 1;
      nextDay = ((day - 1 + daysAhead) % 7) + 1;
    }
    minutesToChange = daysAhead * 1440 + OPEN_MINUTE - minute;
  }
  return { open, minutesToChange, localClock: clock };
}

export function formatDuration(minutes) {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${mins}m`;
  return `${mins}m`;
}
