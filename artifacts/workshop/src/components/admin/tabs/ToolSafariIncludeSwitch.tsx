import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminGetCohortToolSafari,
  useAdminSetCohortToolSafari,
  getAdminGetCohortToolSafariQueryKey,
  getAdminListCohortSectionsQueryKey,
  getAdminListCohortGroupsQueryKey,
} from "@workspace/api-client-react";
import { Switch } from "@/components/ui/switch";
import { isAdminAuthError } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

interface Props {
  cohortId: number;
}

/**
 * Per-cohort "Include Tool Safari" switch. Only the cohort's "tool-safari" row
 * counts; turning it off hides that row, it never deletes it.
 */
export function ToolSafariIncludeSwitch({ cohortId }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const stateQ = useAdminGetCohortToolSafari(cohortId);
  const setMut = useAdminSetCohortToolSafari();
  const [error, setError] = useState<string | null>(null);

  const included = stateQ.data?.included ?? false;

  const onChange = (next: boolean) => {
    setError(null);
    setMut.mutate(
      { cohortId, data: { included: next } },
      {
        onSuccess: (data) => {
          qc.setQueryData(getAdminGetCohortToolSafariQueryKey(cohortId), data);
          void qc.invalidateQueries({ queryKey: getAdminListCohortSectionsQueryKey(cohortId) });
          void qc.invalidateQueries({ queryKey: getAdminListCohortGroupsQueryKey(cohortId) });
          toast({ title: data.included ? "Tool Safari included" : "Tool Safari hidden" });
        },
        onError: (err) => {
          if (isAdminAuthError(err)) return;
          const msg = (err as { data?: { error?: string } })?.data?.error ?? "Couldn't change Tool Safari.";
          setError(msg);
        },
      },
    );
  };

  return (
    <div className="mb-4 rounded-md border bg-card p-4" data-testid="tool-safari-include">
      <label className="flex items-center gap-3 text-sm font-medium">
        <Switch
          checked={included}
          onCheckedChange={onChange}
          disabled={stateQ.isLoading || setMut.isPending}
          data-testid="switch-include-tool-safari"
        />
        Include Tool Safari in this cohort
      </label>
      <p className="mt-2 text-sm text-muted-foreground">
        Turning this off hides Tool Safari from participants. It doesn't delete it.
      </p>
      {error && (
        <p className="mt-2 text-sm text-destructive" role="alert" data-testid="tool-safari-include-error">
          {error}
        </p>
      )}
    </div>
  );
}
