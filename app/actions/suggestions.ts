"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/admin"
import type { ActionResult } from "@/types"

const SUGGESTIONS_PATH = "/sugestoes"

export async function getSuggestions() {
  await requireAdmin()
  return db.suggestion.findMany({
    select: {
      id: true,
      message: true,
      page: true,
      resolved: true,
      createdAt: true,
      user: { select: { name: true, email: true } },
      screenshots: { select: { id: true } },
    },
    orderBy: [{ resolved: "asc" }, { createdAt: "desc" }],
  })
}

export async function setSuggestionResolved(id: string, resolved: boolean): Promise<ActionResult> {
  await requireAdmin()
  await db.suggestion.update({ where: { id }, data: { resolved } })
  revalidatePath(SUGGESTIONS_PATH)
  return { success: true, data: undefined }
}

export async function deleteSuggestion(id: string): Promise<ActionResult> {
  await requireAdmin()
  await db.suggestion.delete({ where: { id } })
  revalidatePath(SUGGESTIONS_PATH)
  return { success: true, data: undefined }
}
