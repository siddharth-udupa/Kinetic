import { PathSchema } from "@repo/validation"
import { failure, owner, readJson, routeDraft } from "../routing"

export async function POST(request: Request) {
  if (!await owner(request)) return failure("Sign in again to continue.", 401)
  const input = PathSchema.safeParse(await readJson(request))
  if (!input.success) return failure("Check your points.", 400)
  const result = await routeDraft(input.data, request)
  return result instanceof Response ? result : Response.json(result)
}
