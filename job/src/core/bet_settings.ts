// Port of io.portfoliolens.core.BetSettings: the two optional settings of the bet scoreboard (change
// add-bet-scoreboard). `core`: when present, exactly these instruments are core and no composition is requested for
// the split. `groups`: the ISINs of each named bet, in the order of the setting. Both are given by ISIN and checked
// when read.
export class BetSettings {
  static readonly NONE = new BetSettings(null, new Map());

  readonly core: ReadonlySet<string> | null;
  readonly groups: ReadonlyMap<string, ReadonlySet<string>>;

  constructor(core: Iterable<string> | null, groups: ReadonlyMap<string, Iterable<string>>) {
    this.core = core == null ? null : new Set(core);
    const copy = new Map<string, ReadonlySet<string>>();
    for (const [name, isins] of groups) copy.set(name, new Set(isins));
    this.groups = copy;
  }

  /** The name of the bet that groups the ISIN, null when it stands alone. */
  groupOf(isin: string): string | null {
    for (const [name, isins] of this.groups) if (isins.has(isin)) return name;
    return null;
  }

  /** The settings as text for the input fingerprint: a changed setting recalculates the page. */
  fingerprintPart(): string {
    let out = "core=";
    if (this.core != null) { for (const isin of [...this.core].sort()) out += isin + ","; }
    out += ";bets=";
    for (const [name, isins] of this.groups) {
      out += name + "=";
      for (const isin of [...isins].sort()) out += isin + "+";
      out += ";";
    }
    return out;
  }
}
