import type { ReactNode } from "react";
import type { ReconciliationReport } from "@workspace/api-client-react";
import { useReport, errorMessage } from "@/hooks/use-report";
import { ErrorState, LoadingState } from "@/components/bits";

export function WithReport({ children }: { children: (r: ReconciliationReport) => ReactNode }) {
  const q = useReport();
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  return <>{children(q.data)}</>;
}
