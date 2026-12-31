import { z } from "zod"
import { db } from "@/lib/db"
import { setMaintenanceCompletedWithQuote } from "@/lib/job-status"
import { partsRequestItemSchema } from "@/lib/validations"

const id = z.string().min(1).max(64).regex(/^[\w-]+$/)

const operationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("notes"), maintenanceId: id, notes: z.string().max(20000) }),
  z.object({
    type: z.literal("partAdd"),
    maintenanceId: id,
    part: partsRequestItemSchema.extend({ id, reference: z.string().trim().max(100).nullish() }),
  }),
  z.object({ type: z.literal("partPurchased"), maintenanceId: id, partId: id, purchased: z.boolean() }),
  z.object({ type: z.literal("partRemove"), maintenanceId: id, partId: id }),
  z.object({ type: z.literal("complete"), maintenanceId: id }),
])

export const operationsSchema = z.object({ operations: operationSchema.array().max(500) })

type Operation = z.infer<typeof operationSchema>

// Cada operação pode chegar duas vezes (resposta perdida, nova tentativa): todas
// dão o mesmo resultado quando repetidas. A peça traz o id criado no telemóvel.
async function apply(operation: Operation) {
  const record = await db.maintenanceRecord.findUnique({
    where: { id: operation.maintenanceId },
    select: { id: true, quoteId: true, status: true },
  })
  // Manutenção apagada entretanto: a operação deixa de ter onde ser aplicada.
  if (!record) return

  switch (operation.type) {
    case "notes":
      await db.maintenanceRecord.update({
        where: { id: record.id },
        data: { notes: operation.notes.trim() || null },
      })
      return
    case "partAdd":
      await db.partsRequestItem.createMany({
        data: [
          {
            id: operation.part.id,
            maintenanceRecordId: record.id,
            description: operation.part.description,
            reference: operation.part.reference || null,
            quantity: operation.part.quantity,
          },
        ],
        skipDuplicates: true,
      })
      return
    case "partPurchased":
      await db.partsRequestItem.updateMany({
        where: { id: operation.partId, maintenanceRecordId: record.id },
        data: { purchased: operation.purchased },
      })
      return
    case "partRemove":
      await db.partsRequestItem.deleteMany({
        where: { id: operation.partId, maintenanceRecordId: record.id },
      })
      return
    case "complete":
      if (record.status === "OPEN") await setMaintenanceCompletedWithQuote(record, true)
      return
  }
}

export async function applyOperations(operations: Operation[]): Promise<void> {
  for (const operation of operations) await apply(operation)

  const touched = [...new Set(operations.map((operation) => operation.maintenanceId))]
  await db.maintenanceRecord.updateMany({ where: { id: { in: touched } }, data: { updatedAt: new Date() } })
}
