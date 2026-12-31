import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { applyOperations, operationsSchema } from "@/lib/offline/apply-operations"

// Recebe o que foi anotado sem rede, enviado pela página ou pelo service worker.
export async function POST(request: Request) {
  if (!(await auth())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 })

  const parsed = operationsSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 })

  await applyOperations(parsed.data.operations)

  revalidatePath("/manutencoes", "layout")
  revalidatePath("/pedido-pecas")
  revalidatePath("/dashboard")
  revalidatePath("/veiculos", "layout")
  revalidatePath("/orcamentos", "layout")
  return NextResponse.json({ synced: parsed.data.operations.length })
}
