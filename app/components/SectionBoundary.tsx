"use client";

import { Component, type ReactNode } from "react";

type Props = { children: ReactNode; label: string };
type State = { failed: boolean };

/** Keeps one failing section (e.g. the job list) from taking down the rest of the page. */
export default class SectionBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    // Name only: the message can contain details we do not want in logs.
    console.error(`${this.props.label} failed to render`, error.name);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-xl border border-line bg-surface p-6 text-soft">
        <p className="text-bright">The {this.props.label} could not be shown.</p>
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          className="mt-3 rounded-lg border border-line bg-raised px-3.5 py-2 text-sm text-soft transition hover:border-beacon/60 hover:text-bright"
        >
          Try again
        </button>
      </div>
    );
  }
}
