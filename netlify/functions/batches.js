const maximumRequestSize = 10 * 1024;

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
    body: JSON.stringify(payload),
  };
}

function sanitizeUpstreamError(message, credentials) {
  let safeMessage = message;
  for (const credential of credentials) {
    if (credential) safeMessage = safeMessage.replaceAll(credential, '[redacted]');
  }
  return safeMessage
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Use POST to request completed batches.' });
  }

  const requestBody = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : event.body || '';

  if (Buffer.byteLength(requestBody, 'utf8') > maximumRequestSize) {
    return jsonResponse(413, { error: 'Request body is too large.' });
  }

  let body;
  try {
    body = JSON.parse(requestBody);
  } catch {
    return jsonResponse(400, {
      error: 'Provide valid JSON with your Brewfather User ID and API key.',
    });
  }

  const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  if (!userId || !apiKey) {
    return jsonResponse(400, { error: 'Enter your Brewfather User ID and API key.' });
  }

  try {
    const authorization = Buffer.from(`${userId}:${apiKey}`).toString('base64');
    const upstream = await fetch(
      'https://api.brewfather.app/v2/batches?complete=true&status=Completed&limit=50&order_by=_id&order_by_direction=desc',
      {
        headers: { Authorization: `Basic ${authorization}` },
        signal: AbortSignal.timeout(20000),
      },
    );

    if (!upstream.ok) {
      if (upstream.status === 400) {
        const detail = sanitizeUpstreamError(await upstream.text(), [userId, apiKey]);
        return jsonResponse(400, {
          error: detail
            ? `Brewfather rejected the batch request: ${detail}`
            : 'Brewfather rejected the batch request (HTTP 400).',
        });
      }

      const messages = {
        401: 'Brewfather rejected these credentials. Check your User ID and API key.',
        403: 'Your API key needs the batches.read permission.',
        429: 'Brewfather rate limit reached. Wait a little, then try again.',
      };
      return jsonResponse(
        [401, 403, 429].includes(upstream.status) ? upstream.status : 502,
        {
          error:
            messages[upstream.status] ||
            `Brewfather could not return your batches (HTTP ${upstream.status}). Try again.`,
        },
      );
    }

    const batches = await upstream.json();
    if (!Array.isArray(batches)) {
      return jsonResponse(502, { error: 'Brewfather returned an unexpected batch list.' });
    }

    return jsonResponse(200, { batches });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return jsonResponse(504, { error: 'Brewfather took too long to respond. Try again.' });
    }
    return jsonResponse(502, {
      error: 'Could not reach Brewfather. Check your connection and try again.',
    });
  }
};
