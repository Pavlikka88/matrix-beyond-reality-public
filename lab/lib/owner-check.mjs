// Only Sites supplies these identity headers. Never infer ownership from
// a request body, the project URL or a service token without user identity.
/** @param {Headers} headers @param {string | undefined} ownerEmail */
export function ownerStatus(headers, ownerEmail) {
  const id = headers.get('oai-authenticated-user-id')
  const email = headers.get('oai-authenticated-user-email')
  if (!id || !email || /[\s,]/.test(id) || /[\s,]/.test(email)) return 401
  if (!ownerEmail || email !== ownerEmail) return 403
  return 200
}
