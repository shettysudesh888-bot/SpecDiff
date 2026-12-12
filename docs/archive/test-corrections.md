# Test corrections

- `server/tests/unit/engine/evidence.test.js`: updated the shared-budget exhaustion expectation to `unavailable`. A value interrupted by the comparison budget cannot be presented as a complete recorded value; the V3 contract requires the explicit unavailable reason.

- The `orders-v1` to `orders-v2-breaking` golden report was regenerated after reviewing the new output. It now records engine 1.1.0 and JSON Pointer locations for individual operation parameters instead of the enclosing operation. The reported verdict, counts and rule IDs in that sample were unchanged at this stage. Further engine work may require another review.
