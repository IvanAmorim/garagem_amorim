import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getCurrentAdmin } from "@/lib/admin"

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await getCurrentAdmin())) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 })
  }

  const { id } = await params
  const screenshot = await db.suggestionScreenshot.findUnique({ where: { id } })
  if (!screenshot) {
    return NextResponse.json({ error: "Não encontrado" }, { status: 404 })
  }

  return new NextResponse(Buffer.from(screenshot.data), {
    headers: {
      "Content-Type": screenshot.mimeType,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
