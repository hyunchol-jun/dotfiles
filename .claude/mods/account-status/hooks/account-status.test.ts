import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { organizationOf, settled, withToken } from './switch'

const START = { cwd: '/tmp', surface: 'terminal', isInteractive: true } as const
const LINE = {
  plugin: 'account-status',
  surface: 'terminal',
  component: 'StatusLine',
} as const
const PROPS = { isManaged: false, isWorking: false, maxRows: 5, columns: 120 } as const

type World = { drawn: (string | null)[]; status: (string | undefined)[] }

// The engine beneath the mod: it records the status line text it is asked to draw.
const world = (on: On, files: Readonly<Record<string, string>> = {}): World => {
  const w: World = { drawn: [], status: [] }
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'account' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__account-status__account' } }))
  on('env.set', () => ({ value: {} }))
  on('ui.status', (_$, e) => {
    w.status.push(e.text)

    return { value: undefined }
  })
  on('fs.read', (_$, e) => {
    const text = files[e.path]

    if (text === undefined) {
      throw new Error(`ENOENT: ${e.path}`)
    }

    return { value: text }
  })
  on('ui.render', { component: 'StatusLine' }, (_$, e) => {
    w.drawn.push(e.props.text)

    // The prop alone may hold escape sequences; a Text child may not.
    return h('Text', null, 'drawn') as never
  })

  return w
}

test('the label is written dim after the command output, with no pinned status', async ($, on) => {
  const w = world(on)
  mock.env(on, { AGENTDECK_ACCOUNT: ' work ', CLAUDE_CODE_OAUTH_TOKEN: 'x', HOME: '/home/me' })

  await $.session.start(START)
  await (await $.ui.mount({ ...LINE, props: { ...PROPS, text: 'cwd main\n' } })).unmount()

  expect(w.drawn.at(-1)).toBe('cwd main \x1b[2mwork\x1b[0m')
  expect(w.status).toEqual([undefined])
})

test('with no label and no token, the stored login names the account', async ($, on) => {
  const w = world(on, {
    '/home/me/.claude.json': JSON.stringify({ oauthAccount: { emailAddress: 'me@example.com' } }),
  })
  mock.env(on, { HOME: '/home/me' })

  await $.session.start(START)
  await (await $.ui.mount({ ...LINE, props: { ...PROPS, text: null } })).unmount()

  expect(w.drawn.at(-1)).toBe('\x1b[2mme@example.com\x1b[0m')
})

test('a token with no label is not given the stored email', async ($, on) => {
  const w = world(on, {
    '/home/me/.claude.json': JSON.stringify({ oauthAccount: { emailAddress: 'me@example.com' } }),
  })
  mock.env(on, { CLAUDE_CODE_OAUTH_TOKEN: 'x', HOME: '/home/me' })

  await $.session.start(START)
  await (await $.ui.mount({ ...LINE, props: { ...PROPS, text: 'cwd' } })).unmount()

  expect(w.drawn.at(-1)).toBe('cwd \x1b[2mtoken (no AGENTDECK_ACCOUNT label)\x1b[0m')
})

test('before the session has started, the line is the command output alone', async ($, on) => {
  const w = world(on)

  await (await $.ui.mount({ ...LINE, props: { ...PROPS, text: 'cwd' } })).unmount()

  expect(w.drawn.at(-1)).toBe('cwd')
})

const MESSAGES = 'https://api.anthropic.com/v1/messages?beta=true'
const REQUEST = {
  url: MESSAGES,
  init: { method: 'POST', headers: { Authorization: '[redacted]', accept: 'application/json' } },
} as const

// The Keychain beneath the mod: `security find-generic-password ... -a <name> -w`.
// It also records what the mod tells the Agent Deck daemon through the launcher's hook script.
const keychain = (on: On, tokens: Readonly<Record<string, string>>): string[][] => {
  const told: string[][] = []
  on('session.id', () => ({ value: 'session-1' }))
  on('process.run', (_$, e) => {
    if (e.argv[0] !== 'security') {
      told.push([...e.argv, e.init?.stdin ?? ''])

      return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
    }

    const token = tokens[e.argv[5] ?? '']

    return {
      value: token
        ? { exitCode: 0, stdout: `${token}\n`, stderr: '' }
        : { exitCode: 44, stdout: '', stderr: 'not found' },
    } as never
  })

  return told
}

const account = ($: Engine, args: string): Promise<{ text?: string }> =>
  $.command.run({ command: 'account', args } as never)

const line = async ($: Engine, w: World): Promise<string | undefined> => {
  await (await $.ui.mount({ ...LINE, props: { ...PROPS, text: null } })).unmount()

  return w.drawn.at(-1)?.replace(/\x1b\[\d+m/g, '')
}

test('a switch shows the chosen account as waiting for its first response', async ($, on) => {
  const w = world(on)
  keychain(on, { work1: 'tok-work1' })
  mock.env(on, { AGENTDECK_ACCOUNT: 'home', CLAUDE_CODE_OAUTH_TOKEN: 'x', HOME: '/home/me' })

  await $.session.start(START)
  expect(await line($, w)).toBe('home')

  const { text } = await account($, 'work1')

  expect(text).toMatch(/Requests go to work1/)
  expect(await line($, w)).toBe('work1…')
})

test('a name with no stored token changes nothing', async ($, on) => {
  const w = world(on)
  keychain(on, {})
  mock.env(on, { AGENTDECK_ACCOUNT: 'home', HOME: '/home/me' })

  await $.session.start(START)
  const { text } = await account($, 'work9')

  expect(text).toMatch(/No token is stored/)
  expect(await line($, w)).toBe('home')
})

test('default, and the name the session started under, go back to its own credential', async ($, on) => {
  const w = world(on)
  keychain(on, { work1: 'tok-work1' })
  mock.env(on, { AGENTDECK_ACCOUNT: 'home', HOME: '/home/me' })

  await $.session.start(START)
  await account($, 'work1')
  await account($, 'default')
  expect(await line($, w)).toBe('home')

  await account($, 'work1')
  await account($, 'home')
  expect(await line($, w)).toBe('home')
})

test('a model request gets the token in place of its credential, and no other header changes', () => {
  expect(withToken(REQUEST, 'tok').init.headers).toEqual({
    Authorization: 'Bearer tok',
    accept: 'application/json',
  })
})

test('a request elsewhere, or one that signs in with a key, is left as it is', () => {
  const usage = { ...REQUEST, url: 'https://api.anthropic.com/api/oauth/usage' }
  const other = { ...REQUEST, url: 'https://example.com/v1/messages' }
  const keyed = { url: MESSAGES, init: { headers: { 'x-api-key': '[redacted]' } } }

  expect(withToken(usage, 'tok')).toBe(usage)
  expect(withToken(other, 'tok')).toBe(other)
  expect(withToken(keyed, 'tok')).toBe(keyed)
})

test('the organization is read from a response, bare or as a hook is answered it', () => {
  const response = { status: 200, headers: { 'anthropic-organization-id': 'org-1' } }

  expect(organizationOf(response)).toBe('org-1')
  expect(organizationOf({ value: response })).toBe('org-1')
  expect(organizationOf({ value: { status: 500, headers: {} } })).toBe(undefined)
  expect(organizationOf(undefined)).toBe(undefined)
})

test('a switch is confirmed by another organization and doubted by the same one', () => {
  const pending = { name: 'work1', before: 'org-home', state: 'pending' } as const

  expect(settled(pending, 'org-work').state).toBe('confirmed')
  expect(settled(pending, 'org-home').state).toBe('same')
  expect(settled({ ...pending, before: null }, 'org-work').state).toBe('confirmed')
  expect(settled({ ...pending, state: 'same' }, 'org-work').state).toBe('same')
})

test('a mirrored session tells the Agent Deck daemon the account it switched to, and back', async ($, on) => {
  world(on)
  const told = keychain(on, { work1: 'tok-work1' })
  mock.env(on, {
    AGENTDECK_ACCOUNT: 'home',
    AGENTDECK_NODE: '/bin/node',
    AGENTDECK_HOOK: '/deck/agentdeck-hook.mjs',
    HOME: '/home/me',
  })

  await $.session.start(START)
  await account($, 'work1')
  await account($, 'work9')
  await account($, 'default')

  const run = ['/bin/node', '/deck/agentdeck-hook.mjs', 'account']
  expect(told).toEqual([
    [...run, JSON.stringify({ session_id: 'session-1', account: 'work1' })],
    [...run, JSON.stringify({ session_id: 'session-1', account: 'home' })],
  ])
})

test('a session the launcher did not start tells nobody', async ($, on) => {
  world(on)
  const told = keychain(on, { work1: 'tok-work1' })
  mock.env(on, { HOME: '/home/me' })

  await $.session.start(START)
  await account($, 'work1')

  expect(told).toEqual([])
})

test('a session whose requests the mod never hears takes a switch back and refuses the next', async ($, on) => {
  const w = world(on)
  const told = keychain(on, { personal: 'tok-personal' })
  const toasts: string[] = []
  on('ui.toast', (_$, e) => {
    toasts.push(String(e.text))

    return { value: undefined } as never
  })
  on('turn.complete', (_$, e) => ({ text: e.answer }) as never)
  mock.env(on, {
    AGENTDECK_ACCOUNT: 'work1',
    AGENTDECK_NODE: '/bin/node',
    AGENTDECK_HOOK: '/deck/agentdeck-hook.mjs',
    HOME: '/home/me',
  })

  await $.session.start(START)
  await account($, 'personal')
  expect(await line($, w)).toBe('personal…')

  // The turn ran and no response passed the mod.
  await $.turn.complete({ reason: 'answered', answer: 'ok', text: 'ok' } as never)

  expect(await line($, w)).toBe('work1')
  expect(toasts).toHaveLength(1)
  expect(told.at(-1)?.at(-1)).toBe(JSON.stringify({ session_id: 'session-1', account: 'work1' }))

  const { text } = await account($, 'personal')

  expect(text).toMatch(/stays on the account it started with/)
  expect(await line($, w)).toBe('work1')
})

test('a session told to start on an account switches to it at once, and once', async ($, on) => {
  const w = world(on, {
    '/home/me/.claude.json': JSON.stringify({
      oauthAccount: { emailAddress: 'me@example.com', organizationUuid: 'org-home' },
    }),
  })
  const told = keychain(on, { work1: 'tok-work1' })
  mock.env(on, {
    ACCOUNT_STATUS_START: 'work1',
    AGENTDECK_NODE: '/bin/node',
    AGENTDECK_HOOK: '/deck/agentdeck-hook.mjs',
    HOME: '/home/me',
  })

  await $.session.start(START)

  expect(await line($, w)).toBe('work1…')
  expect(told).toEqual([
    [
      '/bin/node',
      '/deck/agentdeck-hook.mjs',
      'account',
      JSON.stringify({ session_id: 'session-1', account: 'work1', start: true }),
    ],
  ])

  // The owner goes back to the stored login; a reload starts the session again.
  await account($, 'default')
  await $.session.start(START)

  expect(await line($, w)).toBe('me@example.com')
})

test('a start account with no stored token leaves the session on its login', async ($, on) => {
  const w = world(on, {
    '/home/me/.claude.json': JSON.stringify({ oauthAccount: { emailAddress: 'me@example.com' } }),
  })
  keychain(on, {})
  mock.env(on, { ACCOUNT_STATUS_START: 'work1', HOME: '/home/me' })

  await $.session.start(START)

  expect(await line($, w)).toBe('me@example.com')
})

test('the model runs the command as a tool, for an /account sent from the phone', async ($, on) => {
  const w = world(on)
  const told = keychain(on, { work1: 'tok-work1' })
  mock.env(on, {
    AGENTDECK_ACCOUNT: 'home',
    AGENTDECK_NODE: '/bin/node',
    AGENTDECK_HOOK: '/deck/agentdeck-hook.mjs',
    HOME: '/home/me',
  })
  const tool = (input: Record<string, unknown>): Promise<{ result?: unknown }> =>
    $.tool.run({ tool: 'mcp__account-status__account', tool_use_id: 't1', ...input } as never)

  await $.session.start(START)

  expect(await tool({ name: 'work1' })).toMatchObject({
    result: expect.stringMatching(/Requests go to work1/),
  })
  expect(await line($, w)).toBe('work1…')
  expect(await tool({})).toMatchObject({
    result: expect.stringMatching(/Account: work1, switched from home/),
  })
  expect(await tool({ name: 'work9' })).toMatchObject({
    result: expect.stringMatching(/No token is stored/),
  })

  await tool({ name: 'default' })

  expect(await line($, w)).toBe('home')
  expect(told.map(t => JSON.parse(t.at(-1) ?? '{}').account)).toEqual(['work1', 'home'])
})
