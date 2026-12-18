/**
 * Roles naming things a reader types or runs, as Sphinx's did: `` {program}`pdt` `` and `` {command}`pdt build` ``,
 * each set strong, as Sphinx set them.
 */
import type { RoleSpec } from './types.ts';

/**
 * A role that sets its text strong.
 * @param name - The role's name
 * @param doc - What it names
 * @returns The role
 */
function strongRole(name: string, doc: string): RoleSpec {
  return {
    name,
    doc,
    body: { type: String, required: true },
    run: ({ body }) => [{ type: 'strong', children: [{ type: 'text', value: body ?? '' }] }],
  };
}

export const programRole = strongRole('program', 'A program, by its name: `{program}`pdt``.');
export const commandRole = strongRole('command', 'A command, as typed: `{command}`pdt build``.');
