package io.portfoliolens.core;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import io.portfoliolens.core.InstrumentEvidence.Identifier;
import io.portfoliolens.core.LookThroughContribution.Category;

/**
 * Exact allocations of the valued subset. Reconciliation is not proof of complete
 * economic coverage. Valuation exclusions and composition/identity evidence stay
 * inspectable; freshness is independent. No percentage is inferred when the
 * selected positive-securities denominator is unknown or zero.
 */
public final class LookThroughResult
{
    /**
     * @param listings
     *            the identifiers counted as this company, its own first: more than one where the register links
     *            several listings to one legal entity (change merge-share-classes)
     */
    public record Company(Identifier identity, BigDecimal direct, BigDecimal indirect,
                    List<LookThroughContribution> contributions, List<Identifier> listings)
    {
        public Company
        {
            contributions = List.copyOf(contributions);
            listings = List.copyOf(listings);
            if (listings.isEmpty() || !listings.get(0).equals(identity))
                throw new IllegalArgumentException("listings must start with the identity");
        }

        public Company(Identifier identity, BigDecimal direct, BigDecimal indirect,
                        List<LookThroughContribution> contributions)
        {
            this(identity, direct, indirect, contributions, List.of(identity));
        }

        public BigDecimal total()
        {
            return direct.add(indirect);
        }

        /** The name of a listing: the first instrument label of its contributions, else its identifier. */
        public String label(Identifier listing)
        {
            return contributions.stream()
                            .filter(c -> c.resolution().flatMap(InstrumentResolution::company).filter(listing::equals)
                                            .isPresent())
                            .map(c -> c.instrument().label()).filter(l -> !l.isBlank()).findFirst()
                            .orElse(listing.value());
        }

        /** The company's name, from its own listing (the largest of a merged company). */
        public String label()
        {
            return label(identity);
        }
    }

    private final SecuritiesValuation valuation;
    private final List<LookThroughContribution> contributions;
    private final List<Company> companies;
    private final Map<Identifier, Identifier> canonical;

    LookThroughResult(SecuritiesValuation valuation, List<LookThroughContribution> contributions)
    {
        this(valuation, contributions, Map.of());
    }

    /**
     * @param canonical
     *            the identity each listing counts under, where it is not its own
     */
    private LookThroughResult(SecuritiesValuation valuation, List<LookThroughContribution> contributions,
                    Map<Identifier, Identifier> canonical)
    {
        this.valuation = valuation;
        this.contributions = List.copyOf(contributions);
        this.canonical = Map.copyOf(canonical);
        Map<Identifier, List<LookThroughContribution>> grouped = new LinkedHashMap<>();
        Map<Identifier, Set<Identifier>> listings = new LinkedHashMap<>();
        for (var contribution : contributions)
        {
            if (contribution.category() == Category.COMPANY)
            {
                var own = contribution.resolution().orElseThrow().company().orElseThrow();
                var identity = canonical.getOrDefault(own, own);
                grouped.computeIfAbsent(identity, ignored -> new ArrayList<>()).add(contribution);
                var members = listings.computeIfAbsent(identity, ignored -> new LinkedHashSet<>(List.of(identity)));
                members.add(own);
            }
        }
        var result = new ArrayList<Company>();
        grouped.forEach((identity, rows) -> {
            var direct = BigDecimal.ZERO;
            var indirect = BigDecimal.ZERO;
            for (var row : rows)
            {
                if (row.isDirect())
                    direct = direct.add(row.value());
                else
                    indirect = indirect.add(row.value());
            }
            result.add(new Company(identity, direct, indirect, rows, List.copyOf(listings.get(identity))));
        });
        companies = List.copyOf(result);
        if (total().compareTo(BigDecimal.valueOf(valuation.valuedSubset().getAmount())) != 0)
            throw new IllegalArgumentException();
    }

    /**
     * This result with the companies whose identities share a legal entity identifier counted as one, under the
     * member with the largest total, ties by identifier (change merge-share-classes, design D1, D3). Only the grouping
     * changes: the contributions, totals and denominator stay the same. Without a shared identifier the result is
     * returned as it is.
     *
     * @param entities
     *            the legal entity identifier of each identity the register knows
     */
    public LookThroughResult merged(Map<Identifier, String> entities)
    {
        Map<String, List<Company>> byEntity = new LinkedHashMap<>();
        for (var company : companies)
        {
            var entity = entities.get(company.identity());
            if (entity != null)
                byEntity.computeIfAbsent(entity, ignored -> new ArrayList<>()).add(company);
        }
        Map<Identifier, Identifier> canonical = new HashMap<>();
        for (var members : byEntity.values())
        {
            if (members.size() < 2)
                continue;
            var lead = members.stream().min(Comparator.comparing(Company::total).reversed()
                            .thenComparing(c -> c.identity().value()).thenComparing(c -> c.identity().namespace()))
                            .orElseThrow();
            for (var member : members)
                if (!member.equals(lead))
                    canonical.put(member.identity(), lead.identity());
        }
        return canonical.isEmpty() ? this : new LookThroughResult(valuation, contributions, canonical);
    }

    /** The company a company contribution counts for: its own identity, or the lead of its merged company. */
    public Identifier companyOf(LookThroughContribution contribution)
    {
        var own = contribution.resolution().orElseThrow().company().orElseThrow();
        return canonical.getOrDefault(own, own);
    }

    public SecuritiesValuation valuation()
    {
        return valuation;
    }

    public Optional<Money> denominator()
    {
        return valuation.denominator();
    }

    /** Depth-first source order, with each snapshot's residual following its rows. */
    public List<LookThroughContribution> contributions()
    {
        return contributions;
    }

    /** First occurrence order; identifiers, never labels, define company groups. */
    public List<Company> companies()
    {
        return companies;
    }

    public BigDecimal value(Category category)
    {
        return contributions.stream().filter(row -> row.category() == category).map(LookThroughContribution::value)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal total()
    {
        return contributions.stream().map(LookThroughContribution::value).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
