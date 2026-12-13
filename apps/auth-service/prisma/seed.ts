import crypto from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/index.js";
import { loadAuthConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/password.js";
import { KafkaAuthEventPublisher } from "../src/lib/kafka.js";
import { V1_PERMISSIONS_CATALOG } from "../src/lib/permissions-catalog.js";

const prisma = new PrismaClient();

async function seed(): Promise<void> {
  const demoTaxId = process.env["SEED_TENANT_TAX_ID"] ?? "1234567/A/M/000";
  const demoCompanyName = process.env["SEED_TENANT_NAME"] ?? "Alpha SARL";
  const demoAdminEmail = (process.env["SEED_ADMIN_EMAIL"] ?? "admin@alpha.tn").toLowerCase();
  const demoAdminPassword = process.env["SEED_ADMIN_PASSWORD"] ?? "Admin1234!";
  const currentYear = new Date().getUTCFullYear();

  const passwordHash = await hashPassword(demoAdminPassword);

  const result = await prisma.$transaction(async (tx) => {
    // 1. Seed global V1 permissions catalog
    const permissions = [];
    for (const def of V1_PERMISSIONS_CATALOG) {
      const perm = await tx.permission.upsert({
        where: { code: def.code },
        update: {
          type: def.type,
          module: def.module,
          label_key: def.label_key
        },
        create: {
          code: def.code,
          type: def.type,
          module: def.module,
          label_key: def.label_key
        }
      });
      permissions.push(perm);
    }

    // 2. Seed initial demo tenant
    let createdNewTenant = false;
    let tenant = await tx.tenant.findUnique({ where: { tax_id: demoTaxId } });
    if (!tenant) {
      tenant = await tx.tenant.create({
        data: {
          company_name: demoCompanyName,
          tax_id: demoTaxId,
          default_currency: "TND",
          status: "ACTIVE"
        }
      });
      createdNewTenant = true;
    }

    // 3. Seed current fiscal year (OPEN, is_default = true)
    const fyLabel = String(currentYear);
    const existingFy = await tx.fiscalYear.findUnique({
      where: { tenant_id_label: { tenant_id: tenant.id, label: fyLabel } }
    });
    if (!existingFy) {
      await tx.fiscalYear.create({
        data: {
          tenant_id: tenant.id,
          label: fyLabel,
          start_date: new Date(`${currentYear}-01-01T00:00:00.000Z`),
          end_date: new Date(`${currentYear}-12-31T00:00:00.000Z`),
          status: "OPEN",
          is_default: true
        }
      });
    }

    // 4. Seed system Admin role with all global permissions
    let adminRole = await tx.role.findFirst({
      where: { tenant_id: tenant.id, is_system: true }
    });
    if (!adminRole) {
      adminRole = await tx.role.create({
        data: {
          tenant_id: tenant.id,
          name: "Administrateur",
          description: "Rôle administrateur système initial du tenant",
          is_system: true
        }
      });
    }

    await tx.rolePermission.createMany({
      data: permissions.map((p) => ({
        role_id: adminRole.id,
        permission_id: p.id
      })),
      skipDuplicates: true
    });

    // 5. Seed initial Admin user
    let adminUser = await tx.user.findUnique({
      where: { tenant_id_email: { tenant_id: tenant.id, email: demoAdminEmail } }
    });
    if (!adminUser) {
      adminUser = await tx.user.create({
        data: {
          tenant_id: tenant.id,
          email: demoAdminEmail,
          password_hash: passwordHash,
          first_name: "Admin",
          last_name: "System",
          preferred_language: "fr",
          is_active: true,
          user_roles: {
            create: { role_id: adminRole.id }
          }
        }
      });
    }

    return { tenant, adminUser, createdNewTenant, permissionsCount: permissions.length };
  });

  if (result.createdNewTenant && process.env["SEED_PUBLISH_KAFKA"] === "true") {
    const config = loadAuthConfig();
    const publisher = new KafkaAuthEventPublisher(config.kafkaBrokers, "auth-service-seed");
    try {
      await publisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.tenant.created",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: result.tenant.id,
        user_id: result.adminUser.id,
        correlation_id: crypto.randomUUID(),
        payload: {
          company_name: result.tenant.company_name,
          tax_id: result.tenant.tax_id
        }
      });
    } finally {
      await publisher.disconnect();
    }
  }

  console.log(
    `[auth-service:seed] Seeded ${result.permissionsCount} permissions, tenant=${result.tenant.company_name} (${result.tenant.tax_id}), admin=${result.adminUser.email}`
  );
}

seed()
  .catch((error) => {
    console.error("[auth-service:seed] Failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
