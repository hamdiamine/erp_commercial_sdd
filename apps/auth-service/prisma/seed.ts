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

    // 2. Seed initial demo tenant (idempotent upsert)
    const existingTenant = await tx.tenant.findUnique({
      where: { tax_id: demoTaxId },
      select: { id: true }
    });
    const createdNewTenant = existingTenant === null;

    const tenant = await tx.tenant.upsert({
      where: { tax_id: demoTaxId },
      update: {},
      create: {
        company_name: demoCompanyName,
        tax_id: demoTaxId,
        default_currency: "TND",
        status: "ACTIVE"
      }
    });

    // 3. Seed current fiscal year (OPEN, is_default = true)
    const fyLabel = String(currentYear);
    await tx.fiscalYear.upsert({
      where: { tenant_id_label: { tenant_id: tenant.id, label: fyLabel } },
      update: {},
      create: {
        tenant_id: tenant.id,
        label: fyLabel,
        start_date: new Date(`${currentYear}-01-01T00:00:00.000Z`),
        end_date: new Date(`${currentYear}-12-31T00:00:00.000Z`),
        status: "OPEN",
        is_default: true
      }
    });

    // 4. Seed system Admin role with all global permissions (idempotent upsert)
    const adminRole = await tx.role.upsert({
      where: { tenant_id_name: { tenant_id: tenant.id, name: "Administrateur" } },
      update: {
        is_system: true
      },
      create: {
        tenant_id: tenant.id,
        name: "Administrateur",
        description: "Rôle administrateur système initial du tenant",
        is_system: true
      }
    });

    await tx.rolePermission.createMany({
      data: permissions.map((p) => ({
        role_id: adminRole.id,
        permission_id: p.id
      })),
      skipDuplicates: true
    });

    // 5. Seed initial Admin user and role assignment (idempotent upsert)
    const adminUser = await tx.user.upsert({
      where: { tenant_id_email: { tenant_id: tenant.id, email: demoAdminEmail } },
      update: {},
      create: {
        tenant_id: tenant.id,
        email: demoAdminEmail,
        password_hash: passwordHash,
        first_name: "Admin",
        last_name: "System",
        preferred_language: "fr",
        is_active: true
      }
    });

    await tx.userRole.upsert({
      where: { user_id_role_id: { user_id: adminUser.id, role_id: adminRole.id } },
      update: {},
      create: {
        user_id: adminUser.id,
        role_id: adminRole.id
      }
    });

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

  const erpWebPort = process.env["ERP_WEB_PORT"] ?? "5173";
  console.log("============================================================");
  console.log("[auth-service:seed] Compte Admin de démonstration prêt :");
  console.log(`  Société          : ${result.tenant.company_name}`);
  console.log(`  Matricule fiscal : ${result.tenant.tax_id}`);
  console.log(`  Email            : ${result.adminUser.email}`);
  console.log(`  Mot de passe     : ${demoAdminPassword}`);
  console.log(`  ERP Web          : http://localhost:${erpWebPort}`);
  console.log(`  Permissions V1   : ${String(result.permissionsCount)}`);
  console.log("============================================================");
}

seed()
  .catch((error) => {
    console.error("[auth-service:seed] Failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
