# Kim's Nails authoritative catalog review

Reviewed on 2026-08-12 for business `kim-nails-stonecrest` and location
`kim-nails-stonecrest-mall-pkwy`. The Kim's repository was inspected as a
read-only legacy reference. Nail Source remains the authority for this Phase 2
projection; this review does not cut public booking over.

## Provisioned minimum

| Public service ref | Service | Price | Duration | Evidence |
| --- | --- | ---: | ---: | --- |
| `kim-nails-gel-manicure` | Gel Manicure | $45.00 | 60 min | Identical active values in `data/services.ts` and `20260809030237_repair_canonical_service_catalog.sql` |
| `kim-nails-deluxe-spa-pedicure` | Deluxe Spa Pedicure | $60.00 | 70 min | Identical active values in `data/services.ts` and `20260809030237_repair_canonical_service_catalog.sql` |

Both are classified **VERIFIED FROM CURRENT KIM'S DATA**. Their descriptions
are copied exactly from the same two checked-in sources. Prices are stored as
integer cents in location-scoped USD rows with no staff scope or promotion.

## Legacy catalog classification

The following services have matching name, price, duration, description, and
active state in the current TypeScript catalog and canonical legacy database
seed. They are **VERIFIED FROM CURRENT KIM'S DATA**, but only the two reviewed
minimum records above are promoted to Nail Source in this phase:

| Service | Current price | Current duration | Phase 2 disposition |
| --- | ---: | ---: | --- |
| Classic Manicure | $35.00 | 45 min | Omitted; needs owner confirmation before authoritative expansion |
| Spa Manicure | $55.00 | 75 min | Omitted; needs owner confirmation before authoritative expansion |
| Classic Pedicure | $45.00 | 50 min | Omitted; needs owner confirmation before authoritative expansion |
| Hot Stone Pedicure | $75.00 | 85 min | Omitted; needs owner confirmation before authoritative expansion |
| Acrylic Full Set | $65.00 | 90 min | Omitted; needs owner confirmation before authoritative expansion |
| Gel X Extensions | $75.00 | 90 min | Omitted; needs owner confirmation before authoritative expansion |
| Dip Powder | $55.00 | 75 min | Omitted; needs owner confirmation before authoritative expansion |
| Freestyle Nail Art | $20+ | 30 min | Omitted; variable price cannot be represented safely as a fixed authoritative price |

Additional candidates:

- **CONFLICTING:** “Deluxe Pedicure — $60” omits “Spa” from the current Kim's
  name. Nail Source uses the exact current name, `Deluxe Spa Pedicure`.
- **NEEDS OWNER CONFIRMATION:** “Gel + Pedicure Combo — $95” does not appear in
  `data/services.ts`, the canonical legacy seed, or current service-management
  code. It is not provisioned.
- **DEMO/PLACEHOLDER:** none were silently promoted. The repository does not
  explicitly label its active canonical seed rows as demo, but checked-in
  presence alone is not treated as approval to expand beyond the reviewed
  minimum.

## Contract and scope

No contract extension is required. Existing `listServices` returns
`service_ref`, `name`, `description`, `duration_minutes`, `price_cents`, and
`currency`. Existing `getServicePricing` resolves the location-scoped effective
`price_cents` and `currency`. Category and status metadata are not returned;
Kim's reconciliation can complete its current name, price, duration, and active
comparison without them, so the contract remains backward compatible.

The `kims-nails-bff` production account is required by the provisioning guard
to have `services:read` and not `services:write`. This migration does not grant
or add any capability. It creates no customer, booking, hold, staff, schedule,
hours, availability, or promotional records.

## Booking-readiness boundary

The later booking-operations migration grants the Kim integration account only
the generic booking-flow capabilities. It deliberately creates no staff member,
staff mapping, assignment, service eligibility, location hours, or staff
schedule. Those operating facts remain **NEEDS OWNER CONFIRMATION** and must be
captured through verified onboarding. Until then, Kim's has no bookable resource
and the authoritative availability layer fails closed.
