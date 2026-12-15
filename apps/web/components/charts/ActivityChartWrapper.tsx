"use client"

import dynamic from "next/dynamic"
import type { DistanceUnit, ElevationUnit } from "@repo/units"

const ActivityChartsClient = dynamic(() => import("./ActivityChart"), {
  ssr: false,
  loading: () => <div className="h-58 w-full bg-surface-muted motion-safe:animate-pulse rounded-2xl" />,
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