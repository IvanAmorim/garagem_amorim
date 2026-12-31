import { auth } from "@/auth"
import { db } from "@/lib/db"

// O role é lido da base de dados: o do JWT fica desactualizado até novo login.
export async function getCurrentAdmin() {
  const session = await auth()
  if (!session?.user?.id) return null
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  })
  return user?.role === "ADMIN" ? user : null
}

export async function requireAdmin() {
  const admin = await getCurrentAdmin()
  if (!admin) throw new Error("Sem permissão")
  return admin
}
