export function formatPolishCount(
  value: number,
  [singular, paucal, plural]: [string, string, string],
) {
  const lastTwoDigits = value % 100;
  const lastDigit = value % 10;

  if (value === 1) {
    return singular;
  }

  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return paucal;
  }

  return plural;
}
