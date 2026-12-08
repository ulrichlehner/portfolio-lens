// Port of io.portfoliolens.core.CompositionInstrument: source identifiers and label, independent of owned
// securities. An empty map retains an unidentified source row for later resolution.

export interface CompositionInstrument {
  readonly label: string;
  readonly identifiers: Readonly<Record<string, string>>;
}
