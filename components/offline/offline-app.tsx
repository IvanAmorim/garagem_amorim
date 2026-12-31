"use client"

/* eslint-disable @next/next/no-html-link-for-pages --
   Sem rede a navegação tem de ser um pedido de página inteiro, para o service
   worker responder com esta app; o <Link> pediria dados que não existem. */

import { randomId } from "@/lib/uuid"
import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, CheckCircle2, RefreshCw, WifiOff, Wrench } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { PartsList, type NewPart } from "@/components/pecas/parts-list"
import { enqueue, getJob, getJobs, getOutbox, putJob } from "@/lib/offline/store"
import { flushOutbox, requestBackgroundSync } from "@/lib/offline/sync"
import type { OfflineJob, OfflineOperation } from "@/lib/offline/types"

// A app offline abre no endereço que falhou: /manutencoes/<id> mostra essa folha.
function jobIdFromPath(): string | null {
  return window.location.pathname.match(/^\/manutencoes\/([\w-]+)$/)?.[1] ?? null
}

interface LocalState {
  jobs: OfflineJob[]
  job: OfflineJob | null
  pending: number
}

async function readLocalState(): Promise<LocalState> {
  const id = jobIdFromPath()
  const [all, current, outbox] = await Promise.all([getJobs(), id ? getJob(id) : undefined, getOutbox()])
  return {
    jobs: all.filter((item) => !item.completedOffline),
    job: current && !current.completedOffline ? current : null,
    pending: outbox.length,
  }
}

type JobChange = (job: OfflineJob) => OfflineJob

export function OfflineApp() {
  const [state, setState] = useState<LocalState | null>(null)
  const [connecting, setConnecting] = useState(false)
  // As gravações seguem uma atrás da outra: cada uma parte do que a anterior deixou.
  const queue = useRef(Promise.resolve())

  const load = useCallback(() => readLocalState().then(setState), [])

  // Com rede outra vez: sincroniza e volta à app normal.
  const reconnect = useCallback(async () => {
    setConnecting(true)
    const result = await flushOutbox()
    if (result !== "failed") {
      try {
        const response = await fetch(window.location.href, { method: "HEAD", cache: "no-store" })
        if (response.ok || response.redirected) return window.location.reload()
      } catch {}
    }
    await load()
    setConnecting(false)
  }, [load])

  useEffect(() => {
    readLocalState().then(setState)
    window.addEventListener("online", reconnect)
    return () => window.removeEventListener("online", reconnect)
  }, [load, reconnect])

  const save = (id: string, change: JobChange, operation: OfflineOperation) => {
    queue.current = queue.current.then(async () => {
      const stored = await getJob(id)
      if (!stored) return
      await putJob(change(stored))
      await enqueue(operation)
      await requestBackgroundSync()
      await load()
    })
    return queue.current
  }

  const { jobs, job, pending } = state ?? { jobs: null, job: null, pending: 0 }

  return (
    <div className="mx-auto min-h-full max-w-2xl space-y-4 p-4">
      <div className="flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3">
        <WifiOff className="h-4 w-4 shrink-0" />
        <div className="flex-1 text-sm">
          <p className="font-medium">Modo offline</p>
          <p className="text-xs text-muted-foreground">
            {pending > 0
              ? `${pending} alteraç${pending === 1 ? "ão" : "ões"} por sincronizar. Seguem sozinhas quando houver rede.`
              : "O que anotar aqui é enviado quando houver rede."}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={reconnect} disabled={connecting}>
          <RefreshCw className={connecting ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          Ligar
        </Button>
      </div>

      {jobs === null ? null : job ? (
        <JobSheet key={job.id} job={job} onSave={(change, operation) => save(job.id, change, operation)} />
      ) : (
        <JobList jobs={jobs} missing={jobIdFromPath() !== null || !/^\/(manutencoes|dashboard|offline)?$/.test(window.location.pathname)} />
      )}
    </div>
  )
}

function JobList({ jobs, missing }: { jobs: OfflineJob[]; missing: boolean }) {
  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold">Manutenções em aberto</h1>
        <p className="text-sm text-muted-foreground">
          {missing ? "Essa página precisa de rede. Sem rede pode trabalhar nestas folhas de serviço." : "Disponíveis sem rede."}
        </p>
      </div>
      {jobs.length === 0 && (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          Não há manutenções guardadas neste telemóvel. Abra a app com rede uma vez para as guardar.
        </Card>
      )}
      {jobs.map((item) => (
        <a key={item.id} href={`/manutencoes/${item.id}`} className="block">
          <Card className="flex items-start gap-3 p-4 hover:shadow-sm">
            <div className="rounded-full bg-muted p-2">
              <Wrench className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{item.title}</p>
              <p className="text-xs text-muted-foreground">{item.subtitle}</p>
              <p className="mt-1 line-clamp-2 text-sm">{item.description}</p>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">{item.date}</span>
          </Card>
        </a>
      ))}
    </div>
  )
}

function JobSheet({
  job,
  onSave,
}: {
  job: OfflineJob
  onSave: (change: JobChange, operation: OfflineOperation) => Promise<void>
}) {
  const [notes, setNotes] = useState(job.notes)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const changeNotes = (value: string) => {
    setNotes(value)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      void onSave((stored) => ({ ...stored, notes: value }), { type: "notes", maintenanceId: job.id, notes: value })
    }, 600)
  }

  const addPart = (part: NewPart) => {
    const added = {
      id: randomId(),
      description: part.description,
      reference: part.reference || null,
      quantity: part.quantity,
    }
    return onSave(
      (stored) => ({ ...stored, parts: [...stored.parts, { ...added, purchased: false }] }),
      { type: "partAdd", maintenanceId: job.id, part: added }
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <Button asChild variant="ghost" size="icon-sm">
          <a href="/manutencoes" aria-label="Voltar às manutenções">
            <ArrowLeft className="h-4 w-4" />
          </a>
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold">Folha de Serviço</h1>
            {job.typeLabel && <Badge variant="secondary">{job.typeLabel}</Badge>}
          </div>
          <p className="text-sm font-medium">{job.title}</p>
          <p className="text-sm text-muted-foreground">{job.subtitle}</p>
        </div>
      </div>

      <Card className="space-y-2 p-4">
        <p className="text-sm">{job.description}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 border-t pt-2 text-xs text-muted-foreground">
          <span>{job.date}</span>
          {job.usage && <span>{job.usage}</span>}
          {job.nextService && <span>Próxima revisão: {job.nextService}</span>}
          {job.quoteNumber && <span>{job.quoteNumber}</span>}
        </p>
      </Card>

      <Card className="space-y-2 p-4">
        <h2 className="font-semibold">Notas</h2>
        <Textarea
          rows={5}
          aria-label="Notas da folha de serviço"
          placeholder="Anotações durante a reparação: o que foi encontrado, medições, o que falta fazer…"
          value={notes}
          onChange={(event) => changeNotes(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">Guardado no telemóvel</p>
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Pedido de Peças</h2>
        <PartsList
          items={job.parts.map((part) => ({ ...part, key: part.id }))}
          copyHeader={job.title}
          onAdd={addPart}
          onRemove={(key) =>
            onSave(
              (stored) => ({ ...stored, parts: stored.parts.filter((part) => part.id !== key) }),
              { type: "partRemove", maintenanceId: job.id, partId: key }
            )
          }
          onTogglePurchased={(key, purchased) =>
            onSave(
              (stored) => ({
                ...stored,
                parts: stored.parts.map((part) => (part.id === key ? { ...part, purchased } : part)),
              }),
              { type: "partPurchased", maintenanceId: job.id, partId: key, purchased }
            )
          }
        />
      </Card>

      {job.materials.length > 0 && (
        <Card className="space-y-2 p-4">
          <h2 className="font-semibold">Materiais ({job.materials.length})</h2>
          <ul className="space-y-1 text-sm">
            {job.materials.map((item, index) => (
              <li key={index}>
                {item.quantity} × {item.description}
                {item.reference && <span className="ml-2 font-mono text-xs text-muted-foreground">{item.reference}</span>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Material, mão de obra e faturas precisam de rede.</p>
        </Card>
      )}

      <Button
        className="w-full"
        onClick={() => {
          // As notas ainda por gravar seguem antes de fechar o serviço.
          if (timer.current) clearTimeout(timer.current)
          void onSave((stored) => ({ ...stored, notes }), { type: "notes", maintenanceId: job.id, notes })
          void onSave((stored) => ({ ...stored, completedOffline: true }), { type: "complete", maintenanceId: job.id })
        }}
      >
        <CheckCircle2 className="h-4 w-4" />
        Concluir serviço
      </Button>
    </div>
  )
}
