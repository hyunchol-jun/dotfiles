declare module 'claude-code' {
  interface PluginState {
    /** `account`: the name the status line shows; null until `session.start` has found it. */
    'account-status': { account: string | null }
  }
}
