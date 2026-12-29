// The wording of the page. The page data holds facts only; every sentence a person reads is written here.
import type { Level, OldPrices, PageData, PeriodKind, Signal } from './data';
import { benchmarkOf, nextAsk } from './data';
import { likeWkn, type Entry, type Index } from './find';
import { day, percent, points } from './format';
import type { Today, TodayPeriodKind } from './today';

export const VIEWS = [
  { id: 'today', label: 'Today', built: true },
  { id: 'doing', label: 'How am I doing?', built: true },
  { id: 'drove', label: 'What drove it?', built: true },
  { id: 'own', label: 'What do I own?', built: true },
  { id: 'approach', label: 'Is my approach worth it?', built: true },
  { id: 'try', label: 'Try it', built: true },
  { id: 'do', label: 'What should I do?', built: true }
] as const;

export const PERIOD_SHORT: Record<PeriodKind, string> = {
  YEAR_TO_DATE: 'YTD',
  ONE_YEAR: '1 yr',
  TWO_YEARS: '2 yrs',
  THREE_YEARS: '3 yrs',
  FIVE_YEARS: '5 yrs',
  TEN_YEARS: '10 yrs',
  SINCE_FIRST_TRADE: 'All'
};

export const PERIOD_LONG: Record<PeriodKind, string> = {
  YEAR_TO_DATE: 'This year so far',
  ONE_YEAR: 'Last 12 months',
  TWO_YEARS: 'Last 2 years',
  THREE_YEARS: 'Last 3 years',
  FIVE_YEARS: 'Last 5 years',
  TEN_YEARS: 'Last 10 years',
  SINCE_FIRST_TRADE: 'Since your first trade'
};

export const TODAY_SHORT: Record<TodayPeriodKind, string> = {
  DAY: 'Day',
  WEEK: '1 week',
  MONTH: '1 month',
  YEAR_TO_DATE: 'This year',
  ONE_YEAR: '1 yr',
  ALL: 'All'
};

/** When the gain of a period of "Today" was made. */
export function todayWhen(kind: TodayPeriodKind, firstTrade: string | null): string {
  switch (kind) {
    case 'DAY':
      return 'on the last price day';
    case 'WEEK':
      return 'in the last week';
    case 'MONTH':
      return 'in the last month';
    case 'YEAR_TO_DATE':
      return 'this year';
    case 'ONE_YEAR':
      return 'in the last 12 months';
    case 'ALL':
      return firstTrade ? `since ${day(firstTrade)}` : 'since your first trade';
  }
}

/** Why there is no return a year. */
export function noYearly(missing: Today['yearly']['missing']): string {
  switch (missing) {
    case 'TOO_SHORT':
      return 'A return a year needs at least one year of history.';
    case 'INCOMPLETE_TRADES':
      return 'Portfolio Performance could not match every purchase and sale, so Lens cannot work it out.';
    case 'NO_SOLUTION':
      return 'Your purchases and sales have no single return a year.';
    default:
      return 'Portfolio Performance did not deliver the figures. The next run tries again.';
  }
}

const PERIOD_IN: Record<PeriodKind, string> = {
  YEAR_TO_DATE: 'this year',
  ONE_YEAR: 'over 1 year',
  TWO_YEARS: 'over 2 years',
  THREE_YEARS: 'over 3 years',
  FIVE_YEARS: 'over 5 years',
  TEN_YEARS: 'over 10 years',
  SINCE_FIRST_TRADE: 'since your first trade'
};

/** The level of a gap in two words, and the sentence that explains it. */
export function levelWords(level: Level): { tag: string; line: string; clear: boolean } {
  switch (level) {
    case 'ABOUT_LEVEL':
      return { tag: 'About level.', line: 'Smaller than the usual ups and downs.', clear: false };
    case 'BEHIND_WITHIN':
    case 'AHEAD_WITHIN':
      return { tag: 'Could be luck.', line: 'A gap this size is within the usual ups and downs.', clear: false };
    case 'CLEARLY_BEHIND':
    case 'CLEARLY_AHEAD':
      return { tag: 'A clear gap.', line: 'Larger than the usual ups and downs.', clear: true };
  }
}

const measure = (s: Signal, metric: string) => s.measures.find((m) => m.metric === metric);

/** A signal as a short title and one line, with the benchmark by its name. */
export function signalWords(s: Signal, data: PageData, benchmark: string): { title: string; line: string; tone: 'bad' | 'note' } {
  const name = s.subject.name ?? s.subject.label ?? s.subject.instrumentName ?? 'A holding';
  switch (s.kind) {
    case 'BEHIND_BENCHMARK': {
      const m = s.measures[0];
      return {
        title: `${name} lags behind`,
        line: m?.value != null && m.period ? `${points(m.value)} against the same money in ${benchmark} ${PERIOD_IN[m.period]}.` : `Behind the same money in ${benchmark}.`,
        tone: 'bad'
      };
    }
    case 'BEHIND_PORTFOLIO': {
      const r = measure(s, 'RETURN');
      const p = measure(s, 'PORTFOLIO_RETURN');
      return {
        title: `${name} lags behind the rest`,
        line: r?.value != null && p?.value != null && r.period ? `${percent(r.value, { signed: true })} against ${percent(p.value, { signed: true })} for all you own ${PERIOD_IN[r.period]}.` : 'Behind the rest of your portfolio.',
        tone: 'bad'
      };
    }
    case 'RETURN_FOR_RISK': {
      const r = measure(s, 'RETURN');
      const d = measure(s, 'MAX_DRAWDOWN');
      return {
        title: `${name} gave little for its ups and downs`,
        line: r?.value != null && d?.value != null ? `${percent(r.value, { signed: true })} with a fall of up to ${percent(d.value)} on the way.` : 'Little return for the ups and downs.',
        tone: 'bad'
      };
    }
    case 'FUND_DUPLICATION': {
      const o = measure(s, 'OVERLAP');
      return {
        title: 'Two funds hold the same companies',
        line: `${s.subject.firstName} and ${s.subject.secondName} overlap by ${o?.value != null ? percent(o.value, { decimals: 0 }) : 'much'}.`,
        tone: 'bad'
      };
    }
    case 'HELD_VIA_FUNDS': {
      const funds = s.measures.filter((m) => m.metric === 'FUND_CONTRIBUTION').length;
      return {
        title: `You hold ${name} twice`,
        line: `As your own shares and through ${funds === 1 ? '1 fund' : funds + ' funds'}.`,
        tone: 'note'
      };
    }
    case 'SMALL_POSITION': {
      const v = measure(s, 'VALUE_SHARE');
      return {
        title: `${name} is a small position`,
        line: v?.value != null ? `${percent(v.value, { decimals: 2 })} of your portfolio: too small to move it.` : 'Too small to move your portfolio.',
        tone: 'note'
      };
    }
    case 'LOT_AT_LOSS': {
      const r = measure(s, 'LOT_RETURN');
      return {
        title: `A purchase of ${name} is at a loss`,
        line: r?.value != null ? `${percent(r.value, { signed: true })} since you bought it.` : 'Worth less than you paid.',
        tone: 'bad'
      };
    }
    case 'COSTS_VS_RESULT': {
      return { title: `Costs ate the result of ${name}`, line: 'Fees and taxes were larger than what it earned.', tone: 'bad' };
    }
    default:
      return { title: name, line: '', tone: 'note' };
  }
}

/** The footer sentence on the look-through, or a warning when it reached less than this share. */
export const COVERAGE_WARNING = 0.8;

/** Lines of business in plain words; the sector name of the data stays in the panel. */
const BUSINESS: Record<string, string> = {
  'Information Technology': 'Technology',
  Financials: 'Banks and insurers',
  'Consumer Discretionary': 'Shops and brands',
  'Consumer Staples': 'Everyday goods',
  'Health Care': 'Health',
  Industrials: 'Industry',
  'Communication Services': 'Internet and media',
  Energy: 'Energy',
  Materials: 'Materials and mining',
  Utilities: 'Power and water',
  'Real Estate': 'Real estate'
};
export const business = (label: string) => BUSINESS[label] ?? label;

/** A group's name in the treemap and the tables; groups without a name are the ones Lens made itself. */
export function groupName(key: string, label: string, by: 'sector' | 'country'): string {
  if (key.endsWith(':other')) return 'Other countries';
  if (key.endsWith(':unknown') || /^Unknown/.test(label)) return by === 'sector' ? 'Business not known yet' : 'Country not known yet';
  return by === 'sector' ? business(label) : label;
}

export const OTHER_WORDS: Record<string, { label: string; note: string }> = {
  CASH_OR_OTHER: { label: 'Cash and other assets', note: 'Cash, bonds, gold and anything else that is not a share of a company.' },
  UNRESOLVED: { label: 'Not looked inside yet', note: 'Funds Lens has not looked inside yet. It tries again with the next runs.' },
  UNGROUPED_EQUITY: { label: 'Shares not tied to a company', note: 'Shares inside funds that Lens could not tie to a company.' }
};

const FRACTIONS: [number, string][] = [
  [0.1, 'a tenth'],
  [0.2, 'a fifth'],
  [0.25, 'a quarter'],
  [1 / 3, 'a third'],
  [0.4, 'two fifths'],
  [0.5, 'half'],
  [0.6, 'three fifths'],
  [2 / 3, 'two thirds'],
  [0.75, 'three quarters'],
  [0.9, 'nine tenths']
];

/** A share in everyday words, such as "about a third", or a percentage when no fraction is close. */
export function shareWords(share: number): string {
  const near = FRACTIONS.reduce((a, f) => (Math.abs(f[0] - share) < Math.abs(a[0] - share) ? f : a));
  if (Math.abs(near[0] - share) <= 0.015) return near[1];
  if (Math.abs(near[0] - share) <= 0.03) return `about ${near[1]}`;
  return percent(share, { decimals: 0 });
}

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** The headline of "What do I own?": how much of the money the largest companies are. */
export function concentrationHeadline(count: number, topTen: number): string {
  if (count <= 10) return `${COUNT[count] ?? count} ${count === 1 ? 'company is' : 'companies are'} ${shareWords(topTen)} of your money.`;
  return `Ten companies are ${shareWords(topTen)} of your money.`;
}

/** How a company's share compares with its weight in the benchmark. */
export function benchmarkSentence(name: string, share: number, weight: number, benchmark: string): string {
  if (weight === 0) return `${benchmark} does not hold ${name}.`;
  const more = share > weight * 1.15;
  const less = share < weight * 0.85;
  return `${benchmark} has ${percent(weight, { decimals: weight < 0.001 ? 2 : 1 })} in ${name}. ${more ? 'You hold more of it.' : less ? 'You hold less of it.' : 'You hold about the same.'}`;
}

/** The headline of "What drove it?": the holding that did the most for or against the person. */
export function droveHeadline(name: string, helped: boolean): string {
  return helped ? `${name} did the most for you.` : `${name} cost you the most.`;
}

/** How many holdings beat the same money in the benchmark and how many fell short. */
export function droveLine(helped: number, cost: number, compared: number, benchmark: string): string {
  const of = compared === 1 ? 'your 1 holding' : `your ${compared} holdings`;
  if (cost === 0) return compared === 1 ? `Your 1 holding beat the same money in ${benchmark}.` : `All of ${of} beat the same money in ${benchmark}.`;
  if (helped === 0) return `None of ${of} beat the same money in ${benchmark}.`;
  return `${helped} of ${of} beat the same money in ${benchmark}, ${cost} fell short.`;
}

/** The headline of "Is my approach worth it?", from the money comparison since the first trade. */
export function approachHeadline(amount: string, ahead: boolean, benchmark: string): string {
  return ahead ? `Your mix beat ${benchmark} alone by ${amount}.` : `${benchmark} alone would have left you ${amount} richer.`;
}

/** How many complete calendar years the mix was ahead. */
export function yearsLine(ahead: number, years: number[]): string {
  if (years.length === 0) return 'The year-by-year comparison needs a complete calendar year.';
  if (years.length === 1) return ahead ? `You were ahead in ${years[0]}, the one complete calendar year so far.` : `You were behind in ${years[0]}, the one complete calendar year so far.`;
  return `You were ahead in ${ahead} of the ${years.length} complete calendar years, ${years[0]} to ${years[years.length - 1]}.`;
}

const askAgain = (next: string | null) => (next ? ` Lens asks for new prices on ${day(next)}.` : '');

/** The line above a comparison that ends on an old day (change keep-comparison-with-old-prices). */
export function oldPricesLine(old: OldPrices): string {
  return `Compared up to ${day(old.upTo)}, because newer prices are missing.${askAgain(old.next)}`;
}

/** Why a view has no comparison although a benchmark is set. */
export function noComparison(data: PageData, benchmark: string): string {
  if (benchmarkOf(data)?.lastPriceDate) return `Lens has prices for ${benchmark}, but nothing in this portfolio could be compared with it.`;
  return `Lens has no prices for ${benchmark}, so it cannot compare your portfolio with it.${askAgain(nextAsk(data))}`;
}

/** A share of any size: two decimals where one would hide it. */
export function smallShare(share: number): string {
  if (share > 0 && share < 0.0001) return 'less than 0.01%';
  return percent(share, { decimals: share < 0.001 ? 2 : 1 });
}

/** The answer of the company search for one holding (change add-company-search). */
export function holdSentence(e: Entry, name = e.label): string {
  const direct = e.parts.some((p) => p.direct);
  const funds = e.parts.filter((p) => !p.direct).length;
  const through = funds === 1 ? 'one fund' : `${funds} funds`;
  if (e.kind === 'fund') return `Yes. ${name} is a fund you hold.`;
  if (e.kind === 'unvalued') return `Yes. You hold ${name}, but Lens has no value for it.`;
  if (e.kind === 'other') return direct ? `Yes. You hold ${name} directly. It is not tied to a company.` : `Yes. You hold ${name} through ${through}. It is not tied to a company.`;
  if (direct && funds) return `Yes. You hold ${name} directly and through ${through}.`;
  return direct ? `Yes. You hold ${name} directly. Lens found it in none of your funds.` : `Yes. You hold ${name} through ${through}, not directly.`;
}

function listed(names: string[]): string {
  const shown = names.slice(0, 3);
  if (names.length > 3) return `mostly in ${shown.join(', ')}`;
  return `in ${shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0]}`;
}

/** The answer when nothing matches: how sure it is, and what else to try. */
export function notFoundWords(text: string, index: Index): { answer: string; sure: string; tip: string | null } {
  const { open } = index;
  const asked = text.trim();
  const certain = open.share <= 0 && !open.unread;
  const sure = certain
    ? 'Lens has looked inside everything you own.'
    : open.share > 0
      ? `It could still be in the ${smallShare(open.share)} of your money that Lens has not looked inside or could not tie to a company${open.names.length ? `, ${listed(open.names)}` : ''}.`
      : 'Some of your holdings have no value or could not be read, so Lens cannot rule it out.';
  const tip = likeWkn(asked)
    ? 'A WKN finds only what you hold directly. Try the name or the ISIN.'
    : index.withoutSymbol > 0
      ? `Try the full name too: ${index.withoutSymbol.toLocaleString('en-US')} of ${index.companies.toLocaleString('en-US')} companies have no stock symbol here.`
      : null;
  return { answer: certain ? `No. Nothing you hold matches “${asked}”.` : `Lens did not find “${asked}”.`, sure, tip };
}
