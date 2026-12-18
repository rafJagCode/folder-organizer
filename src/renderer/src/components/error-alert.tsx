import { CircleAlert } from 'lucide-react'
import type { ActionError } from '@renderer/lib/organizer'
import { Alert, AlertDescription, AlertTitle } from './ui/alert'

export function ErrorAlert({ error }: { error: ActionError }) {
  return (
    <Alert variant="destructive" className="border-destructive/30 bg-destructive/5">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>{error.title}</AlertTitle>
      {error.detail && <AlertDescription className="whitespace-pre-line [overflow-wrap:anywhere]">{error.detail}</AlertDescription>}
    </Alert>
  )
}
