import { z } from "zod";
import { POLICY_LIMITS, type PolicyKey } from "../config/configurationPolicy.js";

const shape = Object.fromEntries(
  Object.keys(POLICY_LIMITS).map((key) => [key, z.number().int().optional()]),
) as Record<PolicyKey, z.ZodOptional<z.ZodNumber>>;

export const updatePolicySchema = z.strictObject(shape);
