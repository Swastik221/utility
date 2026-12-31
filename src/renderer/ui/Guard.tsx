import { Component, type ReactNode } from 'react'
import { Btn } from './kit'

/** One broken page never takes the rest of the app with it. */
export class Guard extends Component<{ children: ReactNode; page: string }, { bad: boolean }> {
  override state = { bad: false }
  static getDerivedStateFromError = () => ({ bad: true })
  override componentDidUpdate(p: { page: string }) { if (p.page !== this.props.page && this.state.bad) this.setState({ bad: false }) }
  override render() { return this.state.bad ? <div className="page"><h1>This page hit a problem</h1><p className="empty">Your data is safe. Try the page again, or open another one.</p><Btn onClick={() => this.setState({ bad: false })}>Try again</Btn></div> : this.props.children }
}
