/**
 * Validate invocation shape independently of standard or provider-specific admission.
 * @baseline ADR-0064: Substrait defines the bounded semantic profile.
 * @decision Validate ordered argument types, arity and option preferences before function admission.
 * @version 1.0.0
 */
import { z } from 'zod';
const NonBlankStringSchema = z
  .string()
  .refine(
    (value) => value.length > 0 && value === value.trim(),
    'Expected a non-blank string without exterior whitespace.'
  );
export const DvtSubstraitFunctionInvocationOptionV1Schema = z
  .object({
    name: NonBlankStringSchema,
    preference: z.array(NonBlankStringSchema).min(1),
  })
  .strict()
  .superRefine((option, context) => {
    if (new Set(option.preference).size !== option.preference.length) {
      context.addIssue({
        code: 'custom',
        message: `Invocation option ${option.name} contains duplicate preferences.`,
        path: ['preference'],
      });
    }
  });

export const DvtSubstraitFunctionInvocationV1Schema = z
  .object({
    signature: NonBlankStringSchema,
    argumentTypes: z.array(NonBlankStringSchema),
    minimumArgumentCount: z.number().int().nonnegative(),
    maximumArgumentCount: z.number().int().nonnegative().optional(),
    outputType: NonBlankStringSchema,
    options: z.array(DvtSubstraitFunctionInvocationOptionV1Schema),
  })
  .strict()
  .superRefine((invocation, context) => {
    const separator = invocation.signature.indexOf(':');
    const signatureArguments = separator < 0 ? null : invocation.signature.slice(separator + 1);
    if (signatureArguments !== invocation.argumentTypes.join('_')) {
      context.addIssue({
        code: 'custom',
        message: 'Invocation signature arguments must match argumentTypes in order.',
        path: ['signature'],
      });
    }
    if (invocation.minimumArgumentCount < invocation.argumentTypes.length) {
      context.addIssue({
        code: 'custom',
        message: 'Invocation minimumArgumentCount cannot be smaller than its signature arity.',
        path: ['minimumArgumentCount'],
      });
    }
    if (
      invocation.maximumArgumentCount !== undefined &&
      invocation.maximumArgumentCount < invocation.minimumArgumentCount
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Invocation maximumArgumentCount cannot be smaller than its minimum.',
        path: ['maximumArgumentCount'],
      });
    }
    const optionNames = invocation.options.map((option) => option.name);
    if (new Set(optionNames).size !== optionNames.length) {
      context.addIssue({
        code: 'custom',
        message: 'Invocation option names must be unique.',
        path: ['options'],
      });
    }
  });
export type DvtSubstraitFunctionInvocationOptionV1 = z.infer<
  typeof DvtSubstraitFunctionInvocationOptionV1Schema
>;
export type DvtSubstraitFunctionInvocationV1 = z.infer<
  typeof DvtSubstraitFunctionInvocationV1Schema
>;
