export function formatDateAndTime(
  timestamp: Date | string | number | null | undefined,
  timeFormat?: "12h" | "24h"
): { date: string, time: string } {
  if (!timestamp) return { date: "", time: "" }
  const dateObj = timestamp instanceof Date ? timestamp : new Date(timestamp)
  if (Number.isNaN(dateObj.getTime())) return { date: "", time: "" }
  const formattedDate = `${String(dateObj.getDate()).padStart(2, '0')}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${dateObj.getFullYear()}`
  const formattedTime = dateObj.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: timeFormat === '12h'
  })

  return { date: formattedDate, time: formattedTime }
}