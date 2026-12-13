import type { PrismaClient } from "../../generated/prisma/index.js";
import type { PermissionRecord } from "../../types.js";

export interface PermissionRepository {
  listPermissions(): Promise<PermissionRecord[]>;
}

export class PrismaPermissionRepository implements PermissionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listPermissions(): Promise<PermissionRecord[]> {
    return this.prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { type: "asc" }, { code: "asc" }]
    });
  }
}
