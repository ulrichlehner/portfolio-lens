package io.portfoliolens.core;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

public class IsinTest
{
    @Test
    public void testPublicIsinsAreValid()
    {
        assertTrue(Isin.isValid("IE00B4L5Y983"));
        assertTrue(Isin.isValid("IE00BK5BQT80"));
        assertTrue(Isin.isValid("US0378331005"));
        assertTrue(Isin.isValid("DE0007164600"));
    }

    @Test
    public void testMalformedOrWrongCheckDigit()
    {
        assertFalse(Isin.isValid("ACWI"));
        assertFalse(Isin.isValid("IE00B4L5Y98" + "4"));
        assertFalse(Isin.isValid("ie00b4l5y983"));
        assertFalse(Isin.isValid(""));
        assertFalse(Isin.isValid(null));
    }
}
