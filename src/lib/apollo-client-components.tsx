'use client';

import { useSession } from 'next-auth/react';
import { useEnvContext } from '@/contexts/EnvContext';
import { clearWHTokenCache } from '@/hooks/useWHTokenPermission';
import { getLoginUrl } from '@/lib/auth/loginUrl';

import { ApolloLink, HttpLink, ServerError, FetchResult, Observable, Operation } from '@apollo/client';
import { setContext } from '@apollo/client/link/context';
import { onError } from '@apollo/client/link/error';
import { getMainDefinition } from '@apollo/client/utilities';
import { ApolloClient, ApolloNextAppProvider, InMemoryCache } from '@apollo/experimental-nextjs-app-support';
import { createClient } from 'graphql-sse';
import { print } from 'graphql';
import { toast } from 'sonner';
import manualSignOut from 'utils/manualSignOut';

/*
 * reference: https://www.npmjs.com/package/@apollo/client-integration-nextjs
 */

type SessionResponse = { access_token?: string; error?: string } | null;

const token_expiry_buffer_ms = 60_000;

function getExpiry(accessToken: string): number {
  try {
    const { expiry } = JSON.parse(atob(accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof expiry === 'number') {
      return expiry * 1000;
    }
    return 0;
  } catch {
    return 0;
  }
}

// caches /api/auth/session so we don't spam requests with every operation
function createSession() {
  let cached: { data: SessionResponse; validUntil: number } | null = null;
  let inFlight: Promise<SessionResponse> | null = null;

  return async (): Promise<SessionResponse> => {
    if (cached && Date.now() < cached.validUntil) {
      return cached.data;
    }

    if (!inFlight) {
      inFlight = fetch('/api/auth/session')
        .then(async (response) => (response.ok ? ((await response.json()) as SessionResponse) : null))
        .then((data) => {
          const expiry = data?.access_token && !data.error ? getExpiry(data.access_token) : 0;
          cached = expiry ? { data, validUntil: expiry - token_expiry_buffer_ms } : null;
          return data;
        })
        .finally(() => {
          inFlight = null;
        });
    }
    return inFlight;
  };
}

/*
  makeclient runs once and persists throughout the entire lifecycle of ApolloNextAppProvider.
*/
function makeClient(
  GRAPHQL_API: string,
  SSE_URI: string,
  disableSubscriptions: boolean,
  getAccessToken: () => string | null
) {
  const getSession = createSession();

  const httpLink = new HttpLink({
    uri: GRAPHQL_API,
    fetchOptions: { cache: 'no-store' },
    // you can override the default `fetchOptions` on a per query basis
    // via the `context` property on the options passed as a second argument
    // to an Apollo Client data fetching hook, e.g.:
    // const { data } = useSuspenseQuery(MY_QUERY, { context: { fetchOptions: { cache: "force-cache" }}});
  });
  const asyncAuthLink = setContext(async (_, { headers }) => {
    try {
      const data = await getSession();

      if (!data) {
        await manualSignOut();
        return;
      }

      return {
        headers: {
          ...headers,
          authorization: `Bearer ${data.access_token}`,
        },
      };
    } catch (error) {
      // catch all signout
      await manualSignOut();
    }
  });

  const HttpSseLink = () => {
    if (disableSubscriptions) {
      return httpLink;
    }

    class SSELink extends ApolloLink {
      private sseClient;

      constructor() {
        super();
        this.sseClient = createClient({
          url: SSE_URI,
          retryAttempts: 10,
          // adds backoff so we don't spam on reconnect
          retry: async (retries) => {
            const delay = Math.min(1000 * 2 ** retries, 30_000) + Math.floor(Math.random() * 2700 + 300);
            await new Promise((resolve) => setTimeout(resolve, delay));
          },
          on: {
            connected: (reconnected) => {
              if (reconnected) client.refetchQueries({ include: 'active' }).catch(() => {});
            },
          },
          headers: async () => {
            const data = await getSession();
            if (!data?.access_token) {
              await manualSignOut();
              throw new Error('No session for SSE subscription');
            }
            return { authorization: `Bearer ${data.access_token}` };
          },
        });
      }

      public request(operation: Operation): Observable<FetchResult> {
        return new Observable((sink) => {
          return this.sseClient.subscribe<Record<string, any>>(
            { ...operation, query: print(operation.query) },
            {
              next: sink.next.bind(sink) as any,
              complete: sink.complete.bind(sink),
              error: sink.error.bind(sink),
            }
          );
        });
      }
    }

    return ApolloLink.split(
      ({ query }) => {
        let definition = getMainDefinition(query);
        return definition.kind === 'OperationDefinition' && definition.operation === 'subscription';
      },
      new SSELink(),
      httpLink
    );
  };
  const errorLink = onError(({ graphQLErrors, networkError }) => {
    if (graphQLErrors) {
      graphQLErrors.forEach(({ message, locations, path }) =>
        console.log(
          `[GraphQL error]: Message: ${message}, Location: ${JSON.stringify(locations)}, Path: ${JSON.stringify(path)}`
        )
      );
    }
    if (networkError) {
      console.log('[Network error]', networkError);
      if ((networkError as ServerError)?.statusCode === 401 && typeof window !== 'undefined') {
        clearWHTokenCache();
        // majority of 401's are going to be session related, render a toast and redirect to login
        toast.error('Your session has expired. Redirecting you to log in', { id: 'session-expired' });
        // keep the current page so the user comes back to it after logging in
        const loginUrl = getLoginUrl(new URL(window.location.href));
        setTimeout(() => window.location.assign(loginUrl), 2000);
        return new Observable(() => {});
      }
    }
  });

  const client = new ApolloClient({
    cache: new InMemoryCache({
      // client only fields for deferred individual queries
      typePolicies: {
        OrgGroup: {
          fields: {
            memberCount: {
              read(existing) {
                return existing ?? null;
              },
            },
          },
        },
        OrgProject: {
          fields: {
            groupCount: {
              read(existing) {
                return existing ?? null;
              },
            },
          },
        },
      },
    }),
    link: asyncAuthLink.concat(
      ApolloLink.from([
        errorLink,
        // disable websockets when rendering server side.
        typeof window === 'undefined' ? httpLink : HttpSseLink(),
      ])
    ),
  });

  return client;
}

export function ApolloClientComponentWrapper({ children }: React.PropsWithChildren) {
  const { data: session, status } = useSession();

  const { GRAPHQL_API, DISABLE_SUBSCRIPTIONS } = useEnvContext();

  const sse_uri = GRAPHQL_API!.replace(/\/?$/, '/stream');
  const disableSubs = DISABLE_SUBSCRIPTIONS?.toLowerCase() === 'true';

  if (status === 'loading' || !session) {
    return null;
  }

  const client = makeClient(GRAPHQL_API!, sse_uri, disableSubs, () => session?.access_token ?? null);

  // dynamically updating access_token: https://github.com/apollographql/apollo-client-nextjs/issues/103#issuecomment-1790941212
  client.defaultContext.token = session?.access_token;

  return <ApolloNextAppProvider makeClient={() => client}>{children}</ApolloNextAppProvider>;
}
