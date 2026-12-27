import { RuntimeProvider } from '../../internal/providers/runtime-provider.js';
import { Logger } from '../../internal/base/logger.js';

interface ParsedHeaders {
  ts: number;
  h1: string[];
}

export class WebhooksValidator {
  private static readonly MAX_VALID_TIME_DIFFERENCE = 5;
  private extractHeader(header: string): ParsedHeaders {
    const parts = header.split(';');
    let ts = '';
    const h1: string[] = [];
    for (const part of parts) {
      const [key, value] = part.split('=');
      if (value) {
        if (key === 'ts') {
          ts = value;
        } else if (key === 'h1') {
          h1.push(value);
        }
      }
    }
    if (ts && h1.length > 0) {
      return { ts: parseInt(ts), h1 };
    } else {
      throw new Error('[Paddle] Invalid webhook signature');
    }
  }

  public async isValidSignature(requestBody: string, secretKey: string, signature: string) {
    const cryptoProvider = RuntimeProvider.getProvider()?.crypto;
    if (!cryptoProvider) {
      Logger.error('Unknown runtime. Cannot validate webhook signature');
      return false;
    }

    const headers = this.extractHeader(signature);
    const payloadWithTime = `${headers.ts}:${requestBody}`;

    // Bounding both directions stops a far-future ts from pinning one HMAC target for brute-forcing.
    const timeDifference = Math.abs(Date.now() - headers.ts * 1000);
    if (!Number.isFinite(timeDifference) || timeDifference > WebhooksValidator.MAX_VALID_TIME_DIFFERENCE * 1000) {
      return false;
    }

    const computedHash = await cryptoProvider.computeHmac(payloadWithTime, secretKey);
    // There can be more than one h1 while a secret key is being rotated.
    return headers.h1.some((h1) => this.constantTimeEquals(computedHash, h1));
  }

  // Runtime-agnostic so edge runtimes without node:crypto's timingSafeEqual are covered too.
  private constantTimeEquals(a: string, b: string): boolean {
    if (a.length !== b.length) {
      return false;
    }

    let difference = 0;
    for (let i = 0; i < a.length; i++) {
      difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }

    return difference === 0;
  }
}
