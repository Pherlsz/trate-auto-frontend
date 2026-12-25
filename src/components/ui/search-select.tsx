import type { Ref } from 'react';
import { Search } from 'lucide-react';
import { ComboBox, ComboBoxItem, ComboBoxSection } from '@/components/base/combobox/combobox';
import { I18nProvider } from 'react-aria-components';
import { makeOptionFilter, optionKey, useOptionSelection, type SearchOption } from './option-selection';
import './form-controls.css';

export type { SearchOption } from './option-selection';

type Props = {
  label: string; name?: string; options: readonly SearchOption[];
  value?: string; defaultValue?: string; onValueChange?: (value: string) => void;
  placeholder?: string; required?: boolean; disabled?: boolean; inputRef?: Ref<HTMLInputElement>;
};

/** Oficina adapter of BoardUI's MIT ComboBox. React Aria provides filtering, focus, keyboard, and validation. */
export function SearchSelect({ label, name, options, value, defaultValue = '', onValueChange,
  placeholder = 'Buscar ou selecionar', required = false, disabled = false, inputRef }: Props) {
  const { selected, selectedKey, choices, groups, changeKey, validateKey } =
    useOptionSelection({ options, value, defaultValue, required, onValueChange });
  const item = (option: SearchOption) =>
    <ComboBoxItem id={optionKey(option)} key={optionKey(option)} textValue={option.label}
      isDisabled={option.disabled} data-choice-value={option.value}>{option.label}</ComboBoxItem>;

  return <I18nProvider locale="pt-BR">
    <div className="ds-form-field" data-ds="search-select" data-ds-label={label} data-ds-value={selected}>
      <ComboBox<SearchOption> label={label} placeholder={placeholder}
        emptyMessage="Nenhum resultado. Tente outra busca." leadingIcon={Search}
        value={selectedKey} onChange={changeKey} defaultFilter={makeOptionFilter(choices)}
        menuTrigger="input" isRequired={required} isDisabled={disabled} validationBehavior="native"
        inputRef={inputRef} validate={({ value: key }) => validateKey(key)}
        className="ds-board-combo ds-form-field" popoverClassName="ds-board-choice-panel">
        {[...groups].flatMap(([group, rows]) => group
          ? [<ComboBoxSection key={group} title={group}>{rows.map(item)}</ComboBoxSection>]
          : rows.map(item))}
      </ComboBox>
      {name && <input type="hidden" name={name} value={selected} disabled={disabled} />}
    </div>
  </I18nProvider>;
}
