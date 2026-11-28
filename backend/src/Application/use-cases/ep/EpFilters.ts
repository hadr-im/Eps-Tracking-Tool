import { EpStatus } from '../../../Domain/enums/EpStatus';
import { Product } from '../../../Domain/enums/Product';
import { TrackingPhase } from '../../../Domain/enums/TrackingPhase';
import { Duration } from '../../../Domain/enums/Duration';

/*
  Shared query-filter shape used across EP listing use-cases
  All fields are optional, omitting a field applies no constraint for that dimension
  Filtering is backend-driven for performance (Prisma WHERE clause, not in-memory)
*/
export interface EpFilters {
  // Filter by university name (exact match)
  university?: string;
  // Filter by field of study (exact match)
  fieldOfStudy?: string;
  // Filter by year of study (exact match) — only the sign-up sheet supplies it
  yearOfStudy?: number;
  // Filter by EXPA programme type
  product?: Product;
  // Filter by one or more statuses
  status?: EpStatus | EpStatus[];
  // Filter by CRM tracking phase
  trackingPhase?: TrackingPhase;
  // Filter by preferred programme duration
  duration?: Duration;
  // Filter by contacted flag
  contacted?: boolean;
  // Filter by interested flag
  interested?: boolean;
  // Full name partial match 
  search?: string;
  // Return EPs registered on/after this ISO date (inclusive)
  createdFrom?: string;
  // Return EPs registered on/before this ISO date (inclusive)
  createdTo?: string;
  // Dispatch: only leads with (true) or without (false) a phone number
  hasPhone?: boolean;
  // Approved EPs: approval date on/after / on/before these ISO dates (inclusive)
  approvedFrom?: string;
  approvedTo?: string;
  // Filter by hosting MC (for approved+ EPs)
  hostingMC?: string;
  // Filter by hosting LC (for approved+ EPs)
  hostingLC?: string;
  // If true, returns only EPs that have no owner assigned
  unassignedOnly?: boolean;
  /*
    Restrict to EPs owned by any of these members. Empty or omitted means no
    constraint; the dispatch page uses it to answer "show me what I gave to
    these three people".
  */
  ownerIds?: string[];
}
