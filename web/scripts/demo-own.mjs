// Invents a look-through for the demo page data: a few hundred invented companies inside invented funds, so that
// "What do I own?" and its treemap can be shown and tested at a realistic size. Every name and figure is made up.

const SECTORS = [
  ['45', 'Information Technology', 0.24],
  ['40', 'Financials', 0.16],
  ['25', 'Consumer Discretionary', 0.11],
  ['35', 'Health Care', 0.11],
  ['20', 'Industrials', 0.1],
  ['50', 'Communication Services', 0.08],
  ['30', 'Consumer Staples', 0.06],
  ['10', 'Energy', 0.04],
  ['15', 'Materials', 0.04],
  ['55', 'Utilities', 0.03],
  ['60', 'Real Estate', 0.03]
];
const COUNTRIES = [
  ['US', 'United States', 0.58, false],
  ['JP', 'Japan', 0.06, false],
  ['GB', 'United Kingdom', 0.04, false],
  ['FR', 'France', 0.04, false],
  ['DE', 'Germany', 0.035, false],
  ['CH', 'Switzerland', 0.03, false],
  ['CA', 'Canada', 0.03, false],
  ['TW', 'Taiwan', 0.03, true],
  ['IN', 'India', 0.03, true],
  ['CN', 'China', 0.03, true],
  ['NL', 'Netherlands', 0.02, false],
  ['KR', 'South Korea', 0.015, true],
  ['BR', 'Brazil', 0.01, true],
  ['AU', 'Australia', 0.015, false]
];
const FIRST = ['North', 'Blue', 'Silver', 'Red', 'Iron', 'Clear', 'Bright', 'Stone', 'River', 'Oak', 'Summit', 'Harbor', 'Pine', 'Cedar', 'Maple', 'Copper', 'Falcon', 'Meadow', 'Atlas', 'Orbit'];
const SECOND = ['wind', 'field', 'gate', 'brook', 'ridge', 'line', 'point', 'stone', 'light', 'bay', 'wood', 'crest', 'way', 'port', 'vale'];
const KIND = {
  '45': ['Systems', 'Micro', 'Software', 'Devices'],
  '40': ['Bank', 'Insurance', 'Capital', 'Financial'],
  '25': ['Retail', 'Motors', 'Brands', 'Travel'],
  '35': ['Health', 'Pharma', 'Medical', 'Bio'],
  '20': ['Industries', 'Rail', 'Machines', 'Aero'],
  '50': ['Media', 'Telecom', 'Games', 'Networks'],
  '30': ['Foods', 'Drinks', 'Home', 'Market'],
  '10': ['Energy', 'Oil', 'Gas', 'Power'],
  '15': ['Mining', 'Chemicals', 'Steel', 'Materials'],
  '55': ['Utilities', 'Water', 'Grid', 'Electric'],
  '60': ['Properties', 'Estates', 'Realty', 'Homes']
};

export function inventLookThrough(data, random) {
  const pick = (list) => {
    let r = random() * list.reduce((a, x) => a + x[2], 0);
    for (const x of list) if ((r -= x[2]) <= 0) return x;
    return list[list.length - 1];
  };
  const denominator = data.lookThrough.COMPANY.denominator.amount;
  const round = (v) => Math.round(v * 100) / 100;
  const share = (v) => Math.round((v / denominator) * 1e6) / 1e6;

  // invented companies, the largest first: weights fall off like in a broad index
  const used = new Set();
  const companies = Array.from({ length: 320 }, (_, i) => {
    const sector = pick(SECTORS);
    const country = pick(COUNTRIES);
    let name;
    do name = `${FIRST[Math.floor(random() * FIRST.length)]}${SECOND[Math.floor(random() * SECOND.length)]} ${KIND[sector[0]][Math.floor(random() * 4)]}`;
    while (used.has(name));
    used.add(name);
    const isin = `XC${String(i + 1).padStart(9, '0')}0`;
    return { i, name, key: `COMPANY|ISIN:${isin}`, sector, country, weight: 1 / Math.pow(i + 4, 1.15) };
  });

  // invented funds; the last one is not looked through yet
  const funds = [
    { name: 'Synthetic World Equity ETF', isin: 'XF0000000101', share: 0.45, holds: () => true, benchmark: true },
    { name: 'Synthetic Technology ETF', isin: 'XF0000000102', share: 0.15, holds: (c) => c.sector[0] === '45' || c.sector[0] === '50' },
    { name: 'Synthetic Quality Fund', isin: 'XF0000000103', share: 0.12, holds: (c) => c.i < 60 && !c.country[3] },
    { name: 'Synthetic Emerging Markets ETF', isin: 'XF0000000104', share: 0.08, holds: (c) => c.country[3] }
  ];
  const unresolved = { name: 'Synthetic Small Cap Fund', isin: 'XF0000000105', share: 0.03 };
  const cash = 0.04;
  const direct = [
    { company: companies[0], share: 0.035, name: 'Synthetic Direct Share A' },
    { company: companies[6], share: 0.045, name: 'Synthetic Direct Share B' },
    { company: companies[21], share: 0.05, name: 'Synthetic Direct Share C' }
  ];
  for (const c of companies) c.parts = [];
  for (const f of funds) {
    const held = companies.filter(f.holds);
    const sum = held.reduce((a, c) => a + c.weight, 0);
    for (const c of held) c.parts.push({ direct: false, origin: f.name, value: (f.share * denominator * c.weight) / sum });
  }
  for (const d of direct) d.company.parts.push({ direct: true, origin: d.name, path: '', value: d.share * denominator });
  for (const c of companies) {
    c.direct = c.parts.filter((p) => p.direct).reduce((a, p) => a + p.value, 0);
    c.total = c.parts.reduce((a, p) => a + p.value, 0);
    c.indirect = c.total - c.direct;
  }
  companies.sort((a, b) => b.total - a.total);
  const world = funds[0];
  const worldSum = companies.filter(world.holds).reduce((a, c) => a + c.weight, 0);
  const benchmarkShare = (c) => Math.round((c.weight / worldSum) * 0.97 * 1e6) / 1e6;

  const companyRow = (c) => ({
    benchmarkShare: benchmarkShare(c),
    contributions: c.parts
      .sort((a, b) => b.value - a.value)
      .map((p) => ({ ...p, share: share(p.value), value: round(p.value) })),
    detail: null,
    direct: round(c.direct),
    indirect: round(c.indirect),
    key: c.key,
    label: c.name,
    share: share(c.total),
    total: round(c.total)
  });
  const categories = [
    ['UNGROUPED_EQUITY', 'Ungrouped equity', 0],
    ['CASH_OR_OTHER', 'Cash or other assets', cash * denominator],
    ['UNRESOLVED', 'Not yet decomposed', unresolved.share * denominator]
  ].map(([category, label, value]) => ({ category, details: [], key: `CATEGORY|${category}`, label, share: share(value), value: round(value) }));

  const groups = (grouping, of) => {
    const byKey = new Map();
    for (const c of companies) {
      const [code, label] = of(c);
      const key = `group:${grouping.toLowerCase()}:${code}`;
      if (!byKey.has(key)) byKey.set(key, { key, label, list: [] });
      byKey.get(key).list.push(c);
    }
    return [...byKey.values()]
      .map((g) => {
        const total = g.list.reduce((a, c) => a + c.total, 0);
        const directSum = g.list.reduce((a, c) => a + c.direct, 0);
        return {
          companies: g.list.map((c) => ({ detail: null, direct: round(c.direct), indirect: round(c.indirect), key: c.key, share: share(c.total), total: round(c.total) })),
          count: g.list.length,
          direct: round(directSum),
          groupKind: 'REGULAR',
          grouping,
          indirect: round(total - directSum),
          key: g.key,
          label: g.label,
          share: share(total),
          total: round(total)
        };
      })
      .sort((a, b) => b.total - a.total)
      .concat(categories);
  };

  const companiesValue = companies.reduce((a, c) => a + c.total, 0);
  const base = data.lookThrough.COMPANY;
  const coverage = {
    segments: [
      { fraction: share(companiesValue), kind: 'COMPANIES', label: 'Companies', nonzero: true, value: round(companiesValue) },
      { fraction: 0, kind: 'UNGROUPED_EQUITY', label: 'Ungrouped equity', nonzero: false, value: 0 },
      { fraction: cash, kind: 'CASH_OR_OTHER', label: 'Cash or other assets', nonzero: true, value: round(cash * denominator) },
      { fraction: unresolved.share, kind: 'UNRESOLVED', label: 'Not yet decomposed', nonzero: true, value: round(unresolved.share * denominator) }
    ]
  };
  const top = companies.slice(0, 10).reduce((a, c) => a + c.total, 0);
  const view = (grouping, rows) => ({ ...base, coverage, grouping, rows });
  data.lookThrough.COMPANY = view('COMPANY', companies.map(companyRow).concat(categories));
  data.lookThrough.COMPANY.summary = { ...base.summary, decomposedFunds: funds.length, heldFunds: funds.length + 1, largest: { name: companies[0].name, share: share(companies[0].total) }, topTenShare: share(top) };
  data.lookThrough.SECTOR = view('SECTOR', groups('SECTOR', (c) => c.sector));
  data.lookThrough.COUNTRY = view('COUNTRY', groups('COUNTRY', (c) => c.country));
  data.funds = funds
    .map((f) => ({ companies: companies.filter(f.holds).length, identifiers: { ISIN: f.isin }, lookedThrough: 1, name: f.name, share: f.share, value: round(f.share * denominator) }))
    .concat([{ companies: 0, identifiers: { ISIN: unresolved.isin }, lookedThrough: 0, name: unresolved.name, share: unresolved.share, value: round(unresolved.share * denominator) }]);

  const mix = (grouping, of) => {
    const sums = new Map();
    for (const c of companies) {
      const [code, label] = of(c);
      const s = sums.get(code) ?? { label, share: 0 };
      s.share += benchmarkShare(c);
      sums.set(code, s);
    }
    return [...sums.entries()].map(([code, s]) => ({ key: `group:${grouping}:${code}`, label: s.label, share: Math.round(s.share * 1e6) / 1e6 })).sort((a, b) => b.share - a.share);
  };
  data.benchmarkMix = { known: 0.97, SECTOR: mix('sector', (c) => c.sector), COUNTRY: mix('country', (c) => c.country) };
  data.schemaVersion = '1.1.0';
}
