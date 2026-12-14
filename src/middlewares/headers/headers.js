const fp = require('fastify-plugin');

const USER_CACHE_TTL_MS = 60_000;
/** @type {Map<string, { user: object, expiresAt: number }>} */
const userByUidCache = new Map();

async function findUserCached(User, uid) {
  const cached = userByUidCache.get(uid);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  const user = await User.findOne({ uid }).lean();
  if (user) {
    userByUidCache.set(uid, {
      user,
      expiresAt: Date.now() + USER_CACHE_TTL_MS,
    });
  } else {
    userByUidCache.delete(uid);
  }
  return user;
}

function invalidateUserCache(uid) {
  if (uid) userByUidCache.delete(uid);
}

async function verifyAuthPlugin(fastify, opts) {
  fastify.decorateRequest('user', null);
  fastify.decorateRequest('companyId', null);
  fastify.decorate('invalidateAuthUserCache', invalidateUserCache);

  fastify.addHook('onRequest', async (request, reply) => {
    try {
      const url = request.raw.url;

      if (request.method === 'OPTIONS') return;

      // Rutas públicas
      const isPublic =
        url.startsWith('/docs') ||
        url.startsWith('/public') ||
        url.startsWith('/company');
      if (isPublic) return;

      const authHeader = request.headers.authorization;
      if (!authHeader?.startsWith('Bearer ')) {
        return reply
          .code(401)
          .send({ error: 'Token inválido: faltante o mal formado' });
      }

      const token = authHeader.split(' ')[1];
      const decoded = await fastify.firebaseAdmin.auth().verifyIdToken(token);
      request.user = decoded;

      const companyId = request.headers['x-company-id'];
      if (!companyId) {
        return reply
          .code(400)
          .send({ error: 'Falta el Company ID en el header' });
      }

      request.companyId = companyId;

      // Excepción para el registro, no validar user->company
      if (url.includes('/register')) {
        return;
      }

      const User = require('../../features/auth/model/user');
      const user = await findUserCached(User, decoded.uid);

      if (!user) {
        return reply
          .code(404)
          .send({ error: 'Usuario no registrado en el sistema' });
      }

      if (user.company && user.company.toString() !== companyId) {
        return reply.code(403).send({
          error: 'El usuario no pertenece a la compañía especificada',
        });
      }
    } catch (err) {
      request.log.error(err);
      return reply.code(401).send({ error: 'Token inválido catch: ' + err });
    }
  });
}

module.exports = fp(verifyAuthPlugin);
module.exports.invalidateUserCache = invalidateUserCache;
