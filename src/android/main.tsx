import '../renderer/ui/base.css'
import '../renderer/ui/main.css'
import './mobile.css'
import { findDevice } from './device'
import { createHost } from './host'

// The pages expect the computer's bridge to be there before they load, so the phone's own comes first.
const host = await createHost(await findDevice())
window.mascot = host.bridge
const { start } = await import('./app')
start(host)
