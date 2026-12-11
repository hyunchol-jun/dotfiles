import type { Switch } from '../types'

/** The response header that names the organization a credential belongs to. */
const ORGANIZATION = 'anthropic-organization-id'

type Request = {
  url: string
  init?: { headers?: Record<string, string> } & Record<string, unknown>
}

/** Whether a request is one the session's Claude credential pays for. */
export function isModelRequest(url: string): boolean {
  try {
    const { hostname, pathname } = new URL(url)

    return hostname === 'api.anthropic.com' && pathname.startsWith('/v1/messages')
  } catch {
    return false
  }
}

/** Whether a request carries a credential a token can take the place of. */
export function takesToken(request: Request): boolean {
  return isModelRequest(request.url) && authorization(request) !== undefined
}

/**
 * The request with the token as its credential. One that is no model request,
 * or signs in another way than an Authorization header, is returned as it is.
 */
export function withToken<R extends Request>(request: R, token: string): R {
  const name = authorization(request)

  if (name === undefined || !isModelRequest(request.url)) {
    return request
  }

  return {
    ...request,
    init: { ...request.init, headers: { ...request.init?.headers, [name]: `Bearer ${token}` } },
  }
}

/** The organization a response names: a hook's `next(e)` answers it under `value`. */
export function organizationOf(answer: unknown): string | undefined {
  const response = (answer as { value?: unknown } | undefined)?.value ?? answer
  const id = (response as { headers?: Record<string, unknown> } | undefined)?.headers?.[
    ORGANIZATION
  ]

  return typeof id === 'string' && id !== '' ? id : undefined
}

/**
 * A switch after a response from `organization`: one that waited is confirmed,
 * unless the organization that answered before the switch answers still.
 */
export function settled(chosen: Switch, organization: string): Switch {
  if (chosen.state !== 'pending') {
    return chosen
  }

  return { ...chosen, state: chosen.before === organization ? 'same' : 'confirmed' }
}

function authorization(request: Request): string | undefined {
  return Object.keys(request.init?.headers ?? {}).find(n => n.toLowerCase() === 'authorization')
}
