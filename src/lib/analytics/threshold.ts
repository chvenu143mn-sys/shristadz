export type LabeledRow = { label: string; value: number };

/**
 * Privacy floor for creator-facing breakdowns: rows with fewer than `min`
 * events are folded into a single "Other" row (extras summed), so the
 * dashboard never reveals a source/channel/category with tiny volume.
 * Sorts by value descending.
 */
export function groupRare<T extends Record<string, unknown>>(
  items: Array<T & { value: number }>,
  labelKey: keyof T & string,
  sumKeys: Array<keyof T & string> = [],
  min = 5,
  otherLabel = "Other"
): Array<T & { label: string }> {
  const kept: Array<T & { label: string }> = [];
  const sums: Record<string, number> = {};
  for (const k of sumKeys) sums[k] = 0;
  let otherValue = 0;

  for (const item of items) {
    const value = Number(item.value) || 0;
    if (value >= min) {
      kept.push({ ...item, label: String(item[labelKey] ?? otherLabel) });
      continue;
    }
    otherValue += value;
    for (const k of sumKeys) sums[k] += Number(item[k]) || 0;
  }

  if (otherValue > 0) {
    kept.push({
      ...(sums as Partial<T>),
      label: otherLabel,
      value: otherValue,
    } as unknown as T & { label: string });
  }

  kept.sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
  return kept;
}
