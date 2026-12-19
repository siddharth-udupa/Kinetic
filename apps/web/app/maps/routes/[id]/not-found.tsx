import RecoveryPage from "@/components/RecoveryPage"

export default function RouteNotFound() {
  return (
    <RecoveryPage
      title="Route unavailable"
      description="This route may have been deleted or saved under a different account. Check your saved routes or switch accounts."
      href="/maps/routes"
      linkLabel="My routes"
    />
  )
}
