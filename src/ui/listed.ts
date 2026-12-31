/** Which places in the race fit in a list of `room` rows: the leader and whoever is nearest to you. */
export function listed(count: number, me: number, room: number): (place: number) => boolean {
  if (count <= room) return () => true;
  const rows = Math.max(2, room) - 1; // besides the leader
  const from = Math.max(1, Math.min(count - rows, me - (rows >> 1)));
  return (place) => place === 0 || place === me || (place >= from && place < from + rows);
}
