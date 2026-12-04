# LeadLens findings metrics

The deterministic catalog computes a comparison for one verified client and one location. The findings route accepts inclusive dates and reads the daily Location KPIs report. It compares with the closest prior non-overlapping period of equal length with the same weekday mix. Offsets use whole calendar weeks, so a daylight-saving clock change does not shorten the comparison.

| Metric ID     | Definition                                                                      | Adverse change                    | Required capabilities        |
| ------------- | ------------------------------------------------------------------------------- | --------------------------------- | ---------------------------- |
| `leadVolume`  | Sum of reported daily lead counts                                               | Down at least 5 leads             | Lead volume                  |
| `bookings`    | Booked calls divided by booked plus not-booked calls, expressed as a percentage | Down at least 5 percentage points | Lead volume and bookings     |
| `missedCalls` | Sum of reported daily missed calls                                              | Up at least 3 calls               | Lead volume and missed calls |
| `scores`      | Sum of reported daily unscored calls                                            | Up at least 3 calls               | Lead volume and scores       |

Every metric needs at least 20 reported leads in each period and a known, matching reporting time zone. Booking rate additionally needs 20 calls with a booking outcome in each period. Treat zero denominators and incomplete series as limited data. The engine ranks adverse changes by how far they exceed each metric's threshold and returns up to three findings. It includes reasons separately for limited metrics. Unique leads, spend, attribution windows, and source-level measures remain outside this catalog pending provider verification.

Each result carries source freshness when available and links to the daily Location KPIs report for both periods. The route accepts `clientId`, `locationId`, `startDate`, and `endDate`. Client and location IDs must be positive integers supported by the existing report filters. Connected requests need a verified bearer session and scoped listings.

Ask LeadLens uses the same metric formulas and calendar comparison. It shows available count values even below the findings volume threshold because it is answering a comparison question rather than flagging an adverse change. Booking rate still requires 20 known booking outcomes per period. The Leakage Inbox uses only adverse booking-rate, missed-call, and unscored-call findings that pass the findings thresholds.
