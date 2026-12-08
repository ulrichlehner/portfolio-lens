package io.portfoliolens.data;

import java.io.IOException;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Currency;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalDouble;
import java.util.OptionalInt;
import java.util.OptionalLong;

import com.google.gson.ExclusionStrategy;
import com.google.gson.FieldAttributes;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.google.gson.JsonSerializer;
import com.google.gson.ToNumberPolicy;

import io.portfoliolens.core.FundOverlap;
import io.portfoliolens.core.HeldInstrument;
import io.portfoliolens.core.Money;
import io.portfoliolens.page.FundRows;
import io.portfoliolens.page.LookThroughDataStatus;
import io.portfoliolens.page.LookThroughGrouping.Grouping;
import io.portfoliolens.page.LookThroughViewPresenter;
import io.portfoliolens.page.PageFacts;
import io.portfoliolens.page.PageInput;
import io.portfoliolens.page.PerformanceInput;

/**
 * Writes the page data: every fact the page is built from, as JSON next to the page (change add-page-data-contract).
 * It is a faithful serialization of {@link PageInput}, so the page and the page data come from the same inputs.
 */
public final class PageData
{
    /** The file name next to {@code index.html}. */
    public static final String FILE = "lens-data.json";

    /** Version of the page data's shape; the major part changes when a field is removed or changes its meaning. */
    public static final String SCHEMA_VERSION = "1.4.0";

    private static final Gson GSON = new GsonBuilder() //
                    .disableHtmlEscaping() //
                    .serializeNulls() //
                    .setNumberToNumberStrategy(ToNumberPolicy.BIG_DECIMAL) //
                    .registerTypeHierarchyAdapter(Optional.class, (JsonSerializer<Optional<?>>) (value, type, context) -> value
                                    .<JsonElement>map(v -> context.serialize(v, inner(type))).orElse(JsonNull.INSTANCE))
                    .registerTypeAdapter(OptionalDouble.class, (JsonSerializer<OptionalDouble>) (value, type,
                                    context) -> value.isPresent() ? new JsonPrimitive(value.getAsDouble()) : JsonNull.INSTANCE)
                    .registerTypeAdapter(OptionalInt.class, (JsonSerializer<OptionalInt>) (value, type,
                                    context) -> value.isPresent() ? new JsonPrimitive(value.getAsInt()) : JsonNull.INSTANCE)
                    .registerTypeAdapter(OptionalLong.class, (JsonSerializer<OptionalLong>) (value, type,
                                    context) -> value.isPresent() ? new JsonPrimitive(value.getAsLong()) : JsonNull.INSTANCE)
                    .registerTypeAdapter(Instant.class, string())
                    .registerTypeAdapter(LocalDate.class, string())
                    .registerTypeAdapter(YearMonth.class, string())
                    .registerTypeAdapter(Duration.class, string())
                    .registerTypeHierarchyAdapter(ZoneId.class, string())
                    .registerTypeAdapter(Money.class, (JsonSerializer<Money>) (value, type, context) -> {
                        var money = new JsonObject();
                        money.addProperty("currency", value.currencyCode());
                        money.add("amount", new JsonPrimitive(major(BigDecimal.valueOf(value.amount()), value.currencyCode())));
                        return money;
                    })
                    .registerTypeAdapter(Currency.class, (JsonSerializer<Currency>) (value, type,
                                    context) -> new JsonPrimitive(value.getCurrencyCode()))
                    .registerTypeAdapter(BigDecimal.class, (JsonSerializer<BigDecimal>) (value, type,
                                    context) -> new JsonPrimitive(value.stripTrailingZeros().scale() < 0
                                                    ? value.setScale(0) : value.stripTrailingZeros()))
                    .registerTypeHierarchyAdapter(Path.class, (JsonSerializer<Path>) (value, type,
                                    context) -> JsonNull.INSTANCE)
                    .registerTypeAdapter(LookThroughViewPresenter.RowKey.class, (JsonSerializer<LookThroughViewPresenter.RowKey>) (
                                    value, type, context) -> new JsonPrimitive(key(value)))
                    .registerTypeHierarchyAdapter(Record.class, (JsonSerializer<Record>) PageData::record)
                    // a set has no order of its own: its items in the order of their JSON text, so equal data is equal text
                    .registerTypeHierarchyAdapter(java.util.Set.class, (JsonSerializer<java.util.Set<?>>) (value, type, context) -> {
                        var items = new java.util.ArrayList<JsonElement>();
                        for (var item : value)
                            items.add(context.serialize(item));
                        items.sort(java.util.Comparator.comparing(JsonElement::toString));
                        var array = new JsonArray();
                        items.forEach(array::add);
                        return array;
                    })
                    .setExclusionStrategies(new WordingExclusion()) //
                    .create();

    /** The page's tooltips name up to this many shared companies of a pair of funds. */
    private static final int SHARED_COMPANIES = 5;

    /**
     * Leaves out the page's wording: fields that hold sentences, tooltips or formatted numbers. The page data holds facts,
     * a page words them.
     */
    private static final class WordingExclusion implements ExclusionStrategy
    {
        @Override
        public boolean shouldSkipField(FieldAttributes field)
        {
            return wording(field.getName());
        }

        @Override
        public boolean shouldSkipClass(Class<?> type)
        {
            return false;
        }
    }

    private PageData()
    {
    }

    /** An amount in minor units (cents) in major units (euros), as the page shows it. */
    private static BigDecimal major(BigDecimal minor, String currencyCode)
    {
        int digits;
        try
        {
            digits = Math.max(0, Currency.getInstance(currencyCode).getDefaultFractionDigits());
        }
        catch (IllegalArgumentException e)
        {
            digits = 2;
        }
        return minor.movePointLeft(digits);
    }

    /** Look-through amounts are kept in minor units; the page data has every amount in major units. */
    private static void toMajor(JsonElement element, String currencyCode)
    {
        if (element.isJsonArray())
            for (var item : element.getAsJsonArray())
                toMajor(item, currencyCode);
        else if (element.isJsonObject())
            for (var entry : element.getAsJsonObject().entrySet())
            {
                var value = entry.getValue();
                if (AMOUNTS.contains(entry.getKey()) && value.isJsonPrimitive() && value.getAsJsonPrimitive().isNumber())
                    entry.setValue(new JsonPrimitive(major(value.getAsBigDecimal(), currencyCode)));
                else
                    toMajor(value, currencyCode);
            }
    }

    private static final java.util.Set<String> AMOUNTS = java.util.Set.of("direct", "indirect", "total", "value");

    private static final java.util.Set<Class<?>> FIGURES = java.util.Set.of(BigDecimal.class, int.class, long.class,
                    double.class, Integer.class, Long.class, Double.class);

    /**
     * A record of the page model: its components, plus the figures it derives without arguments, such as a gain or a
     * difference, since the page shows those too. Wording is left out.
     */
    private static JsonElement record(Record value, Type type, com.google.gson.JsonSerializationContext context)
    {
        var json = new JsonObject();
        var names = new java.util.HashSet<String>();
        for (var component : value.getClass().getRecordComponents())
        {
            names.add(component.getName());
            if (wording(component.getName()))
                continue;
            try
            {
                var accessor = component.getAccessor();
                accessor.setAccessible(true);
                var item = accessor.invoke(value);
                // a sealed interface, such as the subject of a signal: its record by its own type, named
                if (item instanceof Record record && component.getType().isInterface())
                {
                    var element = context.serialize(record, record.getClass());
                    if (element.isJsonObject())
                        element.getAsJsonObject().addProperty("type", record.getClass().getSimpleName());
                    json.add(component.getName(), element);
                }
                else
                    json.add(component.getName(), context.serialize(item, component.getGenericType()));
            }
            catch (ReflectiveOperationException e)
            {
                throw new IllegalStateException("cannot read " + component, e);
            }
        }
        if (!value.getClass().getName().startsWith("io.portfoliolens."))
            return json;
        var derived = java.util.Arrays.stream(value.getClass().getDeclaredMethods())
                        .filter(m -> m.getParameterCount() == 0 && !java.lang.reflect.Modifier.isStatic(m.getModifiers())
                                        && !m.isSynthetic() && !names.contains(m.getName()) && !wording(m.getName())
                                        && (FIGURES.contains(m.getReturnType()) || figureOption(m.getGenericReturnType())))
                        .sorted(java.util.Comparator.comparing(java.lang.reflect.Method::getName)).toList();
        for (var method : derived)
        {
            try
            {
                method.setAccessible(true);
                json.add(method.getName(), context.serialize(method.invoke(value), method.getGenericReturnType()));
            }
            catch (ReflectiveOperationException | RuntimeException e)
            {
                // a figure that does not exist for this value, such as a return on no capital
            }
        }
        return json;
    }

    private static boolean figureOption(Type type)
    {
        return type instanceof ParameterizedType p && p.getRawType() == Optional.class
                        && p.getActualTypeArguments()[0] == BigDecimal.class;
    }

    private static boolean wording(String name)
    {
        return name.endsWith("Text") || name.endsWith("Notice") || name.equals("decomposedShares") || name.equals("tooltip")
                        || name.equals("text") || name.equals("note") || name.equals("html") || name.equals("hashCode");
    }

    /** A row's key as one string, such as {@code COMPANY|ISIN:XS0000000038}. */
    private static String key(LookThroughViewPresenter.RowKey key)
    {
        var parts = new java.util.ArrayList<String>();
        for (var part : key.parts())
            parts.add(part instanceof io.portfoliolens.core.InstrumentEvidence.Identifier id ? id.namespace() + ":" + id.value()
                            : String.valueOf(part));
        return String.join("|", parts);
    }

    private static <T> JsonSerializer<T> string()
    {
        return (value, type, context) -> new JsonPrimitive(value.toString());
    }

    private static Type inner(Type type)
    {
        return type instanceof ParameterizedType parameterized ? parameterized.getActualTypeArguments()[0] : Object.class;
    }

    /** The page data of one page, as a JSON tree. */
    public static JsonObject of(PageInput input)
    {
        var root = new JsonObject();
        root.addProperty("schemaVersion", SCHEMA_VERSION);
        root.addProperty("generatedAt", input.generatedAt().toString());
        root.add("run", run(input));
        root.add("comparisons", comparisons(input.performance()));
        root.add("performance", tree(input.performance()));
        root.add("periods", tree(PageFacts.periods(input)));
        var company = new LookThroughViewPresenter().present(input.result(), Grouping.COMPANY, input.attributes());
        root.add("lookThrough", lookThrough(input));
        root.add("funds", funds(input, company));
        root.add("overlap", overlap(input.overlap(), company.currencyCode()));
        root.add("signals", tree(input.signals()));
        root.addProperty("signalCount", input.signals().signals().size());
        root.add("strategy", tree(input.strategy()));
        root.add("riskLimits", tree(input.limits()));
        root.add("benchmarkLeader", tree(input.benchmarkLeader()));
        root.add("benchmarkMix", benchmarkMix(input));
        root.add("dataStatus", tree(input.dataStatus()));
        return root;
    }

    /**
     * Each held company's weight in the benchmark, as {@code benchmarkShare} on its company row: zero when the benchmark
     * does not hold it, {@code null} on every row without a benchmark look-through (change add-new-page-own-view, D1).
     * Only held companies get a weight, so the benchmark's constituents never reach the page data.
     */
    private static void benchmarkShares(PageInput input, JsonObject company)
    {
        Map<String, JsonElement> weights = new java.util.HashMap<>();
        input.benchmark().ifPresent(benchmark -> {
            for (var row : new LookThroughViewPresenter().present(benchmark, Grouping.COMPANY, input.attributes()).rows())
                if (row instanceof LookThroughViewPresenter.CompanyRow c)
                    weights.put(tree(c.key()).toString(), tree(c.share().orElse(BigDecimal.ZERO)));
        });
        for (var element : company.getAsJsonArray("rows"))
        {
            var row = element.getAsJsonObject();
            if (row.has("category"))
                continue;
            if (input.benchmark().isEmpty())
                row.add("benchmarkShare", com.google.gson.JsonNull.INSTANCE);
            else
                row.add("benchmarkShare", weights.getOrDefault(row.get("key").toString(), new com.google.gson.JsonPrimitive(0)));
        }
    }

    /**
     * The benchmark's split by line of business and by country, over the constituents whose attributes Lens knows, with
     * that known share; {@code null} without a benchmark look-through. Aggregates only, never a constituent.
     */
    private static JsonElement benchmarkMix(PageInput input)
    {
        if (input.benchmark().isEmpty())
            return com.google.gson.JsonNull.INSTANCE;
        var presenter = new LookThroughViewPresenter();
        var mix = new JsonObject();
        var known = BigDecimal.ZERO;
        for (var grouping : List.of(Grouping.SECTOR, Grouping.COUNTRY))
        {
            var groups = new JsonArray();
            var sum = BigDecimal.ZERO;
            for (var row : presenter.present(input.benchmark().get(), grouping, input.attributes()).rows())
                if (row instanceof LookThroughViewPresenter.GroupRow g && g.groupKind() == LookThroughViewPresenter.GroupKind.REGULAR)
                {
                    var group = new JsonObject();
                    group.add("key", tree(g.key()));
                    group.addProperty("label", g.label());
                    var share = g.share().orElse(BigDecimal.ZERO);
                    group.add("share", tree(share));
                    groups.add(group);
                    sum = sum.add(share);
                }
            mix.add(grouping.name(), groups);
            if (grouping == Grouping.SECTOR)
                known = sum;
        }
        mix.add("known", tree(known));
        return mix;
    }

    private static JsonObject run(PageInput input)
    {
        var run = new JsonObject();
        run.addProperty("version", input.version());
        run.addProperty("zone", input.zone().getId());
        run.addProperty("file", input.fileLabel());
        run.addProperty("providerData", input.provider().name());
        run.add("banner", tree(input.banner()));
        run.add("accountCash", tree(input.accountCash()));
        run.add("unsupportedHoldingTypes", tree(input.unsupportedHoldingTypes()));
        run.addProperty("pendingLookups", input.pendingLookups());
        // how many companies with an ISIN have company data, and why the rest is missing
        run.add("companyData", tree(input.attributes().progress()));
        run.add("nextAttempt", tree(input.nextAttempt()));
        run.add("budget", tree(input.budget()));
        return run;
    }

    /** The benchmark and gold by role, ISIN and name, so that a page never has to show a bare role. */
    private static JsonArray comparisons(PerformanceInput performance)
    {
        var list = new JsonArray();
        performance.benchmarkId().ifPresent(id -> {
            var benchmark = new JsonObject();
            benchmark.addProperty("role", "benchmark");
            benchmark.addProperty("isin", id);
            benchmark.add("name", tree(performance.benchmarkName()));
            benchmark.addProperty("returnKind", "price");
            benchmark.addProperty("state", performance.benchmarkState().name());
            benchmark.add("lastPriceDate", tree(performance.benchmarkLastPriceDate()));
            list.add(benchmark);
        });
        performance.gold().ifPresent(g -> {
            var gold = new JsonObject();
            gold.addProperty("role", "gold");
            gold.addProperty("isin", g.id());
            gold.add("name", tree(g.name()));
            gold.addProperty("returnKind", "price");
            gold.addProperty("state", g.state().name());
            gold.add("lastPriceDate", tree(g.lastPriceDate()));
            list.add(gold);
        });
        return list;
    }

    /** The look-through rows of every grouping, from the same presenter the page uses. */
    private static JsonObject lookThrough(PageInput input)
    {
        var presenter = new LookThroughViewPresenter();
        var json = new JsonObject();
        for (var grouping : Grouping.values())
        {
            var presented = presenter.present(input.result(), grouping, input.attributes());
            var model = tree(presented).getAsJsonObject();
            toMajor(model.get("rows"), presented.currencyCode());
            toMajor(model.get("summary"), presented.currencyCode());
            toMajor(model.get("coverage"), presented.currencyCode());
            for (var row : model.getAsJsonArray("rows"))
                compact(row.getAsJsonObject(), grouping != Grouping.COMPANY);
            if (grouping == Grouping.COMPANY)
                benchmarkShares(input, model);
            json.add(grouping.name(), model);
        }
        return json;
    }

    /** Funds with usable compositions and the overlap of every pair, with the shared companies the page names. */
    /**
     * The held funds as the page's fund table lists them, largest first: value, share of the portfolio, companies
     * reached and the looked-through fraction of the fund.
     */
    private static JsonArray funds(PageInput input, LookThroughViewPresenter.Model company)
    {
        var statuses = LookThroughDataStatus.listed(input.dataStatus(), company.directlyClassified());
        var fractions = LookThroughViewPresenter.decomposedFractions(input.result());
        var denominator = company.denominator().map(money -> BigDecimal.valueOf(money.getAmount()))
                        .filter(amount -> amount.signum() > 0);
        var list = new JsonArray();
        for (var row : FundRows.funds(input.result(), company, statuses))
        {
            var identifiers = row.status().reference().fund().identifiers();
            var value = row.value().orElseThrow();
            var item = new JsonObject();
            item.addProperty("name", row.status().fundLabel());
            item.add("identifiers", tree(identifiers));
            item.addProperty("value", major(value, company.currencyCode()));
            item.add("share", tree(denominator.map(amount -> value.divide(amount, 6, java.math.RoundingMode.HALF_UP))));
            item.add("companies", row.status().usableData() ? new JsonPrimitive(row.companies()) : JsonNull.INSTANCE);
            item.add("lookedThrough", row.status().usableData() ? tree(Optional.ofNullable(fractions.get(identifiers)))
                            : JsonNull.INSTANCE);
            list.add(item);
        }
        return list;
    }

    private static JsonObject overlap(FundOverlap overlap, String currencyCode)
    {
        var json = new JsonObject();
        var funds = new JsonArray();
        for (var fund : overlap.funds())
        {
            var item = new JsonObject();
            item.addProperty("name", fund.name());
            item.add("identifiers", tree(fund.security().identifiers()));
            item.addProperty("value", major(fund.value(), currencyCode));
            funds.add(item);
        }
        json.add("funds", funds);
        json.add("excluded", tree(overlap.excluded().stream().map(HeldInstrument::name).toList()));
        var pairs = new JsonArray();
        for (int i = 0; i < overlap.funds().size(); i++)
            for (int j = i + 1; j < overlap.funds().size(); j++)
            {
                var pair = overlap.pair(i, j);
                if (pair == null)
                    continue;
                var item = new JsonObject();
                item.addProperty("first", i);
                item.addProperty("second", j);
                item.add("overlap", tree(pair.overlap()));
                item.addProperty("sharedCount", pair.sharedCount());
                item.add("topShared", tree(pair.shared().stream().limit(SHARED_COMPANIES).toList()));
                pairs.add(item);
            }
        json.add("pairs", pairs);
        return json;
    }

    /**
     * Keeps a row's facts once: a contribution names its source, not the company again, and a group lists its
     * companies by key with their part in the group; the company grouping holds their names and sources.
     */
    private static void compact(JsonObject row, boolean companiesByKey)
    {
        if (row.has("contributions"))
            for (var contribution : row.getAsJsonArray("contributions"))
            {
                contribution.getAsJsonObject().remove("key");
                contribution.getAsJsonObject().remove("label");
                var item = contribution.getAsJsonObject();
                if (item.has("path") && item.get("path").equals(item.get("origin")))
                    item.remove("path");
            }
        if (companiesByKey && row.has("companies"))
            for (var company : row.getAsJsonArray("companies"))
            {
                company.getAsJsonObject().remove("contributions");
                company.getAsJsonObject().remove("label");
            }
    }

    /** The same tree with the keys of every object in alphabetical order, so that equal data is equal text. */
    public static JsonElement sorted(JsonElement element)
    {
        if (element.isJsonArray())
        {
            var array = new JsonArray();
            for (var item : element.getAsJsonArray())
                array.add(sorted(item));
            return array;
        }
        if (element.isJsonObject())
        {
            var object = new JsonObject();
            element.getAsJsonObject().entrySet().stream().sorted(java.util.Map.Entry.comparingByKey())
                            .forEach(e -> object.add(e.getKey(), sorted(e.getValue())));
            return object;
        }
        return element;
    }

    private static JsonElement tree(Object value)
    {
        return value == null ? JsonNull.INSTANCE : GSON.toJsonTree(value);
    }

    /** The page data as text, the same for the same input. */
    public static String json(PageInput input)
    {
        return GSON.toJson(sorted(of(input))) + "\n";
    }

    /** Writes the page data next to the page, replacing it atomically. */
    /** The new page, built from {@code web/}, packed into the jar; absent from a build without it. */
    static final String NEXT_TEMPLATE = "/web/index.html";

    /** The new page: the page Lens opens with (change switch-to-new-page, D1). */
    public static final String MAIN_PAGE = "index.html";

    /** The preview name of the new page before the switch; a run removes a leftover one. */
    public static final String PREVIEW_PAGE = "lens-next.html";

    private static final String SLOT = "<script type=\"application/json\" id=\"lens-data\"></script>";

    /**
     * Writes the page data and, when this build has the new page, the new page with the page data inside as
     * {@link #MAIN_PAGE}, each replaced atomically, and removes a leftover {@link #PREVIEW_PAGE}. Returns whether the
     * new page was written; without it the caller writes the classic page as {@link #MAIN_PAGE}.
     */
    public static boolean write(Path outputDir, PageInput input) throws IOException
    {
        var json = json(input);
        Files.createDirectories(outputDir);
        replace(outputDir.resolve(FILE), json.getBytes(StandardCharsets.UTF_8));
        Files.deleteIfExists(outputDir.resolve(PREVIEW_PAGE));
        var page = nextPage(json);
        if (page.isEmpty())
            return false;
        replace(outputDir.resolve(MAIN_PAGE), page.get().getBytes(StandardCharsets.UTF_8));
        return true;
    }

    /** The new page with the page data inside; empty when this build has no new page. */
    static Optional<String> nextPage(String json) throws IOException
    {
        try (var in = PageData.class.getResourceAsStream(NEXT_TEMPLATE))
        {
            if (in == null)
                return Optional.empty();
            return Optional.of(nextPage(new String(in.readAllBytes(), StandardCharsets.UTF_8), json));
        }
    }

    /** The template of the new page with the page data in its slot. */
    static String nextPage(String template, String json) throws IOException
    {
        var at = template.indexOf(SLOT);
        if (at < 0)
            throw new IOException("the new page has no slot for the page data");
        // "</" would end the script element early
        var data = json.strip().replace("</", "<\\/");
        return template.substring(0, at) + "<script type=\"application/json\" id=\"lens-data\">" + data + "</script>"
                        + template.substring(at + SLOT.length());
    }

    private static void replace(Path target, byte[] content) throws IOException
    {
        var temporary = Files.createTempFile(target.getParent(), "." + target.getFileName(), ".tmp");
        try
        {
            Files.write(temporary, content);
            try
            {
                Files.move(temporary, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            }
            catch (java.nio.file.AtomicMoveNotSupportedException e)
            {
                Files.move(temporary, target, StandardCopyOption.REPLACE_EXISTING);
            }
        }
        finally
        {
            Files.deleteIfExists(temporary);
        }
    }
}
