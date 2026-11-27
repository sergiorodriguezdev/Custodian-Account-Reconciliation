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
  const session = useSessionUpload();
  return useGetReconciliation({
    query: {
      queryKey: getGetReconciliationQueryKey(),
      staleTime: session ? Infinity : 60_000,
      refetchInterval: session ? false : 60_000,
      gcTime: Infinity,
      refetchOnMount: !session,
      refetchOnWindowFocus: !session,
      refetchOnReconnect: !session,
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
      onSuccess: async (report: ReconciliationReport, vars) => {
        await qc.cancelQueries({ queryKey: getGetReconciliationQueryKey() });
        uploaded = { at: new Date().toISOString(), names: vars.data.files.map((f) => f.name) };
        emit();
        qc.setQueryData(getGetReconciliationQueryKey(), report);
      },
    },
  });
}

export function errorMessage(e: unknown): string {
  if (!e) return "Unknown error";
  const anyE = e as { data?: { error?: string }; message?: string };
  return anyE.data?.error ?? anyE.message ?? String(e);
}
