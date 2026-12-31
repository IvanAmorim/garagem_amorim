import { redirect } from "next/navigation"
import type { Metadata } from "next"
import { getUsers } from "@/app/actions/users"
import { getCurrentAdmin } from "@/lib/admin"
import { UsersManager } from "@/components/utilizadores/users-manager"

export const metadata: Metadata = { title: "Utilizadores" }

export default async function UtilizadoresPage() {
  const admin = await getCurrentAdmin()
  if (!admin) redirect("/dashboard")

  const users = await getUsers()

  return (
    <div className="p-4 lg:p-6 space-y-4 max-w-4xl">
      <UsersManager users={users} currentUserId={admin.id} />
    </div>
  )
}
