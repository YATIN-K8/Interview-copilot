import { PracticeNav } from "@/training/components/PracticeNav";
import { IntlProvider } from "@/training/Intl";
import { getLanguage } from "@/training/locale";

export default async function PracticeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const language = await getLanguage();
  const labels = [
    "Overview",
    "Mock Interviews",
    "Question Bank",
    "Saved",
    "History",
    "Analytics",
    "New session",
  ];
  return (
    <IntlProvider {...language} timeZone="UTC">
      <PracticeNav
        labels={labels}
        coding={Boolean((process.env.JUDGE0_TLS || process.env.JUDGE0_LOCAL_TOKEN))}
      >
        {children}
      </PracticeNav>
    </IntlProvider>
  );
}
