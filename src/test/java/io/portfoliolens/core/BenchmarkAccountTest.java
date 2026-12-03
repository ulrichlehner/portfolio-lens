package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import io.portfoliolens.core.BenchmarkAccount.Flow;

/** The account scenarios of the trade-mirror change on invented prices and amounts. */
public class BenchmarkAccountTest
{
    private static final LocalDate D1 = LocalDate.of(2025, 3, 3);
    private static final LocalDate D2 = LocalDate.of(2025, 9, 1);
    private static final LocalDate D3 = LocalDate.of(2026, 3, 2);

    private static BigDecimal d(String value)
    {
        return new BigDecimal(value);
    }

    private static void assertNumber(String expected, BigDecimal actual)
    {
        assertEquals(0, d(expected).compareTo(actual.setScale(2, RoundingMode.HALF_UP)), actual.toPlainString());
    }

    private static BenchmarkPrices prices(Map<LocalDate, BigDecimal> prices)
    {
        return new BenchmarkPrices(prices, "EUR", "EUR", Map.of());
    }

    @Test
    public void testSaleReinvested()
    {
        // spec "Sale reinvested": 10,000 in at 100, out 15,000 and in 15,000 at 120, closing at 132
        var prices = prices(Map.of(D1, d("100"), D2, d("120"), D3, d("132")));
        var flows = List.of(new Flow(D1, d("10000")), new Flow(D2, d("-15000")), new Flow(D2, d("15000")));
        var account = BenchmarkAccount.of(D1.minusDays(1), D3, flows, prices).orElseThrow();
        assertNumber("13200", account.closingValue());
        assertNumber("3200", account.earnings());
        // the portfolio ends with the fund worth 15,000 and took out 15,000 for 25,000 put in: 5,000 earned
        assertNumber("1800", d("5000").subtract(account.earnings()));
    }

    @Test
    public void testHoldingTheBenchmarkFundComparesEven()
    {
        // spec "Holding the benchmark fund": 100 shares bought at the close of the purchase day, valued at the close
        var prices = prices(Map.of(D1.minusDays(1), d("99"), D1, d("100"), D3, d("120")));
        var account = BenchmarkAccount.of(D1.minusDays(1), D3, List.of(new Flow(D1, d("10000"))), prices).orElseThrow();
        var portfolioEarnings = d("12000").subtract(d("10000"));
        assertNumber("0", portfolioEarnings.subtract(account.earnings()));
    }

    @Test
    public void testSaleAboveTheAccount()
    {
        // spec "Sale above the account": 1,000 in at 100, 3,000 out at 100, closing at 110
        var prices = prices(Map.of(D1, d("100"), D2, d("100"), D3, d("110")));
        var flows = List.of(new Flow(D1, d("1000")), new Flow(D2, d("-3000")));
        var account = BenchmarkAccount.of(D1.minusDays(1), D3, flows, prices).orElseThrow();
        assertNumber("-2200", account.closingValue());
        assertNumber("-200", account.earnings());
        assertNumber("2200", d("2000").subtract(account.earnings()));
    }

    @Test
    public void testAverageCapital()
    {
        // spec "Average capital": 10,000 at the opening of a 366-day year and 10,000 in its exact middle
        var opening = LocalDate.of(2024, 1, 1);
        var middle = LocalDate.of(2024, 7, 2);
        var closing = LocalDate.of(2025, 1, 1);
        var prices = prices(Map.of(opening, d("100"), middle, d("100"), closing, d("100")));
        var flows = List.of(new Flow(opening, d("10000")), new Flow(middle, d("10000")));
        var account = BenchmarkAccount.of(opening, closing, flows, prices).orElseThrow();
        assertNumber("15000", account.averageCapital());
        assertNumber("10.00", d("1500").divide(account.averageCapital(), java.math.MathContext.DECIMAL64).movePointRight(2));
    }

    @Test
    public void testDividendTakenOut()
    {
        // spec "Dividend taken out": 10,000 in at 100, 200 out at 110, closing at 121
        var prices = prices(Map.of(D1, d("100"), D2, d("110"), D3, d("121")));
        var flows = List.of(new Flow(D1, d("10000")), new Flow(D2, d("-200")));
        var account = BenchmarkAccount.of(D1.minusDays(1), D3, flows, prices).orElseThrow();
        assertNumber("2080", account.earnings());
        // the portfolio: worth 10,500 with 200 paid out on 10,000 put in
        assertNumber("-1380", d("700").subtract(account.earnings()));
    }

    @Test
    public void testFlowWithoutPriceLeavesTheAccountUndefined()
    {
        var prices = prices(Map.of(D2, d("100"), D3, d("110")));
        assertTrue(BenchmarkAccount.of(D1.minusDays(1), D3, List.of(new Flow(D1, d("1000"))), prices).isEmpty());
        // no flows: an empty account, still defined
        assertNumber("0", BenchmarkAccount.of(D1, D3, List.of(), prices).orElseThrow().earnings());
    }

    @Test
    public void testAccountsAdd()
    {
        // the account is linear in its flows: the sum of two accounts equals one account of all flows
        var prices = prices(Map.of(D1, d("100"), D2, d("120"), D3, d("132")));
        var a = BenchmarkAccount.of(D1.minusDays(1), D3, List.of(new Flow(D1, d("10000")), new Flow(D2, d("-15000"))),
                        prices).orElseThrow();
        var b = BenchmarkAccount.of(D1.minusDays(1), D3, List.of(new Flow(D2, d("15000"))), prices).orElseThrow();
        assertNumber("3200", a.plus(b).earnings());
    }
}
