/** What create-docs cannot do, said so its user can put it right: the command line prints the message alone. */
export class CreateDocsError extends Error {
  override name = 'CreateDocsError';
}
