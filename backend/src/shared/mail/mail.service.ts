import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { BackgroundQueue } from '../utils/background-queue';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

const PARALLEL_MAILS = 5;

/**
 * Sends e-mail over SMTP when configured; otherwise notes in the log that it was not sent. The text can
 * hold a reset link or a temporary password, so it is logged only with MAIL_LOG_BODY=true (local development).
 * Messages go out in the background, a few at a time; nobody waits for the mail server.
 */
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly queue = new BackgroundQueue(PARALLEL_MAILS, (err) => this.logger.error(`Mail queue: ${(err as Error).message}`));
  private readonly from = process.env.MAIL_FROM ?? 'HRM Portal <no-reply@hrm.local>';

  constructor() {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT ?? 587);
    this.transporter = host
      ? nodemailer.createTransport({
          pool: true,
          maxConnections: PARALLEL_MAILS,
          host,
          port,
          // The mailbox password is never sent over an unencrypted link.
          secure: port === 465,
          requireTLS: !!process.env.SMTP_USER,
          auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
        })
      : null;
  }

  send(message: MailMessage): void {
    this.queue.add(() => this.deliver(message));
  }

  /** Lets queued mail go out before the server stops. */
  onModuleDestroy() {
    return this.queue.drain();
  }

  private async deliver(message: MailMessage): Promise<void> {
    if (!this.transporter) {
      const text = process.env.MAIL_LOG_BODY === 'true' && process.env.NODE_ENV !== 'production' ? `\n${message.text}` : '';
      this.logger.log(`[mail not sent: no SMTP_HOST] to=${message.to} subject="${message.subject}"${text}`);
      return;
    }
    try {
      await this.transporter.sendMail({ from: this.from, ...message });
    } catch (err) {
      // Mail failures must never break the business transaction that triggered them.
      this.logger.error(`Failed to send mail to ${message.to}: ${(err as Error).message}`);
    }
  }
}
