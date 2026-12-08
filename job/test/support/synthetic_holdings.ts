// Port of io.portfoliolens.testing.SyntheticHoldings: builds a synthetic PP holdings report and values it with the
// valuation adapter. All instruments are in EUR.
import { Dec } from "../../src/core/decimal.ts";
import type { HeldInstrument } from "../../src/core/held_instrument.ts";
import type { SecuritiesValuation } from "../../src/core/securities_valuation.ts";
import type { Holding, Holdings, Instrument } from "../../src/source/pp_model.ts";
import { ISIN, value } from "../../src/source/rest_valuation_adapter.ts";

interface Line {
  readonly instrument: HeldInstrument;
  readonly shares: Dec;
  readonly price: Dec | null;
}

export class SyntheticHoldings {
  readonly #lines = new Map<string, Line>();
  readonly #cash: Holding[] = [];

  /** Holds `shares` at `price` with the ISIN `isin`. */
  hold(name: string, isin: string | null, shares: number, price: number): HeldInstrument {
    const instrument: HeldInstrument = {
      uuid: crypto.randomUUID(),
      name,
      currencyCode: "EUR",
      identifiers: isin == null ? {} : { [ISIN]: isin },
    };
    this.#lines.set(instrument.uuid, { instrument, shares: new Dec(shares), price: new Dec(price) });
    return instrument;
  }

  /** Holds shares without any price, so the holding has no valuation. */
  holdWithoutPrice(name: string, isin: string | null, shares: number): HeldInstrument {
    const instrument = this.hold(name, isin, shares, 0);
    this.#lines.set(instrument.uuid, { instrument, shares: new Dec(shares), price: null });
    return instrument;
  }

  setPrice(instrument: HeldInstrument, price: number): void {
    const line = this.#lines.get(instrument.uuid)!;
    this.#lines.set(instrument.uuid, { instrument, shares: line.shares, price: new Dec(price) });
  }

  deposit(amount: number): void {
    this.#cash.push({
      type: "cash-account",
      uuid: crypto.randomUUID(),
      name: "Synthetic cash",
      shares: null,
      price: null,
      valuation: { value: new Dec(amount), currency: "EUR" },
      weight: new Dec(0),
      localValuation: null,
    });
  }

  /** The report at the date for the given instruments (all held instruments when empty). */
  report(date: string, selected: readonly HeldInstrument[]): Holdings {
    const items: Holding[] = [];
    for (const line of this.#lines.values()) {
      if (selected.length > 0 && !selected.some((s) => s.uuid === line.instrument.uuid)) continue;
      const worth = line.price == null ? new Dec(0) : line.price.mul(line.shares);
      items.push({
        type: "instrument",
        uuid: line.instrument.uuid,
        name: line.instrument.name,
        shares: line.shares,
        price: line.price != null && !line.price.isZero() ? { value: line.price, currency: "EUR", date } : null,
        valuation: { value: worth, currency: "EUR" },
        weight: new Dec(0),
        localValuation: null,
      });
    }
    items.push(...this.#cash);
    return { date, reportingCurrency: "EUR", totalAssets: { value: new Dec(0), currency: "EUR" }, items };
  }

  instruments(): Instrument[] {
    return [...this.#lines.values()].map(({ instrument }) => ({
      uuid: instrument.uuid,
      name: instrument.name,
      currencyCode: "EUR",
      isin: instrument.identifiers[ISIN] ?? null,
      wkn: null,
      tickerSymbol: null,
    }));
  }

  valuation(date: string, selected: readonly HeldInstrument[]): SecuritiesValuation {
    return value(this.report(date, selected), this.instruments()).valuation;
  }
}
