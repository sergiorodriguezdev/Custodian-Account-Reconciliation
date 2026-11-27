import { useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetReconciliation,
  useAnalyzeReconciliation,
  getGetReconciliationQueryKey,
  type ReconciliationReport,
} from "@workspace/api-client-react";

// Session-only marker: lives in memory, gone on reload (by design).
let uploaded: { at: string; names: string[] } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useSessionUpload() {
  return useSyncExternalStore(subscribe, () => uploaded);
}

export function useReport() {
  return useGetReconciliation({
    query: {
      queryKey: getGetReconciliationQueryKey(),
      staleTime: Infinity,
      gcTime: Infinity,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  });
}

export function useResetReport() {
  const q = useReport();
  return {
    reset: async () => {
      const result = await q.refetch();
      if (result.isSuccess) {
        uploaded = null;
        emit();
      }
    },
    isResetting: q.isFetching,
  };
}

export function useUploadReport() {
  const qc = useQueryClient();
  return useAnalyzeReconciliation({
    mutation: {
      onSuccess: (report: ReconciliationReport, vars) => {
        qc.setQueryData(getGetReconciliationQueryKey(), report);
        uploaded = { at: new Date().toISOString(), names: vars.data.files.map((f) => f.name) };
        emit();
      },
    },
  });
}

export function errorMessage(e: unknown): string {
  if (!e) return "Unknown error";
  const anyE = e as { data?: { error?: string }; message?: string };
  return anyE.data?.error ?? anyE.message ?? String(e);
}
