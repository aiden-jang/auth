import { Hono } from 'hono';
import { z } from 'zod';
import { createDb } from '../db/client.js';
import { centralToken } from '../auth/cookie.js';
import { validateSession } from '../auth/session.js';
import { readGrant, decideGrant } from '../auth/appGrants.js';
import { MIN, overLimit, rateLimited, unauthenticated, type Env2 } from '../http/context.js';
import { accountsOrigins } from '../http/origins.js';

const app = new Hono<Env2>();
const requestId = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const decision = z
  .object({
    request: requestId,
    accountId: z.string().min(1).nullable(),
    action: z.enum(['continue', 'cancel']),
  })
  .strict();
const invalid = { error: 'INVALID_GRANT' };

app.get('/auth/authorize', async (c) => {
  if (await overLimit(c, 'authorize-preview', 60, 5 * MIN)) return rateLimited(c);
  const ids = c.req.queries('request');
  const id = requestId.safeParse(ids?.length === 1 ? ids[0] : null);
  if (!id.success) return c.json(invalid, 400);
  const db = createDb(c.env);
  const grant = await readGrant(db, id.data);
  if (!grant) return c.json(invalid, 400);
  const token = centralToken(c);
  const user = token ? await validateSession(db, token) : null;
  return c.json({
    clientId: grant.clientId,
    origin: grant.origin,
    user: user ? { id: user.id, email: user.email } : null,
  });
});

app.post('/auth/authorize', async (c) => {
  const origin = c.req.header('Origin');
  if (!origin || !accountsOrigins(c.env, c.req.url).has(origin))
    return c.json({ error: 'ORIGIN_NOT_ALLOWED' }, 403);
  if (await overLimit(c, 'authorize', 30, 5 * MIN)) return rateLimited(c);
  const parsed = decision.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(invalid, 400);
  const db = createDb(c.env);
  const grant = await readGrant(db, parsed.data.request);
  if (!grant) return c.json(invalid, 400);
  const token = centralToken(c);
  const user = token ? await validateSession(db, token) : null;
  if (parsed.data.action === 'continue' && (!token || !user)) return unauthenticated(c);
  if ((user?.id ?? null) !== parsed.data.accountId)
    return c.json({ error: 'ACCOUNT_CHANGED' }, 409);
  const owner =
    parsed.data.action === 'continue' && user && token ? { token, userId: user.id } : null;
  const redirectTo = await decideGrant(db, grant, owner);
  return redirectTo ? c.json({ redirectTo }) : c.json(invalid, 400);
});
export default app;
