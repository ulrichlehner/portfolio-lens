// The period both views show, shared so a switch between views keeps it (change add-new-page-drove-view, D4).
import type { PeriodKind } from './data';

export const shared = $state<{ period: PeriodKind | null }>({ period: null });
