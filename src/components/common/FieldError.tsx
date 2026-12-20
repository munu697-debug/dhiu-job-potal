export function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p data-field-error="true" role="alert" className="mt-1.5 text-xs font-medium text-red-600">
      {message}
    </p>
  )
}

export function fieldErrorClass(hasError: boolean, baseClass: string): string {
  return hasError
    ? `${baseClass} border-red-400 focus:border-red-500`
    : baseClass
}
