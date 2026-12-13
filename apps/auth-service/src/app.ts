import cookie from "@fastify/cookie";
import Fastify, { type FastifyInstance } from "fastify";
import { loadAuthConfig, type AuthServiceConfig } from "./config.js";
import { NoopAuthEventPublisher, type AuthEventPublisher } from "./lib/kafka.js";
import { prisma } from "./lib/prisma.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { attachCorrelationId } from "./middlewares/tenantContext.js";
import {
  PrismaAuthModuleRepository,
  type AuthModuleRepository
} from "./modules/auth/auth.repository.js";
import { registerAuthRoutes } from "./modules/auth/auth.route.js";
import {
  PrismaFiscalYearRepository,
  type FiscalYearRepository
} from "./modules/fiscal-years/fiscal-year.repository.js";
import { registerFiscalYearsRoutes } from "./modules/fiscal-years/fiscal-years.route.js";
import { registerHealthRoutes } from "./modules/health/health.route.js";
import {
  PrismaPermissionRepository,
  type PermissionRepository
} from "./modules/permissions/permission.repository.js";
import { registerPermissionsRoutes } from "./modules/permissions/permissions.route.js";
import { PrismaRoleRepository, type RoleRepository } from "./modules/roles/role.repository.js";
import { registerRolesRoutes } from "./modules/roles/roles.route.js";
import {
  PrismaTenantRepository,
  type TenantRepository
} from "./modules/tenants/tenant.repository.js";
import { registerTenantsRoutes } from "./modules/tenants/tenants.route.js";
import { PrismaUserRepository, type UserRepository } from "./modules/users/user.repository.js";
import { registerUsersRoutes } from "./modules/users/users.route.js";

export { SERVICE_NAME } from "./modules/health/health.service.js";
export { REFRESH_COOKIE_NAME } from "./modules/auth/auth.controller.js";

export interface AuthRepositories {
  auth: AuthModuleRepository;
  tenants: TenantRepository;
  fiscalYears: FiscalYearRepository;
  users: UserRepository;
  roles: RoleRepository;
  permissions: PermissionRepository;
}

export type CombinedAuthRepository = AuthModuleRepository &
  TenantRepository &
  FiscalYearRepository &
  UserRepository &
  RoleRepository &
  PermissionRepository;

export interface AuthAppDeps {
  repository?: CombinedAuthRepository;
  repositories?: Partial<AuthRepositories>;
  eventPublisher?: AuthEventPublisher;
  config?: AuthServiceConfig;
}

export function buildApp(deps: AuthAppDeps = {}): FastifyInstance {
  const config = deps.config ?? loadAuthConfig();
  const eventPublisher = deps.eventPublisher ?? new NoopAuthEventPublisher();

  const authRepository =
    deps.repositories?.auth ?? deps.repository ?? new PrismaAuthModuleRepository(prisma);
  const tenantRepository =
    deps.repositories?.tenants ?? deps.repository ?? new PrismaTenantRepository(prisma);
  const fiscalYearRepository =
    deps.repositories?.fiscalYears ?? deps.repository ?? new PrismaFiscalYearRepository(prisma);
  const userRepository =
    deps.repositories?.users ?? deps.repository ?? new PrismaUserRepository(prisma);
  const roleRepository =
    deps.repositories?.roles ?? deps.repository ?? new PrismaRoleRepository(prisma);
  const permissionRepository =
    deps.repositories?.permissions ?? deps.repository ?? new PrismaPermissionRepository(prisma);

  const app = Fastify({
    logger: false
  });

  app.register(cookie);
  app.addHook("preHandler", attachCorrelationId);
  app.setErrorHandler(errorHandler);

  registerHealthRoutes(app);
  registerAuthRoutes(app, {
    authRepository,
    tenantRepository,
    userRepository,
    eventPublisher,
    config
  });
  registerTenantsRoutes(app, { repository: tenantRepository });
  registerFiscalYearsRoutes(app, { repository: fiscalYearRepository });
  registerUsersRoutes(app, { userRepository, roleRepository, eventPublisher });
  registerRolesRoutes(app, { repository: roleRepository, eventPublisher });
  registerPermissionsRoutes(app, { repository: permissionRepository });

  return app;
}
