import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { CorefileService } from '@corectl/app/services/corefile.service';

/** Keeps the user on an editor page while plugin edits are not yet applied to the draft. */
export const appliedEditsGuard: CanDeactivateFn<unknown> = () => !inject(CorefileService).pending();
