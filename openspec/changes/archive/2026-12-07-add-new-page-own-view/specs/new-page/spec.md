## ADDED Requirements

### Requirement: What do I own?
The view "What do I own?" SHALL show, in this order: a headline on how concentrated the money is; key counts and the
biggest company, fund and country; what the money is made of; the ten biggest companies, split into direct and fund
parts; the treemap; and the shares by country and by line of business next to the benchmark's. A share SHALL be a
share of everything the person owns unless the view says otherwise.

#### Scenario: Concentrated portfolio
- **WHEN** the ten biggest companies make up a third of the money
- **THEN** the headline says so in plain words and the ten biggest companies list them with their direct and fund parts.

#### Scenario: No look-through yet
- **WHEN** no fund has been looked through yet
- **THEN** the view says that Lens is still looking inside the funds and when it tries again, and shows no empty chart.

#### Scenario: No benchmark composition
- **WHEN** the page data has no benchmark weights
- **THEN** the view shows everything except the benchmark columns and sentences, and names no benchmark figure.

### Requirement: Treemap
The treemap SHALL show everything the person owns as nested boxes, grouped by line of business or by country at the
person's choice, with areas exactly proportional to value and no gaps. Companies below a minimum area SHALL join one
"smaller companies" box per group. The directly held part SHALL be marked inside a company's box. Other assets and the
part not looked through SHALL be boxes of their own. The frame SHALL keep its size on any change.

#### Scenario: Group by country
- **WHEN** the person switches from line of business to country
- **THEN** the boxes regroup by country, the frame does not move, and the selected company stays selected.

#### Scenario: Thousands of companies
- **WHEN** the look-through holds thousands of companies
- **THEN** the larger ones keep their own boxes, the small ones of each group form one box with their count, and the view stays responsive.

#### Scenario: Directly held part
- **WHEN** a company is held directly and through funds
- **THEN** its box shows the direct part as a marked band whose width is the direct fraction.

### Requirement: Treemap selection
Selecting a box SHALL show in a panel beside or below the treemap its name, its line of business and country, its
share and its value, how it is held (directly and through each fund, with shares), and, when the page data has the
benchmark's weight, one sentence that names the benchmark, gives its weight and says whether the person holds more,
less or about the same. The biggest company SHALL be selected at first. The panel SHALL keep a fixed size.

#### Scenario: A company held through two funds
- **WHEN** the person selects a company held through two funds
- **THEN** the panel lists both funds with the share each contributes, and the sentence compares the total with the benchmark's weight.

#### Scenario: Smaller companies
- **WHEN** the person selects a "smaller companies" box
- **THEN** the panel gives how many companies it holds, their total share and the largest single one.

### Requirement: Treemap navigation
The boxes SHALL be reachable by keyboard in order of size, arrow keys SHALL move between neighbouring boxes and Enter
SHALL select. Activating a group label SHALL show that group alone over the whole frame; Escape and a visible back
control SHALL return. The grouping, the zoomed group and the selected box SHALL be kept in the page address.

#### Scenario: Zoom and back
- **WHEN** the person activates the label of a line of business and then presses Escape
- **THEN** the treemap shows only that line of business, then everything again.

#### Scenario: Reload
- **WHEN** the person reloads the page after selecting a company inside a zoomed country
- **THEN** the same grouping, zoom and selection are shown.
