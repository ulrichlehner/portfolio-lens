// Long lists show their top rows first (change shorten-long-lists): ten rows, unless the list has at most twelve,
// so a button never hides only one or two rows.
export const TOP = 10;
export const LIMIT = 12;

/** Whether a list of n rows is shortened, and so has the button. */
export const long = (n: number) => n > LIMIT;

/** How many rows a list of n shows, open or closed. */
export const shown = (n: number, all: boolean) => (all || !long(n) ? n : TOP);
