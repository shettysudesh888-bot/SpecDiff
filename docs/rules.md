# Rules

Generated from `server/src/engine/rules.js` (Engine 1.5.0). Includes directional constraint rules, local Path Item reference resolution, non-JSON media-type schema change checks, unsupported construct disclosure (`SD-U005`), and path-template normalization.

| Rule | Severity | Title | Suggestion |
| --- | --- | --- | --- |
| SD-B012 | breaking | Request constraint tightened | Review the constraint change and test its effect on API consumers. |
| SD-S010 | safe | Request constraint relaxed | No action required. |
| SD-S011 | safe | Response constraint tightened | No action required. |
| SD-R008 | risky | Response constraint relaxed | Review the constraint change and test its effect on API consumers. |
| SD-U004 | unanalysed | Constraint requires review | Review the constraint change and test its effect on API consumers. |
| SD-B001 | breaking | Operation or path removed | Keep the item for one release and mark it deprecated, then announce its removal to consumers. |
| SD-B002 | breaking | Response status code removed | Keep the item for one release and mark it deprecated, then announce its removal to consumers. |
| SD-B003 | breaking | Required parameter added | Make the parameter or property optional with a documented default, or add a new versioned endpoint. |
| SD-B004 | breaking | Optional parameter became required | Keep the parameter optional and document what the server does when it is omitted. |
| SD-B005 | breaking | Path parameter removed or moved | Keep the path template unchanged, or version the endpoint if the URL shape must change. |
| SD-B006 | breaking | Request body became required | Keep the request body optional and document the default when it is omitted. |
| SD-B007 | breaking | Required request property added | Make the parameter or property optional with a documented default, or add a new versioned endpoint. |
| SD-B008 | breaking | Property type changed | Keep the old type under a new property name, and deprecate the old property. |
| SD-B009 | breaking | Enum value removed or accepted values narrowed | Keep the value and mark it deprecated, or announce the removal to consumers. |
| SD-B010 | breaking | Response property removed | Keep the item for one release and mark it deprecated, then announce its removal to consumers. |
| SD-B011 | breaking | Media type removed | Keep the item for one release and mark it deprecated, then announce its removal to consumers. |
| SD-R001 | risky | Parameter removed | Announce the removal. Clients that still send the parameter may be ignored or rejected, so check their tests. |
| SD-R002 | risky | Enum value added to a response | Announce the new value and add a compatibility test on the consumer side. |
| SD-R003 | risky | Response property became optional | Announce the change and make consumers handle a missing value. |
| SD-R004 | risky | String format changed | Announce the change and add a compatibility test that uses the new format. |
| SD-R005 | risky | Response property became nullable | Announce the change and make consumers handle null. |
| SD-R006 | risky | Default value changed | Announce the new default and check consumers that rely on the old one. |
| SD-R007 | risky | Request property or body removed | Confirm that the server no longer requires the removed input and announce the change. |
| SD-S001 | safe | Path, operation or media type added | No action required. |
| SD-S002 | safe | Optional parameter added or made optional | No action required. |
| SD-S003 | safe | Response property added | No action required. |
| SD-S004 | safe | Optional request property or body added | No action required. |
| SD-S005 | safe | Request constraint relaxed | No action required. |
| SD-S006 | safe | Response status code added | No action required. |
| SD-S007 | safe | Documentation only changed | No action required. |
| SD-S008 | safe | Enum value added to a request | No action required. |
| SD-S009 | safe | Response property became required or stricter | No action required. |
| SD-U001 | unanalysed | Composition keyword present | The tool cannot decide this change safely. Review the schema by hand, or simplify it to plain properties. |
| SD-U002 | unanalysed | Cycle or depth limit reached | The recursive structure was compared only in part. Review the recursive schema by hand. |
| SD-U003 | unanalysed | Array items added or removed | Array items were added or removed, which the tool does not classify yet. Review the array item schema by hand. |
| SD-U005 | unanalysed | Unsupported construct changed | This OpenAPI construct changed, but SpecDiff does not analyse it. Review the change manually before releasing. |
| SD-U000 | unanalysed | Internal: no rule matched this difference | This is a defect in the rules table. Report it with the comparison ID. |

## Coverage limitations

Schema composition (`allOf`, `oneOf`, `anyOf`, `not`), `discriminator`, array `items` presence changes, `readOnly`, `writeOnly`, `deprecated`, `xml`, `pattern`, `multipleOf`, non-JSON media-type schema changes, `servers`, `operationId`, parameter serialization options, response header additions/removals/non-schema changes, and unknown schema keywords are reported as `unanalysed` (`Needs review`) for manual verification. Multipart `encoding` objects inside media types are not currently compared by the engine. A verdict reflects only the rules SpecDiff analyses and does not guarantee literal document identity or runtime compatibility.
