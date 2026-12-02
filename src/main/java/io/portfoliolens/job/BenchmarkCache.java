package io.portfoliolens.job;

import java.io.IOException;
import java.io.StringReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeMap;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.Strictness;
import com.google.gson.stream.JsonReader;

import io.portfoliolens.core.BenchmarkPrices;

/**
 * The benchmark's daily prices and exchange rates in the cache directory: one versioned JSON file for the
 * configured ISIN and reporting currency. A file for another ISIN or currency, with an unknown version or
 * unreadable is discarded. It holds prices and dates only, no key and no portfolio data.
 */
public final class BenchmarkCache
{
    public static final String FILE = "benchmark.json";
    static final int VERSION = 1;

    /**
     * @param prices
     *            in the price currency
     * @param rates
     *            from the price currency to the reporting currency, empty when they are the same
     * @param fullFetch
     *            the day of the last request of the whole history
     * @param lastFetch
     *            the day of the last successful request
     */
    public record Data(String isin, String reportingCurrency, String priceCurrency,
                    TreeMap<LocalDate, BigDecimal> prices, TreeMap<LocalDate, BigDecimal> rates, LocalDate fullFetch,
                    LocalDate lastFetch, Optional<String> name)
    {
        public Data(String isin, String reportingCurrency, String priceCurrency, TreeMap<LocalDate, BigDecimal> prices,
                        TreeMap<LocalDate, BigDecimal> rates, LocalDate fullFetch, LocalDate lastFetch)
        {
            this(isin, reportingCurrency, priceCurrency, prices, rates, fullFetch, lastFetch, Optional.empty());
        }

        public Data
        {
            Objects.requireNonNull(isin);
            Objects.requireNonNull(reportingCurrency);
            Objects.requireNonNull(priceCurrency);
            prices = new TreeMap<>(prices);
            rates = new TreeMap<>(rates);
            Objects.requireNonNull(fullFetch);
            Objects.requireNonNull(lastFetch);
            Objects.requireNonNull(name);
        }

        public boolean converted()
        {
            return !priceCurrency.equals(reportingCurrency);
        }

        public BenchmarkPrices toPrices()
        {
            return new BenchmarkPrices(prices, priceCurrency, reportingCurrency, rates);
        }

        public Optional<LocalDate> lastPriceDate()
        {
            return prices.isEmpty() ? Optional.empty() : Optional.of(prices.lastKey());
        }
    }

    private final Path file;

    public BenchmarkCache(Path directory)
    {
        this(directory, FILE);
    }

    /** A cache in its own file, so gold and the benchmark keep their prices apart (lead-chart-and-gold, D2). */
    public BenchmarkCache(Path directory, String fileName)
    {
        this.file = directory.resolve(fileName);
    }

    /** The cached data for exactly this ISIN and reporting currency; anything else is deleted. */
    public Optional<Data> load(String isin, String reportingCurrency)
    {
        if (!Files.isRegularFile(file))
            return Optional.empty();
        try (var reader = new JsonReader(new StringReader(Files.readString(file, StandardCharsets.UTF_8))))
        {
            reader.setStrictness(Strictness.STRICT);
            var root = JsonParser.parseReader(reader).getAsJsonObject();
            if (root.get("version").getAsInt() != VERSION || !isin.equals(root.get("isin").getAsString())
                            || !reportingCurrency.equals(root.get("reportingCurrency").getAsString()))
            {
                delete();
                return Optional.empty();
            }
            var data = new Data(isin, reportingCurrency, root.get("priceCurrency").getAsString(),
                            series(root.getAsJsonArray("prices")), series(root.getAsJsonArray("rates")),
                            LocalDate.parse(root.get("fullFetch").getAsString()),
                            LocalDate.parse(root.get("lastFetch").getAsString()),
                            // optional since the benchmark name; a file of an earlier release has none
                            Optional.ofNullable(root.get("name")).filter(n -> n.isJsonPrimitive())
                                            .map(n -> n.getAsString()));
            if (data.prices().isEmpty())
                throw new IllegalArgumentException();
            return Optional.of(data);
        }
        catch (IOException | RuntimeException e)
        {
            delete();
            return Optional.empty();
        }
    }

    /** The newest cached price day of this ISIN and currency, for the input fingerprint. */
    public Optional<LocalDate> latestDay(String isin, String reportingCurrency)
    {
        return load(isin, reportingCurrency).flatMap(Data::lastPriceDate);
    }

    public void store(Data data) throws IOException
    {
        var root = new JsonObject();
        root.addProperty("version", VERSION);
        root.addProperty("isin", data.isin());
        root.addProperty("reportingCurrency", data.reportingCurrency());
        root.addProperty("priceCurrency", data.priceCurrency());
        root.addProperty("fullFetch", data.fullFetch().toString());
        root.addProperty("lastFetch", data.lastFetch().toString());
        data.name().ifPresent(n -> root.addProperty("name", n));
        root.add("prices", array(data.prices()));
        root.add("rates", array(data.rates()));
        AtomicFiles.write(file, root.toString().getBytes(StandardCharsets.UTF_8));
    }

    /** Deletes the cached data, for example when the local storage confirmation is off. */
    public void delete()
    {
        try
        {
            Files.deleteIfExists(file);
        }
        catch (IOException e)
        {
            // an undeletable file is read as unusable again and replaced by the next store
        }
    }

    private static JsonArray array(Map<LocalDate, BigDecimal> series)
    {
        var array = new JsonArray();
        series.forEach((date, value) -> {
            var row = new JsonArray();
            row.add(date.toString());
            row.add(value.toPlainString());
            array.add(row);
        });
        return array;
    }

    private static TreeMap<LocalDate, BigDecimal> series(JsonArray array)
    {
        var result = new TreeMap<LocalDate, BigDecimal>();
        for (var row : array)
            result.put(LocalDate.parse(row.getAsJsonArray().get(0).getAsString()),
                            new BigDecimal(row.getAsJsonArray().get(1).getAsString()));
        return result;
    }
}
