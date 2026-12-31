"use server"

import { signIn } from "@/auth"
import { AuthError } from "next-auth"

export async function loginUser(
  _prevState: { error?: string },
  formData: FormData
): Promise<{ error?: string }> {
  try {
    await signIn("credentials", {
      email: formData.get("email") as string,
      password: formData.get("password") as string,
      redirectTo: "/dashboard",
    })
    return {}
  } catch (error) {
    if (error instanceof AuthError) {
      switch (error.type) {
        case "CredentialsSignin":
          return { error: "Email ou password incorretos." }
        default:
          return { error: "Erro ao iniciar sessão. Tente novamente." }
      }
    }
    throw error
  }
}
