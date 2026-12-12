/** Migration suggestions, one template per rule family. Attached by rules.js, never computed per change. */
export const SUGGESTIONS = Object.freeze({
  none: "No action required.",
  constraint: "Review the constraint change and test its effect on API consumers.",
  keepForOneRelease:
    "Keep the item for one release and mark it deprecated, then announce its removal to consumers.",
  parameterAdded:
    "Make the parameter or property optional with a documented default, or add a new versioned endpoint.",
  parameterRequired:
    "Keep the parameter optional and document what the server does when it is omitted.",
  parameterRemoved:
    "Announce the removal. Clients that still send the parameter may be ignored or rejected, so check their tests.",
  pathParameter:
    "Keep the path template unchanged, or version the endpoint if the URL shape must change.",
  bodyRequired: "Keep the request body optional and document the default when it is omitted.",
  typeChanged: "Keep the old type under a new property name, and deprecate the old property.",
  enumRemoved: "Keep the value and mark it deprecated, or announce the removal to consumers.",
  enumResponse: "Announce the new value and add a compatibility test on the consumer side.",
  responseOptional: "Announce the change and make consumers handle a missing value.",
  formatChanged: "Announce the change and add a compatibility test that uses the new format.",
  nullable: "Announce the change and make consumers handle null.",
  defaultChanged: "Announce the new default and check consumers that rely on the old one.",
  requestRemoved:
    "Confirm that the server no longer requires the removed input and announce the change.",
  composition:
    "The tool cannot decide this change safely. Review the schema by hand, or simplify it to plain properties.",
  itemsPresence:
    "Array items were added or removed, which the tool does not classify yet. Review the array item schema by hand.",
  cycle: "The recursive structure was compared only in part. Review the recursive schema by hand.",
  unsupportedChanged:
    "This OpenAPI construct changed, but SpecDiff does not analyse it. Review the change manually before releasing.",
  internal: "This is a defect in the rules table. Report it with the comparison ID.",
});
