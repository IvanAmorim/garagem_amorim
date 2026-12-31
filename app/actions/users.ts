"use server"

import bcrypt from "bcryptjs"
import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { auth } from "@/auth"
import {
  userCreateSchema,
  userUpdateSchema,
  type UserCreateInput,
  type UserUpdateInput,
} from "@/lib/validations"
import type { ActionResult } from "@/types"

const USERS_PATH = "/utilizadores"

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

async function requireAdmin() {
  const admin = await getCurrentAdmin()
  if (!admin) throw new Error("Sem permissão")
  return admin
}

async function isLastAdmin(userId: string) {
  const otherAdmins = await db.user.count({
    where: { role: "ADMIN", id: { not: userId } },
  })
  return otherAdmins === 0
}

export async function getUsers() {
  await requireAdmin()
  return db.user.findMany({
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  })
}

export async function createUser(data: UserCreateInput): Promise<ActionResult> {
  await requireAdmin()
  const parsed = userCreateSchema.safeParse(data)
  if (!parsed.success) return { success: false, error: "Dados inválidos" }

  const existing = await db.user.findUnique({ where: { email: parsed.data.email } })
  if (existing) return { success: false, error: "Este email já está registado" }

  await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      password: await bcrypt.hash(parsed.data.password, 12),
    },
  })

  revalidatePath(USERS_PATH)
  return { success: true, data: undefined }
}

export async function updateUser(id: string, data: UserUpdateInput): Promise<ActionResult> {
  await requireAdmin()
  const parsed = userUpdateSchema.safeParse(data)
  if (!parsed.success) return { success: false, error: "Dados inválidos" }

  const user = await db.user.findUnique({ where: { id } })
  if (!user) return { success: false, error: "Utilizador não encontrado" }

  const emailOwner = await db.user.findUnique({ where: { email: parsed.data.email } })
  if (emailOwner && emailOwner.id !== id) {
    return { success: false, error: "Este email já está registado" }
  }

  if (user.role === "ADMIN" && parsed.data.role !== "ADMIN" && (await isLastAdmin(id))) {
    return { success: false, error: "Tem de existir pelo menos um administrador" }
  }

  await db.user.update({
    where: { id },
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      ...(parsed.data.password
        ? { password: await bcrypt.hash(parsed.data.password, 12) }
        : {}),
    },
  })

  revalidatePath(USERS_PATH)
  return { success: true, data: undefined }
}

export async function deleteUser(id: string): Promise<ActionResult> {
  const admin = await requireAdmin()
  if (admin.id === id) {
    return { success: false, error: "Não pode eliminar a sua própria conta" }
  }

  const user = await db.user.findUnique({ where: { id } })
  if (!user) return { success: false, error: "Utilizador não encontrado" }

  if (user.role === "ADMIN" && (await isLastAdmin(id))) {
    return { success: false, error: "Tem de existir pelo menos um administrador" }
  }

  await db.user.delete({ where: { id } })

  revalidatePath(USERS_PATH)
  return { success: true, data: undefined }
}
