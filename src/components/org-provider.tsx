"use client";
import { readStoredValue } from "@/lib/migrated-storage";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { trpc } from "@/lib/trpc/client";
import { useAuth } from "@/components/auth-provider";

const STORAGE_KEY = "antifirm:currentOrgId";

export interface OrgInfo {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  role: string;
}

interface OrgContextValue {
  initialProjects?: import("./project-provider").ProjectInfo[];
  bootstrapTime?: number;
  orgs: OrgInfo[];
  currentOrg: OrgInfo | null;
  setCurrentOrg: (orgId: string) => void;
  isLoading: boolean;
}

const EMPTY_ORGS: OrgInfo[] = [];

const OrgContext = createContext<OrgContextValue>({
  orgs: [],
  currentOrg: null,
  setCurrentOrg: () => {},
  isLoading: true,
});

export function OrgProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return readStoredValue(STORAGE_KEY);
    }
    return null;
  });

  const [preferred] = useState(() => selectedOrgId && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(selectedOrgId) ? selectedOrgId : null);
  const { data, isLoading, dataUpdatedAt } = trpc.organization.bootstrap.useQuery(
    { preferred }, { staleTime: 30_000, enabled: !!user && !authLoading },
  );
  const orgs = data?.orgs ?? EMPTY_ORGS;

  const currentOrg = useMemo(() => {
    if (orgs.length === 0) return null;
    const found = orgs.find((o) => o.id === selectedOrgId);
    return found ?? orgs[0];
  }, [orgs, selectedOrgId]);

  useEffect(() => {
    if (currentOrg && typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, currentOrg.id);
    }
  }, [currentOrg]);

  const setCurrentOrg = useCallback((orgId: string) => {
    setSelectedOrgId(orgId);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, orgId);
    }
  }, []);

  const value = useMemo<OrgContextValue>(
    () => ({
      initialProjects: data?.organizationId === currentOrg?.id ? data?.projects : undefined,
      bootstrapTime: dataUpdatedAt,
      orgs,
      currentOrg: currentOrg as OrgInfo | null,
      setCurrentOrg,
      isLoading,
    }),
    [orgs, currentOrg, setCurrentOrg, isLoading, data, dataUpdatedAt],
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg() {
  return useContext(OrgContext);
}
