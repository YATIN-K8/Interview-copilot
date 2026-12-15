import { DashboardSearch } from "./DashboardSearch";
export function DashboardTopbar({ searchPlaceholder }: { searchPlaceholder: string }) {
  return <div className="flex justify-end px-6 pt-4"><DashboardSearch placeholder={searchPlaceholder}/></div>;
}
