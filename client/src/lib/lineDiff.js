/** Returns a bounded line-based longest-common-subsequence diff, or null when too large. */
export function lineDiff(before, after) {
  const a = before === "" ? [] : before.split("\n");
  const b = after === "" ? [] : after.split("\n");
  if (a.length > 400 || b.length > 400) return null;
  const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1)
      table[i][j] =
        a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
  const result = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      result.push({ kind: "same", text: a[i] });
      i += 1;
      j += 1;
    } else if (j < b.length && (i === a.length || table[i][j + 1] > table[i + 1][j])) {
      result.push({ kind: "added", text: b[j] });
      j += 1;
    } else {
      result.push({ kind: "removed", text: a[i] });
      i += 1;
    }
  }
  return result;
}

/** Adds old and new line numbers to a diff from lineDiff. */
export function numberLines(lines) {
  let oldNumber = 0;
  let newNumber = 0;
  return lines.map((line) => {
    if (line.kind !== "added") oldNumber += 1;
    if (line.kind !== "removed") newNumber += 1;
    return {
      ...line,
      oldNumber: line.kind === "added" ? null : oldNumber,
      newNumber: line.kind === "removed" ? null : newNumber,
    };
  });
}
