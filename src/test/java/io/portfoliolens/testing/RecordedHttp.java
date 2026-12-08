package io.portfoliolens.testing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import io.portfoliolens.http.HttpGet;

/**
 * Records the HTTP exchanges of a full run for the TypeScript port (change port-job-to-typescript): every URL with
 * its status, response headers and body, written to {@code src/test/resources/recorded/<name>.json}. Request headers
 * are never recorded, so no token or key reaches the file. The local PP's address becomes {@code pp:}. A run that
 * differs from its file fails; {@code -Dlens.golden.update=true} rewrites it.
 */
public final class RecordedHttp implements HttpGet
{
    private static final Path DIRECTORY = Path.of("src", "test", "resources", "recorded");
    private static final Set<String> VOLATILE = Set.of("date", "content-length", "connection", "transfer-encoding",
                    "keep-alive", ":status");

    private final HttpGet delegate;
    private final Map<String, JsonObject> exchanges = new TreeMap<>();
    private String ppBase;
    private final List<String> secrets;

    public RecordedHttp(HttpGet delegate, List<String> secrets)
    {
        this.delegate = delegate;
        this.secrets = List.copyOf(secrets);
    }

    /** The PP address to write as {@code pp:} so the file does not depend on the test server's port. */
    public RecordedHttp pp(URI baseUrl)
    {
        var base = baseUrl.toString();
        ppBase = base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
        return this;
    }

    @Override
    public Response get(URI uri, Map<String, String> headers) throws IOException
    {
        var response = delegate.get(uri, headers);
        var exchange = new JsonObject();
        exchange.addProperty("status", response.status());
        var kept = new JsonObject();
        new TreeMap<>(response.headers()).forEach((name, values) -> {
            if (name != null && !VOLATILE.contains(name.toLowerCase(Locale.ROOT)))
                kept.addProperty(name.toLowerCase(Locale.ROOT), String.join(", ", values));
        });
        exchange.add("headers", kept);
        exchange.addProperty("body", response.body());
        var key = url(uri);
        synchronized (exchanges)
        {
            var earlier = exchanges.putIfAbsent(key, exchange);
            if (earlier != null && !earlier.equals(exchange))
                throw new IllegalStateException("two different answers for " + key);
        }
        return response;
    }

    private String url(URI uri)
    {
        var url = uri.toString();
        return ppBase != null && url.startsWith(ppBase) ? "pp:" + url.substring(ppBase.length()) : url;
    }

    /** Compares the recorded exchanges with {@code <name>.json}, or writes it with the update flag. */
    public void assertRecorded(String name) throws IOException
    {
        var array = new JsonArray();
        synchronized (exchanges)
        {
            exchanges.forEach((url, exchange) -> {
                var entry = new JsonObject();
                entry.addProperty("url", url);
                exchange.entrySet().forEach(e -> entry.add(e.getKey(), e.getValue()));
                array.add(entry);
            });
        }
        var root = new JsonObject();
        root.addProperty("recording", name);
        root.add("exchanges", array);
        var text = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().serializeNulls().create().toJson(root)
                        + "\n";
        for (var secret : secrets)
            if (text.contains(secret))
                fail("recording " + name + " holds a secret");
        var file = DIRECTORY.resolve(name + ".json");
        if (Boolean.getBoolean("lens.golden.update") || !Files.exists(file))
        {
            Files.createDirectories(file.getParent());
            Files.writeString(file, text);
            if (!Boolean.getBoolean("lens.golden.update"))
                fail("recording " + file + " was missing and has been written; check it and run again");
            return;
        }
        assertEquals(Files.readString(file), text, "recorded exchanges differ from " + file
                        + "; if the change is intended, run with -Dlens.golden.update=true");
    }
}
