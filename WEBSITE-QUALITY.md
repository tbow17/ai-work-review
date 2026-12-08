# What makes a good website

Reviewed 8 December 2026. This reference compares 20 publicly accessible pages across different kinds of sites. The observations come from their published page structure and content. Use each example for the pattern identified here. Visual rendering, interaction reliability, accessibility conformance, and live performance require their own measurements.

## Principles and evidence

| Area | What to look for | How to verify |
| --- | --- | --- |
| Purpose and navigation | Visitors can identify what the page is for, find the next step, and recover from a wrong turn. Navigation uses terms they recognize. | Give a first-time user the main task without instructions. Note wrong turns, help needed, and whether they reach the right outcome. Compare repeated navigation and labels across routes. [Nielsen Norman Group](https://www.nngroup.com/articles/ten-usability-heuristics/) |
| Content and trust | Lead with the relevant answer. Put prices, prerequisites, exceptions, and timing near the decision they affect. Distinguish claims from evidence and show who owns information that changes. | Check key statements against authoritative sources. Read headings and link labels in isolation to see whether they describe their destinations. [Federal Plain Language Guidelines](https://www.plainlanguage.gov/guidelines/) · [GOV.UK content standards](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/tone-of-voice/) |
| Typography and visual hierarchy | Give text roles a deliberate family, size, weight, line height, and width. Reuse those roles across pages. Long prose needs a comfortable reading measure. | Compare computed body, heading, caption, and control styles on representative routes and at narrow widths. Treat specialized font roles, language fallbacks, and code as intentional when supported by the design. [USWDS typography](https://designsystem.digital.gov/components/typography/) |
| Accessibility | Content stays understandable and operable with keyboard, zoom, and assistive technology. Forms have names, controls have visible focus, and images have appropriate alternatives. | Complete the task with a keyboard and confirm focus remains visible. Check labels and error announcements with assistive tech. Check contrast using computed colors, including states, overlays, and dark mode. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [W3C preliminary checks](https://www.w3.org/WAI/test-evaluate/preliminary/) |
| Responsive layout | Keep information and actions available as space changes. Use breakpoints where the content needs them. | Review at narrow and wide widths and enlarged text. Check WCAG reflow at 320 CSS pixels where applicable and account for exceptions such as maps or data tables that inherently require two-dimensional layout. [Responsive design basics](https://web.dev/articles/responsive-web-design-basics) · [WCAG reflow](https://www.w3.org/TR/WCAG22/#reflow) |
| Loading and stability | Main content loads promptly, interactions respond quickly, and late assets do not move controls. Reserve space for images or embeds when appropriate. | Use a repeatable lab test to diagnose problems. Where field data exists, compare the 75th percentile on mobile and desktop against LCP ≤ 2.5 s, INP ≤ 200 ms, and CLS ≤ 0.1. Record missing field data as unknown. [Web Vitals](https://web.dev/articles/vitals) · [Layout shift guidance](https://web.dev/articles/optimize-cls) |
| Feedback and recovery | The interface communicates progress, errors, and success. People can correct input without repeating completed work. Motion supports the task and respects reduced-motion preferences. | Trigger a validation error, an empty state, and a delayed or failed request. Confirm messages explain how to recover. Run with reduced motion enabled and check the affected task again. [Nielsen Norman Group](https://www.nngroup.com/articles/ten-usability-heuristics/) · [WCAG animation from interactions](https://www.w3.org/TR/WCAG22/#animation-from-interactions) |

## Examples to learn from

### Public services, discovery, and visits

| Page | How it helps visitors find information |
| --- | --- |
| [GOV.UK visa checker](https://www.gov.uk/check-uk-visa) | States the eligibility question, explains why the tool matters, and gives a prominent way to begin. |
| [NHS migraine guidance](https://www.nhs.uk/conditions/migraine/) | Sections distinguish routine, urgent, and emergency next steps. Review dates help readers assess freshness. |
| [National Weather Service](https://www.weather.gov/) | Explains which location formats to enter and provides different recovery paths for no result and ambiguous results. |
| [Wikipedia portal](https://www.wikipedia.org/) | Puts search and language choice at the centre of a multilingual discovery task. |
| [Getty visit](https://www.getty.edu/visit/) | Gives each location its own logistics and reservation path so visitors can choose the right site. |
| [The Met visit planner](https://www.metmuseum.org/plan-your-visit) | Gives concrete travel and parking constraints, including clearance and reservation details. |

### Shopping, pricing, and product choice

| Page | How it supports a purchase decision |
| --- | --- |
| [REI rain jackets](https://www.rei.com/c/rain-jackets) | Filters use shopping criteria such as activity, size, and weather protection, with counts to show how choices narrow the list. |
| [IKEA UK returns and claims](https://www.ikea.com/gb/en/customer-service/returns-claims/) | Routes changed-mind returns and product problems to different next steps, with policy links alongside the actions. |
| [Back Market UK](https://www.backmarket.co.uk/en-gb) | Addresses typical objections to refurbished products with specifics about checks, warranties, and returns. |
| [Linear pricing](https://linear.app/pricing) | Uses named plans, billing units, and a detailed comparison so users can evaluate trade-offs. |
| [Stripe pricing for India](https://stripe.com/in/pricing) | Groups charges by product and explains what determines the fee for each option. |
| [Firefox product page](https://www.firefox.com/en-US/) | Pairs a clear download path with concrete product features and options for older operating systems. |

### Portfolios, documentation, and data

| Page | How it makes work and evidence easier to explore |
| --- | --- |
| [Pentagram work](https://www.pentagram.com/work) | Sector and project browsing help visitors find examples relevant to their own brief. |
| [IDEO](https://www.ideo.com/) | Gives visitors paths into published work and ideas, connecting the studio’s positioning to examples. |
| [GitHub Hello World](https://docs.github.com/en/get-started/using-github/hello-world) | States prerequisites and expected outcomes, with numbered steps that follow the actual workflow. |
| [MDN button reference](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button) | Provides skip links and an organized reference with usage, behavior, and examples for the same element. |
| [Firefox troubleshooting](https://support.mozilla.org/en-US/kb/reset-preferences-fix-problems) | Names the problem, gives repair options, and links to related failure modes. |
| [Our World in Data CO₂ emissions](https://ourworldindata.org/co2-emissions) | Defines the per-person measure beside the charts and distinguishes it from annual totals. |
| [GOV.UK error summary](https://design-system.service.gov.uk/components/error-summary/) | Connects the page-level error summary to the affected fields and pairs it with inline messages. |
| [W3C accordion pattern](https://www.w3.org/WAI/ARIA/apg/patterns/accordion/) | Documents the expected keyboard interaction and state semantics alongside a working example. |

## How to use this when reviewing a project

1. Write down the intended audience, top task, highest-risk failure, and what success looks like. Pick examples from the nearest site type.
2. Run the source scan and confirm each finding in context. JSON reports include a source link for the standards-based rules on document language, viewport and zoom, form labels, frame names, and CSS focus outlines.
3. Walk the main task on a narrow and wide screen. Exercise defaults, focus, invalid input, empty and loading states where relevant, and completion. For a documentation site, include reading and returning to a section. For a shop, include finding, comparing, and moving towards checkout.
4. Record the URL, state, viewport, action, expected outcome, actual outcome, and any measurement or screenshot. Rank blockers to the main task ahead of cosmetic inconsistencies.
5. Rescan after changes. Keep manual evidence alongside automated scores so a clean source scan does not substitute for a successful user journey.

Flag gratuitous animations, mismatched type styles, vague claims, decorative components, or repeated boilerplate when they obstruct the task. Judge severity by the consequence for the user. Layout style, typeface choice, motion, and copy patterns cannot establish authorship.
