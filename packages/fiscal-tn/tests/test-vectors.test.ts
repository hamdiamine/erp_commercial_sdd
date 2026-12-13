import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  calculateDocumentTotals,
  type FiscalDocumentInput,
  type FiscalDocumentResult
} from "../src/index.js";

interface FiscalTestVector {
  id: string;
  name: string;
  description: string;
  input: FiscalDocumentInput;
  expected_output: FiscalDocumentResult;
}

interface FiscalTestVectorContract {
  contract_version: string;
  engine_package: string;
  vectors: FiscalTestVector[];
}

const currentDir = fileURLToPath(new URL(".", import.meta.url));
const contractPath = resolve(
  currentDir,
  "../../../specs/04-contracts/test-vectors-fiscal.json"
);

const contract = JSON.parse(
  readFileSync(contractPath, "utf8")
) as FiscalTestVectorContract;

describe("@repo/fiscal-tn — Contrats test-vectors-fiscal.json", () => {
  it("charge dynamiquement les vecteurs de test officiels", () => {
    expect(contract.engine_package).toBe("@repo/fiscal-tn");
    expect(contract.vectors.length).toBeGreaterThanOrEqual(14);
  });

  for (const vector of contract.vectors) {
    it(`${vector.id} — ${vector.name}`, () => {
      const actual = calculateDocumentTotals(vector.input);

      expect(actual).toEqual(vector.expected_output);
      expect(actual.lines).toEqual(vector.expected_output.lines);
      expect(actual.vat_breakdown).toEqual(vector.expected_output.vat_breakdown);
      expect(actual.totals.total_fodec_millimes).toBe(
        vector.expected_output.totals.total_fodec_millimes
      );
      expect(actual.totals.stamp_duty_millimes).toBe(
        vector.expected_output.totals.stamp_duty_millimes
      );
      expect(actual.totals.total_ttc_millimes).toBe(
        vector.expected_output.totals.total_ttc_millimes
      );
    });
  }
});
