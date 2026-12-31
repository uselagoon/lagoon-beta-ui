import {FC, ReactNode, startTransition} from 'react';

import { EnvVariable } from '@/app/(routegroups)/(projectroutes)/projects/[projectSlug]/project-variables/page';
import addOrUpdateEnvVariable from '@/lib/mutation/addOrUpdateEnvVariable';
import { useMutation } from '@apollo/client';
import { Sheet, Tooltip, TooltipContent, TooltipTrigger } from '@/ui-library';
import { Edit2Icon, Info } from 'lucide-react';
import { toast } from 'sonner';

type Props = {
  currentEnv: EnvVariable;
  refetch: () => void;
  additionalContent?: ReactNode;
} & (
  | {
      type: 'project';
      projectName: string;
    }
  | {
      type: 'environment';
      environmentName: string;
      projectName: string;
    }
  | {
      type: 'organization';
      orgName: string;
    }
);

const scopeOptions = [
  {
    label: 'Build',
    value: 'build',
  },
  {
    label: 'Runtime',
    value: 'runtime',
  },
  {
    label: 'Global',
    value: 'global',
  },
  {
    label: 'Container registry',
    value: 'container_registry',
  },
];

export const EditVariable: FC<Props> = ({ currentEnv, refetch, type, additionalContent = null, ...rest }) => {
  let envName = '';
  let orgName = '';
  let projName = '';

  if (type === 'project') {
    projName = (rest as { projectName: string }).projectName;
  }

  if (type === 'environment') {
    envName = (rest as { environmentName: string }).environmentName;
    projName = (rest as { projectName: string }).projectName;
  }

  if (type === 'organization') {
    orgName = (rest as { orgName: string }).orgName;
  }

  const [editVariable, { loading }] = useMutation(addOrUpdateEnvVariable, {
    onError: err => {
      console.error(err);
      toast.error('Error updating variable', {
        description: err.message,
      });
    },
  });

  const editVariablefn = (name: string, scope: string, value: string) => {
    return editVariable({
      variables: {
        input: {
          ...(orgName ? { organization: orgName } : {}),
          ...(projName ? { project: projName } : {}),
          ...(envName ? { environment: envName } : {}),
          name,
          scope: scope.toUpperCase(),
          value,
          ...(currentEnv.hidden ? { hidden: true } : {}),
        },
      },
    });
  };

  const handleUpdateVariable = (variable_name: string, variable_scope: string, variable_value: string) => {
    editVariablefn(variable_name, variable_scope, variable_value).then(() => {
      startTransition(async () => {
        await refetch();
      });
    });
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger aria-label="edit-variable">
          <Sheet
            data-cy="add-variable"
            sheetTrigger={<Edit2Icon />}
            sheetTitle={`Edit a ${type} variable`}
            sheetFooterButton="Update"
            sheetDescription="Create a unique name for your variable. Then choose the scope of the variables availability. For more information see our documentation"
            loading={loading}
            error={false}
            additionalContent={additionalContent}
            sheetFields={[
              {
                id: 'variable_name',
                label: 'Variable name',
                placeholder: 'Enter a name for the variable',
                inputDefault: currentEnv.name,
                required: true,
                readOnly: true,
              },
              {
                id: 'variable_scope',
                label: 'Key Value',
                required: true,
                placeholder: 'Select variable scope',
                type: 'select',
                inputDefault: currentEnv.scope,
                options: scopeOptions,
              },

              {
                id: 'variable_value',
                label: 'Variable value',
                placeholder: 'Enter variable value',
                type: 'textarea',
                inputDefault: currentEnv.value ?? '',
                info: currentEnv.hidden ? (
                  <div className="flex gap-2 text-sm p-3 rounded-lg bg-blue-50 border border-blue-200 dark:bg-blue-950 dark:border-blue-800">
                    <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                    <span className="text-blue-900 dark:text-blue-100">
                      This variable's value is hidden. The current value cannot be shown, and the new value will also be
                      hidden once saved.
                    </span>
                  </div>
                ) : undefined,
                required: true,
              },
            ]}
            buttonAction={(_, { variable_name, variable_scope, variable_value }) => {
              handleUpdateVariable(variable_name, variable_scope, variable_value);
              return false;
            }}
          />
        </TooltipTrigger>
        <TooltipContent>Edit Variable</TooltipContent>
      </Tooltip>
    </>
  );
};
