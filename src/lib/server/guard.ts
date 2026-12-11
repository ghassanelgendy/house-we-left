import "server-only";
import type { Admin } from "./admin.ts";
import { adminBackend } from "./admin.ts";
import type { Action, Caller, Decision, HouseFacts, Target } from "./authorise.ts";
import { authorise } from "./authorise.ts";
import { resolveCaller } from "./caller.ts";
import { loadFacts } from "./houses.ts";
import { fail, unavailable } from "./http.ts";
import { uuidOf } from "./validate.ts";

export interface Allowed {
  admin: Admin;
  caller: Caller;
  facts: HouseFacts;
  /** The member the caller acts as in this house. */
  memberId: string;
}

/**
 * The common start of every route about one house: the backend, the house's
 * facts, the caller, and the decision for `action`. `target` builds the
 * target from the facts and the caller's member id (for version and pin
 * actions). Returns the allowed context, or the response to send. Every
 * backend call here gives up after BACKEND_TIMEOUT_MS (the admin client's
 * fetch), and the route then answers 503.
 */
export async function guardHouse(
  request: Request,
  rawHouseId: string,
  action: Action,
  target?: (facts: HouseFacts, memberId: string | null) => Target,
): Promise<{ ok: true; value: Allowed } | { ok: false; response: Response }> {
  const admin = adminBackend();
  if (!admin) return { ok: false, response: unavailable() };
  const houseId = uuidOf(rawHouseId);
  if (!houseId) return { ok: false, response: fail(404, "We could not find this house.") };
  const [facts, caller] = await Promise.all([loadFacts(admin, houseId), resolveCaller(request, admin, houseId)]);
  if (!facts) {
    return { ok: false, response: fail(caller.userId || caller.guest ? 404 : 401, caller.userId || caller.guest ? "We could not find this house." : "Please sign in first.") };
  }
  // First the caller's standing (as a reader), so the target can name their member id.
  const standing: Decision = authorise(caller, "house.read", { kind: "house", house: facts });
  if (!standing.ok) return { ok: false, response: fail(standing.status, standing.error, { code: standing.code }) };
  const memberId = standing.member?.id ?? null;
  const decision = authorise(caller, action, target ? target(facts, memberId) : { kind: "house", house: facts });
  if (!decision.ok) return { ok: false, response: fail(decision.status, decision.error, { code: decision.code }) };
  if (!decision.member) return { ok: false, response: fail(403, "You are not part of this house.") };
  return { ok: true, value: { admin, caller, facts, memberId: decision.member.id } };
}
