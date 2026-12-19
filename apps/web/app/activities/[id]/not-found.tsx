import RecoveryPage from "@/components/RecoveryPage"

export default function ActivityNotFound() {
  return (
    <RecoveryPage
      title="Activity unavailable"
      description="This activity may have been deleted or saved under a different account. Check your activity list or switch accounts."
      href="/activities"
      linkLabel="My activities"
    />
  )
}
