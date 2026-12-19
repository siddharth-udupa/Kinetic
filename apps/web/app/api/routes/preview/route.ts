import { PathPreviewSchema } from "@repo/validation"
import { failure, owner, readJson, routeDraft } from "../routing"

export async function POST(request: Request) {
  const userId = await owner(request)
  if (userId instanceof Response) return userId
  const input = PathPreviewSchema.safeParse(await readJson(request))
  if (!input.success) return failure("Check your points.", 400)
  const result = await routeDraft(input.data, request)
  return result instanceof Response ? result : Response.json(result)
}
