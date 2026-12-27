import type { Metadata } from "next"
import { SharedQueue, type QueueParams } from "@/components/meals/SharedQueue"

export const metadata: Metadata = { title: "Add-ons" }

export default function AddOnsPage({ searchParams }: { searchParams: QueueParams }) {
  return <SharedQueue kind="add-ons" searchParams={searchParams} />
}
