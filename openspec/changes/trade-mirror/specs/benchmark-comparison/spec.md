## MODIFIED Requirements

### Requirement: Portfolio against the benchmark before taxes
For each period with benchmark prices Lens SHALL mirror the compared instruments' cash flows into one benchmark
account: positions held at the opening enter at their value then, each buy adds its amount, each sale and dividend
takes it out, at the benchmark price of the day. Lens SHALL report the portfolio's earnings before taxes and after fees
less the account's earnings, both as returns on the same average capital, and the compared share. Cash SHALL NOT count.

#### Scenario: Behind before taxes
- **WHEN** the compared instruments were worth 70,000 at the opening, had no buys or sales, earned 6,000 after taxes of 900, and the benchmark account would have earned 7,400
- **THEN** the portfolio is behind by 500 before taxes, with +9.86% against +10.57% on the same money.

#### Scenario: Instrument with a lot that cannot be compared
- **WHEN** one instrument has a purchase in the period without a value
- **THEN** that instrument counts on neither side, and the compared share is below 100%.

#### Scenario: Sale reinvested
- **WHEN** a share is bought for 10,000 at a benchmark price of 100, later sold for 15,000 and a fund bought for 15,000 on the same day at a benchmark price of 120, and the fund is worth 15,000 at the closing price of 132
- **THEN** the benchmark account is worth 13,200, the portfolio earned 5,000 and the benchmark 3,200, and the portfolio is ahead by 1,800.

#### Scenario: Holding the benchmark fund
- **WHEN** the portfolio buys the benchmark fund itself at the closing price of the purchase day, without fees
- **THEN** both sides earn the same and the difference is zero.

#### Scenario: Dividend taken out
- **WHEN** a share bought for 10,000 at a benchmark price of 100 pays a dividend of 200 on a day the benchmark is at 110 and is worth 10,500 at the closing price of 121
- **THEN** the portfolio earned 700, the account pays out 200 on the dividend day and earned 2,080, and the portfolio is behind by 1,380.

#### Scenario: Sale above the account
- **WHEN** a share bought for 1,000 at a benchmark price of 100 is sold for 3,000 at a price of 100, and the closing price is 110
- **THEN** the account stands at -2,200, the benchmark earned -200, the portfolio is ahead by 2,200, and the figures stay defined.

#### Scenario: Average capital
- **WHEN** positions worth 10,000 at the opening of a one-year period are joined by a buy of 10,000 in its exact middle, and the portfolio earned 1,500
- **THEN** the average capital is 15,000 and the portfolio's return is +10.00%.

#### Scenario: Deposit kept in cash
- **WHEN** a deposit stays in a cash account for the whole period
- **THEN** neither side of the comparison changes.

#### Scenario: Lot bought before the benchmark history
- **WHEN** a fund was bought in 2018, the comparison start is 2020-01-02, and the fund is still held
- **THEN** the fund enters the benchmark account with its value on 2020-01-02, and the compared share stays at 100%.

## ADDED Requirements

### Requirement: Dated dividends
With benchmark prices, Lens SHALL read each instrument's dividends for every monthly interval of the monthly returns,
with one request per interval for income only. A single dividend in an interval SHALL leave the benchmark account on
its date, several on the interval's closing date. Without benchmark prices Lens SHALL make no such request.

#### Scenario: One dividend in a month
- **WHEN** an instrument received one dividend of 120 in an interval, last on 2026-03-14
- **THEN** 120 leaves the benchmark account at the benchmark price of 2026-03-14.

#### Scenario: Several dividends in a month
- **WHEN** an instrument received two dividends in an interval closing on 2026-04-20
- **THEN** their sum leaves the benchmark account at the benchmark price of 2026-04-20.

#### Scenario: No benchmark
- **WHEN** no benchmark prices are available
- **THEN** Lens makes no dividend requests.

### Requirement: Instruments left out of the money comparison
An instrument with a trade warning from PP, a short or unknown position, a missing value, or a cash flow without a
benchmark price SHALL be left out of both sides. The compared share SHALL weigh every instrument of the period by the
larger of its opening and closing value. Below 100% the page SHALL state the share and how many instruments were left
out for each reason.

#### Scenario: Instrument with a trade warning
- **WHEN** PP reports a trade warning for an instrument worth 5,000 at the closing date, and the other instruments are worth 45,000
- **THEN** the instrument counts on neither side, the compared share is 90%, and the page says one instrument was left out because of incomplete trade data.

#### Scenario: Sold instrument with a warning
- **WHEN** an instrument with a trade warning was bought and sold within the period, so its opening and closing values are zero
- **THEN** it does not change the compared share, and the page still counts it as left out.
