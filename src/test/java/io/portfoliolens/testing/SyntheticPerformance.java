package io.portfoliolens.testing;

import java.io.IOException;
import java.net.URI;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.Map;

import io.portfoliolens.http.HttpGet;

/**
 * Invented Portfolio Performance answers for the performance section: trades, performance and instrument
 * performance for five available periods, and a benchmark price series. Amounts, names and dates are invented.
 */
public final class SyntheticPerformance
{
    public static final LocalDate VALUATION = LocalDate.of(2026, 7, 20);
    public static final LocalDate FIRST_TRADE = LocalDate.of(2023, 3, 6);
    private static final String FILE = "/v1/files/" + FakePpServer.FILE_ID;

    /**
     * Opening date and the scale of the figures for each available period: year to date, 1 year, 2 years, 3 years,
     * since first trade. 5 and 10 years would start before the first trade and are not available.
     */
    private static final String[] OPENINGS = { "2025-12-31", "2025-07-20", "2024-07-20", "2023-07-20", "2023-03-05" };
    private static final double[] SCALES = { 0.4, 1.0, 1.6, 2.2, 2.6 };

    private SyntheticPerformance()
    {
    }

    private static String uuid(int i)
    {
        // the first four are the instruments of the standard synthetic file, so they have a kind
        return i <= 4 ? String.format(Locale.ROOT, "00000000-0000-4000-8000-%012d", i)
                        : String.format(Locale.ROOT, "00000000-0000-4000-8100-%012d", i);
    }

    private static String name(int i)
    {
        return switch (i)
        {
            case 1 -> "Synthetic World Equity ETF";
            case 2 -> "Synthetic US Share";
            case 3 -> "Synthetic German Share";
            case 4 -> "Synthetic All-World ETF";
            default -> "Synthetic Holding " + i;
        };
    }

    private static String amount(double value)
    {
        return String.format(Locale.ROOT, "{\"value\":%.2f,\"currency\":\"EUR\"}", value);
    }

    private static double round(double value)
    {
        return Math.round(value * 100.0) / 100.0;
    }

    private static boolean sold(int i)
    {
        return i % 6 == 0;
    }

    private static boolean recent(int i)
    {
        return i % 10 == 5;
    }

    /** Instrument 2 has a trade warning and no trades. */
    private static boolean warned(int i)
    {
        return i == 2;
    }

    /** Registers the answers of every period for {@code n} instruments. */
    public static void serve(FakePpServer pp, int n)
    {
        serve(pp, n, false);
    }

    /**
     * Registers the answers of every period for {@code n} instruments. With {@code losingLots}, every fifth
     * instrument has an open lot 10 % to 28 % below its entry value, and every tenth a second such lot.
     */
    public static void serve(FakePpServer pp, int n, boolean losingLots)
    {
        serve(pp, n, losingLots, VALUATION);
    }

    /**
     * As above, for periods that close on {@code closing}, the comparison date when the benchmark prices end before
     * the valuation date (change comparison-date).
     */
    public static void serve(FakePpServer pp, int n, boolean losingLots, LocalDate closing)
    {
        pp.answerPath(FILE + "/trades", 200, trades(n, losingLots));
        var openings = new String[] { OPENINGS[0], closing.minusYears(1).toString(), closing.minusYears(2).toString(),
                        closing.minusYears(3).toString(), OPENINGS[4] };
        for (int p = 0; p < OPENINGS.length; p++)
        {
            var query = "?openingDate=" + openings[p] + "&closingDate=" + closing;
            pp.answer(FILE + "/performance" + query + "&reportingCurrency=EUR&costMethod=fifo", 200,
                            performance(n, openings[p], SCALES[p]));
            pp.answer(FILE + "/performance/instruments" + query + "&reportingCurrency=EUR&costMethod=fifo"
                            + "&taxesAndFees=excluded&metrics=valuation,gains,income,expenses,moneyWeighted,"
                            + "timeWeighted,risk", 200, instruments(n, openings[p], SCALES[p]));
        }
        serveStretches(pp, n, closing, openings);
        // a file whose first trade is on 2024-03-06 opens its since-first-trade period here
        var late = "?openingDate=2024-03-05&closingDate=" + closing;
        pp.answer(FILE + "/performance" + late + "&reportingCurrency=EUR&costMethod=fifo", 200,
                        performance(n, "2024-03-05", 1.8));
        pp.answer(FILE + "/performance/instruments" + late + "&reportingCurrency=EUR&costMethod=fifo"
                        + "&taxesAndFees=excluded&metrics=valuation,gains,income,expenses,moneyWeighted,"
                        + "timeWeighted,risk", 200, instruments(n, "2024-03-05", 1.8));
    }

    /**
     * Registers the answers of every stretch of the periods opening on {@code openings} (change
     * add-new-page-drove-view): quarters or calendar years, with figures scaled by the stretch's length, larger in odd
     * years, so the gap changes from stretch to stretch.
     */
    private static void serveStretches(FakePpServer pp, int n, LocalDate closing, String... openings)
    {
        var served = new java.util.HashSet<String>();
        // a stretch that is a whole period keeps the period's answer
        for (var opening : openings)
            served.add("?openingDate=" + opening + "&closingDate=" + closing);
        for (var opening : openings)
            for (var w : io.portfoliolens.core.Stretches.of(LocalDate.parse(opening), closing))
            {
                var query = "?openingDate=" + w.opening() + "&closingDate=" + w.closing();
                if (!served.add(query))
                    continue;
                double days = java.time.temporal.ChronoUnit.DAYS.between(w.opening(), w.closing());
                double scale = round(days / 365.0 * (w.closing().getYear() % 2 == 1 ? 1.4 : 0.5));
                pp.answer(FILE + "/performance" + query + "&reportingCurrency=EUR&costMethod=fifo", 200,
                                performance(n, w.opening().toString(), scale));
                pp.answer(FILE + "/performance/instruments" + query + "&reportingCurrency=EUR&costMethod=fifo"
                                + "&taxesAndFees=excluded&metrics=valuation,gains,income,expenses,moneyWeighted,"
                                + "timeWeighted,risk", 200, instruments(n, w.opening().toString(), scale));
            }
    }

    /**
     * Registers the answers of a compared window opening on {@code opening} and closing on the valuation date (change
     * comparison-start).
     */
    public static void serveWindow(FakePpServer pp, int n, LocalDate opening)
    {
        var query = "?openingDate=" + opening + "&closingDate=" + VALUATION;
        pp.answer(FILE + "/performance" + query + "&reportingCurrency=EUR&costMethod=fifo", 200,
                        performance(n, opening.toString(), 2.0));
        pp.answer(FILE + "/performance/instruments" + query + "&reportingCurrency=EUR&costMethod=fifo"
                        + "&taxesAndFees=excluded&metrics=valuation,gains,income,expenses,moneyWeighted,"
                        + "timeWeighted,risk", 200, instruments(n, opening.toString(), 2.0));
    }

    public static String trades(int n)
    {
        return trades(n, false);
    }

    /** An open lot of instrument {@code i} far enough below its entry value to fire the lot-at-loss rule. */
    private static boolean losing(int i)
    {
        return i % 5 == 1 && !sold(i) && !recent(i);
    }

    public static String trades(int n, boolean losingLots)
    {
        var out = new StringBuilder("{\"reportingCurrency\":\"EUR\",\"valuationDate\":\"" + VALUATION
                        + "\",\"grouping\":\"per-lot\",\"warnings\":[{\"instrument\":{\"uuid\":\"" + uuid(2)
                        + "\",\"name\":\"" + name(2) + "\",\"currencyCode\":null},\"code\":\"c\",\"message\":\"x\"}],"
                        + "\"items\":[");
        boolean first = true;
        for (int i = 1; i <= n; i++)
        {
            if (warned(i))
                continue;
            var start = i == 1 ? FIRST_TRADE : recent(i) ? VALUATION.minusDays(12) : LocalDate.of(2023, 4, 3).plusDays(i * 3L);
            double entry = 800 + 40 * (i % 13);
            double current = losingLots && losing(i) ? entry * (0.9 - (i % 7) * 0.03)
                            : entry * (1 + ((i * 7) % 23 - 8) / 100.0);
            var end = sold(i) ? VALUATION.minusDays(60).toString() + "T00:00:00" : null;
            if (!first)
                out.append(',');
            first = false;
            out.append(String.format(Locale.ROOT,
                            "{\"status\":\"%s\",\"direction\":\"long\",\"instrument\":{\"uuid\":\"%s\",\"name\":\"%s\","
                                            + "\"currencyCode\":\"EUR\"},\"start\":\"%sT00:00:00\",\"end\":%s,\"shares\":%d,"
                                            + "\"entryValue\":%s,\"exitValue\":%s,\"profitLoss\":%s,"
                                            + "\"holdingPeriodDays\":%d,\"irr\":0.05,\"return\":%.4f}",
                            sold(i) ? "closed" : "open", uuid(i), name(i), start, end == null ? "null" : "\"" + end + "\"",
                            10 + i % 13, amount(entry), amount(current), amount(current - entry),
                            java.time.temporal.ChronoUnit.DAYS.between(start, VALUATION), current / entry - 1));
            if (losingLots && losing(i) && i % 10 == 1)
            {
                var later = start.plusDays(200);
                double second = entry * 1.1;
                double now = second * 0.85;
                out.append(String.format(Locale.ROOT,
                                ",{\"status\":\"open\",\"direction\":\"long\",\"instrument\":{\"uuid\":\"%s\","
                                                + "\"name\":\"%s\",\"currencyCode\":\"EUR\"},\"start\":\"%sT00:00:00\","
                                                + "\"end\":null,\"shares\":%d,\"entryValue\":%s,\"exitValue\":%s,"
                                                + "\"profitLoss\":%s,\"holdingPeriodDays\":%d,\"irr\":-0.05,"
                                                + "\"return\":%.4f}",
                                uuid(i), name(i), later, 5 + i % 7, amount(second), amount(now), amount(now - second),
                                java.time.temporal.ChronoUnit.DAYS.between(later, VALUATION), now / second - 1));
            }
        }
        return out.append("]}").toString();
    }

    private static String performance(int n, String opening, double scale)
    {
        double open = 0, unrealized = 0, realized = 0, income = 0, fees = 0, taxes = 0;
        for (int i = 1; i <= n; i++)
        {
            var d = figures(i, scale);
            open += d[0];
            unrealized += d[1];
            realized += d[2];
            income += d[3];
            fees += d[4];
            taxes += d[5];
        }
        double currency = round(0.5 * scale);
        double cash = 12.34;
        double deposits = round(5000 * scale);
        double change = unrealized + realized + income + cash - fees - taxes + currency;
        return String.format(Locale.ROOT,
                        "{\"openingDate\":\"%s\",\"closingDate\":\"%s\",\"reportingCurrency\":\"EUR\",\"costMethod\":\"fifo\","
                                        + "\"ttwror\":%.4f,\"irr\":%.4f,\"breakdown\":{\"openingValue\":%s,"
                                        + "\"unrealizedCapitalGains\":%s,\"realizedCapitalGains\":%s,\"income\":%s,"
                                        + "\"fees\":%s,\"taxes\":%s,\"currencyGains\":%s,\"netDeposits\":%s,"
                                        + "\"closingValue\":%s}}",
                        opening, VALUATION, 0.0537 * scale, 0.061 * scale, amount(open), amount(unrealized),
                        amount(realized), amount(income + cash), amount(-fees), amount(-taxes), amount(currency),
                        amount(deposits), amount(open + change + deposits));
    }

    /** Opening value, unrealized gains, realized gains, dividends, fees, taxes of instrument {@code i}. */
    private static double[] figures(int i, double scale)
    {
        double r = ((i * 7) % 23 - 8) / 100.0;
        double open = recent(i) ? 0 : 1000 + 150 * (i % 7);
        double base = recent(i) ? 900 : open;
        double unrealized = sold(i) ? 0 : round(base * r * scale);
        double realized = sold(i) ? round(base * r * scale) : i % 4 == 0 ? round(35.5 * scale) : 0;
        double dividends = i % 3 == 0 ? round(12.5 * scale * (1 + i % 3)) : 0;
        double fees = i % 2 == 0 ? 2.5 : 1.5;
        double taxes = i % 5 == 0 ? 3.2 : 0;
        return new double[] { open, unrealized, realized, dividends, fees, taxes };
    }

    private static String instruments(int n, String opening, double scale)
    {
        var out = new StringBuilder("{\"openingDate\":\"" + opening + "\",\"closingDate\":\"" + VALUATION
                        + "\",\"reportingCurrency\":\"EUR\",\"items\":[");
        for (int i = 1; i <= n; i++)
        {
            var d = figures(i, scale);
            double r = ((i * 7) % 23 - 8) / 100.0 * scale;
            double closing = sold(i) ? 0 : d[0] + d[1];
            double shares = sold(i) ? 0 : 10 + i % 13;
            var ttwror = i % 17 == 0 ? "null" : String.format(Locale.ROOT, "%.4f", r);
            if (i > 1)
                out.append(',');
            out.append(String.format(Locale.ROOT,
                            "{\"uuid\":\"%s\",\"name\":\"%s\",\"currencyCode\":\"EUR\","
                                            + "\"valuation\":{\"shares\":%s,\"openingValue\":%s,\"closingValue\":%s,\"periodCostBasis\":%s},"
                                            + "\"gains\":{\"realizedCapitalGains\":%s,\"realizedCurrencyComponent\":%s,"
                                            + "\"unrealizedCapitalGains\":%s,\"unrealizedCurrencyComponent\":%s},"
                                            + "\"income\":{\"dividends\":%s,\"dividendCount\":%d},"
                                            + "\"expenses\":{\"fees\":%s,\"taxes\":%s},\"moneyWeighted\":{\"irr\":null},"
                                            + "\"timeWeighted\":{\"ttwror\":%s,\"ttwrorAnnualized\":null},"
                                            + "\"risk\":{\"volatility\":%.4f,\"semiVolatility\":null,\"maxDrawdown\":%.4f,"
                                            + "\"longestDrawdownDays\":12}}",
                            uuid(i), name(i), shares, amount(d[0]), amount(closing), amount(d[0]), amount(d[2]),
                            amount(round(d[2] * 0.1)), amount(d[1]), amount(round(d[1] * 0.1)), amount(d[3]),
                            d[3] > 0 ? 2 : 0, amount(d[4]), amount(d[5]), ttwror, 0.12 + (i % 9) / 100.0,
                            0.03 + (i % 11) / 100.0));
        }
        return out.append("]}").toString();
    }

    /** Answers the benchmark profile and daily quotes of {@code isin}; every other request goes to {@code delegate}. */
    public static HttpGet withBenchmark(HttpGet delegate, String isin)
    {
        return withBenchmark(delegate, isin, VALUATION);
    }

    /** As above, with quotes up to {@code lastDay}, such as the day before the valuation date. */
    public static HttpGet withBenchmark(HttpGet delegate, String isin, LocalDate lastDay)
    {
        return withBenchmark(delegate, isin, LocalDate.of(2020, 1, 1), lastDay);
    }

    /** As above, with quotes from {@code firstDay}, such as a history that starts after the first trade. */
    public static HttpGet withBenchmark(HttpGet delegate, String isin, LocalDate firstDay, LocalDate lastDay)
    {
        return new HttpGet()
        {
            @Override
            public Response get(URI uri, Map<String, String> headers) throws IOException
            {
                var path = uri.getPath();
                if ("api.eulerpool.com".equals(uri.getHost()) && path.endsWith("/etf/profile/" + isin))
                    return new Response(200, "{\"currency\":\"EUR\",\"name\":\"Synthetic All-World Accumulating ETF\"}",
                                    Map.of());
                if ("api.eulerpool.com".equals(uri.getHost()) && path.endsWith("/etf/quotes/" + isin))
                    return new Response(200, quotes(firstDay, lastDay), Map.of());
                return delegate.get(uri, headers);
            }
        };
    }

    private static String quotes(LocalDate firstDay, LocalDate lastDay)
    {
        var out = new StringBuilder("[");
        boolean first = true;
        int day = 0;
        for (var date = firstDay; !date.isAfter(lastDay); date = date.plusDays(1), day++)
        {
            if (date.getDayOfWeek().getValue() > 5)
                continue;
            double price = 100 + day * 0.02 + 6 * Math.sin(day / 90.0);
            if (!first)
                out.append(',');
            first = false;
            out.append(String.format(Locale.ROOT, "[%d,%.2f]",
                            date.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(), price));
        }
        return out.append("]").toString();
    }
}
