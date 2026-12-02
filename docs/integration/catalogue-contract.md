# Public catalogue v1 — consumer field guide

Client-oriented summary of the producer's public catalogue contract reviewed 2026-12-02, not an independent API specification. Laravel owns the contract. No live acceptance was run for this document.

Base URL: https://babelii.diofis.net/public-api/v1. Public read-only GET (HEAD/OPTIONS also documented), no account, cookies or credentials required.

| Resource | Path |
|---|---|
| Catalogue index | /catalogue |
| Internet Broadband Package | /catalogue/ibp |
| Data Voucher | /catalogue/data-voucher |
| Electric Quota | /catalogue/electric-quota |
| Data Package | /catalogue/data-package |
| Products and bills | /catalogue/products |

Dynamic internet fields:

| Field | Consumer interpretation |
|---|---|
| code, name, catalogue, operator | product identity and display attributes |
| price, price_type, currency | listed guest price; fixed IDR numeric or open price/null |
| available | availability flag; not a reservation or inventory quantity |
| volume_gb, validity_days | nominal structured values, nullable |
| rate_per_gb_day | producer-listed metric, nullable; not delivered quota |
| badges, is_smart_pick, is_worth_it | producer catalogue indicators, not a guaranteed best choice |
| buy_url | server-supplied guest purchase URL or null |

Envelope: data array, meta (including total and facets where applicable), links. Documented list endpoints return complete matching results, not page-sized chunks. Check meta.total against raw data length before filtering open-price rows; don't replace a good snapshot with invalid data. Ignore unknown additive keys. Fixed-price client statistics deliberately omit open-price records.

Dynamic filters include brand (exact operator), available=1/0, sort=price_asc/price_desc/rate_asc and documented search/bucket/badge filters. Different resource types have different fields and filters; do not use IBP decoder for bills or marketplace.

Documented max-age 60 seconds, ETag and conditional GET; honor 304 and 429 Retry-After. Documented limits 120/minute and 10/second per IP are not SLAs. Avoid per-keystroke requests, use client-side filtering. Public CORS is without credentials. Revalidate before commercial use.

No public contract grants H2H write access, wholesale prices, settlement, unrestricted quota, supplier inventory or delivery guarantees.
