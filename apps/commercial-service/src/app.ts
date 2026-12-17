import Fastify, { type FastifyInstance } from "fastify";
import { prisma } from "./prisma.js";
import { loadCommercialConfig, type CommercialConfig } from "./config.js";
import {
  InMemoryCommercialEventPublisher,
  KafkaCommercialEventPublisher,
  type CommercialEventPublisher
} from "./lib/kafka.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { attachCorrelationId } from "./middlewares/tenantContext.js";
import { SystemParametersController } from "./modules/system-parameters/system-parameters.controller.js";
import {
  PrismaSystemParametersRepository,
  type SystemParametersRepository
} from "./modules/system-parameters/system-parameters.repository.js";
import { registerSystemParametersRoutes } from "./modules/system-parameters/system-parameters.route.js";
import { SystemParametersService } from "./modules/system-parameters/system-parameters.service.js";
import { VocabulariesController } from "./modules/vocabularies/vocabularies.controller.js";
import {
  PrismaVocabulariesRepository,
  type VocabulariesRepository
} from "./modules/vocabularies/vocabularies.repository.js";
import { registerVocabulariesRoutes } from "./modules/vocabularies/vocabularies.route.js";
import { VocabulariesService } from "./modules/vocabularies/vocabularies.service.js";

export const SERVICE_NAME = "commercial-service" as const;

export interface CommercialAppDeps {
  config?: CommercialConfig;
  eventPublisher?: CommercialEventPublisher;
  systemParametersRepository?: SystemParametersRepository;
  vocabulariesRepository?: VocabulariesRepository;
}

export function buildApp(deps: CommercialAppDeps = {}): FastifyInstance {
  const config = deps.config ?? loadCommercialConfig();
  const eventPublisher =
    deps.eventPublisher ??
    (config.enableKafka
      ? new KafkaCommercialEventPublisher(config.kafkaBrokers, config.kafkaClientId)
      : new InMemoryCommercialEventPublisher());

  const systemParametersRepository =
    deps.systemParametersRepository ?? new PrismaSystemParametersRepository(prisma);
  const vocabulariesRepository =
    deps.vocabulariesRepository ?? new PrismaVocabulariesRepository(prisma);

  const systemParametersService = new SystemParametersService(
    systemParametersRepository,
    eventPublisher
  );
  const systemParametersController = new SystemParametersController(systemParametersService);

  const vocabulariesService = new VocabulariesService(vocabulariesRepository, eventPublisher);
  const vocabulariesController = new VocabulariesController(vocabulariesService);

  const app = Fastify({
    logger: false
  });

  app.addHook("preHandler", attachCorrelationId);
  app.setErrorHandler(errorHandler);

  app.get("/health", async () => {
    return {
      status: "ok",
      service: SERVICE_NAME
    };
  });

  registerSystemParametersRoutes(app, systemParametersController);
  registerVocabulariesRoutes(app, vocabulariesController);

  app.addHook("onClose", async () => {
    await eventPublisher.disconnect();
  });

  return app;
}
