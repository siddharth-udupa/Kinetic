"use client"

import { useEffect, useRef, useState, type SubmitEvent } from "react"
import { Bike, Footprints, Mountain, PersonStanding, Waves } from "lucide-react"
import { ACTIVITY_TYPES, type ActivityTypes } from "@repo/types"
import SegmentedControl from "@/components/SegmentedControl"
import { CONTROL, DescriptionField, Field, highlightField, TitleField } from "./FormFields"
import { emptyEntry, localMinute, numericInput, validateEntry, type Entry, type Units } from "@repo/validation/upload"
import { SubmitAction, useSubmission } from "./Submission"

const ICONS = { run: Footprints, walk: PersonStanding, ride: Bike, hike: Mountain, swim: Waves }
const SPORTS = ACTIVITY_TYPES.map(value => {
  const Icon = ICONS[value]
  return {
    value,
    label: value[0].toUpperCase() + value.slice(1),
    preview: <Icon size={22} className="mx-auto" />,
  }
})
const DISTANCE = [{ label: "km", value: "metric" }, { label: "mi", value: "imperial" }] as const
const ELEVATION = [{ label: "m", value: "meters" }, { label: "ft", value: "feet" }] as const
const DURATION = [["hr", "Hours"], ["min", "Minutes"], ["sec", "Seconds"]] as const
const GRID = "grid items-start gap-4 sm:grid-cols-2 sm:gap-x-5"

function Measurement<T extends string>({ id, label, value, onChange, unit, options, onUnit, required, error }: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  unit: T
  options: readonly { label: string; value: T }[]
  onUnit: (unit: T) => void
  required?: boolean
  error?: string
}) {
  return (
    <Field id={id} label={label} optional={!required} error={error}>
      <div className="grid grid-cols-[1fr_7rem] gap-2 [&_fieldset_label]:text-base">
        <input
          id={id}
          required={required}
          inputMode="decimal"
          placeholder="0"
          value={value}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={event => {
            const next = numericInput(event.target.value, true)
            if (next !== null) onChange(next)
          }}
          className={`${CONTROL} px-3 text-lg tabular-nums`}
        />
        <SegmentedControl label={`${label} unit`} options={options} value={unit} onChange={onUnit} />
      </div>
    </Field>
  )
}

export default function ManualForm({ accountId }: { accountId: string }) {
  const [entry, setEntry] = useState(emptyEntry)
  const [sport, setSport] = useState<ActivityTypes>("run")
  const [units, setUnits] = useState<Units>({ distanceUnit: "metric", elevUnitGain: "meters", elevUnitLoss: "meters" })
  const [now, setNow] = useState<Date | null>(null)
  const [futureStart, setFutureStart] = useState(false)
  const stopTime = useRef<HTMLInputElement>(null)
  const [incompleteStop, setIncompleteStop] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const { submit, status, error, setError } = useSubmission(accountId)

  // The initial value and the picker limit must follow the browser's local clock.
  useEffect(() => {
    const initial = new Date()
    setNow(initial)
    setEntry(previous => ({ ...previous, startTime: localMinute(initial) }))
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  function change(field: keyof Entry, value: string) {
    setEntry(previous => ({ ...previous, [field]: value }))
  }

  const { errors } = validateEntry(entry, units, now ?? new Date(), attempted && incompleteStop)
  const startError = futureStart ? "Start time can’t be in the future." : attempted ? errors.startTime : undefined
  const durationError = (attempted && errors.hr) || errors.min || errors.sec

  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    setError("")
    // A partially edited datetime-local can have an empty value without a change event.
    const badStop = stopTime.current?.validity.badInput ?? false
    setIncompleteStop(badStop)
    const { errors, start, end, ...metrics } = validateEntry(entry, units, new Date(), badStop)
    const first = Object.keys(errors)[0]
    if (first) {
      const input = event.currentTarget.querySelector<HTMLInputElement>(`#manual-${first}`)
      if (input) highlightField(input)
      return
    }

    submit({
      source: "manual",
      data: {
        title: entry.title.trim(),
        description: String(new FormData(event.currentTarget).get("description") ?? "").trim(),
        type: sport,
        ...metrics,
        startTime: start.toISOString(),
        endTime: entry.endTime ? end.toISOString() : undefined,
        metaData: units,
      },
    })
  }

  return (
    <form onSubmit={save} onChange={() => setError("")} noValidate autoComplete="off">
      <fieldset disabled={status !== "idle"} className="min-w-0 space-y-5">
        <section className="space-y-4">
          <TitleField
            id="manual-title"
            value={entry.title}
            onChange={value => change("title", value)}
            error={attempted ? errors.title : undefined}
          />
          <div className="space-y-1.5 sm:[&_label]:text-base">
            <p className="text-base font-semibold">Sport</p>
            <SegmentedControl label="Sport" name="manual-sport" options={SPORTS} value={sport} onChange={setSport} />
          </div>
          <div className={GRID}>
            <Field id="manual-startTime" label="Start time" error={startError}>
              <input
                id="manual-startTime"
                type="datetime-local"
                required
                max={now ? localMinute(now) : undefined}
                value={entry.startTime}
                onFocus={() => setNow(new Date())}
                onChange={event => {
                  const value = event.target.value
                  const future = new Date(value) > new Date()
                  setFutureStart(future)
                  change("startTime", future ? "" : value)
                }}
                aria-invalid={!!startError}
                aria-describedby={startError ? "manual-startTime-error" : undefined}
                className={`${CONTROL} h-11 cursor-pointer px-3 text-base`}
              />
            </Field>
            <Field id="manual-endTime" label="Stop time" optional error={errors.endTime}>
              <input
                ref={stopTime}
                id="manual-endTime"
                type="datetime-local"
                min={entry.startTime || undefined}
                value={entry.endTime}
                onInput={event => setIncompleteStop(event.currentTarget.validity.badInput)}
                onChange={event => change("endTime", event.target.value)}
                aria-invalid={!!errors.endTime}
                aria-describedby={errors.endTime ? "manual-endTime-error" : undefined}
                className={`${CONTROL} h-11 cursor-pointer px-3 text-base`}
              />
            </Field>
          </div>
        </section>

        <section className="border-t border-line pt-4">
          <h2 className="mb-3 text-2xl font-bold tracking-tight">Workout metrics</h2>
          <div className={GRID}>
            <Measurement
              id="manual-distance" label="Distance" required
              value={entry.distance} onChange={value => change("distance", value)}
              unit={units.distanceUnit} options={DISTANCE}
              onUnit={distanceUnit => setUnits({ ...units, distanceUnit })}
              error={attempted ? errors.distance : undefined}
            />
            <Field id="manual-hr" label="Duration" error={durationError}>
              <div
                data-field-border
                className={`${CONTROL} flex h-12.5 items-center divide-x divide-line text-lg tabular-nums`}
              >
                {DURATION.map(([key, label]) => (
                  <label key={key} className="flex min-w-0 flex-1 items-center gap-1 pr-2">
                    <input
                      id={`manual-${key}`}
                      aria-label={label}
                      aria-invalid={!!durationError && !!errors[key]}
                      aria-describedby={durationError ? "manual-hr-error" : undefined}
                      inputMode="numeric"
                      placeholder="0"
                      value={entry[key]}
                      onChange={event => {
                        const next = numericInput(event.target.value, false)
                        if (next !== null) change(key, next)
                      }}
                      className="min-w-0 flex-1 text-center outline-none placeholder:text-ink-muted focus:bg-accent-soft"
                    />
                    <span className="text-base text-ink-secondary">{key}</span>
                  </label>
                ))}
              </div>
            </Field>
            <Measurement
              id="manual-elevationGain" label="Elevation gain"
              value={entry.elevationGain} onChange={value => change("elevationGain", value)}
              unit={units.elevUnitGain} options={ELEVATION}
              onUnit={elevUnitGain => setUnits({ ...units, elevUnitGain })}
              error={attempted ? errors.elevationGain : undefined}
            />
            <Measurement
              id="manual-elevationLoss" label="Elevation loss"
              value={entry.elevationLoss} onChange={value => change("elevationLoss", value)}
              unit={units.elevUnitLoss} options={ELEVATION}
              onUnit={elevUnitLoss => setUnits({ ...units, elevUnitLoss })}
              error={attempted ? errors.elevationLoss : undefined}
            />
          </div>
        </section>

        <DescriptionField id="manual-description" />
      </fieldset>
      <SubmitAction status={status} error={error} />
    </form>
  )
}
