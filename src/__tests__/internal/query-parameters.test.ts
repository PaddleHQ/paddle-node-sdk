import { QueryParameters } from '../../internal/base/query-parameters.js';

describe('QueryParameters', () => {
  test('omits empty array values', () => {
    const queryParams = new QueryParameters({
      id: [] as string[],
      status: [] as string[],
    });

    expect(queryParams.toQueryString()).toBe('?');
  });

  test('omits empty array values while keeping non-empty values', () => {
    const queryParams = new QueryParameters({
      id: [] as string[],
      after: 'pro_123',
      status: ['active'],
      include: [] as string[],
    });

    expect(queryParams.toQueryString()).toBe('?after=pro_123&status=active');
  });

  test('serializes non-empty arrays as comma-separated values', () => {
    const queryParams = new QueryParameters({
      id: ['pro_1', 'pro_2'],
      include: ['price'],
    });

    expect(queryParams.toQueryString()).toBe('?id=pro_1%2Cpro_2&include=price');
  });

  test('omits undefined, null, and empty string values while preserving 0 and false', () => {
    const queryParams = new QueryParameters({
      after: undefined,
      id: null,
      orderBy: '',
      perPage: 0,
      recurring: false,
    });

    expect(queryParams.toQueryString()).toBe('?per_page=0&recurring=false');
  });

  test('returns "?" for empty or undefined query parameters', () => {
    expect(new QueryParameters({}).toQueryString()).toBe('?');
    expect(new QueryParameters(undefined).toQueryString()).toBe('?');
  });
});
