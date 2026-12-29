import { useState } from "react"
import { Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { ActionModal } from "@/components/ui/ActionModal"
import { formatTime, type HistoryFilter, type ProgressWeek, type SportFilter, weekLabel } from "@/lib/progress"
import { effortPoints } from "@/lib/training"
import { TextAction } from "./ProfileUI"

function EffortValue({ week, useTime }: { week: ProgressWeek, useTime: boolean }) {
  const points = effortPoints(week)
  const coverage = useTime ? `${week.timed} of ${week.count} timed` : `${week.rated} of ${week.count} rated`
  return (
    <View className="gap-0.5">
      <FeedText weight="700" className="text-lg tracking-tight text-ink">
        {useTime ? (week.count && !week.timed ? "—" : formatTime(week.duration))
          : points === null ? "—" : `${points} pts`}
      </FeedText>
      <FeedText className="text-xs text-ink-secondary">{week.count ? coverage : "No activities"}</FeedText>
    </View>
  )
}

export function RelativeEffort({ weeks, sport, openHistory }: {
  weeks: ProgressWeek[], sport: SportFilter, openHistory: (filter: HistoryFilter) => void
}) {
  const [show, setShow] = useState(false)
  const completed = weeks.slice(-3, -1).reverse()
  const useTime = !completed.some(week => week.rated)
  const name = sport === "all" ? "All sports" : feedSport(sport).label
  function open(week: ProgressWeek) {
    setShow(false)
    openHistory({ sport, week: week.monday })
  }
  return (
    <View className="grow rounded-2xl border border-line bg-surface px-4 pb-1 pt-4">
      <FeedText accessibilityRole="header" weight="700" className="text-base tracking-tight text-ink">Relative effort</FeedText>
      <FeedText className="mt-1 text-xs text-ink-secondary">{name} · {useTime ? "Time logged" : "Rated time"}</FeedText>
      <View className="grow pt-1">
        {completed.map(week => (
          <Pressable key={week.monday} accessibilityRole="button" onPress={() => open(week)}
            accessibilityHint="Open this week's activities" className="min-h-14 gap-0.5 py-2 active:opacity-60">
            <EffortValue week={week} useTime={useTime} />
            <FeedText className="text-xs text-ink-secondary">{weekLabel(week.monday)}</FeedText>
          </Pressable>
        ))}
      </View>
      <TextAction label={useTime ? "Rate efforts" : "Effort history"} onPress={() => setShow(true)} />
      <ActionModal visible={show} presentation="sheet" title="Relative effort" onClose={() => setShow(false)}>
        <ScrollView contentContainerStyle={{ paddingRight: 6 }}>
          <FeedText className="pb-4 text-sm leading-5 text-ink-secondary">
            Open a workout and rate how hard it felt from 1 to 10. We multiply its duration in minutes by your rating, then add the points for the week. A 30-minute run rated 4 adds 120 points.
          </FeedText>
          <FeedText className="pb-4 text-sm leading-5 text-ink-secondary">
            Scores include only rated, timed workouts. Compare weeks with similar coverage. Until you rate a workout in either of the last two complete weeks, the card compares time logged.
          </FeedText>
          <FeedText weight="700" className="pb-2 text-base text-ink">{name} · Past 12 weeks</FeedText>
          {[...weeks].reverse().map((week, index) => (
            <Pressable key={week.monday} accessibilityRole="button" onPress={() => open(week)}
              className="flex-row flex-wrap items-center justify-between gap-2 border-t border-line py-3 active:opacity-60">
              <View className="min-w-[140px] flex-1 gap-1">
                <FeedText weight="600" className="text-sm text-ink">{weekLabel(week.monday)}</FeedText>
                <FeedText className="text-xs text-ink-secondary">
                  {index === 0 ? "So far · " : ""}{week.count && !week.timed ? "Time unavailable" : formatTime(week.duration)}
                </FeedText>
              </View>
              <EffortValue week={week} useTime={false} />
            </Pressable>
          ))}
        </ScrollView>
      </ActionModal>
    </View>
  )
}
