"use client"

import { useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ApplicationDocumentCard } from "@/components/applications/ApplicationDocumentCard"
import { onboardingKeys, useApplicationPreview } from "@/lib/queries/onboarding"

export function DocumentsSection() {
  const queryClient = useQueryClient()
  const { data, isLoading, isError, refetch } = useApplicationPreview()

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    )
  }
  if (isError || !data) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        We couldn&apos;t load the documents you need.
        <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
      </div>
    )
  }
  if (data.requirements.length === 0) {
    return <p className="text-sm text-muted-foreground">No documents are required for this business type.</p>
  }

  return (
    <div className="space-y-3">
      {data.requirements.map((requirement) => (
        <ApplicationDocumentCard
          key={requirement.documentTypeId}
          api="/api/onboarding/documents"
          requirement={requirement}
          onChanged={() => queryClient.invalidateQueries({ queryKey: onboardingKeys.preview })}
        />
      ))}
    </div>
  )
}
