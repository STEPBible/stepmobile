import { IBibleCrossReference, IBibleNote } from '@bible-engine/core'
import { createNavigationContainerRef } from '@react-navigation/native'

export type RootStackParamList = {
  Home: undefined
  Search: undefined
  Books: undefined
  Versions: undefined
  Onboarding: undefined
  OfflineLoading: undefined
  OfflineSuccess: undefined
  Strongs: { payloadId: string }
  CrossReferences: { payloadId: string }
  Footnotes: { payloadId: string }
  Settings: undefined
}

export interface SheetPayloads {
  Strongs: { strongs: string[]; onClose?: () => void }
  CrossReferences: { crossReferences: IBibleCrossReference[] }
  Footnotes: { notes: IBibleNote[] }
}

export type SheetName = keyof SheetPayloads

/** Lets components that aren't screens (each tappable word, for example) navigate. */
export const navigationRef = createNavigationContainerRef<RootStackParamList>()

// Sheet content (phrases, notes, references) can hold parent links and isn't serializable, so
// it stays here and the route only carries an id.
const payloads = new Map<string, unknown>()
let nextPayloadId = 0

export function openSheet<S extends SheetName>(sheet: S, payload: SheetPayloads[S]) {
  if (!navigationRef.isReady()) return
  const payloadId = String(nextPayloadId++)
  payloads.set(payloadId, payload)
  // the generic `S` defeats navigate()'s overloads; every sheet route takes `{ payloadId }`
  navigationRef.navigate(sheet as SheetName as any, { payloadId })
}

export function openSettings() {
  if (navigationRef.isReady()) navigationRef.navigate('Settings')
}

export function getSheetPayload<S extends SheetName>(payloadId: string) {
  return payloads.get(payloadId) as SheetPayloads[S] | undefined
}

export function releaseSheetPayload(payloadId: string) {
  payloads.delete(payloadId)
}
