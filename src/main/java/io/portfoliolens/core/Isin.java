package io.portfoliolens.core;

/** ISIN syntax and check digit (ISO 6166, Luhn over the letters expanded to numbers). */
public final class Isin
{
    private Isin()
    {
    }

    public static boolean isValid(String value)
    {
        if (value == null || !value.matches("[A-Z]{2}[A-Z0-9]{9}[0-9]"))
            return false;
        var digits = new StringBuilder();
        for (var c : value.toCharArray())
            digits.append(Character.isDigit(c) ? String.valueOf(c) : String.valueOf(c - 'A' + 10));
        int sum = 0;
        boolean doubleIt = false;
        for (int i = digits.length() - 1; i >= 0; i--)
        {
            int digit = digits.charAt(i) - '0';
            if (doubleIt)
            {
                digit *= 2;
                if (digit > 9)
                    digit -= 9;
            }
            sum += digit;
            doubleIt = !doubleIt;
        }
        return sum % 10 == 0;
    }
}
