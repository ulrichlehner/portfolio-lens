// Port of io.portfoliolens.source.RestValuationAdapter: turns the PP holdings report into the securities valuation
// of the calculation (design D3). PP has already converted every holding into the reporting currency; this adapter
// only decides which holdings are usable and discloses the others. A currency pair without an exchange rate is
// converted 1:1 by PP without notice, so a valuation numerically equal to its differing local valuation counts as a
// missing conversion.
import { Dec } from "../core/decimal.ts";
import type { HeldInstrument } from "../core/held_instrument.ts";
import { type Money, money, moneyOfDecimal } from "../core/money.ts";
import { type Diagnostic, type Position, type Reason, SecuritiesValuation } from "../core/securities_valuation.ts";
import { type Holding, type Holdings, type Instrument, isCashAccount, isInstrument } from "./pp_model.ts";

/** The analysed scope of one holdings report. */
export interface Scope {
  readonly date: string;
  readonly reportingCurrency: string;
  readonly valuation: SecuritiesValuation;
  readonly instruments: readonly HeldInstrument[];
  readonly accountCash: Money;
  readonly unsupportedHoldingTypes: readonly string[];
}

/** Identifier key of an ISIN in provider requests (InstrumentEvidence.ISIN). */
export const ISIN = "ISIN";

/** Display-only identifier keys; providers never receive them. */
export const WKN = "display:wkn";
export const TICKER = "display:ticker";

export function value(holdings: Holdings, instruments: readonly Instrument[]): Scope {
  const byUuid = new Map<string, Instrument>();
  for (const instrument of instruments) if (!byUuid.has(instrument.uuid)) byUuid.set(instrument.uuid, instrument);
  const currency = holdings.reportingCurrency;

  const positions: Position[] = [];
  const diagnostics: Diagnostic[] = [];
  const held: HeldInstrument[] = [];
  const unsupported: string[] = [];
  let total = 0;
  let cash = 0;

  for (const holding of holdings.items) {
    if (isCashAccount(holding)) {
      cash += moneyOfDecimal(currency, holding.valuation.value).amount;
      continue;
    }
    if (!isInstrument(holding)) {
      unsupported.push(holding.type);
      continue;
    }
    const instrument = toInstrument(holding, byUuid.get(holding.uuid) ?? null);
    held.push(instrument);
    const reason = problem(holding, currency);
    if (reason != null) {
      diagnostics.push({ security: instrument, reason });
      continue;
    }
    const worth = moneyOfDecimal(currency, holding.valuation.value);
    if (worth.amount <= 0) {
      // worth less than one hundredth: a valuation gap, not a holding
      diagnostics.push({ security: instrument, reason: "MISSING_VALUATION" });
      continue;
    }
    positions.push({ security: instrument, shares: holding.shares ?? new Dec(0), value: worth });
    total += worth.amount;
  }
  const valuation = new SecuritiesValuation(holdings.date, positions, diagnostics, money(currency, total));
  return {
    date: holdings.date,
    reportingCurrency: currency,
    valuation,
    instruments: held,
    accountCash: money(currency, cash),
    unsupportedHoldingTypes: unsupported,
  };
}

function problem(holding: Holding, reportingCurrency: string): Reason | null {
  const valuation = holding.valuation.value;
  if ((holding.shares != null && holding.shares.lt(0)) || valuation.lt(0)) {
    return "UNSUPPORTED_NEGATIVE_POSITION";
  }
  if (holding.price == null || holding.price.value.isZero() || valuation.isZero()) return "MISSING_VALUATION";
  if (holding.valuation.currency !== reportingCurrency) return "MISSING_CONVERSION";
  if (holding.price.currency !== reportingCurrency) {
    const local = holding.localValuation;
    if (local == null || local.value.eq(valuation)) return "MISSING_CONVERSION";
  }
  return null;
}

function toInstrument(holding: Holding, master: Instrument | null): HeldInstrument {
  const identifiers: Record<string, string> = {};
  const isin = master?.isin?.trim();
  if (isin) identifiers[ISIN] = isin;
  if (master?.wkn != null) identifiers[WKN] = master.wkn;
  if (master?.tickerSymbol != null) identifiers[TICKER] = master.tickerSymbol;
  return {
    uuid: holding.uuid,
    name: master?.name ?? holding.name,
    currencyCode: master?.currencyCode ?? null,
    identifiers,
  };
}

/** The identifiers a provider may receive for this instrument: the ISIN only. */
export function providerIdentifiers(instrument: HeldInstrument): Record<string, string> {
  const isin = instrument.identifiers[ISIN];
  return isin == null ? {} : { [ISIN]: isin };
}
