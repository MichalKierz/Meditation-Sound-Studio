import { toUserFacingErrorMessage } from "./userFacingErrors";

export function formatBootstrapWarnings(warnings: string[]) {
  const translated = warnings
    .map((warning) => toUserFacingErrorMessage(warning))
    .map((warning) => warning.trim())
    .filter(Boolean)
    .filter((warning, index, collection) => collection.indexOf(warning) === index);

  if (translated.length === 0) {
    return null;
  }

  return translated.join(" ");
}
