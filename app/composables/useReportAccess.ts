export function useReportAccess() {
  const session = useSessionStore()
  const canViewReport = computed(
    () =>
      session.isAllowed('create report') || !session.isAllowed('vpn access'),
  )

  return { canViewReport }
}
