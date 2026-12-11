import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Switch } from '../types'
import { isModelRequest, organizationOf, settled, takesToken, withToken } from './switch'

const DIM = '\x1b[2m'
const RESET = '\x1b[0m'
const COMMAND = 'account'
/** The name that means the credential the session started with. */
const LAUNCH = 'default'
const NAME = /^[A-Za-z0-9_-]{1,40}$/
/** The command as a tool, under the name the engine lists it by. */
const TOOL = 'mcp__account-status__account'
const TOOL_DESCRIPTION = [
  "Runs the owner's /account command: switches the Claude account this session's model requests go to, or reports the one in use.",
  'Call it only when a message of the owner is `/account` or `/account <name>` and reached you as text, as one sent from the Agent Deck app does (a `<channel>` message): `/account` is a command of this session, not a skill, so call this tool with the name and not the Skill tool.',
  'Never call it for any other reason, and never with a name the owner did not write. Tell the owner what it answered.',
].join(' ')

const account = atom({ plugin: 'account-status', key: 'account' } as const, null)
const choice = atom({ plugin: 'account-status', key: 'choice' } as const, null, {
  shape: 'choice-1',
})
const served = atom({ plugin: 'account-status', key: 'served' } as const, null)
const closed = atom({ plugin: 'account-status', key: 'closed' } as const, false)
const started = atom({ plugin: 'account-status', key: 'started' } as const, false)

/**
 * Names the session's Claude account at the end of the status line and lets
 * the owner switch it with `/account <name>` while the session runs. The same
 * command is a tool of the model (`mcp__account-status__account`), for an
 * `/account` the owner sends from the Agent Deck app, where it is a prompt.
 *
 * The name at the start is the AGENTDECK_ACCOUNT label where the environment
 * names one (the same label the Agent Deck app shows), else the email of the
 * login stored on this machine.
 *
 * A switch replaces the credential on each model request the engine sends
 * (`http.fetch`) with the token stored under the chosen name,
 * and reads the organization Anthropic answers with: the status line says
 * `name…` until a response came, `name` once another organization than before
 * answered, and `name?` when the same one did, so a switch that did not take
 * is never shown as done.
 *
 * A work folder's session starts on the login stored on this machine with
 * `ACCOUNT_STATUS_START` naming the folder's account (the `claude` function in
 * zshrc sets it in place of the folder's token): the mod switches to it as the
 * session starts, once, so every request goes to that account from the first,
 * and the session can be switched either way after. `ACCOUNT_STATUS_ACTIVE` is
 * set in the session's environment so the status line can warn when the mod
 * did not load and such a session would run on the stored login unseen.
 *
 * A session under an organization's managed settings (one started on a work
 * account) keeps its model requests from a person's mod: the hook never hears
 * them, so nothing can be switched there. A turn that ends with no response
 * heard marks the session closed: a switch made before it is taken back, with
 * a toast, and `/account <name>` is refused from then on.
 *
 * `$.session.identity()` is not used: the built-in privacy mod answers a
 * person's mod `{ deny }`, so the login record is read from the config file.
 * `$.ui.status` is not used either: the engine draws it as a yellow warning.
 */
export const register: Register = on => {
  // Tokens are kept here alone, never in `$.state`: a reload reads them again.
  const tokens = new Map<string, string>()

  on('session.start', async ($, e, next) => {
    const label = (await $.env.get('AGENTDECK_ACCOUNT'))?.trim()
    const hasToken = Boolean(await $.env.get('CLAUDE_CODE_OAUTH_TOKEN'))

    // A token in the environment signs in as an account the stored login
    // does not name, so the stored email would be the wrong one.
    const login = hasToken ? undefined : await storedLogin($)
    const name = label || (hasToken ? 'token (no AGENTDECK_ACCOUNT label)' : login?.email)

    await update($, account, () => name ?? 'unknown account')
    // Clears the pinned line a version before 0.2.0 left in a running session.
    $.ui.status(undefined)
    await $.command.register({
      name: COMMAND,
      description: 'Switch the Claude account this session runs on',
      argumentHint: `<name | ${LAUNCH}>`,
    })
    await $.tool.register({
      name: COMMAND,
      title: 'Switch account',
      description: TOOL_DESCRIPTION,
      inputSchema: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: `The account's name as the owner wrote it, or "${LAUNCH}" for the account the session started with. Leave it out to report the account in use.`,
          },
        },
      },
      // In the prompt from the start: the model has to know of it when the message comes.
      isDeferred: false,
    })
    await $.env.set('ACCOUNT_STATUS_ACTIVE', '1')

    const start = (await $.env.get('ACCOUNT_STATUS_START'))?.trim()

    // Once: a reload runs this again, and must not undo a switch made since.
    if (start && NAME.test(start) && !(await read($, started))) {
      await update($, started, () => true)
      const token = await stored($, start)

      if (token === undefined) {
        $.ui.toast(
          `No token is stored for "${start}": this session runs on ${name ?? 'the stored login'}.`,
        )
      } else {
        tokens.set(start, token)
        // The stored login's own organization: a response from it means no switch.
        const before = login?.organization ?? null
        await update($, choice, (): Switch => ({ name: start, before, state: 'pending' }))
        await tell($, start, undefined, { start: true })
      }
    }

    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({
    text: await asked($, tokens, e.args.trim()),
    isForPersonOnly: true,
  }))

  // The same command for the model to run when the owner's `/account` reaches it as a
  // message: one sent from the Agent Deck app is a prompt, which runs no command.
  on('tool.run', { tool: TOOL }, async ($, e) => {
    // A registered tool's result is a string: the engine refuses another shape.
    return { result: await asked($, tokens, typeof e.name === 'string' ? e.name.trim() : '') }
  })

  on('http.fetch', async ($, e, next) => {
    // Whoever sends it: a mod's own model request on the session's credential
    // belongs on the chosen account as the engine's does.
    if (!isModelRequest(e.url)) {
      return next(e)
    }

    const chosen = await read($, choice)
    let token: string | undefined

    if (chosen !== null && takesToken(e)) {
      token = tokens.get(chosen.name) ?? (await stored($, chosen.name))
    }
    if (chosen !== null && token !== undefined) {
      tokens.set(chosen.name, token)
    }

    const answer = await next(token === undefined ? e : withToken(e, token))
    const organization = organizationOf(answer)

    if (organization !== undefined) {
      await note($, organization)
    }

    return answer
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e)
    }

    const chosen = await read($, choice)

    // A turn of the main thread ended and no response was ever heard: the
    // session's requests do not pass this hook, so they kept their credential.
    if ((await read($, served)) === null) {
      await update($, closed, () => true)

      if (chosen !== null) {
        await update($, choice, () => null)
        $.ui.toast(`Not switched to ${chosen.name}. ${CLOSED}`)
        void tell($, await launchLabel($), undefined, { again: true })
      }
    } else if (chosen !== null) {
      // While switched, said again as each turn ends: a daemon that restarted, or a
      // channel that connected again, lists the account the session started with.
      void tell($, chosen.name, (await read($, served)) ?? undefined, { again: true })
    }

    return next(e)
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const launch = await read($, account)
    const chosen = await read($, choice)
    const name = chosen === null ? launch : `${chosen.name}${MARK[chosen.state]}`

    if (name === null) {
      return next(e)
    }

    const tail = `${DIM}${name}${RESET}`
    const line = e.props.text?.replace(/\n+$/, '')
    const text = line ? `${line} ${tail}` : tail

    return next({ ...e, props: { ...e.props, text } })
  })
}

/** What `/account <name>` does, and what it answers. `tokens` keeps the token it read. */
async function asked(
  $: EngineInterface,
  tokens: Map<string, string>,
  name: string,
): Promise<string> {
  const now = await read($, choice)

  if (name === '') {
    return report($)
  }
  if (name === LAUNCH || name === (await launchLabel($))) {
    await update($, choice, () => null)
    // Unchecked until a response names the organization (`note`).
    await tell($, await launchLabel($), undefined)

    return now === null
      ? 'This session already runs on the account it started with.'
      : 'Back to the account this session started with, from the next request on.'
  }
  if (!NAME.test(name)) {
    return `"${name}" is not an account name.`
  }
  if (await read($, closed)) {
    return CLOSED
  }

  const token = await stored($, name)

  if (token === undefined) {
    return `No token is stored for "${name}". Nothing changed.`
  }

  tokens.set(name, token)
  const before = await read($, served)
  await update($, choice, (): Switch => ({ name, before, state: 'pending' }))
  await tell($, name, undefined)

  return `Requests go to ${name} from the next one on. The first one pays for the whole context: a prompt cache does not cross accounts.`
}

const CLOSED =
  'This session keeps its requests from mods (its organization\'s managed settings), so it stays on the account it started with. To change it, quit and resume under the other account.'

/** What follows a chosen account's name on the status line. */
const MARK = { pending: '…', confirmed: '', same: '?' } as const

/** Keeps the organization a response named, and settles a switch that waited for one. */
async function note($: EngineInterface, organization: string): Promise<void> {
  if ((await read($, served)) !== organization) {
    await update($, served, () => organization)
  }
  if (await read($, closed)) {
    await update($, closed, () => false)
  }

  const chosen = await read($, choice)
  // Not waited for: the response goes on to the engine meanwhile.
  void tell($, chosen?.name ?? (await launchLabel($)), organization)

  if (chosen === null || chosen.state !== 'pending') {
    return
  }

  const { state } = settled(chosen, organization)
  await update($, choice, (now): Switch | null =>
    now?.name === chosen.name ? { ...now, state } : now,
  )

  if (state === 'same') {
    $.ui.toast(
      `${chosen.name}: the same organization answered as before the switch. It may not have taken.`,
    )
  }
}

/** The label the session's environment gives the account it started with, if any. */
async function launchLabel($: EngineInterface): Promise<string | undefined> {
  return (await $.env.get('AGENTDECK_ACCOUNT'))?.trim() || undefined
}

/** What the Agent Deck daemon was last told, so the same is not said at every response. */
let told: string | undefined

/**
 * Tells the Agent Deck daemon which account the session's requests go to now, so the app's
 * row for a mirrored session follows a switch: `account` is its label (none: it has none)
 * and `organization` what a response named (none: no response yet). The launcher
 * (`agentdeck-claude`) names the script that passes it on; without it, in a session that is
 * not mirrored, nothing runs. `again` says it whatever was said before: the daemon forgets
 * when the channel connects again. `start` says the session has run on this account from its
 * first request, so nothing it left before (a resumed session's cache window) is another's.
 */
async function tell(
  $: EngineInterface,
  account: string | undefined,
  organization: string | undefined,
  { again = false, start = false }: { again?: boolean; start?: boolean } = {},
): Promise<void> {
  const node = await $.env.get('AGENTDECK_NODE')
  const hook = await $.env.get('AGENTDECK_HOOK')
  const said = `${account ?? ''} ${organization ?? ''}`

  if (!node || !hook || (said === told && !again)) {
    return
  }

  told = said

  try {
    await $.process.run([node, hook, 'account'], {
      stdin: JSON.stringify({
        session_id: await $.session.id(),
        account,
        organization,
        ...(start ? { start: true } : {}),
      }),
      timeoutMs: 5000,
    })
  } catch {
    // The row is the app's to show: a session runs the same without the daemon.
  }
}

async function report($: EngineInterface): Promise<string> {
  const launch = (await read($, account)) ?? 'unknown account'
  const chosen = await read($, choice)
  const organization = await read($, served)
  const lines = [
    chosen === null
      ? `Account: ${launch} (the one this session started with).`
      : `Account: ${chosen.name}, switched from ${launch}. ${STATE[chosen.state]}`,
    (await read($, closed))
      ? CLOSED
      : organization === null
      ? 'No response yet names an organization.'
      : `Last response came from organization ${organization}.`,
    `/account <name> switches; /account ${LAUNCH} goes back.`,
  ]

  return lines.join('\n')
}

const STATE = {
  pending: 'No response has come since.',
  confirmed: 'Another organization than before answers.',
  same: 'The same organization as before answers: the switch may not have taken.',
} as const

/**
 * The token stored under an account name, where the direnv library keeps them:
 * the Keychain service `claude-token` on a Mac, else a file under
 * `~/.local/state/claude-tokens`.
 */
async function stored($: EngineInterface, name: string): Promise<string | undefined> {
  if (!NAME.test(name)) {
    return undefined
  }

  try {
    const found = await $.process.run([
      'security',
      'find-generic-password',
      '-s',
      'claude-token',
      '-a',
      name,
      '-w',
    ])
    const token = found.stdout.trim()

    if (found.exitCode === 0 && token !== '') {
      return token
    }
  } catch {
    // No `security` on this machine: the file is next.
  }

  try {
    const home = await $.env.get('HOME')
    const token = (await $.fs.read(`${home}/.local/state/claude-tokens/${name}`)).trim()

    return token === '' ? undefined : token
  } catch {
    return undefined
  }
}

/** The login stored on this machine: its email and its organization, as Claude Code keeps them. */
async function storedLogin(
  $: EngineInterface,
): Promise<{ email?: string; organization?: string } | undefined> {
  const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) ?? (await $.env.get('HOME'))

  try {
    const config: unknown = JSON.parse(await $.fs.read(`${dir}/.claude.json`))
    const login = (config as { oauthAccount?: Record<string, unknown> }).oauthAccount
    const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined)
    const email = text(login?.emailAddress)
    const organization = text(login?.organizationUuid)

    return { ...(email ? { email } : {}), ...(organization ? { organization } : {}) }
  } catch {
    return undefined
  }
}
