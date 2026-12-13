import type { FiscalYearRepository } from "./fiscal-year.repository.js";
import type { FiscalYearRecord } from "../../types.js";
import type { CreateFiscalYearRequestBody } from "./fiscal-years.schema.js";

function serializeFiscalYear(fy: FiscalYearRecord) {
  return {
    id: fy.id,
    tenant_id: fy.tenant_id,
    label: fy.label,
    start_date: fy.start_date.toISOString().slice(0, 10),
    end_date: fy.end_date.toISOString().slice(0, 10),
    status: fy.status,
    is_default: fy.is_default,
    created_at: fy.created_at.toISOString(),
    updated_at: fy.updated_at.toISOString()
  };
}

export class FiscalYearsService {
  constructor(private readonly repository: FiscalYearRepository) {}

  async list(tenantId: string) {
    const fiscalYears = await this.repository.listFiscalYears(tenantId);
    return {
      data: fiscalYears.map(serializeFiscalYear)
    };
  }

  async create(tenantId: string, body: CreateFiscalYearRequestBody) {
    const created = await this.repository.createFiscalYear(tenantId, {
      label: body.label,
      start_date: new Date(`${body.start_date}T00:00:00.000Z`),
      end_date: new Date(`${body.end_date}T00:00:00.000Z`),
      is_default: body.is_default
    });
    return serializeFiscalYear(created);
  }
}
