import { env } from 'cloudflare:workers'
import { ownerStatus } from './owner-check.mjs'

export function accessStatus(req: Request) {
  const { MATRIX_OWNER_EMAIL } = env as Cloudflare.Env & { MATRIX_OWNER_EMAIL?: string }
  return ownerStatus(req.headers, MATRIX_OWNER_EMAIL)
}

export function isOwner(req: Request): boolean {
  return accessStatus(req) === 200
}
