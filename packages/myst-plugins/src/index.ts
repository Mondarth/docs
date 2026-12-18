/**
 * Mondarth's mystmd plugins: what Mondarth's documentation sets use that mystmd has not. Built as one file,
 * `dist/mondarth.mjs`, which a set names in its myst.yml:
 *
 * ```yaml
 * project:
 *   plugins:
 *     - path/to/mondarth.mjs
 * ```
 *
 * - `` {program}`name` ``, `` {command}`text` ``: set strong.
 * - `{rubric}`: a heading that starts no section.
 * - `{todo}`, `{todolist}`: what is left to do, and a list of it, in an internal set alone (its `mondarth-docs.json`).
 * - `{redirect}`: a page that has moved, sending the reader on.
 * - Substitutions, `{{ name }}`, from the set's manifest: a preprocessor, which Mondarth's fork of mystmd runs.
 */
import { redirectDirective } from './redirect.ts';
import { commandRole, programRole } from './roles.ts';
import { rubricDirective } from './rubric.ts';
import { substitutionsOf, substitutionsPreprocessor } from './substitutions.ts';
import { audienceOf, todos } from './todo.ts';

import type { Plugin } from './types.ts';

const { todo, todolist, collect } = todos(audienceOf());

const plugin: Plugin = {
  name: 'Mondarth',
  directives: [rubricDirective, todo, todolist, redirectDirective],
  roles: [programRole, commandRole],
  transforms: [collect],
  preprocessors: [substitutionsPreprocessor(substitutionsOf())],
};

export default plugin;
