import { CODE_MINUTES } from '@small-bridges/domain';
import nodemailer from 'nodemailer';
import el from './locales/el.json' with { type: 'json' };

/**
 * Sending a sign-in code to a guardian. The message holds the code and
 * nothing about the family or the child.
 */
export interface Mailer {
  sendCode(email: string, code: string): Promise<void>;
}

function signInMail(code: string): { subject: string; text: string } {
  const fill = (text: string) => text.replaceAll('{{code}}', code).replaceAll('{{minutes}}', String(CODE_MINUTES));
  return { subject: fill(el.signInMail.subject), text: fill(el.signInMail.text) };
}

/**
 * For a developer's own machine: the code is written where the server
 * writes, and no mail leaves it. `server.ts` refuses to use this in production.
 */
export function consoleMailer(write: (line: string) => void): Mailer {
  return {
    sendCode(email, code) {
      write(`[mail not sent] sign-in code for ${email}: ${code}`);
      return Promise.resolve();
    },
  };
}

/** Any mail service, through SMTP. `url` is `smtps://user:password@host:465`; `from` is the address guardians see. */
export function smtpMailer(url: string, from: string): Mailer {
  const transport = nodemailer.createTransport(url);
  return {
    async sendCode(email, code) {
      await transport.sendMail({ from, to: email, ...signInMail(code) });
    },
  };
}

/** For tests: keeps the last message for each address instead of sending it. */
export function memoryMailer(): Mailer & { codeFor(email: string): string | undefined; sent: number } {
  const codes = new Map<string, string>();
  return {
    sent: 0,
    sendCode(email, code) {
      // The real message is built too, so a broken translation file fails a test.
      if (!signInMail(code).text.includes(code)) throw new Error('the message does not hold the code');
      codes.set(email, code);
      this.sent += 1;
      return Promise.resolve();
    },
    codeFor: (email) => codes.get(email),
  };
}
