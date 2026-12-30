/**
 * A business-rule violation raised by framework-free domain code. The HTTP exception
 * filter turns it into a 400 response with the message shown to the user.
 */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainError';
  }
}
