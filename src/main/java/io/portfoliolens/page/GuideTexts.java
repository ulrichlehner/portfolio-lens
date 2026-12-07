package io.portfoliolens.page;

/**
 * The texts of the page guide (change add-page-guide): labels, the concepts, the tour steps and the "How to read"
 * notes. They explain what a figure means and how it is calculated, and never advise to act on a position. Texts
 * with {@code {0}} take a value of the user's page through {@link java.text.MessageFormat}.
 */
@SuppressWarnings("nls")
final class GuideTexts
{
    private GuideTexts()
    {
    }

    static final String Button = "Guide";
    static final String MenuLabel = "Guide";
    static final String MenuTour = "Take the tour";
    static final String MenuConcepts = "Concepts";
    static final String MenuHowTo = "How to read this view";
    static final String MenuResume = "Resume the tour at step {0}";
    static final String MenuRestart = "Start the tour again";

    static final String MenuWhatsNew = "What's new";
    static final String WhatsNewCount = "{0} new";
    static final String WhatsNewShow = "Show me";
    static final String WhatsNewAll = "Mark all as seen";
    static final String NewMark = "New";
    static final String NewMarkLabel = "New: {0}";

    // what's new entries, newest first (change add-whats-new): id, date added, view (empty: the view stays), element,
    // title, text (at most three sentences). A pull request with a feature users can see adds one (AGENTS.md rule 10).
    static final String[][] WhatsNew = {
        { "new-page", "2026-12-07", "", "#newpage", "A new page",
            "Lens now opens with a new page that answers five questions in plain words, from \"How am I doing?\" to"
                + " \"Try it\". This page stays beside it as the classic page, with every detail. The New page link at the"
                + " top takes you there." },
        { "excess-levels", "2026-12-07", "overview", "[data-guide=\"lead\"]", "A level for every gap",
            "The lead card now words its verdict by the size of the gap to the benchmark against the usual swing, with a"
                + " small scale under it. A gap within the usual swing reads as about level, and the card turns green or red"
                + " only when the gap is clearly larger." },
        { "bets-scoreboard", "2026-12-07", "strategy", "#perf-bets", "Your bets against the benchmark",
            "The Strategy view now splits your instruments into core and bets and shows what each earned before taxes"
                + " against the same money in the benchmark. A verdict per row says whether the difference can be told"
                + " from luck. LENS_CORE and LENS_BETS set the split yourself." },
        { "whats-new", "2026-12-05", "", "#guide-btn", "What's new",
            "After an update, new features get a small New marker and the Guide button counts them. Open a marker or"
                + " choose What's new in the Guide menu to see what a feature does; the marker then goes away." },
    };

    static final String WelcomeTitle = "New to Portfolio Lens?";
    static final String WelcomeText = "A short tour shows what each view answers and how to read it. It takes about two"
                    + " minutes, and the Guide button at the top brings it back at any time.";
    static final String WelcomeStart = "Start tour";
    static final String WelcomeLater = "Later";

    static final String Back = "Back";
    static final String Next = "Next";
    static final String Done = "Done";
    static final String Close = "Close";
    static final String StepOf = "{0} of {1}";

    static final String ConceptsHeading = "Concepts";
    static final String ConceptsIntro = "The terms of this page in plain words. They explain what a figure means, not"
                    + " what to do with a position.";
    static final String HowToSummary = "How to read this view";
    static final String Example = "On your page: ";

    // concepts: id, name, explanation (at most four sentences, one example)
    static final String[][] Concepts = {
        { "look-through", "Look-through",
            "Lens looks through each fund to the companies inside it and adds them to the shares you hold directly. A"
                + " fund of EUR 10,000 that holds 5% Apple adds EUR 500 of Apple to your look-through. This shows what"
                + " you really own, company by company." },
        { "direct-indirect", "Held directly and through funds",
            "Held directly is what you own as a single share. Through funds is your part of the same company inside"
                + " the funds you hold. A company can be both, and its total is the sum." },
        { "exposure-share", "Share of the portfolio",
            "The share of a company, country or sector is its look-through value divided by the total that Lens could"
                + " look through. A company at 4% means 4 of every 100 euros of that total are invested in it." },
        { "overlap", "Fund overlap",
            "The overlap of two funds is the part of their holdings they have in common, by weight. Two world funds"
                + " can overlap by 80% or more, so together they hold much the same companies. The Funds view shows it as"
                + " a matrix." },
        { "composition-date", "Composition date",
            "The date of the fund holdings list that Lens used. Funds publish their holdings with a delay, so a"
                + " composition can be weeks old. The look-through is only as current as this list." },
        { "coverage", "Coverage",
            "The part of your portfolio Lens could look through down to companies. Funds without a holdings list,"
                + " cash and unknown instruments are not covered. A coverage of 92% means the breakdown speaks for 92 of"
                + " every 100 euros." },
        { "benchmark", "Benchmark",
            "A fund you could have held instead, by default a broad world equity ETF. Lens copies every purchase, sale"
                + " and dividend of your holdings into a benchmark account on the same day. Comparing both shows what"
                + " your choices added or cost." },
        { "excess-return", "Excess return",
            "Your return minus the benchmark's return over the same period, on the same cash flows. A return of 8%"
                + " against a benchmark of 10% is an excess of -2 percentage points. It is shown before taxes, after fees and"
                + " fund costs." },
        { "pp", "Percentage points (pp)",
            "The difference between two percentages. From 8% to 10% is 2 percentage points, but 25 percent more."
                + " Lens uses pp so that a difference of returns is not read as a relative change." },
        { "ttwror", "Time-weighted return (TTWROR)",
            "The return of the investments, with the effect of your deposits and withdrawals taken out. It answers how"
                + " well the holdings did, not how well your timing was. Portfolio Performance calls it TTWROR, and"
                + " Lens uses it for the returns per period." },
        { "irr", "Money-weighted return (IRR)",
            "The return on the money you actually had invested, so the timing and size of your deposits count. Money"
                + " added just before a rise lifts the IRR above the time-weighted return. Portfolio Performance calls it"
                + " IRR." },
        { "contribution", "Contribution",
            "How much one holding added to or took from the result of the whole portfolio, in money or in percentage"
                + " points. A small holding with a large return can contribute less than a large holding with a small"
                + " one." },
        { "drawdown", "Drawdown",
            "The fall from a previous high to a later low, in percent. A portfolio that went from 120 to 90 had a"
                + " drawdown of 25%. The largest drawdown shows how deep a loss the way of investing went through." },
        { "volatility", "Volatility",
            "How much the returns move up and down, as a yearly spread, as Portfolio Performance reports it. A"
                + " volatility of 15% means a typical year lies about 15 percentage points around the average. Higher"
                + " volatility means a bumpier ride, not by itself a worse result." },
        { "tracking-error", "Tracking error",
            "How much your monthly returns differ from the benchmark's, as a yearly spread. A portfolio that holds"
                + " much the same as the benchmark has a low tracking error. Lens needs at least 36 monthly returns for it." },
        { "usual-swing", "Usual swing",
            "How far your portfolio can end from the benchmark by chance alone over a period. It is the tracking error"
                + " times the square root of the years of the period, so a longer period has a wider swing. About two of three"
                + " such periods end within one usual swing, and 95 of 100 within 1.96. A gap of 2 percentage points is about"
                + " level when the usual swing is 5." },
        { "ter", "Running costs (TER)",
            "The yearly cost of a fund as a share of its value, taken from the fund's price every day. A TER of 0.20%"
                + " costs EUR 20 per year on EUR 10,000. The return you see is already after it." },
        { "core-bets", "Core and bets",
            "Core is what follows the benchmark: funds with at least half of their weight in common with its holdings,"
                + " and the benchmark fund itself. A bet is every other instrument. Each row shows what it earned before"
                + " taxes against the same money in the benchmark. A bet is a deviation from the benchmark, not a"
                + " judgement of the instrument." },
        { "risk-budget", "Risk budget",
            "Three measures of risk since the first trade: the largest drop, the tracking error and the largest single"
                + " company. Each is shown for your portfolio, the benchmark and the limit you set. Lens only reports against"
                + " the limits." },
        { "signals", "Signals",
            "Measurements against fixed rules, such as a holding behind the benchmark in two periods or two funds that"
                + " overlap by half. They point at something worth a look. They are not recommendations and do not rate a"
                + " position." },
    };

    // tour steps: view, target, title, text (at most three sentences)
    static final String[][] Steps = {
        { "overview", "[data-guide=\"lead\"]", "The answer first",
            "The lead card says whether your portfolio is ahead of, behind or about level with the benchmark in the"
                + " chosen period, in money and in percentage points. It turns green or red only when the gap is clearly"
                + " larger than the usual swing." },
        { "overview", "#ov-tabs", "Periods",
            "Choose the period the Overview speaks for. The same periods are in the Performance view." },
        { "performance", "[data-guide=\"instruments\"]", "Every holding",
            "Each row is one holding with its return, its return against the benchmark and its risk. Marked column"
                + " names open their explanation." },
        { "performance", "#perf-subtabs", "Where the result came from",
            "The value bridge shows how the opening value became the closing value. The other tabs group the result by"
                + " kind and by open lot." },
        { "strategy", "#perf-bets", "Your bets against the benchmark",
            "Core follows the benchmark, every other instrument is a bet. Each row shows what it earned against the"
                + " same money in the benchmark, and whether the difference can be told from luck." },
        { "strategy", "#perf-cost", "The cost of activity",
            "What the way of investing as a whole costs per year: trading, taxes and fund costs, against simply holding"
                + " the benchmark." },
        { "strategy", "#perf-risk", "Risk budget",
            "Largest drop, tracking error and largest single company, each against the benchmark and the limit you set." },
        { "review", "#review-tiles", "Signals",
            "Measurements against fixed rules, grouped by kind. Open a signal to see its figures; a signal is a reason"
                + " to look, not advice." },
        { "exposure", "#grouping", "Breakdown by",
            "Look at the same money by company, country, region, sector, industry, currency or revenue region." },
        { "exposure", "[data-guide=\"charts\"]", "The treemap",
            "Each tile is one company or group; its size is its share of your look-through. Green tiles are held"
                + " directly, blue ones through funds, and a tile opens the next level." },
        { "exposure", "[data-guide=\"table\"]", "The table",
            "The same figures as rows: held directly, through funds and in total. Open a row to see the funds behind it." },
        { "funds", "#funds-figures", "Your funds",
            "How many funds Lens could look through, and how current their holdings lists are." },
        { "funds", "[data-guide=\"overlap\"]", "Fund overlap",
            "Each cell shows how much two funds hold in common. A dark cell means the two funds own much the same"
                + " companies." },
        { "quality", "#quality-figures", "Data quality",
            "How much of your portfolio Lens could look through, and what is missing and why. Read the other views"
                + " with this in mind." },
        { "", "#guide-btn", "Come back any time",
            "The Guide button opens the tour, the concepts and a note on how to read the view you are on." },
    };

    // "How to read" notes per view: the general text, then an example with the user's numbers where the page has it
    static final String HowToOverview = "The lead card answers one question: did your holdings do better or worse than"
                    + " the benchmark in the chosen period? The difference is in money and in percentage points, before"
                    + " taxes. Its wording follows the size of the gap against the usual swing, shown on the small scale under the"
                    + " verdict. Below it, the holdings that helped and cost the most, the returns per period and the first"
                    + " signals; each part leads to its view.";
    static final String HowToPerformance = "Pick a period at the top. Each row of the table is one holding:"
                    + " its return, its return against the benchmark, its volatility and its largest drop. A signal chip at"
                    + " the end of a row leads to the signal. The tabs below explain where the result came from.";
    static final String HowToStrategy = "This view looks at the way of investing as a whole, since the first trade."
                    + " It starts with your bets against the benchmark and the cost of activity, then the excess per calendar year and whether it can be told"
                    + " from luck, then the risk budget and what a fund costs against the benchmark.";
    static final String HowToReview = "Each signal is a measurement against a fixed rule, grouped by kind. Open one to"
                    + " see the figures behind it. Kinds that could not be evaluated name the reason.";
    static final String HowToReviewCount = "{0} signals fired on this page.";
    static final String HowToReviewNone = "No signal fired on this page.";
    static final String HowToExposure = "Each tile of the treemap and each row of the table is one company or group."
                    + " A tile's size is its share of your look-through; its colour runs from green (held directly) to"
                    + " blue (through funds).";
    static final String HowToExposureExample = "{0} is your largest company with {1} of the look-through. It comes from {2}.";
    static final String HowToExposureDirect = "held directly";
    static final String HowToFunds = "Each fund row shows its value, how many companies Lens found in it, the date of"
                    + " its holdings list and how much of it Lens could look through. In the matrix, each cell is the"
                    + " overlap of two funds: the darker, the more they hold in common.";
    static final String HowToFundsExample = "Lens looked through {0}.";
    static final String HowToQuality = "The figures say how much of your portfolio Lens could look through to"
                    + " companies, and the coverage bar shows what the rest is: cash, funds without a holdings list or"
                    + " unknown instruments. The other views speak only for the covered part.";
    static final String HowToQualityExample = "Coverage on this page: {0}.";
}
