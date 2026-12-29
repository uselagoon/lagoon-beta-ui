import { HighlightedText } from '@/components/cancelDeployment/styles';
import rotateProjectPrivateKey from '@/lib/mutation/rotateProjectPrivateKey';
import { Button, Notification } from '@/ui-library';
import { useMutation } from '@apollo/client';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

export const RotatePrivateKey = ({ projectId, projectName }: { projectId: number; projectName: string }) => {
  const [rotatePrivateKeyMutation, { loading }] = useMutation(rotateProjectPrivateKey, {
    variables: { id: projectId },
    onCompleted: () => {
      toast.success('Rotated private key successfully');
    },
    onError: err => {
      console.error(err);
      toast.error('Error', {
        id: 'rotate_private_key_error',
        description: err.message,
      });
    },
  });

  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground normal-case">The project's Git deploy key</p>
      <Notification
        title="Confirm rotation"
        message={
          <span className="block space-y-3">
            <span className="block">
              This will replace the private key for project <HighlightedText>{projectName}</HighlightedText>. If the current deploy key is configured in your Git provider, replace it with the project's new public key for deployments to continue functioning.
            </span>
            <span className="block">Are you sure you want to proceed?</span>
          </span>
        }
        cancelText="Cancel"
        confirmText="Rotate"
        onConfirm={() => rotatePrivateKeyMutation()}
      >
        <Button variant="outline" size="sm" disabled={loading}>
          <RefreshCw className={loading ? 'animate-spin' : ''} />
          Rotate key
        </Button>
      </Notification>
    </div>
  );
};
