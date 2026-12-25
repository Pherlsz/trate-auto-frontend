import type { FormEvent, ReactNode } from 'react';
import { Button } from '@/components/base/buttons/button';
import { Input, type InputProps } from '@/components/base/input/input';
import { cx } from '@/utils/cx';

/** Workshop sign-in using BoardUI's free primitives. Account creation and
 * recovery are managed separately by the workshop administrator. */
export interface AuthCardProps {
  title: ReactNode;
  titleId: string;
  description: ReactNode;
  formLabel: string;
  onSubmit: (data: FormData) => void;
  submitLabel: ReactNode;
  submitting: boolean;
  emailProps: Partial<InputProps>;
  passwordProps: Partial<InputProps>;
  beforeSubmit?: ReactNode;
  footnote?: ReactNode;
  className?: string;
}

export function AuthCard({
  title, titleId, description, formLabel, onSubmit, submitLabel, submitting,
  emailProps, passwordProps, beforeSubmit, footnote, className,
}: AuthCardProps) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  }
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className={cx('flex w-full max-w-[400px] flex-col rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-xs sm:p-8', className)}>
        <div className="flex flex-col gap-1.5">
          <h1 id={titleId} tabIndex={-1} className="text-title-2-medium text-text-primary">{title}</h1>
          <p className="text-body-regular text-text-secondary">{description}</p>
        </div>
        <form onSubmit={submit} aria-label={formLabel} aria-busy={submitting} className="mt-6 flex flex-col gap-4">
          <Input name="email" type="email" label="E-mail" autoComplete="username" isRequired {...emailProps} />
          <Input name="password" type="password" label="Senha" autoComplete="current-password" isRequired {...passwordProps} />
          {beforeSubmit}
          <Button type="submit" className="w-full" disabled={submitting}>{submitLabel}</Button>
        </form>
      </div>
      {footnote && <p className="max-w-[520px] text-center text-caption-1-regular text-text-tertiary">{footnote}</p>}
    </div>
  );
}
