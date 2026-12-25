import type { Ref } from 'react';
import { Select, SelectItem } from '@/components/base/select/select';
import { I18nProvider, ListBoxSection, Header } from 'react-aria-components';
import { optionKey, useOptionSelection, type SearchOption } from './option-selection';
import './form-controls.css';

type Props = {
  label: string; name?: string; options: readonly SearchOption[];
  value?: string; defaultValue?: string; onValueChange?: (value: string) => void;
  placeholder?: string; required?: boolean; disabled?: boolean;
  buttonRef?: Ref<HTMLButtonElement>; hideLabel?: boolean;
};

export function ChoiceSelect({ label, name, options, value, defaultValue = '', onValueChange,
  placeholder = 'Selecionar', required = false, disabled = false, buttonRef, hideLabel = false }: Props) {
  const { selected, selectedKey, groups, changeKey, validateKey } =
    useOptionSelection({ options, value, defaultValue, required, onValueChange });
  const item = (option: SearchOption) =>
    <SelectItem key={optionKey(option)} id={optionKey(option)} textValue={option.label}
      isDisabled={option.disabled} data-choice-value={option.value}>{option.label}</SelectItem>;

  return <I18nProvider locale="pt-BR">
    <div className="ds-form-field" data-ds="choice-select" data-ds-label={label} data-ds-value={selected}>
      <Select label={hideLabel ? undefined : label} aria-label={hideLabel ? label : undefined}
        placeholder={placeholder} value={selectedKey} onChange={changeKey}
        isRequired={required} isDisabled={disabled} validationBehavior="native" buttonRef={buttonRef}
        className="ds-board-select" triggerClassName="ds-board-select-trigger"
        popoverClassName="ds-board-choice-panel" validate={validateKey}>
        {[...groups].flatMap(([group, rows]) => group
          ? [<ListBoxSection key={group} className="ds-select-group"><Header>{group}</Header>{rows.map(item)}</ListBoxSection>]
          : rows.map(item))}
      </Select>
      {name && <input type="hidden" name={name} value={selected} disabled={disabled} />}
    </div>
  </I18nProvider>;
}
