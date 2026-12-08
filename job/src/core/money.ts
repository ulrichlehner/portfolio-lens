// Port of io.portfoliolens.core.Money: an amount in hundredths of a currency unit.
import { Dec } from "./decimal.ts";

/** Hundredths per currency unit. */
export const FACTOR = 100;

export interface Money {
  readonly currencyCode: string;
  readonly amount: number;
}

export function money(currencyCode: string, amount: number): Money {
  return { currencyCode, amount };
}

/** Rounds a decimal amount half-even to hundredths. */
export function moneyOfDecimal(currencyCode: string, value: Dec): Money {
  return { currencyCode, amount: value.mul(FACTOR).toDecimalPlaces(0, Dec.ROUND_HALF_EVEN).toNumber() };
}

export function moneyToDecimal(value: Money): Dec {
  return new Dec(value.amount).div(FACTOR);
}
