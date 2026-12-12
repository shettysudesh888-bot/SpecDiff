# V3 evidence decisions and current limitations

- Evidence text is capped at 8,000 UTF-16 code units per side; other descriptive text retains the 500-character limit. The serializer also bounds depth at 50, nodes per value at 5,000 and length measurement at 1,000,000 characters.
- Evidence capture has a shared budget of 2,000,000 nodes per comparison. Exhaustion affects evidence, not the classification decision.
- Evidence is intended to show parsed values as written, preserving `$ref` rather than expanding it. Inline and referenced removed-property cases are tested. The full set of referenced containers still needs verification before this behavior can be considered complete.
- This upgrade is in progress. See `docs/testing.md` and `docs/browser-verification.md` for executed and outstanding checks.
