import { FormControl, FormGroup } from '@angular/forms';
import { AppNormalizedError, NormalizedApiError } from '../models/api-handler';

/** Matches literal field names first, then dotted paths including array indices. */
export function bindFormErrors(formGroup: FormGroup): (failure: NormalizedApiError | AppNormalizedError) => void {
  return failure => {
    const error = failure instanceof AppNormalizedError ? failure.error : failure;
    for (const [path, messages] of Object.entries(error.fieldErrors ?? {})) {
      const control = formGroup.get([path]) ?? formGroup.get(path);
      const first = messages[0];
      if (control instanceof FormControl && first !== undefined) {
        control.setErrors({ ...control.errors, serverError: first });
      }
    }
  };
}
