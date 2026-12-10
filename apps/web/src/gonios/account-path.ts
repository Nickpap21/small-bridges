import { useSearchParams } from 'react-router';

export const ACCOUNT_PATH = '/gonios/logariasmos';
export const ADD_TABLET_PATH = '/gonios/logariasmos/tablet';
export const PICTURES_PATH = '/gonios/logariasmos/eikones';

const RETURN = 'epistrofi';

/** The address of a page that should lead back to where the guardian was. */
export function withReturn(path: string, back: string): string {
  return `${path}?${RETURN}=${encodeURIComponent(back)}`;
}

/** Where this page leads back to: a page of the notebook and nothing else, whatever the address says. */
export function useReturn(fallback: string): string {
  const [params] = useSearchParams();
  const wanted = params.get(RETURN);
  return wanted !== null && /^\/gonios(\/[a-z0-9-]+)*$/.test(wanted) ? wanted : fallback;
}
