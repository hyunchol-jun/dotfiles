import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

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
