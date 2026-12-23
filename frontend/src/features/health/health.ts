export interface Health {
  api: boolean
  database: boolean
}

interface HealthResponse {
  status: string
  components?: { db?: { status?: string } }
}

function isHealthResponse(body: unknown): body is HealthResponse {
  return typeof body === 'object' && body !== null && 'status' in body && typeof body.status === 'string'
}

/**
 * The backend answers 503 with a normal JSON body when only the database is down,
 * so the body decides the result, not the HTTP status. Anything else (network
 * failure, or the dev proxy's error when the backend is stopped) means no API.
 */
export async function fetchHealth(signal?: AbortSignal): Promise<Health> {
  try {
    const response = await fetch('/api/health', { signal })
    const body: unknown = await response.json()
    if (isHealthResponse(body)) {
      return { api: true, database: body.components?.db?.status === 'UP' }
    }
  } catch (error) {
    if (signal?.aborted) throw error
  }
  return { api: false, database: false }
}
