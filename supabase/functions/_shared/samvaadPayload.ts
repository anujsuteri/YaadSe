// Pure, runtime-agnostic Samvaad Instant Outbound payload builder (shared by Deno Edge Functions and Node tests).
// Official endpoint: POST https://apps.sarvam.ai/api/outbounds/v1/orgs/:org_id/workspaces/:workspace_id/outbounds

export interface SamvaadCallVars {
  elder_name: string;
  child_name: string;
  medicine_name: string;
  medicine_note: string;
  preferred_language: string;
  last_problem: string;
}

export type SamvaadVarsTarget =
  | 'metadata_only'
  | 'initial_agent_variables'
  | 'app_config'
  | 'user_config';

export function buildSamvaadOutboundPayload(params: {
  config: {
    appId: string;
    appVersion: number;
    connectionId: string;
    agentPhoneNumber: string;
    webhookId: string | null;
    webhookUrl: string | null;
    varsTarget: SamvaadVarsTarget;
  };
  toPhoneE164: string;
  vars: SamvaadCallVars;
  metadata: Record<string, string | number | boolean | null>;
}): Record<string, unknown> {
  const { config, toPhoneE164, vars, metadata } = params;

  const appConfig: Record<string, unknown> = {
    app_id: config.appId,
    app_version: config.appVersion,
    connection_config: {
      connection_id: config.connectionId,
      agent_phone_number: config.agentPhoneNumber,
    },
  };

  const userConfig: Record<string, unknown> = {
    user_phone_number: toPhoneE164,
  };

  if (config.varsTarget === 'initial_agent_variables') {
    appConfig.initial_agent_variables = vars;
  } else if (config.varsTarget === 'app_config') {
    appConfig.agent_variables = vars;
  } else if (config.varsTarget === 'user_config') {
    userConfig.agent_variables = vars;
  }

  const body: Record<string, unknown> = {
    app_config: appConfig,
    user_config: userConfig,
  };

  // Official docs: exactly ONE of webhook_id or url may be set inside webhook_config.
  // webhook_id is strongly recommended because only stored Webhook Configs are HMAC-signed.
  const combinedMetadata = { ...metadata, ...vars };
  if (config.webhookId) {
    body.webhook_config = {
      webhook_id: config.webhookId,
      metadata: combinedMetadata,
    };
  } else if (config.webhookUrl) {
    body.webhook_config = {
      url: config.webhookUrl,
      metadata: combinedMetadata,
    };
  }

  return body;
}
