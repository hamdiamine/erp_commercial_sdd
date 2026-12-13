import { Prisma, type PrismaClient } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { FiscalYearRecord } from "../../types.js";

export interface CreateFiscalYearInput {
  label: string;
  start_date: Date;
  end_date: Date;
  is_default: boolean;
}

export interface FiscalYearRepository {
  listFiscalYears(tenantId: string): Promise<FiscalYearRecord[]>;
  createFiscalYear(tenantId: string, input: CreateFiscalYearInput): Promise<FiscalYearRecord>;
}

export class PrismaFiscalYearRepository implements FiscalYearRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listFiscalYears(tenantId: string): Promise<FiscalYearRecord[]> {
    return this.prisma.fiscalYear.findMany({
      where: { tenant_id: tenantId },
      orderBy: { start_date: "desc" }
    });
  }

  async createFiscalYear(
    tenantId: string,
    input: CreateFiscalYearInput
  ): Promise<FiscalYearRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (input.is_default) {
          await tx.fiscalYear.updateMany({
            where: { tenant_id: tenantId, is_default: true },
            data: { is_default: false }
          });
        }

        return tx.fiscalYear.create({
          data: {
            tenant_id: tenantId,
            label: input.label,
            start_date: input.start_date,
            end_date: input.end_date,
            status: "OPEN",
            is_default: input.is_default
          }
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(409, "CONFLICT", "A fiscal year with this label already exists");
      }
      throw error;
    }
  }
}
