// controller/visit-controller.js
const visitService = require('../service/visit.service');
const userService = require('../../auth/service/user-service');

const {
  createVisitSchema,
  addWeighingSchema,
  completeWeighingSchema,
  closeVisitSchema,
  getAllVisitsSchema,
  getOpenVisitsSchema,
  getVisitByIdSchema,
  deleteVisitSchema,
  deleteWeighingSchema,
  VisitSchema,
} = require('../api/visit.api');

async function visitController(fastify, options) {
  fastify.addSchema(VisitSchema);
  fastify.route({
    url: '/',
    method: 'POST',
    schema: createVisitSchema,
    handler: async (request, reply) => {
      try {
        const { vehicleId, driverId, personId, operationType, details } =
          request.body;
        const visit = await visitService.createVisit({
          vehicleId,
          driverId,
          personId,
          operationType,
          details,
          companyId: request.companyId,
        });
        return reply.code(201).send(visit);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  fastify.route({
    url: '/weighings/:visitId',
    method: 'POST',
    schema: addWeighingSchema,
    handler: async (request, reply) => {
      try {
        const { visitId } = request.params;
        const { materialId, weight } = request.body;
        const updatedVisit = await visitService.addWeighing(visitId, {
          materialId,
          weight,
        });
        return reply.code(200).send(updatedVisit);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  fastify.route({
    url: '/:visitId/weighings/:weighingId',
    method: 'PUT',
    schema: completeWeighingSchema,
    handler: async (request, reply) => {
      try {
        const { visitId, weighingId } = request.params;
        const { weight } = request.body;

        const updatedVisit = await visitService.completeWeighing(
          visitId,
          weighingId,
          weight,
        );

        return reply.code(200).send(updatedVisit);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  fastify.route({
    url: '/:visitId/close',
    method: 'PUT',
    schema: closeVisitSchema,
    handler: async (request, reply) => {
      try {
        const { visitId } = request.params;
        const details = request.body?.details ?? {};

        // Auth middleware already verified the token; resolve Mongo user once.
        const user = await userService.getUserByUid(request.user.uid);
        if (!user) {
          const error = new Error('Usuario no encontrado');
          error.statusCode = 404;
          throw error;
        }

        const closedVisit = await visitService.closeVisit(
          visitId,
          details,
          user._id,
          request.companyId,
        );

        return reply.code(200).send(closedVisit);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  fastify.route({
    url: '/',
    method: 'GET',
    schema: getAllVisitsSchema, // lo actualizamos abajo
    handler: async (request, reply) => {
      try {
        const { page = 1, pageSize = 10, startDate, endDate } = request.query;

        const result = await visitService.getAllVisits({
          page: parseInt(page, 10),
          limit: parseInt(pageSize, 10),
          startDate,
          endDate,
          companyId: request.companyId,
        });

        return reply.code(200).send(result);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  fastify.route({
    url: '/stock-summary',
    method: 'GET',
    handler: async (request, reply) => {
      try {
        const { startDate, endDate } = request.query;
        const result = await visitService.getStockSummary({
          startDate,
          endDate,
          companyId: request.companyId,
        });
        return reply.code(200).send(result);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  fastify.route({
    url: '/open',
    method: 'GET',
    schema: getOpenVisitsSchema,
    handler: async (request, reply) => {
      try {
        const visits = await visitService.getOpenVisits(request.companyId);
        return reply.code(200).send(visits);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  fastify.route({
    url: '/:visitId',
    method: 'GET',
    schema: getVisitByIdSchema,
    handler: async (request, reply) => {
      try {
        const { visitId } = request.params;
        const visit = await visitService.getVisitById(visitId);
        if (!visit)
          return reply.code(404).send({ message: 'Visita no encontrada' });
        return reply.code(200).send(visit);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  // PATCH /visits/:visitId/date — actualizar fecha de entrada
  fastify.route({
    url: '/:visitId/date',
    method: 'PATCH',
    handler: async (request, reply) => {
      try {
        const { visitId } = request.params;
        const { entryDate } = request.body;
        if (!entryDate) {
          return reply.code(400).send({ message: 'Falta el campo entryDate' });
        }
        const updatedVisit = await visitService.updateVisitDate(visitId, entryDate);
        return reply.code(200).send(updatedVisit);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  // DELETE /visits/:visitId — eliminar visita completa
  fastify.route({
    url: '/:visitId',
    method: 'DELETE',
    schema: deleteVisitSchema,
    handler: async (request, reply) => {
      try {
        const { visitId } = request.params;
        const result = await visitService.deleteVisit(visitId);
        return reply.code(200).send(result);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });

  // DELETE /visits/:visitId/weighings/:weighingId — eliminar un sub-pesaje
  fastify.route({
    url: '/:visitId/weighings/:weighingId',
    method: 'DELETE',
    schema: deleteWeighingSchema,
    handler: async (request, reply) => {
      try {
        const { visitId, weighingId } = request.params;
        const updatedVisit = await visitService.deleteWeighing(visitId, weighingId);
        return reply.code(200).send(updatedVisit);
      } catch (err) {
        request.log.error(err);
        throw err;
      }
    },
  });
}

module.exports = visitController;
