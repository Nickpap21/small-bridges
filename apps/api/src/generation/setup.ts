import { GENERATION_DAILY_CAP, KEY_PROVIDERS, readKeyProvider, type KeyProvider } from '@small-bridges/domain';
import type { PicturesDeps } from '../family/routes';
import { fakeGenerator } from './fake';
import { aiSdkGenerator, type Generator } from './generator';
import { PROVIDERS, providerModel, type Provider } from './providers';
import type { Vault } from './vault';

/** Pictures all families together may ask for in a day on the owner's key, unless the owner sets another number. */
export const DAILY_CEILING = 500;

/** The settings that decide how pictures are made. All of them are the owner's; none comes from a family. */
export type PictureSettings = Partial<Record<'AI_PROVIDER' | 'AI_API_KEY' | 'AI_MODEL' | 'AI_BASE_URL' | 'AI_DAILY_CAP' | 'AI_DAILY_CEILING' | 'AI_OWN_KEYS', string>>;

function count(name: string, raw: string | undefined, otherwise: number): number {
  if (raw === undefined || raw.trim() === '') return otherwise;
  if (!/^\d{1,6}$/.test(raw.trim())) throw new Error(`${name} must be a whole number`);
  return Number(raw.trim());
}

function address(raw: string | undefined): string {
  const url = URL.parse(raw ?? '');
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) throw new Error('AI_BASE_URL must be an http or https address without a password in it');
  return url.toString().replace(/\/$/, '');
}

function ownerGenerator(settings: PictureSettings): Generator | null {
  const provider = settings.AI_PROVIDER?.trim() ?? '';
  if (provider === '') return null;
  if (provider === 'fake') return fakeGenerator();
  if (!(PROVIDERS as readonly string[]).includes(provider)) throw new Error(`AI_PROVIDER must be one of ${[...PROVIDERS, 'fake'].join(', ')}`);
  const apiKey = settings.AI_API_KEY?.trim() ?? '';
  const model = settings.AI_MODEL?.trim() ?? '';
  if (provider === 'compatible') {
    if (model === '') throw new Error('AI_MODEL is not set: a compatible provider has no default model');
    // A server of the owner's own may ask for no key; the header is sent all the same.
    return aiSdkGenerator(providerModel({ provider, apiKey: apiKey || 'none', model, baseUrl: address(settings.AI_BASE_URL) }));
  }
  if (apiKey === '') throw new Error('AI_API_KEY is not set');
  return aiSdkGenerator(providerModel({ provider: provider as Provider, apiKey, model }));
}

function ownKeyProviders(raw: string | undefined): KeyProvider[] {
  if (raw === undefined) return [...KEY_PROVIDERS];
  const names = raw
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '' && name !== 'none');
  return names.map((name) => readKeyProvider(name) ?? fail(`AI_OWN_KEYS may name only ${KEY_PROVIDERS.join(', ')}`));
}

function fail(why: string): never {
  throw new Error(why);
}

/**
 * How this server makes pictures, from its configuration (ADR 0016). Throws
 * with a line that says what is wrong and nothing secret; the server does
 * not start half set up.
 */
export function picturesFrom(settings: PictureSettings, vault: Vault): PicturesDeps {
  const ownerProvider = settings.AI_PROVIDER?.trim();
  const ownerModel = settings.AI_MODEL?.trim() ?? '';
  return {
    owner: ownerGenerator(settings),
    service: ownerProvider || null,
    // A family's key is used with the provider's own address, and with the owner's choice of model only where it is the same provider.
    withKey: (provider, key) => aiSdkGenerator(providerModel({ provider, apiKey: key, model: provider === ownerProvider ? ownerModel : '' })),
    providers: ownKeyProviders(settings.AI_OWN_KEYS),
    vault,
    dailyCap: count('AI_DAILY_CAP', settings.AI_DAILY_CAP, GENERATION_DAILY_CAP),
    dailyCeiling: count('AI_DAILY_CEILING', settings.AI_DAILY_CEILING, DAILY_CEILING),
  };
}
