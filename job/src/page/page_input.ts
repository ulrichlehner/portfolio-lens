// Port of io.portfoliolens.page.PageInput: everything the page shows, collected by one run. It holds no token, key or
// file path, so nothing secret can reach the page by accident. The constructors of the Java record that leave out the
// newer members are not needed: a value lists every member. Instants are ISO text, the zone an IANA zone id.
import type { Snapshot } from "../core/company_enrichment_service.ts";
import type { Usage } from "../core/composition_request_budget.ts";
import type { FundOverlap } from "../core/fund_overlap.ts";
import type { LookThroughResult } from "../core/look_through_result.ts";
import type { Money } from "../core/money.ts";
import type { Result as SignalsResult } from "../core/review_signals.ts";
import type { Company, Limits } from "../core/risk_budget.ts";
import type { StrategyResult } from "../core/strategy_check.ts";
import type { Model as DataStatus } from "./look_through_data_status.ts";
import type { BannerKind } from "./look_through_banner.ts";
import type { PerformanceInput } from "./performance_input.ts";
import type { Position } from "../core/positions.ts";
import type { Today } from "../core/today.ts";

/**
 * Whether provider data is used, and if not, why. NO_KEY: no provider key is configured; UNCONFIRMED: a key is
 * configured, but local storage is not confirmed (design D6); ENABLED: provider data is requested and stored.
 */
export type ProviderState = "NO_KEY" | "UNCONFIRMED" | "ENABLED";

/**
 * `limits` the user's limits of the risk budget (change risk-budget); `benchmarkLeader` the largest constituent of the
 * benchmark fund, null without its composition; `benchmark` the look-through of the benchmark fund alone, from its
 * stored composition (change add-new-page-own-view, design D1), null without one.
 */
export interface PageInput {
  /** Since page data 1.5.0: the held positions for the plan (change add-action-plan); none when absent. */
  readonly positions?: readonly Position[];
  /** Since page data 1.7.0: the figures of "Today" (change add-today-view); null when absent. */
  readonly today?: Today | null;
  readonly generatedAt: string;
  readonly zone: string;
  readonly fileLabel: string;
  readonly result: LookThroughResult;
  readonly attributes: Snapshot;
  readonly dataStatus: DataStatus;
  readonly banner: BannerKind | null;
  readonly provider: ProviderState;
  readonly overlap: FundOverlap;
  readonly accountCash: Money;
  readonly unsupportedHoldingTypes: readonly string[];
  readonly pendingLookups: number;
  readonly nextAttempt: string | null;
  readonly version: string;
  readonly budget: Usage | null;
  readonly performance: PerformanceInput;
  readonly signals: SignalsResult;
  readonly strategy: StrategyResult | null;
  readonly limits: Limits;
  readonly benchmarkLeader: Company | null;
  readonly benchmark: LookThroughResult | null;
}
