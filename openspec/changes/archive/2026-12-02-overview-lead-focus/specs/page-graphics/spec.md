## MODIFIED Requirements

### Requirement: Chart colours
Charts SHALL use data colour tokens with a light and a dark value, one for positive values (green), one for negative
values (red), one for the benchmark, one for shares, one for costs and the existing exposure colours, and SHALL NOT
use the accent colour. Within one view a colour SHALL have one meaning: the colours for positive and negative values
SHALL be used only for the sign of a value. Controls SHALL NOT use the data colours.

#### Scenario: Dark theme
- **WHEN** the page is shown in the dark theme
- **THEN** every chart uses the dark values of the data colour tokens.

#### Scenario: Shares in the Review view
- **WHEN** the Review view shows a gain bar and a company held directly and through funds
- **THEN** the gain bar uses the positive colour and the shares use the share colour, so no colour stands for two things.

#### Scenario: Gain matches the lead card
- **WHEN** the Overview shows a positive contribution bar and a lead card that is ahead
- **THEN** the bar and the verdict are both green.
