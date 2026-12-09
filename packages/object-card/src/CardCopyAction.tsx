import { copyToClipboard, IconCopy, ObjectCardAction } from '@globalise/design';

type CardCopyActionProps = {
  uri: string;
  label?: string;
};

export function CardCopyAction({ uri, label = 'Copy URI' }: CardCopyActionProps) {
  function handleCopy() {
    void copyToClipboard(uri);
  }

  return (
    <ObjectCardAction
      aria-label={label}
      icon={<IconCopy className="header-action-icon"/>}
      onPress={handleCopy}
    />
  );
}