"use client"

import dynamic from "next/dynamic"
import type { DistanceUnit, ElevationUnit } from "@repo/units"

const ActivityChartsClient = dynamic(() => import("./ActivityChart"), {
  ssr: false,
  loading: () => <div className="h-115 w-full bg-surface-muted animate-pulse rounded" />,
})

type ActivityChartsProps = {
  distanceData: number[]
  altitudeData: number[]
  distanceUnit: DistanceUnit
  elevationUnit: ElevationUnit
}

export default function ActivityChartWrapper({
  distanceData,
  altitudeData,
  distanceUnit,
  elevationUnit,
}: ActivityChartsProps) {
  return (
    <ActivityChartsClient
      distanceData={distanceData}
      altitudeData={altitudeData}
      distanceUnit={distanceUnit}
      elevationUnit={elevationUnit}
    />
  )
}