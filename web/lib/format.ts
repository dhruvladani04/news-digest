const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const LONG = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

const utc = (date: string) => new Date(`${date}T00:00:00Z`);

/** "Wednesday 9 December" */
export const prettyDay = (date: string) => DAY.format(utc(date)).replace(",", "");
/** "9 Dec" */
export const shortDay = (date: string) => SHORT.format(utc(date));
/** "Daily Digest for Wednesday 9 December 2026": the page title, also used for link previews */
export const pageTitle = (date: string) => `Daily Digest for ${prettyDay(date)} ${date.slice(0, 4)}`;
/** "9 December" */
export const longDay = (date: string) => LONG.format(utc(date));
