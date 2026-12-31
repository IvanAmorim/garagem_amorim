"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { createUser, deleteUser, updateUser } from "@/app/actions/users"
import { userCreateSchema, userUpdateSchema, type UserUpdateInput } from "@/lib/validations"
import { toast } from "@/hooks/use-toast"
import { formatDate } from "@/lib/utils"
import type { UserRole } from "@/types"

interface UserRow {
  id: string
  name: string | null
  email: string | null
  role: UserRole
  createdAt: Date
}

const roleLabels: Record<UserRole, string> = {
  ADMIN: "Administrador",
  MECHANIC: "Mecânico",
  VIEWER: "Leitura",
}

const roleVariants: Record<UserRole, "default" | "secondary" | "outline"> = {
  ADMIN: "default",
  MECHANIC: "secondary",
  VIEWER: "outline",
}

type FormTarget = { mode: "create" } | { mode: "edit"; user: UserRow }

export function UsersManager({ users, currentUserId }: { users: UserRow[]; currentUserId: string }) {
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null)

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Utilizadores</h1>
          <p className="text-sm text-muted-foreground">
            {users.length} utilizador{users.length !== 1 ? "es" : ""}
          </p>
        </div>
        <Button onClick={() => setFormTarget({ mode: "create" })}>
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Novo Utilizador</span>
        </Button>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead className="hidden sm:table-cell">Email</TableHead>
              <TableHead>Perfil</TableHead>
              <TableHead className="hidden md:table-cell">Criado em</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <p className="font-medium">
                    {user.name ?? "—"}
                    {user.id === currentUserId && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">(você)</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground sm:hidden">{user.email}</p>
                </TableCell>
                <TableCell className="hidden sm:table-cell">{user.email}</TableCell>
                <TableCell>
                  <Badge variant={roleVariants[user.role]}>{roleLabels[user.role]}</Badge>
                </TableCell>
                <TableCell className="hidden md:table-cell text-muted-foreground">
                  {formatDate(user.createdAt)}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Editar ${user.name ?? user.email}`}
                      onClick={() => setFormTarget({ mode: "edit", user })}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive hover:text-destructive"
                      aria-label={`Eliminar ${user.name ?? user.email}`}
                      disabled={user.id === currentUserId}
                      onClick={() => setDeleteTarget(user)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {formTarget && (
        <UserFormDialog target={formTarget} onClose={() => setFormTarget(null)} />
      )}
      {deleteTarget && (
        <DeleteUserDialog user={deleteTarget} onClose={() => setDeleteTarget(null)} />
      )}
    </>
  )
}

function UserFormDialog({ target, onClose }: { target: FormTarget; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()
  const editing = target.mode === "edit" ? target.user : null

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UserUpdateInput>({
    resolver: zodResolver(editing ? userUpdateSchema : userCreateSchema) as never,
    defaultValues: {
      name: editing?.name ?? "",
      email: editing?.email ?? "",
      role: editing?.role ?? "MECHANIC",
      password: "",
    },
  })

  const onSubmit = (data: UserUpdateInput) => {
    startTransition(async () => {
      const result = editing
        ? await updateUser(editing.id, data)
        : await createUser({ ...data, password: data.password ?? "" })
      if (result.success) {
        toast({ title: editing ? "Utilizador atualizado" : "Utilizador criado" })
        onClose()
      } else {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
      }
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Editar utilizador" : "Novo utilizador"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Deixe a password em branco para manter a atual."
              : "O utilizador entra com o email e a password definidos aqui."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="user-name">Nome *</Label>
            <Input id="user-name" autoComplete="off" {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="user-email">Email *</Label>
            <Input id="user-email" type="email" autoComplete="off" {...register("email")} />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="user-role">Perfil</Label>
            <select
              id="user-role"
              className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              {...register("role")}
            >
              {Object.entries(roleLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="user-password">{editing ? "Nova password" : "Password *"}</Label>
            <Input
              id="user-password"
              type="password"
              autoComplete="new-password"
              {...register("password")}
            />
            {errors.password && (
              <p className="text-xs text-destructive">{errors.password.message}</p>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isPending}>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteUserDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()

  const handleDelete = () => {
    startTransition(async () => {
      const result = await deleteUser(user.id)
      if (result.success) {
        toast({ title: "Utilizador eliminado" })
      } else {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
      }
      onClose()
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Eliminar utilizador</DialogTitle>
          <DialogDescription>
            Tem a certeza que quer eliminar <strong>{user.name ?? user.email}</strong>? Esta ação é
            irreversível. As manutenções deste técnico ficam sem técnico atribuído.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={isPending}>
              Cancelar
            </Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleDelete} disabled={isPending}>
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
