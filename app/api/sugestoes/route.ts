import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { db } from "@/lib/db"
import {
  suggestionSchema,
  SUGGESTION_IMAGE_TYPES,
  SUGGESTION_MAX_SCREENSHOTS,
  SUGGESTION_MAX_SCREENSHOT_BYTES,
} from "@/lib/validations"

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
  }

  const formData = await request.formData()
  const parsed = suggestionSchema.safeParse({
    message: formData.get("message"),
    page: formData.get("page") || undefined,
  })
  if (!parsed.success) {
    return NextResponse.json({ error: "Escreva a sugestão" }, { status: 400 })
  }

  const files = formData.getAll("screenshots").filter((f): f is File => f instanceof File)
  if (files.length > SUGGESTION_MAX_SCREENSHOTS) {
    return NextResponse.json(
      { error: `Máximo de ${SUGGESTION_MAX_SCREENSHOTS} capturas` },
      { status: 400 }
    )
  }
  for (const file of files) {
    if (!SUGGESTION_IMAGE_TYPES.includes(file.type)) {
      return NextResponse.json({ error: "Só são aceites imagens JPG, PNG ou WEBP" }, { status: 400 })
    }
    if (file.size > SUGGESTION_MAX_SCREENSHOT_BYTES) {
      return NextResponse.json({ error: "Captura demasiado grande" }, { status: 400 })
    }
  }

  const screenshots = await Promise.all(
    files.map(async (file) => ({
      mimeType: file.type,
      data: new Uint8Array(await file.arrayBuffer()),
    }))
  )

  await db.suggestion.create({
    data: {
      message: parsed.data.message,
      page: parsed.data.page,
      userId: session.user.id,
      screenshots: { create: screenshots },
    },
  })

  return NextResponse.json({ success: true }, { status: 201 })
}
