## ADDED Requirements

### Requirement: Company search
"What do I own?" SHALL offer a search field below its headline and key facts that finds what the person holds,
directly or inside funds, by name, stock symbol, ISIN and WKN, as far as the page data has them. The search
SHALL cover all companies of the page data, held funds, and holdings that are not tied to a company. It SHALL send no
request and SHALL keep its text in the address.

#### Scenario: Small company by name
- **WHEN** the portfolio holds 4,000 companies and the person enters the name of the company ranked 3,500
- **THEN** the search finds it.

#### Scenario: Older page data
- **WHEN** the page data is of schema version 1.5.0
- **THEN** the search works by name and ISIN and the page shows no error.

### Requirement: Search matching
The search SHALL ignore capitals and accents, and SHALL match a symbol with or without its exchange ending. An equal
symbol, ISIN or WKN SHALL come before other matches.

#### Scenario: By symbol
- **WHEN** a company has the symbol `ABC.DE` and the person enters `abc`
- **THEN** the search finds that company, before companies whose name contains a word that starts with "abc".

#### Scenario: By ISIN or WKN
- **WHEN** the person enters the ISIN of a company inside a fund, or the WKN of a share held directly
- **THEN** the search finds it.

#### Scenario: Several matches
- **WHEN** three companies match the text
- **THEN** the search lists all three with their shares, and choosing one shows its answer.

### Requirement: Search answer
For a found company the search SHALL say in one sentence whether the person holds it directly, through funds or both,
and SHALL give the share and value of each part and the funds it comes from. For a held fund it SHALL say that this is
a fund the person holds. For a holding not tied to a company it SHALL say so. The answer SHALL not move the content
below it.

#### Scenario: Directly and through funds
- **WHEN** a company is held directly and through two funds
- **THEN** the answer says both, with the direct share and value and those of each of the two funds.

#### Scenario: Only through funds
- **WHEN** a company is held only inside one fund
- **THEN** the answer says that the person holds it through that fund and not directly.

### Requirement: Search without a match
When nothing matches, the search SHALL say that Lens did not find the text. When a part of the portfolio is not looked
inside or not tied to a company, it SHALL give that part's share, say that the company could still be in it, and name
the largest funds concerned. Only without such a part, and when Lens could
value and read every holding, SHALL it answer "No".

#### Scenario: Part not looked inside
- **WHEN** nothing matches and 7% of the portfolio is not looked inside
- **THEN** the answer says that Lens did not find it and that it could be in the 7% Lens has not looked inside.

#### Scenario: Everything looked inside
- **WHEN** nothing matches and every fund is fully looked inside
- **THEN** the answer is "No" and says that nothing the person holds matches.
