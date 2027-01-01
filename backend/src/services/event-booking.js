export function hasEventStarted(startsAt, now) {
  return startsAt.getTime() <= now.getTime();
}