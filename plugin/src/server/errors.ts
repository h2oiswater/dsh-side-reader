/** A failure that owns its HTTP status and the machine-readable API error code. */
export class Pdf2CardError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'Pdf2CardError'
    this.status = status
    this.code = code
  }
}

/** `400` for a malformed identifier or request body. */
export function invalidRequest(message: string): Pdf2CardError {
  return new Pdf2CardError(400, 'invalid-request', message)
}

/** `400` for an identifier that cannot name a stored book. */
export function invalidBookId(): Pdf2CardError {
  return new Pdf2CardError(400, 'invalid-id', 'Not a valid book id.')
}

/** Map any thrown value to a stable message without trusting its type. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
