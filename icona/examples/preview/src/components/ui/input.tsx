import { Input as HUIInput, type InputProps as HUIInputProps } from '@headlessui/react'
import { composeClass } from '@/lib/cn'

export type InputProps = HUIInputProps

export function Input({ className, ...props }: InputProps) {
  return (
    <HUIInput
      {...props}
      className={composeClass(
        [
          'block w-full rounded-lg glass-flat px-3 py-1.5 text-sm/6 text-foreground placeholder:text-muted-foreground',
          'focus:not-data-focus:outline-none data-focus:outline-2 data-focus:outline-primary',
          'data-invalid:border-destructive data-invalid:data-focus:outline-destructive',
          'data-disabled:cursor-not-allowed data-disabled:opacity-50',
        ].join(' '),
        className,
      )}
    />
  )
}
