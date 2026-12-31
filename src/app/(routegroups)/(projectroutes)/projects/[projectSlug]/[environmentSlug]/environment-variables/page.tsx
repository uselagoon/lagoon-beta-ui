import EnvironmentVariablesPage from '@/components/pages/environmentVariables/EnvironmentVariablesPage';
import { PreloadQuery } from '@/lib/apolloClient';
import environmentByKubernetesNamespaceNameWithEnvVars from '@/lib/query/environmentByKubernetesNamespaceNameWithEnvVars';
import { QueryRef } from '@apollo/client';

type Props = {
  params: Promise<{ environmentSlug: string }>;
};

export type EnvVariable = {
  id: number;
  name: string;
  scope: string;
  value?: string | null;
  hidden?: boolean;
};

type Environment = {
  id: number;
  name: string;
  kubernetesNamespaceName: string;
  project: {
    name: string;
    problemsUi: boolean;
    factsUi: boolean;
    envVariables: EnvVariable[];
  };
  pendingChanges?: Array<{ details: string }>;
  envVariables: EnvVariable[];
};

export interface EnvVariablesData {
  environmentVars: Environment;
}

export async function generateMetadata(props: Props) {
  const params = await props.params;
  return {
    title: `${params.environmentSlug} | Environment Variables`,
  };
}

export default async function EnvironmentVariables(props: {
  params: Promise<{ environmentSlug: string; projectSlug: string }>;
}) {
  const params = await props.params;

  const { environmentSlug, projectSlug } = params;

  return (
    <PreloadQuery
      query={environmentByKubernetesNamespaceNameWithEnvVars}
      variables={{
        displayName: 'Variables',
        kubernetesNamespaceName: environmentSlug,
        limit: null,
      }}
    >
      {queryRef => (
        <EnvironmentVariablesPage
          projectName={projectSlug}
          environmentName={environmentSlug}
          queryRef={queryRef as QueryRef<EnvVariablesData>}
        />
      )}
    </PreloadQuery>
  );
}
