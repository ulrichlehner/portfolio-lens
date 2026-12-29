// Invents the figures of "Today" for the demo page data: a value and the money put in per day, from which every other
// figure follows, so that the parts add up as in a real run. Nothing comes from a real portfolio.
const DAY_MS = 86_400_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const cents = (v) => Math.round(v * 100) / 100;

export function inventToday(data) {
  // its own numbers, so the other views of the demo stay as they are
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const date = data.positions[0].quote.date;
  const firstTrade = '2023-03-06';
  const value = cents(data.positions.reduce((sum, p) => sum + p.value, 0));

  const holdings = data.positions.map((p, i) => {
    // one holding whose price is a few days old
    const old = i === data.positions.length - 1;
    if (old) p.quote.date = iso(Date.parse(date) - 5 * DAY_MS);
    const move = (random() - 0.42) * 0.022;
    const change = old ? null : cents((p.value * move) / (1 + move));
    const rise = -0.12 + random() * 0.6;
    const cost = cents(p.value / (1 + rise));
    return { uuid: p.uuid, change, changeBase: old ? null : cents(p.value - change), gain: cents(p.value - cost), cost };
  });
  const sum = (key) => cents(holdings.reduce((total, h) => total + (h[key] ?? 0), 0));
  const held = sum('gain');
  const parts = { held, sold: cents(held * 0.18), dividends: cents(held * 0.09), costs: -cents(held * 0.08) };
  const gain = cents(parts.held + parts.sold + parts.dividends + parts.costs);
  const putIn = cents(value - gain);

  // the money goes in with a first purchase and then every month; the gain wanders from zero to today's
  const start = Date.parse(firstTrade);
  const end = Date.parse(date);
  const days = Math.round((end - start) / DAY_MS);
  const steps = [];
  for (let i = 1; i <= days; i++) steps.push((random() - 0.5) * 0.012);
  const drift = steps.reduce((a, b) => a + b, 0) / days;
  const months = (Number(date.slice(0, 4)) - 2023) * 12 + Number(date.slice(5, 7)) - 3;
  const first = cents(putIn * 0.3);
  const series = [];
  let walk = 0;
  for (let i = 0; i <= days; i++) {
    if (i > 0) walk += steps[i - 1] - drift;
    const day = iso(start + i * DAY_MS);
    const done = (Number(day.slice(0, 4)) - 2023) * 12 + Number(day.slice(5, 7)) - 3;
    const put = cents(first + ((putIn - first) * done) / months);
    series.push({ date: day, putIn: put, value: cents(put + gain * (i / days) + value * walk) });
  }
  const at = (day) => series.findIndex((p) => p.date === day);
  // the last day's change is the sum of the holdings' changes
  series[days - 1] = { ...series[days - 1], putIn: series[days].putIn, value: cents(value - sum('change')) };
  series[days] = { ...series[days], value };

  const back = (years, monthsBack, daysBack = 0) => {
    const d = new Date(end);
    return iso(Date.UTC(d.getUTCFullYear() - years, d.getUTCMonth() - monthsBack, d.getUTCDate() - daysBack));
  };
  const period = (kind, opening) => {
    const from = series[at(opening)] ?? { value: 0, putIn: 0 };
    const added = cents(putIn - from.putIn);
    return { kind, opening, openingValue: from.value, added, gain: cents(value - from.value - added) };
  };
  const openings = [['WEEK', back(0, 0, 7)], ['MONTH', back(0, 1)], ['YEAR_TO_DATE', `${Number(date.slice(0, 4)) - 1}-12-31`], ['ONE_YEAR', back(1, 0)]];
  const periods = [period('DAY', back(0, 0, 1)), ...openings.map(([kind, opening]) => period(kind, opening)), { kind: 'ALL', opening: iso(start - DAY_MS), openingValue: 0, added: putIn, gain }];

  // the days a run reads: weekdays of the last month, Fridays of the last year, month ends before
  const [month, year] = [back(0, 1), back(1, 0)];
  const kept = series.filter((p, i) => {
    const weekday = new Date(p.date).getUTCDay();
    if (i === 0 || i === days || openings.some(([, o]) => o === p.date)) return true;
    if (p.date >= month) return weekday > 0 && weekday < 6;
    if (p.date >= year) return weekday === 5;
    return iso(Date.parse(p.date) + DAY_MS).slice(8) === '01';
  });
  data.today = { date, value, lastPriceDay: date, firstTrade, periods, parts, yearly: { rate: 0.083, missing: null }, series: kept, holdings };
  data.schemaVersion = '1.7.0';
}
