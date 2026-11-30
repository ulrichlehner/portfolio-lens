package io.portfoliolens.core;

import java.util.Optional;

import io.portfoliolens.core.InstrumentEvidence.AssetType;

/** The three groups of the contribution table. The kind comes from the provider classification. */
public enum InstrumentKind
{
    FUND, SHARE, OTHER;

    /** An instrument without a classification is {@link #OTHER}. */
    public static InstrumentKind of(Optional<AssetType> type)
    {
        if (type.isEmpty())
            return OTHER;
        return switch (type.orElseThrow())
        {
            case FUND -> FUND;
            case EQUITY, DEPOSITARY_RECEIPT -> SHARE;
            case CASH, OTHER_NON_EQUITY -> OTHER;
        };
    }
}
