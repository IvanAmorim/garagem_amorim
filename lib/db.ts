import { PrismaClient } from "@/app/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// O pg trata hoje `sslmode=require` como `verify-full` e avisa em cada arranque
// que isso muda na próxima versão maior; fixa-se o comportamento actual.
function withExplicitSslMode(connectionString: string) {
  const url = new URL(connectionString)
  if (url.searchParams.get("sslmode") === "require") {
    url.searchParams.set("sslmode", "verify-full")
  }
  return url.toString()
}

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set")
  }

  const pool = new pg.Pool({
    connectionString: withExplicitSslMode(connectionString),
    max: process.env.NODE_ENV === "production" ? 3 : 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  })
  const adapter = new PrismaPg(pool)

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  })
}

export const db = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db
