export interface WebhookNotification {
  provider: 'google' | 'microsoft';
  channelOrSubscriptionId: string;
  resourceState?: string; // 'sync', 'exists', 'updated', 'deleted'
  rawBody?: unknown;
}

/**
 * Parses and verifies an incoming Google Calendar webhook notification
 */
export function handleGoogleWebhook(headers: Headers): WebhookNotification | null {
  const channelId = headers.get('x-goog-channel-id');
  const resourceState = headers.get('x-goog-resource-state');

  if (!channelId) {
    return null;
  }

  return {
    provider: 'google',
    channelOrSubscriptionId: channelId,
    resourceState: resourceState || undefined,
  };
}

/**
 * Handles Microsoft Graph change notifications and initial subscription validation handshake
 */
export async function handleMicrosoftWebhook(
  url: URL,
  requestBodyText?: string
): Promise<{ validationResponse?: Response; notifications?: WebhookNotification[] }> {
  // 1. Validation handshake
  const validationToken = url.searchParams.get('validationToken');
  if (validationToken) {
    return {
      validationResponse: new Response(validationToken, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      }),
    };
  }

  // 2. Notification payload
  if (!requestBodyText) {
    return { notifications: [] };
  }

  try {
    const data = JSON.parse(requestBodyText) as {
      value?: Array<{
        subscriptionId: string;
        changeType?: string;
        resource?: string;
      }>;
    };

    const notifications: WebhookNotification[] = (data.value || []).map((v) => ({
      provider: 'microsoft',
      channelOrSubscriptionId: v.subscriptionId,
      resourceState: v.changeType,
      rawBody: v,
    }));

    return { notifications };
  } catch {
    return { notifications: [] };
  }
}
