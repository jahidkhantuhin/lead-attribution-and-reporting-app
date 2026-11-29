# LeadLens bugs and behavior discrepancies

## LA-01 · Facebook unscored calls use Google's count

- **Severity** Medium. This can misstate the Facebook channel breakdown.
- **Location** `buildLeadReport` in `app/services/lead-attribution.ts`.
- **Reproduce** Build a report for one synthetic location with two unscored Google calls, seven unscored Facebook calls, and four booked Facebook calls.
- **Expected** If the breakdown represents each channel independently, Facebook shows seven unscored calls and four booked calls.
- **Actual** Facebook shows two unscored calls and four booked calls.
- **Suggested fix** Confirm the channel contract, then take the Facebook unscored value from the Facebook source with a separate regression test.
- **Status** Awaiting approval. Phase 2A characterizes the current result.

## LT-01 · February trend averages use 28 days in leap years

- **Severity** Medium. This changes the daily average shown in leap-year February exports.
- **Location** `buildTrends` in `app/services/lead-trends.ts`.
- **Reproduce** Build trends for February 2024 with 29 total calls.
- **Expected** Calendar-day averaging gives `1.00` call per day. Confirm whether historical exports intentionally use a fixed denominator.
- **Actual** The legacy denominator of 28 gives `1.04`.
- **Suggested fix** Use the number of UTC calendar days in the reported month if the business rule is calendar-day averaging.
- **Status** Awaiting approval. Phase 2A characterizes the current result.

## RF-01 · Date query normalization accepts impossible days

- **Severity** Low. Impact depends on downstream validation.
- **Location** `dayRange` in `app/services/report-filters.ts`.
- **Reproduce** Pass `2024-02-30` as the date query value.
- **Expected** If this helper is responsible for calendar validation, it drops an impossible date.
- **Actual** It returns the date because the string matches the expected shape.
- **Suggested fix** First confirm where validation belongs. If the helper owns it, validate the calendar day as well as the string format.
- **Status** Awaiting approval. No live API impact was verified.

## US-01 · Overlapping user-list requests can replace newer results

- **Severity** Medium if callers issue overlapping searches or pagination requests.
- **Location** `fetchUsers` in `app/stores/users.ts`.
- **Reproduce** Request pages 1 and 2, then resolve page 2 before page 1.
- **Expected** If the latest request owns the list, page 2 remains visible.
- **Actual** Loading clears when page 2 resolves, and the later page 1 response replaces the rows.
- **Suggested fix** Confirm the store's callers and guard against out-of-order responses if the latest request should win.
- **Status** Characterized in isolation. Current UI impact remains unverified.
