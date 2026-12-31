import { redirect } from "next/navigation"
import type { Metadata } from "next"
import { getSuggestions } from "@/app/actions/suggestions"
import { getCurrentAdmin } from "@/lib/admin"
import { SuggestionList } from "@/components/sugestoes/suggestion-list"

export const metadata: Metadata = { title: "Sugestões" }

export default async function SugestoesPage() {
  if (!(await getCurrentAdmin())) redirect("/dashboard")

  const suggestions = await getSuggestions()
  const open = suggestions.filter((s) => !s.resolved).length

  return (
    <div className="p-4 lg:p-6 space-y-4 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold">Sugestões</h1>
        <p className="text-sm text-muted-foreground">
          {open} por tratar · {suggestions.length} no total
        </p>
      </div>
      <SuggestionList suggestions={suggestions} />
    </div>
  )
}
