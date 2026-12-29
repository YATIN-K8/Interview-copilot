"use client";
import { IntlProvider } from "use-intl";
import en from "./messages/en.json";

// Ship the static dictionary once in the practice bundle instead of serializing
// it into every server response.
export function PracticeIntl({ children }: { children: React.ReactNode }) {
  return <IntlProvider locale="en" messages={en} timeZone="UTC">{children}</IntlProvider>;
}
