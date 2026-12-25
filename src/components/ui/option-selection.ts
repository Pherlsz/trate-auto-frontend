import {normalizeSearchText as normalize} from '@/lib/search-text';
import { useState } from 'react';
import type { Key } from 'react-aria-components';

export type SearchOption = {
  value: string;
  label: string;
  group?: string;
  keywords?: string;
  disabled?: boolean;
};

type SelectionOptions = {
  options: readonly SearchOption[];
  value?: string;
  defaultValue: string;
  required: boolean;
  onValueChange?: (value: string) => void;
};

// React Aria reserves null for no selected key. An explicit empty choice
// (e.g. "Novo cliente") is a real option internally but still serializes ''.
const EMPTY_CHOICE = '__oficina_empty_choice__';
export const optionKey = (option: SearchOption): string => option.value || EMPTY_CHOICE;

export function useOptionSelection({
  options, value, defaultValue, required, onValueChange,
}: SelectionOptions) {
  const [internal, setInternal] = useState(defaultValue);
  const selected = value ?? internal;
  const choices = options.filter(option => !required || option.value !== '');
  const groups = new Map<string, SearchOption[]>();

  for (const option of choices) {
    const group = option.group ?? '';
    const rows = groups.get(group) ?? [];
    rows.push(option);
    groups.set(group, rows);
  }

  const selectedKey = selected || (choices.some(option => option.value === '') ? EMPTY_CHOICE : null);

  function changeKey(key: Key | null | undefined) {
    const next = key === EMPTY_CHOICE || key == null ? '' : String(key);
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  }

  function validateKey(key: Key | null | undefined) {
    return required && (key == null || key === EMPTY_CHOICE) ? 'Selecione uma opção.' : null;
  }

  return { selected, selectedKey, choices, groups, changeKey, validateKey };
}

/** React Aria supplies each row's textValue, not its key. Combine keywords for
 * identical labels so one row with a duplicate label cannot hide another.
 * Build the lookup once rather than scanning the collection per candidate. */
export function makeOptionFilter(choices: readonly SearchOption[]) {
  const textByLabel = new Map<string, string>();
  for (const option of choices) {
    const previous = textByLabel.get(option.label) ?? normalize(option.label);
    textByLabel.set(option.label, (previous + ' ' + normalize(option.keywords ?? '')).trim());
  }
  return (text: string, query: string) =>
    (textByLabel.get(text) ?? normalize(text)).includes(normalize(query));
}
