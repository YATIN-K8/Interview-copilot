import { notFound } from "next/navigation";
import { LocalReport } from "@/components/local-report";

export default function LocalInterview() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.ANTIFIRM_SYNTHETIC_PREVIEW !== "1"
  )
    notFound();
  return <LocalReport />;
}
