/** @jest-environment node */

const { handler: getConfig } = require('../netlify/functions/config');
const { handler: getBatches } = require('../netlify/functions/batches');

test('Netlify config does not rely on or expose server-side Brewfather credentials', async () => {
  const response = await getConfig({ httpMethod: 'GET' });

  expect(response.statusCode).toBe(200);
  expect(JSON.parse(response.body)).toEqual({ credentialsConfigured: false });
});

test('Netlify batch function requires credentials in the request body', async () => {
  const originalFetch = global.fetch;
  const originalUserId = process.env.BREWFATHER_USER_ID;
  const originalApiKey = process.env.BREWFATHER_API_KEY;
  process.env.BREWFATHER_USER_ID = 'server-user-id';
  process.env.BREWFATHER_API_KEY = 'server-api-key';
  global.fetch = jest.fn();

  try {
    const response = await getBatches({ httpMethod: 'POST', body: '{}' });

    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body)).toEqual({
      error: 'Enter your Brewfather User ID and API key.',
    });
    expect(global.fetch).not.toHaveBeenCalled();
  } finally {
    global.fetch = originalFetch;
    if (originalUserId === undefined) {
      delete process.env.BREWFATHER_USER_ID;
    } else {
      process.env.BREWFATHER_USER_ID = originalUserId;
    }
    if (originalApiKey === undefined) {
      delete process.env.BREWFATHER_API_KEY;
    } else {
      process.env.BREWFATHER_API_KEY = originalApiKey;
    }
  }
});

test('Netlify batch function forwards user credentials and returns batches', async () => {
  const originalFetch = global.fetch;
  const batches = [{ _id: 'batch-1', status: 'Completed' }];
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => batches,
  });

  try {
    const response = await getBatches({
      httpMethod: 'POST',
      body: JSON.stringify({ userId: 'user-id', apiKey: 'read-only-api-key' }),
    });

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ batches });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('https://api.brewfather.app/v2/batches?'),
      expect.objectContaining({
        headers: {
          Authorization: `Basic ${Buffer.from('user-id:read-only-api-key').toString('base64')}`,
        },
      }),
    );
  } finally {
    global.fetch = originalFetch;
  }
});
