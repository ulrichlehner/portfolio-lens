// The wording of the page. The page data holds facts only; every sentence a person reads is written here.
import type { Level, PageData, PeriodKind, Signal } from './data';
import { percent, points } from './format';

export const VIEWS = [
  { id: 'doing', label: 'How am I doing?', built: true },
  { id: 'drove', label: 'What drove it?', built: false },
  { id: 'own', label: 'What do I own?', built: false },
  { id: 'approach', label: 'Is my approach worth it?', built: false },
  { id: 'try', label: 'Try it', built: false }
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
