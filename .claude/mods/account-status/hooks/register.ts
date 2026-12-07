import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const DIM = '\x1b[2m'
const RESET = '\x1b[0m'

const account = atom({ plugin: 'account-status', key: 'account' } as const, null)

/**
 * Writes the session's Claude account at the end of the status line, dim like
 * the segments beside it: the AGENTDECK_ACCOUNT label where the environment
 * names one (the same label the Agent Deck app shows), else the email of the
 * login stored on this machine.
 *
 * `$.session.identity()` is not used: the built-in privacy mod answers a
 * person's mod `{ deny }`, so the login record is read from the config file.
 * `$.ui.status` is not used either: the engine draws it as a yellow warning.
 */
export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const label = (await $.env.get('AGENTDECK_ACCOUNT'))?.trim()
    const hasToken = Boolean(await $.env.get('CLAUDE_CODE_OAUTH_TOKEN'))

    // A token in the environment signs in as an account the stored login
    // does not name, so the stored email would be the wrong one.
    const name =
      label || (hasToken ? 'token (no AGENTDECK_ACCOUNT label)' : await storedEmail($))

    await update($, account, () => name ?? 'unknown account')
    // Clears the pinned line a version before 0.2.0 left in a running session.
    $.ui.status(undefined)

    return next(e)
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const name = await read($, account)

    if (name === null) {
      return next(e)
    }

    const tail = `${DIM}${name}${RESET}`
    const line = e.props.text?.replace(/\n+$/, '')
    const text = line ? `${line} ${tail}` : tail

    return next({ ...e, props: { ...e.props, text } })
  })
}

async function storedEmail($: EngineInterface): Promise<string | undefined> {
  const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) ?? (await $.env.get('HOME'))

  try {
    const config: unknown = JSON.parse(await $.fs.read(`${dir}/.claude.json`))
    const email = (config as { oauthAccount?: { emailAddress?: unknown } }).oauthAccount
      ?.emailAddress

    return typeof email === 'string' && email !== '' ? email : undefined
  } catch {
    return undefined
  }
}
