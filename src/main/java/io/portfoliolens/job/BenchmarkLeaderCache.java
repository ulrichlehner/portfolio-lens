package io.portfoliolens.job;

import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.Optional;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.Strictness;
import com.google.gson.stream.JsonReader;

import io.portfoliolens.core.RiskBudget;

/**
 * The largest constituent of the benchmark fund's composition, by ISIN, in one versioned file of the cache directory
 * (change risk-budget, design D4). Only this derived name and weight is kept, never the composition. An entry is asked
 * again at most every {@value #REFRESH_DAYS} days; an entry without a constituent records that the provider had no
 * usable composition. A file of another version or a broken file is deleted and rebuilt.
 */
public final class BenchmarkLeaderCache
{
    static final String FILE = "benchmark-leader.json";
    static final int VERSION = 1;
    static final int REFRESH_DAYS = 30;

    /** The benchmark's largest constituent, or empty when none was usable, and the day it was asked. */
    public record Entry(String isin, Optional<RiskBudget.Company> leader, LocalDate fetched)
    {
        public Entry
        {
            Objects.requireNonNull(isin);
            Objects.requireNonNull(leader);
            Objects.requireNonNull(fetched);
        }

        public boolean fresh(String benchmark, LocalDate today)
        {
            return isin.equals(benchmark) && ChronoUnit.DAYS.between(fetched, today) < REFRESH_DAYS;
        }
    }

    private final Path file;

    public BenchmarkLeaderCache(Path directory)
    {
        this.file = directory.resolve(FILE);
    }

    public Optional<Entry> load()
    {
        if (!Files.isRegularFile(file))
            return Optional.empty();
        try (var reader = new JsonReader(new StringReader(Files.readString(file, StandardCharsets.UTF_8))))
        {
            reader.setStrictness(Strictness.STRICT);
            var root = JsonParser.parseReader(reader).getAsJsonObject();
            if (root.get("version").getAsInt() != VERSION)
                throw new IllegalArgumentException("version");
            var leader = root.has("name") ? Optional.of(new RiskBudget.Company(root.get("name").getAsString(),
                            root.get("weight").getAsBigDecimal())) : Optional.<RiskBudget.Company>empty();
            return Optional.of(new Entry(root.get("isin").getAsString(), leader,
                            LocalDate.parse(root.get("fetched").getAsString())));
        }
        catch (IOException | RuntimeException e)
        {
            delete();
            return Optional.empty();
        }
    }

    public void store(Entry entry) throws IOException
    {
        var root = new JsonObject();
        root.addProperty("version", VERSION);
        root.addProperty("isin", entry.isin());
        entry.leader().ifPresent(l -> {
            root.addProperty("name", l.name());
            root.addProperty("weight", l.share());
        });
        root.addProperty("fetched", entry.fetched().toString());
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
