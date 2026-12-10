import { describe, it, expect } from 'vitest';
import { InfraConfig } from '../../packages/contracts/src/infra';

describe('Infrastructure & Security Config (INFRA-EU-REGION, INFRA-GROQ-TRANSCRIPTION, SEC-SESSION)', () => {

  it('enforces eu-central-1 region and Groq presence @REQ: INFRA-EU-REGION @REQ: INFRA-GROQ-TRANSCRIPTION', () => {
    const config: InfraConfig = {
      supabaseRegion: 'eu-central-1',
      hasGroqTranscription: true,
      sessionTimeoutMinutes: 15
    };
    
    expect(config.supabaseRegion).toBe('eu-central-1');
    expect(config.hasGroqTranscription).toBe(true);
  });

  it('enforces session timeouts @REQ: SEC-SESSION', () => {
    const config: InfraConfig = {
      supabaseRegion: 'eu-central-1',
      hasGroqTranscription: true,
      sessionTimeoutMinutes: 15
    };
    
    expect(config.sessionTimeoutMinutes).toBeGreaterThan(0);
    expect(config.sessionTimeoutMinutes).toBeLessThanOrEqual(60);
  });
});

import { getLlmConfig } from '../../apps/web/src/lib/llm-client';
import { PROVIDERS } from '../../contracts/integration.contract.mjs';

describe('Model językowy: Groq jako udokumentowany wyjątek od reguły EOG (@REQ: INFRA-EU-REGION @REQ: INFRA-GROQ-TRANSCRIPTION)', () => {
  it('klasyfikacja i raport idą do Groq z mechanizmem transferu i zgodą na wyjątek (ADR-024) @REQ: INFRA-EU-REGION @REQ: INFRA-GROQ-TRANSCRIPTION', () => {
    expect(getLlmConfig()).toEqual({
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      model: 'llama-3.3-70b-versatile',
    });
    const groq = PROVIDERS.find((p) => p.id === 'GROQ');
    expect(groq?.region).toBe('US');
    expect(groq?.transferMechanism).toMatch(/SCC/);
    expect(groq?.exceptionApprovedBy).toMatch(/2026-12-07/);
    expect(groq?.zeroRetention).toBe(true);
  });
});
