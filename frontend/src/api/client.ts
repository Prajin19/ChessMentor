/** A failed request, with a message that can be shown to the user. */
export class ApiError extends Error {
  constructor(
    /** 0 when the server could not be reached. */
    readonly status: number,
    message: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message)
  }
}

const unreachable = 'ChessMentor can’t reach its server. Check your connection, then try again.'

function csrfToken(): string | undefined {
  return /(?:^|; )XSRF-TOKEN=([^;]*)/.exec(document.cookie)?.[1]
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(path, init)
  } catch (error) {
    if (init?.signal?.aborted) throw error
    throw new ApiError(0, unreachable)
  }
}

/** Returns the response once it is known to be successful. Throws an ApiError otherwise. */
export async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    // Any response sets the token cookie. It is missing after logging out.
    if (!csrfToken()) await send('/api/auth/me')
    headers['X-XSRF-TOKEN'] = decodeURIComponent(csrfToken() ?? '')
  }

  const response = await send(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })
  if (response.ok) return response

  const problem = (await response.json().catch(() => ({}))) as {
    detail?: string
    errors?: Record<string, string>
  }
  // Only responses with "errors" come from our own handler and are written for users.
  if (problem.errors) throw new ApiError(response.status, problem.detail ?? '', problem.errors)
  if (response.status === 401) throw new ApiError(401, 'Your session has ended. Log in again.')
  if (response.status === 502 || response.status === 504) throw new ApiError(response.status, unreachable)
  throw new ApiError(response.status, 'Something went wrong. Try again in a moment.')
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await request(path, method, body)
  return (response.status === 204 ? undefined : await response.json()) as T
}
