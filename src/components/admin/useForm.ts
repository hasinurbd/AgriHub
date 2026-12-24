import { useRef, useState, type FormEvent } from 'react';
import { focusFirstError } from '../portal/validate';

export type Errors<T> = Partial<Record<keyof T | 'form', string | null>>;

/** Values, errors and a submit that checks first. Errors clear as the field is corrected. */
export function useForm<T extends object>(initial: T, check: (v: T) => Partial<Record<string, string | null>>, save: (v: T) => Promise<unknown>) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors<T>>({});
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const set = <K extends keyof T>(key: K, value: T[K]) => {
    setValues((now) => ({ ...now, [key]: value }));
    setErrors((now) => (now[key] || now.form ? { ...now, [key]: null, form: null } : now));
  };
  /** Props for a plain text control. */
  const text = (key: keyof T) => ({ value: String(values[key] ?? ''), onChange: (e: { target: { value: string } }) => set(key, e.target.value as T[keyof T]) });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found = check(values) as Errors<T>;
    setErrors(found);
    if (Object.values(found).some(Boolean)) return focusFirstError(form.current);
    setBusy(true);
    try {
      await save(values);
    } catch (err: any) {
      setErrors({ form: err?.message || 'That did not work. Try again.' } as Errors<T>);
    } finally {
      setBusy(false);
    }
  };
  return { values, set, text, errors, busy, submit, form, setErrors };
}

/** A typed number, Bangla digits included. NaN when it is not one. */
export function num(value: string): number {
  const plain = value.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/,/g, '').trim();
  return plain === '' ? NaN : Number(plain);
}
