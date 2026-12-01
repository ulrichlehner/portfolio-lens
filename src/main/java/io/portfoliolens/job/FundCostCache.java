package io.portfoliolens.job;

import java.io.IOException;
import java.io.StringReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.Strictness;
import com.google.gson.stream.JsonReader;

/**
 * The running costs (TER) of funds and of the benchmark from the provider's fund profile, by ISIN, in one versioned
 * file of the cache directory (change strategy-check, spec "Fund running costs"). An entry is asked again at most every
 * {@value #REFRESH_DAYS} days; an entry without a TER records that the provider gave none. A file of another version
 * or a broken file is deleted and rebuilt.
 */
public final class FundCostCache
{
    static final String FILE = "fund-costs.json";
    static final int VERSION = 1;
    static final int REFRESH_DAYS = 30;

    /** A TER as a fraction, or empty when the provider gave none, and the day it was asked. */
    public record Entry(Optional<BigDecimal> ter, LocalDate fetched)
    {
        public Entry
        {
            Objects.requireNonNull(ter);
            Objects.requireNonNull(fetched);
        }

        public boolean fresh(LocalDate today)
        {
            return ChronoUnit.DAYS.between(fetched, today) < REFRESH_DAYS;
        }
    }

    private final Path file;

    public FundCostCache(Path directory)
    {
        this.file = directory.resolve(FILE);
    }

    public Map<String, Entry> load()
    {
        var out = new HashMap<String, Entry>();
        if (!Files.isRegularFile(file))
            return out;
        try (var reader = new JsonReader(new StringReader(Files.readString(file, StandardCharsets.UTF_8))))
        {
            reader.setStrictness(Strictness.STRICT);
            var root = JsonParser.parseReader(reader).getAsJsonObject();
            if (root.get("version").getAsInt() != VERSION)
                throw new IllegalArgumentException("version");
            for (var e : root.getAsJsonObject("funds").entrySet())
            {
                var o = e.getValue().getAsJsonObject();
                var ter = o.has("ter") && !o.get("ter").isJsonNull() ? Optional.of(o.get("ter").getAsBigDecimal())
                                : Optional.<BigDecimal>empty();
                out.put(e.getKey(), new Entry(ter, LocalDate.parse(o.get("fetched").getAsString())));
            }
            return out;
        }
        catch (IOException | RuntimeException e)
        {
            delete();
            return new HashMap<>();
        }
    }

    public void store(Map<String, Entry> entries) throws IOException
    {
        var root = new JsonObject();
        root.addProperty("version", VERSION);
        var funds = new JsonObject();
        entries.forEach((isin, entry) -> {
            var o = new JsonObject();
            entry.ter().ifPresent(t -> o.addProperty("ter", t));
            o.addProperty("fetched", entry.fetched().toString());
            funds.add(isin, o);
        });
        root.add("funds", funds);
        AtomicFiles.write(file, root.toString().getBytes(StandardCharsets.UTF_8));
    }

    public void delete()
    {
        try
        {
            Files.deleteIfExists(file);
        }
        catch (IOException e)
        {
            // the next store replaces it
        }
    }
}
