/**
 * An account the owner switched the session to with `/account <name>`.
 *
 * `before` is the organization that answered before the switch, null when no
 * response had come. `state`: `pending` until a response comes, `confirmed`
 * once another organization than `before` answered (or none was known), `same`
 * when the same one did, so the switch may not have taken.
 */
export type Switch = {
  name: string
  before: string | null
  state: 'pending' | 'confirmed' | 'same'
}

declare module 'claude-code' {
  /** The mod's own tool, so a hook on it type-checks before a session has listed it. */
  interface McpToolInputs {
    'mcp__account-status__account': { name?: string }
  }

  interface PluginState {
    /**
     * `account`: the name of the account the session started with; null until
     * `session.start` has found it. `choice`: the account switched to, null
     * while the session runs on the one it started with. `served`: the
     * organization the last model response named, null before any. `closed`: a
     * turn ended with no response heard, so the session's requests do not pass
     * the mod and cannot be switched. `started`: the switch `ACCOUNT_STATUS_START`
     * asks for as the session starts was made, so a reload does not make it again.
     */
    'account-status': {
      account: string | null
      choice: Shaped<Switch | null>
      served: string | null
      closed: boolean
      started: boolean
    }
  }
}
