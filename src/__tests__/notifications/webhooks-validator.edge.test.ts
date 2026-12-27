// This file does not contain any secret keys. All the hashes are generated using `VALID_SECRET` as key

import { WebhooksValidator } from '../../notifications/index.js';
import * as crypto from 'crypto';
import { EdgeRuntime } from '../../internal/providers/runtime/edge-runtime.js';

describe('Webhooks validator in edge runtime', () => {
  beforeAll(() => {
    Object.defineProperty(global, 'crypto', {
      value: {
        subtle: crypto.webcrypto.subtle,
      },
    });
    EdgeRuntime.initialize();
  });
  test.each([
    [
      'Valid signature',
      '{"data": ["1", "2"]}',
      'ts=1698796800;h1=a300428748dce5c70e4da19bffd60769591ea969c99dea3105d0ec9612cf43f9',
      'VALID_SECRET',
      true,
    ],
    [
      'Valid signature with multiple hashes',
      '{"data": "value"}',
      'ts=1698796800;h1=28981e941fae76e53db32f3d2a83cb69db41476595e84e1970a1b5d98f62b261;h1=28981e941fae76e53db32f3d2a83cb69db41476595e84e1970a1b5d98f62b261;h2=RANDOM_HASH',
      'VALID_SECRET',
      true,
    ],
    [
      'Valid signature when only the first hash matches',
      '{"data": "value"}',
      'ts=1698796800;h1=28981e941fae76e53db32f3d2a83cb69db41476595e84e1970a1b5d98f62b261;h1=0000000000000000000000000000000000000000000000000000000000000000',
      'VALID_SECRET',
      true,
    ],
    [
      'Valid signature when only the last hash matches',
      '{"data": "value"}',
      'ts=1698796800;h1=0000000000000000000000000000000000000000000000000000000000000000;h1=28981e941fae76e53db32f3d2a83cb69db41476595e84e1970a1b5d98f62b261',
      'VALID_SECRET',
      true,
    ],
    [
      'Invalid signature when none of multiple hashes match',
      '{"data": "value"}',
      'ts=1698796800;h1=0000000000000000000000000000000000000000000000000000000000000000;h1=1111111111111111111111111111111111111111111111111111111111111111',
      'VALID_SECRET',
      false,
    ],
    [
      'Invalid secret',
      '{"data": ["1", "2"]}',
      'ts=1698796800;h1=a300428748dce5c70e4da19bffd60769591ea969c99dea3105d0ec9612cf43f9',
      'INVALID_VALID_SECRET',
      false,
    ],
    [
      'Invalid timestamp',
      '{"data": ["1", "2"]}',
      'ts=9876;h1=a300428748dce5c70e4da19bffd60769591ea969c99dea3105d0ec9612cf43f9',
      'VALID_SECRET',
      false,
    ],
    [
      'Invalid data - has more space',
      '{ "data": [ "1", "2" ]}',
      'ts=1698796800;h1=a300428748dce5c70e4da19bffd60769591ea969c99dea3105d0ec9612cf43f9',
      'VALID_SECRET',
      false,
    ],
    ['Invalid signature', '{"data": ["1", "2"]}', 'ts=1234;h1=invalid_signature', 'VALID_SECRET', false],
  ])('should validate %s', async (_, requestBody, signature, secretKey, expected) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('11/01/2023'));

    expect(await new WebhooksValidator().isValidSignature(requestBody, secretKey, signature)).toBe(expected);

    jest.useRealTimers();
  });
  test.each([
    ['Missing TS and H1', 'invalid_header'],
    ['Missing TS', 'h1=invalid_header'],
    ['Missing H1', 'ts=1234;h2=invalid_header'],
  ])('validate header - %s', async (_, header: string) => {
    await expect(
      new WebhooksValidator().isValidSignature('{"data": ["1", "2"]}', 'VALID_SECRET', header),
    ).rejects.toThrow('[Paddle] Invalid webhook signature');
  });

  test.each([
    ['Validates signature with correct TS within 5 seconds', '11/01/2023 00:00:01', true],
    ['Validates signature at max allowed time at 5 seconds', '11/01/2023 00:00:05', true],
    ['Will reject if current time is more than 5seconds', '11/01/2023 00:00:06', false],
    ['Will reject if current time is more than a few days', '11/05/2023 00:00:00', false],
  ])('%s', async (_: string, time: string, result: boolean) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(time));

    expect(
      await new WebhooksValidator().isValidSignature(
        '{"data": ["1", "2"]}',
        'VALID_SECRET',
        'ts=1698796800;h1=a300428748dce5c70e4da19bffd60769591ea969c99dea3105d0ec9612cf43f9',
      ),
    ).toBe(result);

    jest.useRealTimers();
  });

  test.each([
    ['Validates signature with TS 5 seconds in the future', '2023-10-31T23:59:55Z', true],
    ['Will reject if TS is more than 5 seconds in the future', '2023-10-31T23:59:54Z', false],
    ['Will reject if TS is a day in the future', '2023-10-31T00:00:00Z', false],
  ])('%s', async (_: string, time: string, result: boolean) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(time));

    expect(
      await new WebhooksValidator().isValidSignature(
        '{"data": ["1", "2"]}',
        'VALID_SECRET',
        'ts=1698796800;h1=a300428748dce5c70e4da19bffd60769591ea969c99dea3105d0ec9612cf43f9',
      ),
    ).toBe(result);

    jest.useRealTimers();
  });

  test.each([
    // h1 is the valid HMAC of `NaN:{"data": ["1", "2"]}`, which a non-numeric TS used to produce.
    ['non-numeric TS', 'ts=abc;h1=a38b1397ffe0a88624e4f67c680b9c7f234a1541441349d14c94f144e7a6bfb3'],
    ['truncated signature', 'ts=1698796800;h1=a300428748dce5c70e4da19bffd60769591ea969c99dea3105d0ec9612cf43f'],
    [
      'signature with extra characters',
      'ts=1698796800;h1=a300428748dce5c70e4da19bffd60769591ea969c99dea3105d0ec9612cf43f9a',
    ],
  ])('should reject %s', async (_: string, signature: string) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2023-11-01T00:00:00Z'));

    expect(await new WebhooksValidator().isValidSignature('{"data": ["1", "2"]}', 'VALID_SECRET', signature)).toBe(
      false,
    );

    jest.useRealTimers();
  });
});
