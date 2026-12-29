import type { Metadata } from "next"
import { SharedQueue, type QueueParams } from "@/components/meals/SharedQueue"

export const metadata: Metadata = { title: "Menu names" }

export default function MenuNamesPage({ searchParams }: { searchParams: QueueParams }) {
  return <SharedQueue kind="labels" searchParams={searchParams} />
}
