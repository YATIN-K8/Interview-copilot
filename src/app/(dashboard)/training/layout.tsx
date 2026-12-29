import { PracticeNav } from "@/training/components/PracticeNav";
import { PracticeIntl } from "@/training/Intl";

export default function PracticeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
    <PracticeIntl>
      <PracticeNav
        labels={labels}
        coding={Boolean((process.env.JUDGE0_TLS || process.env.JUDGE0_LOCAL_TOKEN))}
      >
        {children}
      </PracticeNav>
    </PracticeIntl>
  );
}
