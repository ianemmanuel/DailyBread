import type { Metadata } from "next"
import { SharedQueue, type QueueParams } from "@/components/meals/SharedQueue"

export const metadata: Metadata = { title: "Option groups" }

export default function OptionGroupsPage({ searchParams }: { searchParams: QueueParams }) {
  return <SharedQueue kind="modifier-groups" searchParams={searchParams} />
}
