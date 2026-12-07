package io.portfoliolens.testing;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

/**
 * Checks JSON against the subset of JSON Schema that the page data schema uses: type, required, properties,
 * additionalProperties, items, enum and pattern. A small check instead of a new dependency (change
 * add-page-data-contract, design D7).
 */
public final class SchemaCheck
{
    private SchemaCheck()
    {
    }

    /** The paths that break the schema; empty when the value passes. */
    public static List<String> problems(JsonObject schema, JsonElement value)
    {
        var out = new ArrayList<String>();
        check("$", schema, value, out);
        return out;
    }

    private static void check(String path, JsonObject schema, JsonElement value, List<String> out)
    {
        if (schema.has("type") && !typeMatches(schema.get("type"), value))
        {
            out.add(path + ": expected " + schema.get("type") + " but was " + value);
            return;
        }
        if (schema.has("enum") && !schema.getAsJsonArray("enum").contains(value))
            out.add(path + ": " + value + " is not one of " + schema.get("enum"));
        if (schema.has("pattern") && value.isJsonPrimitive()
                        && !Pattern.compile(schema.get("pattern").getAsString()).matcher(value.getAsString()).find())
            out.add(path + ": " + value + " does not match " + schema.get("pattern"));
        if (value.isJsonObject())
        {
            var object = value.getAsJsonObject();
            if (schema.has("required"))
                for (var key : schema.getAsJsonArray("required"))
                    if (!object.has(key.getAsString()))
                        out.add(path + ": missing " + key.getAsString());
            var properties = schema.has("properties") ? schema.getAsJsonObject("properties") : new JsonObject();
            for (var entry : object.entrySet())
            {
                if (properties.has(entry.getKey()))
                    check(path + "." + entry.getKey(), properties.getAsJsonObject(entry.getKey()), entry.getValue(), out);
                else if (schema.has("additionalProperties") && schema.get("additionalProperties").isJsonObject())
                    check(path + "." + entry.getKey(), schema.getAsJsonObject("additionalProperties"), entry.getValue(),
                                    out);
            }
        }
        if (value.isJsonArray() && schema.has("items"))
        {
            var items = value.getAsJsonArray();
            for (int i = 0; i < items.size(); i++)
                check(path + "[" + i + "]", schema.getAsJsonObject("items"), items.get(i), out);
        }
    }

    private static boolean typeMatches(JsonElement type, JsonElement value)
    {
        if (type.isJsonArray())
        {
            for (var t : type.getAsJsonArray())
                if (typeMatches(t, value))
                    return true;
            return false;
        }
        return switch (type.getAsString())
        {
            case "object" -> value.isJsonObject();
            case "array" -> value.isJsonArray();
            case "string" -> value.isJsonPrimitive() && value.getAsJsonPrimitive().isString();
            case "number" -> value.isJsonPrimitive() && value.getAsJsonPrimitive().isNumber();
            case "integer" -> value.isJsonPrimitive() && value.getAsJsonPrimitive().isNumber()
                            && value.getAsBigDecimal().stripTrailingZeros().scale() <= 0;
            case "boolean" -> value.isJsonPrimitive() && value.getAsJsonPrimitive().isBoolean();
            case "null" -> value.isJsonNull();
            default -> false;
        };
    }
}
