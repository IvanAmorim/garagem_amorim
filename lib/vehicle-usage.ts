// Um carro ou carrinha conta quilómetros; um trator conta horas de trabalho.
// O contador é o mesmo campo (mileage): o tipo do veículo dá-lhe a unidade.

export const VEHICLE_KINDS = ["ROAD", "TRACTOR"] as const
export type VehicleKind = (typeof VEHICLE_KINDS)[number]

interface UsageInfo {
  kindLabel: string
  unit: string
  label: string
  currentLabel: string
  serviceInterval: number
}

const USAGE: Record<VehicleKind, UsageInfo> = {
  ROAD: {
    kindLabel: "Carro / carrinha",
    unit: "km",
    label: "Quilometragem",
    currentLabel: "Quilometragem atual",
    serviceInterval: 15000,
  },
  TRACTOR: {
    kindLabel: "Trator",
    unit: "h",
    label: "Horas de trabalho",
    currentLabel: "Horas de trabalho atuais",
    serviceInterval: 250,
  },
}

export function getUsageInfo(kind: VehicleKind | null | undefined): UsageInfo {
  return USAGE[kind ?? "ROAD"]
}

export function formatUsage(value: number, kind: VehicleKind | null | undefined): string {
  return `${value.toLocaleString("pt-PT")} ${getUsageInfo(kind).unit}`
}
