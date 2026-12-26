/** Every `*_h` from the service is hours from 00:00 of `day0`. */

// Local wall time is treated as UTC so that no browser time zone can shift it.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const isoAt = (day0: string, h: number) =>
  new Date(Date.parse(`${day0}T00:00:00Z`) + Math.round(h * 60) * 60_000).toISOString().slice(0, 16);
export const clock = (iso: string) => iso.slice(11, 16);
export const day = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
export const stamp = (iso: string) => `${day(iso)} ${iso.slice(0, 4)}, ${clock(iso)}`;
export const at = (day0: string, h: number) => `${clock(isoAt(day0, h))}, ${day(isoAt(day0, h))}`;
export const ago = (hours: number) =>
  hours < 1 ? "just now" : hours < 48 ? `${Math.round(hours)} h ago` : `${Math.round(hours / 24)} days ago`;
